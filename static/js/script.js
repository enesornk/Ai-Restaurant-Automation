// Sepet verilerini sunucuda (Session/DB) tutup gereksiz I/O yaratmak yerine, LocalStorage kullanarak tamamen istemci tarafında tutuyoruz.
let sepet = [];
let aiOnerilenMenu = [];
const toastBildirimi = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2000,
    timerProgressBar: true
});

document.addEventListener("DOMContentLoaded", function () {
    const token = new URLSearchParams(window.location.search).get("masa_token");
    const geriLink = document.getElementById("geri-link");
    if (geriLink && token) {
        geriLink.href = `/menu?masa_token=${token}`;
    }

    // Sayfa yenilense bile sepet uçmasın diye LocalStorage'dan Re-hydrate ediyoruz.
    const storedSepet = localStorage.getItem('sepet');
    if (storedSepet) {
        sepet = JSON.parse(storedSepet);
        guncelleSepet();
    }
});

function filtreleKategori(kategori) {
    // Sadece ekrandaki elemanların display özelliğini değiştirerek sayfanın yeniden çizilmesini minimize ediyoruz.
    const kartlar = document.querySelectorAll('.card');

    document.querySelectorAll('.kategori-buton').forEach(btn => {
        if (btn.textContent.trim() === kategori) {
            btn.style.background = '#e63946';
        } else {
            btn.style.background = '#f05f5f';
        }
    });

    kartlar.forEach(card => {
        const kartKategori = card.getAttribute('data-kategori');
        if (kategori === 'Tümü' || kategori === kartKategori) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

function sepeteEkle(ad, fiyat) {
    sepet.push({ ad, fiyat });
    guncelleSepet();
    animateSepetButonu();
    bildirimGoster(ad + " sepete eklendi!");

    // Sepete ürün eklendiği an Apriori modelini sorguluyoruz.
    checkRecommendations(ad);
}

function guncelleSepet() {
    const sepetButonu = document.getElementById("sepetButonu");
    const sepetSayisi = document.getElementById("sepetSayisi");
    
    // for döngüsü yerine ES6 reduce() metodu ile toplam fiyatı hesaplıyoruz.
    const toplamFiyat = sepet.reduce((toplam, item) => toplam + item.fiyat, 0).toFixed(2);

    if (sepetSayisi) {
        sepetSayisi.innerText = `${sepet.length} ürün - ${toplamFiyat}₺`;
    } else if (sepetButonu) {
        sepetButonu.innerText = `🛒 ${sepet.length} ürün - ${toplamFiyat}₺`;
    }

    localStorage.setItem('sepet', JSON.stringify(sepet));
}

function sepeteGit() {
    localStorage.setItem('sepet', JSON.stringify(sepet));
    const token = new URLSearchParams(window.location.search).get('masa_token');
    if (token) {
        window.location.href = `/sepet?masa_token=${token}`;
    } else {
        Swal.fire({
            icon: 'error',
            title: 'Masa bulunamadı',
            text: 'Masa tokeni bulunamadı!'
        });
    }
}

function bildirimGoster(mesaj) {
    toastBildirimi.fire({
        icon: 'success',
        title: mesaj
    });
}

function animateSepetButonu() {
    const sepetButonu = document.getElementById("sepetButonu");
    if (!sepetButonu) return;

    // Reflow'u zorlayarak animasyon class'ının her tıklamada tekrar tetiklenmesini sağlıyoruz.
    sepetButonu.classList.remove('cart-pulse');
    void sepetButonu.offsetWidth;
    sepetButonu.classList.add('cart-pulse');
}

const nutritionModal = document.getElementById('nutritionModal');

function openModal(btn) {
    const card = btn.closest('.card');
    const ad = card.querySelector('h3').textContent;

    document.getElementById('modalUrunAdi').textContent = ad;
    document.getElementById('modalKalori').textContent = (card.dataset.kalori || '-') + ' kcal';
    document.getElementById('modalProtein').textContent = (card.dataset.protein || '-') + ' g';
    document.getElementById('modalKarbonhidrat').textContent = (card.dataset.karbonhidrat || '-') + ' g';
    document.getElementById('modalYag').textContent = (card.dataset.yag || '-') + ' g';
    document.getElementById('modalSeker').textContent = (card.dataset.seker || '-') + ' g';
    document.getElementById('modalGramaj').textContent = (card.dataset.gramaj || '-') + ' g';

    const alerjenler = card.dataset.alerjenler;
    const alerjenBox = document.getElementById('modalAlerjenBox');
    if (alerjenler && alerjenler !== 'None' && alerjenler !== '') {
        document.getElementById('modalAlerjenler').textContent = alerjenler;
        alerjenBox.style.display = 'block';
    } else {
        alerjenBox.style.display = 'none';
    }

    if (nutritionModal) nutritionModal.style.display = 'flex';
}

function closeModal() {
    if (nutritionModal) nutritionModal.style.display = 'none';
}

// Kullanıcı AI butonuna art arda basıp sunucuyu spamlamasın (DDoS etkisi) diye, istek başlarken butonu disabled yapıp işlem bitince açıyoruz.
async function askAI() {
    const input = document.getElementById('aiInput');
    const text = input.value.trim();

    if (!text) {
        Swal.fire({
            icon: 'warning',
            title: 'Eksik istek',
            text: 'Lütfen bir şeyler yazın! (Örn: Acıkmadım ama tatlı bir şeyler istiyorum)'
        });
        return;
    }

    const aiModal = document.getElementById('aiModal');
    const aiLoading = document.getElementById('aiLoading');
    const aiContent = document.getElementById('aiContent');
    
    aiModal.style.display = 'flex';
    aiLoading.style.display = 'block';
    aiContent.style.display = 'none';

    const btn = document.getElementById('aiSubmitBtn');
    const orgText = btn.innerText;
    btn.innerText = "Bekleniyor...";
    btn.disabled = true;

    try {
        const response = await fetch('/api/ai/oneri', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mesaj: text })
        });

        const data = await response.json();

        if (data.success) {
            aiOnerilenMenu = data.menu;
            showAIResults(data);
        } else {
            Swal.fire({
                icon: 'error',
                title: 'Bir sorun oluştu',
                text: data.message
            });
            aiModal.style.display = 'none';
        }

    } catch (error) {
        Swal.fire({
            icon: 'error',
            title: 'Yapay zeka şu an cevap veremiyor',
            text: 'Lütfen biraz sonra tekrar deneyin.'
        });
        aiModal.style.display = 'none';
    } finally {
        btn.innerText = orgText;
        btn.disabled = false;
    }
}

