from flask import Blueprint, request, jsonify
import json
import re
import google.generativeai as genai
from database import query_db
from services import startup_tasks
from flask_login import login_required

api_ai_bp = Blueprint('api_ai', __name__)

# Müşteriden gelen metinlerdeki Türkçe karakter problemleri ve özel semboller bu regex ve dictionary fonksiyonu ile
# yapay zekaya gitmeden önce temizlenir.
def metni_temizle(text):
    if not text:
        return ""
    text = text.lower()
    replacements = {'İ': 'i', 'I': 'ı', 'Ğ': 'ğ', 'Ü': 'ü', 'Ş': 'ş', 'Ö': 'ö', 'Ç': 'ç'}
    for src, target in replacements.items():
        text = text.replace(src, target)
    text = re.sub(r'[^\w\s]', '', text)
    return text


@api_ai_bp.route('/api/ai/oneri', methods=['POST'])
def api_ai_oneri():
    try:
        data = request.get_json()
        user_text = data.get('mesaj', '')

        tum_yemekler = query_db("SELECT id, ad, fiyat, kategori, kalori, aciklama, alerjenler FROM menu WHERE aktif=1")

        # Uzun 'aciklama' metinlerini çıkararak API Token maliyetini %80 oranında ve ağ gecikmesini (Latency) düşürüyoruz.
        # LLM'in halüsinasyonunu (yanlış alerjen tahmini) engellemek için sadece kritik verileri (Ad, Kalori, Alerjen) gönderiyoruz.
        ai_icin_menu = [
            {
                "id": u["id"], 
                "ad": u["ad"], 
                "kalori": u["kalori"], 
                "alerjenler": u["alerjenler"]
            } 
            for u in tum_yemekler
        ]
        menu_metni = json.dumps(ai_icin_menu, ensure_ascii=False)

        # Prompt içine "Alerjen etiketlerine KESİNLİKLE dikkat et" uyarısını ekledik.
        prompt = f"""
        Sen bir restoran asistanısın. Aşağıdaki menüden seçim yaparken ürünlerin "alerjenler" etiketine KESİNLİKLE dikkat et.
        Menü:
        {menu_metni}

        Müşteri: "{user_text}"

        Görevin:
        1. Müşterinin talebine (alerji, kalori vb.) %100 uyan yemekleri seç. (Eğer hastalıktan bahsediyorsa alerjen etiketini sıkı denetle).
        2. "oneri_metni" alanına sadece 1 kısa cümle yaz (Örn: "Diyetinize uygun, fıstıksız 660 kalorilik menünüz hazır. Afiyet olsun!"). Asla uzun paragraf yazma.
        3. Aşağıdaki JSON formatında yanıt ver:
        {{
            "oneri_metni": "çok kısa tek cümle",
            "secilen_id_listesi": [1, 5, 12],
            "tespit_edilen_kisitlamalar": ["fıstık", "glüten"]
        }}
        """
        
        model = genai.GenerativeModel('gemini-2.5-flash', generation_config={"response_mime_type": "application/json"})
        response = model.generate_content(prompt)

        ai_sonuc = json.loads(response.text)

        secilen_id_seti = set(ai_sonuc.get('secilen_id_listesi', []))
        secilen_menu = [urun for urun in tum_yemekler if urun['id'] in secilen_id_seti]

        return jsonify({
            "success": True,
            "oneri_metni": ai_sonuc.get("oneri_metni", "Menünüz hazır!"),
            "menu": secilen_menu,
            "yasakli_alerjenler": ai_sonuc.get("tespit_edilen_kisitlamalar", [])
        })

    except Exception as e:
        print(f"AI Error: {e}")
        return jsonify({"success": False, "message": "Şu an mutfakta ufak bir yoğunluk var, öneri oluşturulamadı."}), 500


