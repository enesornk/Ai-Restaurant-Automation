import uuid
import random
import datetime
import itertools
from collections import Counter, defaultdict
import pyodbc
from werkzeug.security import generate_password_hash
from database import get_db_connection, query_db

# Sunucu her ayağa kalktığında bu dosya devreye girer.
def initialize_check():
    """
    Uygulama başlarken veritabanı bağlantısını ve Admin kullanıcısını kontrol eder.
    Tabloların SQL Script ile oluşturulduğu varsayılır.
    """
    print("⏳ Veritabanı bağlantısı kontrol ediliyor...")
    try:
        conn = get_db_connection()
        cur = conn.cursor()

        try:
            # Şifreyi veritabanında asla açık metin (cleartext) tutmuyoruz.
            cur.execute("SELECT COUNT(*) FROM users WHERE username = ?", ('admin',))
            if cur.fetchone()[0] == 0:
                print("❗ Admin kullanıcısı bulunamadı, oluşturuluyor...")
                p_hash = generate_password_hash('admin123')
                cur.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", ('admin', p_hash))
                conn.commit()
                print("✅ Admin oluşturuldu: (Kullanıcı: admin, Şifre: admin123)")
            else:
                print("✅ Admin kullanıcısı mevcut.")
        except pyodbc.ProgrammingError:
            print("❌ HATA: 'users' tablosu bulunamadı! Lütfen önce SQL Scriptini çalıştırın.")

        conn.close()
        print("✅ Sistem başlatmaya hazır.")

    except Exception as e:
        print(f"❌ Kritik Başlatma Hatası: {e}")


