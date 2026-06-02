document.addEventListener("DOMContentLoaded", function () {
    let sepet = JSON.parse(localStorage.getItem("sepet")) || [];
    const container = document.getElementById("sepetAlani");
    
    const token = new URLSearchParams(window.location.search).get("masa_token");

    let sweetAlertPromise;

    function ensureSweetAlert() {
        if (window.Swal) {
            return Promise.resolve(window.Swal);
        }

        if (!sweetAlertPromise) {
            sweetAlertPromise = new Promise((resolve, reject) => {
                const existingScript = document.querySelector('script[data-swal-loader="true"]');
                if (existingScript) {
                    existingScript.addEventListener('load', () => resolve(window.Swal), { once: true });
                    existingScript.addEventListener('error', () => reject(new Error('SweetAlert2 yüklenemedi.')), { once: true });
                    return;
                }

                const script = document.createElement('script');
                script.src = 'https://cdn.jsdelivr.net/npm/sweetalert2@11';
                script.dataset.swalLoader = 'true';
                script.onload = () => resolve(window.Swal);
                script.onerror = () => reject(new Error('SweetAlert2 yüklenemedi.'));
                document.head.appendChild(script);
            });
        }

        return sweetAlertPromise;
    }

    async function showSwal(options) {
        const Swal = await ensureSweetAlert();
        return Swal.fire(options);
    }

    // Düz (Flat) dizide gelen ürünleri, "aynı üründen kaç tane var"
    // diye saymak için O(N^2) iç içe for döngüsü yerine, ES6 Map objesi kullanarak O(N) zaman karmaşıklığıyla Hash Table mantığında grupluyoruz.
    function grupluUrunlerAl() {
        const grupluUrunler = [];
        const urunMap = new Map();

        sepet.forEach(urun => {
            const key = urun.ad;
            if (!urunMap.has(key)) {
                urunMap.set(key, {
                    ad: urun.ad,
                    birimFiyat: urun.fiyat,
                    adet: 1,
                    toplamFiyat: urun.fiyat
                });
            } else {
                const mevcut = urunMap.get(key);
                mevcut.adet++;
                mevcut.toplamFiyat += urun.fiyat;
            }
        });

        urunMap.forEach(item => {
            grupluUrunler.push(item);
        });

        return grupluUrunler;
    }

    // Angular/React gibi frameworklerdeki "State Değişince UI Güncellenir" mantığını Vanilla JS ile manuel (imperative) olarak simüle ettik.
    function yenidenYukle() {
        container.innerHTML = "";
        let toplam = 0;

        if (sepet.length === 0) {
            container.innerHTML = "<p>Sepetiniz boş.</p>";
            return;
        }

        const grupluUrunler = grupluUrunlerAl();

        grupluUrunler.forEach(urun => {
            const div = document.createElement("div");
            div.className = "urun";
            div.innerHTML = `
                <div class="urun-adi">
                    <span>${urun.ad}</span>
                    ${urun.adet > 1 ? `<span class="urun-adet">x${urun.adet}</span>` : ''}
                </div>
                <div>
                    <span>${urun.toplamFiyat.toFixed(2)} ₺</span>
                    <div class="adet-container">
                        <button class="adet-btn azalt-btn" data-urun="${urun.ad}">-</button>
                        <span class="adet-sayi">${urun.adet}</span>
                        <button class="adet-btn arttir-btn" data-urun="${urun.ad}">+</button>
                    </div>
                </div>
            `;
            container.appendChild(div);
            toplam += urun.toplamFiyat;
        });

        const toplamDiv = document.createElement("div");
        toplamDiv.className = "toplam";
        toplamDiv.textContent = "Toplam: " + toplam.toFixed(2) + " ₺";
        container.appendChild(toplamDiv);

        document.querySelectorAll('.arttir-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const urunAdi = this.getAttribute('data-urun');
                urunArttir(urunAdi);
            });
        });

        document.querySelectorAll('.azalt-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const urunAdi = this.getAttribute('data-urun');
                urunAzalt(urunAdi);
            });
        });
    }

    function urunArttir(urunAdi) {
        const urunBilgisi = sepet.find(u => u.ad === urunAdi);
        if (urunBilgisi) {
            sepet.push({
                ad: urunAdi,
                fiyat: urunBilgisi.fiyat
            });
            localStorage.setItem("sepet", JSON.stringify(sepet));
            yenidenYukle(); // UI re-render
        }
    }

    function urunAzalt(urunAdi) {
        const index = sepet.findIndex(u => u.ad === urunAdi);
        if (index !== -1) {
            sepet.splice(index, 1);
            localStorage.setItem("sepet", JSON.stringify(sepet));
            yenidenYukle(); // UI re-render
        }
    }

    yenidenYukle();

    const geriLink = document.getElementById("geri-link");
    if (geriLink && token) {
        geriLink.href = `/menu?masa_token=${token}`;
    }

    const gonderBtn = document.getElementById("gonderBtn");
    if (gonderBtn) {
        gonderBtn.addEventListener("click", async function () {
            if (!token) {
                await showSwal({
                    icon: "error",
                    title: "Masa bilgisi eksik",
                    text: "Masa bilgisi eksik! Lütfen QR kodu tekrar okutun."
                });
                return;
            }
            
            if (sepet.length === 0) {
                await showSwal({
                    icon: "error",
                    title: "Sepetiniz boş",
                    text: "Sepetiniz boş! Sipariş vermek için ürün ekleyin."
                });
                return;
            }
            
            try {
                // Sepeti dağınık yollamak yerine, sunucunun beklediği şemaya (JSON formatına) uygun olarak paketleyip tek seferde gönderiyoruz.
                const res = await fetch("/siparis-ver", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        masa_token: token,
                        urunler: sepet
                    })
                });

                const json = await res.json();

                if (json.success) {
                    sepet = [];
                    localStorage.removeItem("sepet"); // Sepet temizliği (Garbage Collection)
                    await showSwal({
                        icon: "success",
                        title: "Siparişiniz alındı",
                        text: "Siparişiniz başarıyla alındı! Mutfakta hazırlanıyor.",
                        confirmButtonText: "Tamam",
                        timer: 2000,
                        timerProgressBar: true
                    });
                    window.location.href = `/menu?masa_token=${token}`;
                } else {
                    await showSwal({
                        icon: "error",
                        title: "Sipariş gönderilemedi",
                        text: json.message || "Bilinmeyen hata"
                    });
                }
            } catch (error) {
                await showSwal({
                    icon: "error",
                    title: "Sipariş gönderilemedi",
                    text: "Sipariş gönderilirken bir hata oluştu!"
                });
            }
        });
    }
});