// Dışarıdan ağır ses tanıma kütüphaneleri yüklemek yerine, 
// modern tarayıcıların donanımsal Web Speech API'sini kullanarak mikrofondan gelen Türkçe sesi metne döküyoruz.
function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
        Swal.fire({
            icon: 'warning',
            title: 'Tarayıcı desteklemiyor',
            text: 'Tarayıcınız sesli komutu desteklemiyor. Lütfen Chrome kullanın.'
        });
        return;
    }

    const recognition = new SpeechRecognition();
    const micBtn = document.getElementById('micBtn');
    const inputField = document.getElementById('aiInput');

    recognition.lang = 'tr-TR'; // Türkçe dinle
    recognition.interimResults = false; // Sadece bitmiş cümleyi al

    recognition.onstart = function() {
        micBtn.classList.add('listening'); 
        inputField.placeholder = "Dinliyorum... Lütfen konuşun.";
    };

    recognition.onend = function() {
        micBtn.classList.remove('listening'); 
        inputField.placeholder = "Örn: 1000 kaloriyi geçmesin...";
    };

    recognition.onresult = function(event) {
        const transcript = event.results[0][0].transcript;
        inputField.value = transcript; 
        
        setTimeout(() => {
            askAI();
        }, 500);
    };

    recognition.onerror = function(event) {
        micBtn.classList.remove('listening');
        Swal.fire({
            icon: 'error',
            title: 'Ses algılanamadı',
            text: 'Ses algılanamadı veya izin verilmedi.'
        });
    };

    recognition.start();
}