# Yeni kurulan bir sistemde yapay zekanın önereceği bir geçmiş veri yoktur.
# Jüri sunumu sırasında Apriori algoritmasının çalıştığını ispatlamak için,
# sisteme sentetik bir "Kullanıcı Davranış Örüntüsü" basıyoruz.
def create_dummy_data():
    """Apriori Algoritması testleri için veritabanına sentetik sipariş verisi ekler."""
    try:
        conn = get_db_connection()
        cur = conn.cursor()

        cur.execute("SELECT COUNT(*) FROM siparisler")
        count = cur.fetchone()[0]

        if count > 100:
            print("✅ Veritabanında yeterli sipariş verisi var, ekleme yapılmadı.")
            conn.close()
            return

        print("⏳ Sahte sipariş verileri oluşturuluyor...")

        masa_token = "DUMMY"
        cur.execute("SELECT COUNT(*) FROM masalar WHERE token = ?", (masa_token,))
        if cur.fetchone()[0] == 0:
            cur.execute("INSERT INTO masalar (masa_no, token) VALUES (?, ?)", (999, masa_token))
            conn.commit()

        # Sadece rastgele veri basmak yerine, yapay zekanın yakalaması için
        # içine ağırlıklı olasılıklar olan kasten gizli kurallar ekledik.
        patterns = [
            (['Izgara Köfte', 'Ayran', 'Mevsim Salatası'], 0.8),
            (['Hamburger Menü', 'Coca Cola', 'Patates Kızartması'], 0.75),
            (['Adana Kebap', 'Şalgam Suyu'], 0.9),
            (['Karışık Pizza', 'Coca Cola'], 0.65),
            (['Sebzeli Makarna', 'Soda'], 0.5),
            (['Karnıyarık', 'Ayran', 'Su'], 0.7),
            (['Çay', 'Trileçe'], 0.6),
            (['Çay', 'Fıstıklı Baklava'], 0.5),
            (['Türk Kahvesi', 'Su'], 0.8),
            (['Mercimek Çorbası', 'Limonata'], 0.3)
        ]

        for _ in range(400):
            selected_pattern, prob = random.choice(patterns)
            grup_id = str(uuid.uuid4())

            if random.random() < prob:
                urunler = selected_pattern
            else:
                random_items = ['Su', 'Çay', 'Soda', 'Mevsim Meyveleri', 'Dondurma (2 Top)']
                urunler = [random.choice(selected_pattern), random.choice(random_items)]

            for urun_adi in urunler:
                fiyat = random.randint(20, 250)
                days_ago = random.randint(0, 30)
                siparis_zamani = datetime.datetime.now() - datetime.timedelta(days=days_ago)

                cur.execute("""
                    INSERT INTO siparisler (masa_token, urun_adi, fiyat, siparis_grup_id, durum, siparis_zamani) 
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (masa_token, urun_adi, fiyat, grup_id, 'teslim', siparis_zamani))

        conn.commit()
        conn.close()

    except Exception as e:
        print(f"❌ Dummy Data Hatası: {e}")

# Sepet analizini her müşteri sipariş ekranını açtığında SQL'de hesaplatmak sunucuyu çökertir.
# Biz pre-computation (ön-hesaplama) yaparak kuralları sunucunun RAM'ine (global değişkene) gömüyoruz.
# Müşteriye öneri O(1) maliyetle saniyenin binde birinde yapılıyor.
BİRLİKTELİK_KURALLARI = {}


def train_association_rules():
    """
    Tüm siparişleri analiz eder ve 'Bunu alan bunu da aldı' kurallarını çıkarır.
    Algoritma: Basitleştirilmiş Apriori
    """
    global BİRLİKTELİK_KURALLARI
    print("🧠 Sepet Analizi Başlatılıyor (Örüntü Tanıma)...")

    conn = get_db_connection()
    cur = conn.cursor()

    query = "SELECT siparis_grup_id, urun_adi FROM siparisler"
    cur.execute(query)
    rows = cur.fetchall()
    conn.close()

    if not rows:
        return

    sepetler = defaultdict(list)
    for r in rows:
        sepetler[r.siparis_grup_id].append(r.urun_adi)

    pair_counts = Counter()
    item_counts = Counter()

    # Algoritma karmaşıklığını (Time Complexity) düşürmek için
    # aynı sepetteki tekrar eden ürünleri (Örn: 2 Adana) Set() ile tekilleştiriyoruz.
    for urunler in sepetler.values():
        unique_urunler = list(set(urunler))
        for urun in unique_urunler:
            item_counts[urun] += 1

        if len(unique_urunler) > 1:
            for pair in itertools.combinations(sorted(unique_urunler), 2):
                pair_counts[pair] += 1

    kurallar = defaultdict(list)

    MIN_GUVEN = 0.30  # %30'un altındaki ihtimalleri önerme
    MIN_FREKANS = 10  # en az 10 kez beraber sipariş edilmiş olsun

    # Burada klasik if-else mantığı bitiyor. A ürününü alanın B'yi alma ihtimali ile,
    # B'yi alanın A'yı alma ihtimali (Confidence) aynı değildir. 
    # Sistemi her iki senaryoyu da ayrı ayrı hesaplayacak şekilde dizayn ettik.
    for (item_a, item_b), count in pair_counts.items():
        if count < MIN_FREKANS:
            continue

        conf_a_to_b = count / item_counts[item_a]
        if conf_a_to_b >= MIN_GUVEN:
            kurallar[item_a].append({'urun': item_b, 'guven': conf_a_to_b})

        conf_b_to_a = count / item_counts[item_b]
        if conf_b_to_a >= MIN_GUVEN:
            kurallar[item_b].append({'urun': item_a, 'guven': conf_b_to_a})

    # Öneri havuzunu gereksiz şişirmemek için, 
    # her ürüne ait en yüksek güven (confidence) oranına sahip sadece en iyi 2 kuralı tutuyoruz.
    for urun in kurallar:
        kurallar[urun].sort(key=lambda x: x['guven'], reverse=True)
        kurallar[urun] = kurallar[urun][:2]

    BİRLİKTELİK_KURALLARI = kurallar
    print(f"✅ Analiz Tamamlandı! {len(BİRLİKTELİK_KURALLARI)} geçerli kural bulundu.")