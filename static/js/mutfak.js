let autoRefreshInterval;

document.addEventListener('DOMContentLoaded', function() {
    const now = new Date();
    const statusElement = document.getElementById('autoRefreshStatus');
    statusElement.textContent = `Otomatik yenileniyor (1 dk) - Son: ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    
    loadSiparisler();
    
    startAutoRefresh(60000);
    
    document.getElementById('refreshBtn').addEventListener('click', loadSiparisler);
    
    document.querySelectorAll('.kategori-bar-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.kategori-bar-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            
            const durum = this.getAttribute('data-durum');
            filtreSiparisler(durum);
        });
    });
});

// Mutfak ekranının anlık siparişleri görebilmesi için 
// maliyetli WebSocket (Socket.io) sunucuları kurmak yerine, 60 saniyelik aralıklarla API'yi 
// yoklayan (Polling) "Stateless" bir mimari kurguladık. Bu sayede sunucu kaynak tüketimini azalttık.
function startAutoRefresh(interval) {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
    
    const statusElement = document.getElementById('autoRefreshStatus');
    
    autoRefreshInterval = setInterval(function() {
        const now = new Date();
        statusElement.textContent = `Otomatik yenileniyor (1 dk) - Son: ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
        
        loadSiparisler();
    }, interval);
}

