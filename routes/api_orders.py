from flask import Blueprint, request, jsonify
from flask_login import login_required
import uuid
import datetime
from database import query_db, get_db_connection
from services.startup_tasks import train_association_rules

# Yapay zeka modelimizin (Apriori) "Model Stagnation" (Bayatlama) durumuna düşmemesi için
# global bir sayaç tanımladık. Sistem her yeni siparişte trendleri takip edecek.
global siparis_sayaci
siparis_sayaci = 0

api_orders_bp = Blueprint('api_orders', __name__)


@api_orders_bp.route('/siparis-ver', methods=['POST'])
def siparis_ver():
    try:
        data = request.get_json()
        token = data.get('masa_token')
        urunler = data.get('urunler')

        if not token or not urunler:
            return jsonify({"success": False, "message": "Eksik veri"}), 400
        
        masa = query_db("SELECT id FROM masalar WHERE token = ?", (token,), one=True)
        if not masa:
            return jsonify({"success": False, "message": "Geçersiz masa"}), 400
        
        # Aynı sepetteki ürünleri birbiriyle ilişkilendirebilmek (Market Basket) 
        # için UUIDv4 algoritmasıyla benzersiz bir 'Sipariş Grup ID' (Adisyon Numarası) üretiyoruz.
        siparis_grup_id = str(uuid.uuid4())
        
        conn = get_db_connection()
        cur = conn.cursor()
        
        su_an = datetime.datetime.now()
        
        # Müşterinin sepetindeki tüm ürünleri tek bir for döngüsü içerisinde sırayla ekliyoruz. Toplu commit kullanarak disk yazma maliyetini düşürüyoruz.
        for urun in urunler:
            cur.execute("""
                INSERT INTO siparisler (masa_token, urun_adi, fiyat, siparis_grup_id, durum, siparis_zamani) 
                VALUES (?, ?, ?, ?, ?, ?)
            """, (token, urun['ad'], urun['fiyat'], siparis_grup_id, 'yeni', su_an))
        
        conn.commit()
        conn.close()

        global siparis_sayaci
        siparis_sayaci += 1 
        
        if siparis_sayaci >= 50:
            print(f"🔄 {siparis_sayaci} sipariş barajı aşıldı! Apriori modeli arka planda güncelleniyor...")
            try:
                train_association_rules()
                siparis_sayaci = 0
            # Eğer AI eğitimi sırasında RAM şişerse veya bir hata olursa,
            # try-except sayesinde bu hata yutulur ve müşterinin siparişi iptal edilmeden başarıyla tamamlanır.
            except Exception as e:
                print(f"❌ Apriori güncelleme hatası: {e}")
        
        return jsonify({"success": True, "grup_id": siparis_grup_id})
    except Exception as e:
        print(f"Sipariş hatası: {e}")
        return jsonify({"success": False, "message": "Sunucu hatası"}), 500


@api_orders_bp.route('/api/siparisler')
@login_required
def api_siparisler():
    # Mutfak ekranına yıllar önceki "teslim" edilmiş 
    # siparişleri gönderip ağı (Bandwidth) ve DOM'u şişirmemek için SQL seviyesinde filtreleme yapıyoruz.
    # Sadece aktif siparişleri veya 'Bugün' teslim edilmiş siparişleri çekiyoruz.
    query = """
        SELECT s.id, s.urun_adi, s.fiyat, 
               FORMAT(s.siparis_zamani, 'yyyy-MM-dd HH:mm:ss') as siparis_zamani, 
               s.siparis_grup_id, s.durum, m.masa_no
        FROM siparisler s
        JOIN masalar m ON s.masa_token = m.token
        WHERE s.durum IN ('yeni', 'hazirlaniyor', 'hazir') 
           OR (s.durum = 'teslim' AND CAST(s.siparis_zamani AS DATE) = CAST(GETDATE() AS DATE))
        ORDER BY s.siparis_zamani DESC
    """
    return jsonify(query_db(query))


@api_orders_bp.route('/api/siparis-durum-guncelle', methods=['POST'])
def api_siparis_durum_guncelle():
    data = request.get_json()
    query_db("UPDATE siparisler SET durum = ? WHERE siparis_grup_id = ?", 
             (data.get('durum'), data.get('siparis_grup_id')))
    return jsonify({"success": True})