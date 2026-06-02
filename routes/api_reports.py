from flask import Blueprint, request, jsonify
from flask_login import login_required
import datetime
from database import query_db
import io
import csv
from flask import Response

api_reports_bp = Blueprint('api_reports', __name__)


@api_reports_bp.route('/api/raporlar')
@login_required
def api_raporlar():
    baslangic = request.args.get('baslangic')
    bitis = request.args.get('bitis')
    
    if not baslangic:
        baslangic = (datetime.datetime.now() - datetime.timedelta(days=7)).strftime('%Y-%m-%d')
    if not bitis:
        bitis = datetime.datetime.now().strftime('%Y-%m-%d')
    
    bitis_query = bitis + " 23:59:59"

    # Veri toplama işlemlerini (COUNT, SUM) Python'da for döngüsü
    # ile yapmak yerine, bu yükü doğrudan SQL Server'ın Aggregate fonksiyonlarına devrettik.
    t_sip = query_db("SELECT COUNT(DISTINCT siparis_grup_id) as t FROM siparisler WHERE siparis_zamani BETWEEN ? AND ?", (baslangic, bitis_query), one=True)
    
    t_ciro = query_db("SELECT SUM(fiyat) as t FROM siparisler WHERE siparis_zamani BETWEEN ? AND ?", (baslangic, bitis_query), one=True)
    toplam_ciro_val = float(t_ciro['t']) if t_ciro and t_ciro['t'] else 0.0

    kat_satis = query_db("""
        SELECT m.kategori, COUNT(*) as adet, SUM(s.fiyat) as ciro
        FROM siparisler s 
        JOIN menu m ON s.urun_adi = m.ad 
        WHERE s.siparis_zamani BETWEEN ? AND ? 
        GROUP BY m.kategori
    """, (baslangic, bitis_query))
    
    kat_satis_fixed = []
    if kat_satis:
        for k in kat_satis:
            kat_satis_fixed.append({
                'kategori': k['kategori'],
                'adet': k['adet'],
                'ciro': float(k['ciro']) if k['ciro'] else 0.0
            })

    raw_query = """
        SELECT s.siparis_grup_id, s.siparis_zamani, s.durum, s.urun_adi, s.fiyat, 
               ISNULL(CAST(m.masa_no AS NVARCHAR(20)), 'Bilinmeyen') as masa_no
        FROM siparisler s
        LEFT JOIN masalar m ON s.masa_token = m.token
        WHERE s.siparis_zamani BETWEEN ? AND ?
        ORDER BY s.siparis_zamani DESC
    """
    
    raw_data = query_db(raw_query, (baslangic, bitis_query))
    
    # SQL'den gelen düz (Flat) veri satırlarını,
    # O(N) zaman karmaşıklığıyla bir Hash Map (Dictionary) üzerinde gruplayarak
    # Frontend'in kolayca okuyabileceği Nested JSON formatına (Adisyon -> Ürünler) dönüştürüyoruz.
    orders_map = {}
    if raw_data:
        for row in raw_data:
            gid = row['siparis_grup_id']
            if gid not in orders_map:
                orders_map[gid] = {
                    'siparis_grup_id': gid,
                    'siparis_zamani': row['siparis_zamani'],
                    'durum': row['durum'],
                    'masa_no': row['masa_no'],
                    'urunler_list': [],
                    'toplam_tutar': 0.0
                }
            orders_map[gid]['urunler_list'].append(row['urun_adi'])
            orders_map[gid]['toplam_tutar'] += float(row['fiyat'])

    son_siparisler_list = []
    for order in orders_map.values():
        if isinstance(order['siparis_zamani'], datetime.datetime):
            order['siparis_zamani'] = order['siparis_zamani'].strftime('%Y-%m-%d %H:%M:%S')

        order['urunler'] = ", ".join(order['urunler_list'])
        son_siparisler_list.append(order)
    
    son_siparisler_list.sort(key=lambda x: x['siparis_zamani'], reverse=True)
    # Dashboard ekranı sadece anlık nabzı ölçtüğü için tarayıcı DOM'unu on binlerce satırla kilitlememek adına Slice yöntemiyle son 10 siparişi yolluyoruz.
    son_siparisler_final = son_siparisler_list[:10] 

    return jsonify({
        "toplam_siparis": t_sip['t'] if t_sip else 0,
        "toplam_ciro": toplam_ciro_val,
        "kategori_satislari": kat_satis_fixed,
        "son_siparisler": son_siparisler_final
    })

@api_reports_bp.route('/api/raporlar/export')
@login_required
def export_raporlar():
    baslangic = request.args.get('baslangic')
    bitis = request.args.get('bitis')

    # Kullanıcı URL'ye elle girerse ve tarih parametrelerini vermezse sistem çökmesin (Error 500) diye,
    # otomatik olarak "Son 1 Haftanın" raporunu indirecek şekilde varsayılan (default) değerler atıyoruz.
    if not baslangic:
        baslangic = (datetime.datetime.now() - datetime.timedelta(days=7)).strftime('%Y-%m-%d')
    if not bitis:
        bitis = datetime.datetime.now().strftime('%Y-%m-%d')

    bitis_query = bitis + " 23:59:59"

    query = """
        SELECT s.siparis_grup_id, s.siparis_zamani, m.masa_no, s.urun_adi, s.fiyat, s.durum
        FROM siparisler s
        LEFT JOIN masalar m ON s.masa_token = m.token
        WHERE s.siparis_zamani BETWEEN ? AND ?
        ORDER BY s.siparis_zamani DESC, s.siparis_grup_id ASC
    """
    data = query_db(query, (baslangic, bitis_query))

    # Yöneticiler Excel tablosu indirmek istediğinde veriyi fiziksel olarak sunucu diskine yazıp I/O darboğazı yaratmıyoruz.
    # StringIO modülü ile tüm veriyi RAM üzerinde (In-Memory) derleyip stream olarak istemciye yolluyoruz.
    output = io.StringIO()
    # Microsoft Excel'in Türkçe karakterleri (ş,ğ,ı) bozmaması için UTF-8 BOM ekliyoruz.
    output.write('\ufeff') 
    writer = csv.writer(output, delimiter=';')
    
    writer.writerow(['Sipariş No (ID)', 'Tarih', 'Masa', 'Ürün Adı', 'Fiyat (TL)', 'Durum'])

    for row in data:
        # Karmaşık ve uzun UUID'ler yerine ilk 8 karakterini alarak okunabilir, fatura numarasına benzeyen temiz ID'ler oluşturuyoruz.
        kisa_id = row['siparis_grup_id'][:8].upper() 
        
        writer.writerow([
            kisa_id,
            row['siparis_zamani'],
            f"Masa {row['masa_no']}",
            row['urun_adi'],
            f"{row['fiyat']:.2f}".replace('.', ','),
            row['durum'].capitalize()
        ])

    output.seek(0)
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-disposition": f"attachment; filename=Restoran_Detayli_Rapor_{baslangic}.csv"}
    )