@api_ai_bp.route('/api/oneri-getir', methods=['POST'])
def api_oneri_getir():
    data = request.get_json()
    tum_sepet = data.get('tum_sepet', [])
    son_eklenen = data.get('son_eklenen', '')

    oneriler = []

    # Müşteri sepete ürün eklediğinde, startup'ta bellek içine aldığımız Apriori matrisinden (BİRLİKTELİK_KURALLARI)
    # O(1) sürede çapraz satış (Cross-sell) verisini getiriyoruz.
    if son_eklenen in startup_tasks.BİRLİKTELİK_KURALLARI:
        for kural in startup_tasks.BİRLİKTELİK_KURALLARI[son_eklenen]:
            onerilen_urun = kural['urun']

            # Eğer 'Şalgam' zaten müşterinin sepetinde yoksa (not in) DB'ye git! Varsa boşver.
            if onerilen_urun not in tum_sepet:
                detay = query_db("SELECT * FROM menu WHERE ad = ?", (onerilen_urun,), one=True)
                if detay:
                    oneriler.append({
                        'ad': onerilen_urun,
                        'fiyat': detay['fiyat'],
                        'mesaj': f"{son_eklenen} ürünüyle birlikte önerilir."
                    })
                    return jsonify(oneriler[:1])

    return jsonify([])

@api_ai_bp.route('/api/ai/patron-ozeti', methods=['POST'])
@login_required
def ai_patron_ozeti():
    data = request.json
    ciro = data.get('ciro', 'Bilinmiyor')
    siparis = data.get('siparis_adedi', 'Bilinmiyor')
    kategoriler = data.get('kategoriler', 'Bilinmiyor')

    # Yapay zekaya klasik Markdown yerine, sistemimize direkt monte edebileceğimiz Bootstrap benzeri HTML blokları bastırtıyoruz.
    # Bu sayede DOM operasyonlarında (Frontend) ekstra parser yazma yükünden tamamen kurtuluyoruz.
    prompt = f"""
    Sen üst düzey bir restoran işletme danışmanı ve finans analistisin.
    Aşağıda işletmenin güncel satış verileri bulunmaktadır:
    - Toplam Ciro: {ciro}
    - Toplam Kesilen Fiş/Adisyon: {siparis}
    - Kategori Bazlı Satış Miktarları: {kategoriler}

    GÖREVİN: Bu verileri inceleyip restoran sahibine vizyoner bir analiz sunmak.
    Asla sohbet etme, merhaba deme. SADECE aşağıdaki HTML formatını kullanarak yanıt ver. Başka hiçbir markdown (```html vs) kullanma:
    
    <div style="background: #f8f9fa; padding: 15px; border-left: 4px solid #764ba2; border-radius: 4px; margin-bottom: 15px;">
        <strong>1. Performans Özeti:</strong> <br> (Buraya verilerin kısa bir özetini yaz)
    </div>
    <div style="background: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; border-radius: 4px; margin-bottom: 15px;">
        <strong>2. Dikkat Çekenler:</strong> <br> (Buraya zayıf veya çok güçlü olan bir kategoriyi vurgula)
    </div>
    <div style="background: #d4edda; padding: 15px; border-left: 4px solid #28a745; border-radius: 4px;">
        <strong>3. Aksiyon Önerisi:</strong> <br> (Buraya ciroyu artırmak için spesifik bir kampanya veya operasyonel tavsiye yaz)
    </div>
    """
    
    try:
        model = genai.GenerativeModel('gemini-2.5-flash')
        response = model.generate_content(prompt)
        
        return jsonify({'success': True, 'ozet': response.text})
        
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)})
    

@api_ai_bp.route('/api/gizli-kurallar', methods=['GET'])
@login_required
def gizli_kurallar():
    from services import startup_tasks
    
    dinamik_kural_sayisi = len(startup_tasks.BİRLİKTELİK_KURALLARI)
    
    # Eğer 18 ana ürünü değil de, altındaki toplam ilişkileri 
    # (Örn: Hamburger->Cola, Hamburger->Patates = 2 kural) saymak istersen bu satırı da kullanabilirsin:
    # toplam_iliski_sayisi = sum(len(degerler) for degerler in startup_tasks.BİRLİKTELİK_KURALLARI.values())

    return jsonify({
        "mesaj": "Sistemin Beynindeki Tüm Kurallar",
        "aktif_kural_sayisi": dinamik_kural_sayisi,
        "kurallar": startup_tasks.BİRLİKTELİK_KURALLARI
    })