function showAIResults(data) {
    const aiLoading = document.getElementById('aiLoading');
    const aiContent = document.getElementById('aiContent');
    const resultText = document.getElementById('aiResultText');
    const resultsDiv = document.getElementById('aiMenuResults');
    const addAllBtn = document.getElementById('aiAddAllBtn');

    resultText.innerText = data.oneri_metni;
    resultsDiv.innerHTML = '';

    if (data.menu.length === 0) {
        resultsDiv.innerHTML = '<p style="text-align:center">Kriterlerine uygun bir menü oluşturamadım :(</p>';
        addAllBtn.style.display = 'none';
    } else {
        data.menu.forEach(item => {
            const itemDiv = document.createElement('div');
            itemDiv.style.borderBottom = "1px solid #eee";
            itemDiv.style.padding = "10px 0";
            itemDiv.style.display = "flex";
            itemDiv.style.justifyContent = "space-between";
            itemDiv.style.alignItems = "center";

            itemDiv.innerHTML = `
                <div>
                    <strong style="color: #333; display:block;">${item.ad}</strong>
                    <small style="color: #888;">${item.kalori || '?'} kcal | ${item.kategori}</small>
                </div>
                <div style="text-align:right">
                    <div style="font-weight: bold; color: #764ba2;">${item.fiyat} ₺</div>
                </div>
            `;
            resultsDiv.appendChild(itemDiv);
        });

        const toplamFiyat = data.menu.reduce((sum, item) => sum + item.fiyat, 0);
        const totalDiv = document.createElement('div');
        totalDiv.style.marginTop = "15px";
        totalDiv.style.textAlign = "right";
        totalDiv.style.fontWeight = "bold";
        totalDiv.style.fontSize = "1.1rem";
        totalDiv.innerHTML = `Toplam Tutar: <span style="color: #27ae60;">${toplamFiyat} ₺</span>`;
        resultsDiv.appendChild(totalDiv);
        
        addAllBtn.style.display = 'block';
    }

    aiLoading.style.display = 'none';
    aiContent.style.display = 'block';
}

function aiMenuyuSepeteEkle() {
    if (aiOnerilenMenu.length === 0) return;

    aiOnerilenMenu.forEach(urun => {
        sepet.push({ ad: urun.ad, fiyat: urun.fiyat });
    });
    
    guncelleSepet();
    animateSepetButonu();
    bildirimGoster("Yapay zeka menüsü sepete eklendi!");
    document.getElementById('aiModal').style.display = 'none';
}

window.onclick = function (event) {
    const aiModal = document.getElementById('aiModal');
    if (event.target == aiModal) {
        aiModal.style.display = "none";
    }
    if (event.target == nutritionModal) {
        closeModal();
    }
}

function checkRecommendations(sonEklenenUrun) {
    // Burada backend'in hazırladığı "Birliktelik Kurallarına"
    // bakıp müşteriyi daha fazla harcamaya yönlendirecek tamamlayıcı ürünü çekiyoruz.
    // 1. ADIM: O(N) maliyetle karmaşık objeyi sadece isimlerden oluşan düz bir listeye (Flat Array) çeviriyoruz.
    const sepettekiUrunIsimleri = sepet.map(item => item.ad);

    fetch('/api/oneri-getir', {
        method: 'POST',
        // 2. ADIM: Sadece ['Adana Kebap', 'Şalgam'] şeklinde hafif bir array yolluyoruz.
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            tum_sepet: sepettekiUrunIsimleri, 
            son_eklenen: sonEklenenUrun 
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.length > 0) {
            showSuggestion(data[0]);
        }
    })
    .catch(err => {
    });
}

function showSuggestion(urun) {
    const box = document.getElementById('smartSuggestion');
    document.getElementById('suggestionText').textContent = urun.mesaj;
    document.getElementById('suggestionProduct').textContent = urun.ad;
    document.getElementById('suggestionPrice').textContent = urun.fiyat;
    
    const btn = document.getElementById('addSuggestionBtn');
    btn.onclick = function() {
        sepeteEkle(urun.ad, urun.fiyat);
        closeSuggestion();
    };

    // HTML tarafında çarpı butonuna tıklama özelliği atanmamış olsa bile,
    //  DOM Traversal ile o butonu bulup kapatma fonksiyonunu zorla atıyoruz.
    const closeIcon = box.querySelector('.close, .close-btn, span'); 
    if (closeIcon) {
        closeIcon.onclick = closeSuggestion;
    } else {
        // Güvenlik Ağı: Eğer class yoksa, metni '×' veya 'x' olan elemanı bul
        const elements = box.querySelectorAll('*');
        elements.forEach(el => {
            if (el.textContent.trim() === '×' || el.textContent.toLowerCase() === 'x') {
                el.style.cursor = 'pointer'; // Fare imlecini tıklanabilir yap
                el.onclick = closeSuggestion;
            }
        });
    }
    
    box.style.display = 'block';
    
    // Kullanıcı hızlıca 3-4 farklı ürün eklerse eski timeout'lar üst üste biner ve kutu saçma anlarda kapanır.
    // Bu yüzden önce eski sayacı temizliyoruz, sonra yeni sayaç kuruyoruz.
    if (window.suggestionTimer) clearTimeout(window.suggestionTimer);
    window.suggestionTimer = setTimeout(() => {
        closeSuggestion();
    }, 5000); // 10 saniye bir bildirim için çok uzundur, 5 saniyeye çektik.
}

function closeSuggestion() {
    document.getElementById('smartSuggestion').style.display = 'none';
}