function loadSiparisler() {
    const now = new Date();
    const statusElement = document.getElementById('autoRefreshStatus');
    if(statusElement) {
        statusElement.textContent = `Otomatik yenileniyor (1 dk) - Son: ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    }
    fetch('/api/siparisler')
        .then(response => response.json())
        .then(data => {
            renderSiparisler(data);
        })
        .catch(error => {
            Swal.fire({
                icon: 'error',
                title: 'Siparişler yüklenemedi',
                text: 'Siparişler yüklenirken hata oluştu.'
            });
        });
}

function renderSiparisler(siparisler) {
    const container = document.getElementById('siparislerContainer');
    container.innerHTML = '';
    
    if (siparisler.length === 0) {
        container.innerHTML = '<div class="siparis-card"><p>Henüz sipariş bulunmuyor.</p></div>';
        return;
    }
    
    // SQL'den ham (Flat) satırlar halinde gelen verileri, sunucu yerine kullanıcının tarayıcısında
    // Masa Numarası ve Grup ID'sine göre JS Object (Hash Map) kullanarak grupluyoruz.
    // Bu yöntem, sunucu CPU'sunu devasa yüklerden kurtarır.
    const groupedSiparisler = {};
    
    siparisler.forEach(siparis => {
        const key = `${siparis.masa_no}_${siparis.siparis_grup_id}`;
        if (!groupedSiparisler[key]) {
            groupedSiparisler[key] = {
                masa_no: siparis.masa_no,
                siparis_zamani: siparis.siparis_zamani,
                durum: siparis.durum,
                siparis_grup_id: siparis.siparis_grup_id,
                urunler: []
            };
        }
        
        groupedSiparisler[key].urunler.push({
            id: siparis.id,
            urun_adi: siparis.urun_adi,
            fiyat: siparis.fiyat
        });
    });
    
    Object.values(groupedSiparisler).forEach(group => {
        const card = document.createElement('div');
        card.className = `siparis-card siparis-${group.durum}`;
        card.setAttribute('data-durum', group.durum);
        
        const durumBadge = document.createElement('div');
        durumBadge.className = `durum-badge durum-${group.durum}`;
        durumBadge.textContent = getDurumText(group.durum);
        card.appendChild(durumBadge);
        
        const header = document.createElement('div');
        header.className = 'siparis-header';
        
        const masa = document.createElement('div');
        masa.className = 'siparis-masa';
        masa.textContent = `Masa ${group.masa_no}`;
        
        const zaman = document.createElement('div');
        zaman.className = 'siparis-zaman';
        zaman.textContent = formatTarih(group.siparis_zamani);
        
        header.appendChild(masa);
        header.appendChild(zaman);
        card.appendChild(header);
        
        group.urunler.forEach(urun => {
            const urunDiv = document.createElement('div');
            urunDiv.className = 'siparis-urun';
            
            const urunAdi = document.createElement('div');
            urunAdi.textContent = urun.urun_adi;
            
            const urunFiyat = document.createElement('div');
            urunFiyat.textContent = `${urun.fiyat.toFixed(2)} ₺`;
            
            urunDiv.appendChild(urunAdi);
            urunDiv.appendChild(urunFiyat);
            card.appendChild(urunDiv);
        });
        
        const toplam = group.urunler.reduce((sum, urun) => sum + urun.fiyat, 0);
        const toplamDiv = document.createElement('div');
        toplamDiv.className = 'siparis-urun';
        toplamDiv.innerHTML = `<strong>Toplam:</strong> <strong>${toplam.toFixed(2)} ₺</strong>`;
        card.appendChild(toplamDiv);
        
        // Sipariş durumunu Yeni -> Hazırlanıyor -> Hazır durum makinesi mantığıyla aşama aşama yönetiyoruz.
        const durumBar = document.createElement('div');
        durumBar.className = 'durum-bar';
        
        if (group.durum === 'yeni') {
            const hazirlaniyorBtn = document.createElement('button');
            hazirlaniyorBtn.className = 'hazir-btn';
            hazirlaniyorBtn.textContent = 'Hazırlanıyor';
            hazirlaniyorBtn.addEventListener('click', () => {
                updateSiparisDurum(group.siparis_grup_id, 'hazirlaniyor');
            });
            durumBar.appendChild(hazirlaniyorBtn);
        } 
        else if (group.durum === 'hazirlaniyor') {
            const hazirBtn = document.createElement('button');
            hazirBtn.className = 'hazir-btn';
            hazirBtn.textContent = 'Hazır';
            hazirBtn.addEventListener('click', () => {
                updateSiparisDurum(group.siparis_grup_id, 'hazir');
            });
            durumBar.appendChild(hazirBtn);
        }
        else if (group.durum === 'hazir') {
            const teslimBtn = document.createElement('button');
            teslimBtn.className = 'teslim-btn';
            teslimBtn.textContent = 'Teslim Edildi';
            teslimBtn.addEventListener('click', () => {
                updateSiparisDurum(group.siparis_grup_id, 'teslim');
            });
            durumBar.appendChild(teslimBtn);
        }
        
        card.appendChild(durumBar);
        container.appendChild(card);
    });
}

function updateSiparisDurum(siparisGrupId, yeniDurum) {
    fetch('/api/siparis-durum-guncelle', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            siparis_grup_id: siparisGrupId,
            durum: yeniDurum
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadSiparisler(); // Durum değişince kartları API'den güncel veriyle baştan çizdiriyoruz (Re-render).
        } else {
            Swal.fire({
                icon: 'error',
                title: 'Durum güncellenemedi',
                text: 'Durum güncellenirken bir hata oluştu!'
            });
        }
    })
    .catch(error => {
        Swal.fire({
            icon: 'error',
            title: 'Sunucu bağlantı hatası',
            text: 'Sipariş durumu güncellenirken sunucu bağlantı hatası oluştu!'
        });
    });
}

function filtreSiparisler(durum) {
    const cards = document.querySelectorAll('.siparis-card');
    
    cards.forEach(card => {
        if (durum === 'hepsi' || card.getAttribute('data-durum') === durum) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

function getDurumText(durum) {
    switch (durum) {
        case 'yeni': return 'Yeni';
        case 'hazirlaniyor': return 'Hazırlanıyor';
        case 'hazir': return 'Hazır';
        case 'teslim': return 'Teslim Edildi';
        default: return 'Bilinmiyor';
    }
}

function formatTarih(dateString) {
    const date = new Date(dateString);
    const saat = date.getHours().toString().padStart(2, '0');
    const dakika = date.getMinutes().toString().padStart(2, '0');
    return `${saat}:${dakika}`;
}