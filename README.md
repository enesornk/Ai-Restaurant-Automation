# 🍽️ **QR Kodlu & Yapay Zeka Destekli Modern Restoran Sipariş Sistemi**

[![Python Version](https://img.shields.io/badge/Python-3.8%2B-blue.svg)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Framework-Flask-green.svg)](https://flask.palletsprojects.com/)
[![Gemini API](https://img.shields.io/badge/AI-Gemini_2.5_Flash-orange.svg)](https://deepmind.google/technologies/gemini/)
[![SQL Server](https://img.shields.io/badge/Database-MS_SQL_Server-red.svg)](https://www.microsoft.com/en-us/sql-server/)

Bu proje, geleneksel kağıt menüleri ortadan kaldırarak müşteri deneyimini bir üst seviyeye taşıyan, QR kod tabanlı ve **Yapay Zeka (AI) destekli** bir restoran sipariş sistemidir. Gündelik sipariş ve masa yönetiminin ötesinde; **Doğal Dil İşleme (NLP)** yetenekleri, **Apriori Algoritması tabanlı Sepet Analizi (Basket Analysis)** ve **İş Zekası (Business Intelligence)** modülleriyle proaktif bir çalışma gösterir.

---

## 🏗️ 3-Tier (Üç Katmanlı) Mimari

Proje, yazılım mühendisliği prensiplerine uygun olarak üç katmanlı (3-Tier) mimari üzerine inşa edilmiştir:

1. **Sunum Katmanı (Presentation Layer) / Frontend:** - Saf (Vanilla) HTML5, CSS3 ve JavaScript donanımı ile geliştirilmiştir. Ekstra framework yükü (overhead) kullanılmayarak DOM manipülasyonları $O(1)$ işlem maliyetinde tutulmuştur. İstemci taraflı durum yönetimi (Client-Side State Management) ile sunucu maliyetleri minimize edilmiştir.
2. **Uygulama Katmanı (Application Layer) / Backend:**
   - **Python ve Flask** framework'ü ile API yönetim hizmetleri sunar. Dinamik routing, yetkilendirme (Flask-Login) ve oturum (Session) yönetimleri bu katmanda gerçekleşir. Harici **Gemini API** entegrasyonu ve iş mantığı bu katmanda güvenli bir şekilde işlenir.
3. **Veri Katmanı (Data Layer) / Database:**
   - İlişkisel Veritabanı Yönetim Sistemi olarak **Microsoft SQL Server (T-SQL)** tercih edilmiştir. PyODBC sürücüsü üzerinden parametrik sorgularla (SQL Injection korumalı) iletişim sağlanmakta ve karmaşık "Aggregation" işlemleri doğrudan veritabanı motorunda çözülmektedir.

---

## 🛠️ Kullanılan Teknolojiler

- **Backend:** Python, Flask, Flask-Login, PyODBC
- **Frontend:** HTML, CSS, JavaScript (Vanilla), LocalStorage API, Web Speech API, Chart.js
- **Yapay Zeka ve Veri Madenciliği:** Google Generative AI (Gemini 2.5 Flash), Custom Apriori Algoritması
- **Veritabanı:** MS SQL Server

---

## 🚀 Sistemin Kalbi: Analitik Motorları ve İş Zekası

Bu projeyi sıradan bir web uygulamasından ayıran en büyük özellik, sahip olduğu veri analitiği ve yapay zeka yönelimleridir.

### 1. Gemini NLP Asistanı ("Native JSON" Mimarisi)
Müşteri sipariş deneyimini kişiselleştirmek için klasik anahtar kelime eşleştirme sistemleri (TF-IDF) yerine Büyük Dil Modeli (LLM) kullanılmıştır.
- **Anlamsal Filtreleme:** Müşteri "Fıstığa alerjim var" dediğinde sistem fıstıklı ürünleri getirmek yerine, cümlenin "negatif" yükünü kavrayarak (semantic understanding) menüyü güvenli hale getirir.
- **Native JSON Zorlaması (Zero-Error Parsing):** API isteğinde model, `generation_config={"response_mime_type": "application/json"}` yapılandırmasıyla "Native JSON" çıktısı vermeye zorlanmıştır. Bu sayede regex veya string parçalama ihtiyacı ortadan kalkarak ayrıştırma (parsing) hata oranı teknik olarak "sıfıra" indirilmiştir.

### 2. Çift Yönlü Sepet Analizi (Apriori Algoritması)
Müşteri sepete bir ürün eklediğinde "Aksiyona Göre Tepki" veren **Market Basket Analysis** (Sepet Analizi) devreye girer.
- Sabit mantıksal sorgular (hard-coded if/else) yerine, geçmişteki tüm sipariş geçmişini (Co-occurrence Matrix) tarayarak olasılık (Confidence) değerleri çıkarır.
- **Bidirectional (Çift Yönlü) Analiz:** Veri madenciliği yalnızca A -> B yönünde çalışmaz; minimum %30 destek (%30 min_confidence) barajını aşan tüm bağıntılar hesaplanarak API uç noktasına anlık olarak iletilir.

### 3. Yapay Zeka Patron Asistanı (Executive AI Analyst)
Yönetici (Admin) Raporlar panelinde, işletmenin finansal sağlığını analiz eden entegre bir yapay zeka asistanı bulunur.
- **Zero-Shot Prompting & HTML Injection:** Backend, veritabanından alınan anlık ciro, adet ve kategori metriklerini Gemini'a gönderir. Model, geleneksel markdown metinleri yerine doğrudan ön yüzde (Frontend) render edilmeye hazır **Raw HTML** formatında analiz (Performans, Zayıf Noktalar, Kampanya Önerileri) dönmesi için özel olarak programlanmıştır (Prompt Engineering). Bu sayede sunucu tarafında veri şekillendirme (formatting) yükü ortadan kaldırılmıştır.

### 4. Veri Taşınabilirliği ve Bellek İçi Akış (In-Memory Streaming)
İşletmenin finansal verilerini dışa aktarması için geliştirilen Raporlama modülü, sunucu optimizasyonu dikkate alınarak tasarlanmıştır.
- Yönetici on binlerce satırlık veri dökümünü indirmek istediğinde, sistem veriyi fiziksel bir `.csv` dosyası olarak sunucu diskine (HDD/SSD) **yazmaz.** Bunun yerine Python'un `io.StringIO` modülü kullanılarak veriler RAM üzerinde derlenir ve doğrudan ağ akışı (Stream) üzerinden tarayıcıya iletilir. Bu hamle, I/O darboğazlarını (bottleneck) engeller ve sunucu depolama maliyetlerini sıfırlar.

---

## ⚙️ Kurulum Adımları

1. **Depoyu Klonlayın:**
   ```bash
   git clone https://github.com/enesornk/Ai-Restaurant-Automation.git
   cd Ai-Restaurant-Automation
   ```
2. **SQL Server & Veritabanı:**
   - MS SQL Server kurulumunun kendi lokal adresinizle (Örn: localhost, .\SQLEXPRESS veya 127.0.0.1) aktif olduğundan emin olun.
   - SQL Server Management Studio (SSMS) vb. ile `RestoranDB` isimli veritabanını oluşturun.
3. **Gereksinimleri Yükleyin:**
   ```bash
   pip install flask flask-login pyodbc numpy scikit-learn google-generativeai
   ```
4. **Ortam Değişkenleri:**
   - Uygulamanın çalışması için gerekli Gemini API Anahtarı ve veritabanı ayarlarının `app.py` içerisindeki Config sınıfında (veya bir `.env` ile) doğru olduğundan emin olun.
5. **Uygulamayı Çalıştırın:**
   ```bash
   python app.py
   ```
6. **Erişim:**
   - Tarayıcınızda `http://localhost:5000` veya bağlı bulunduğunuz ağın IP adresi (örn. `http://192.168.1.50:5000`) üzerinden teste başlayabilirsiniz. İlk çalıştırmada sistem eksik tabloları uyarır ve admin senkronizasyonunu dener.
