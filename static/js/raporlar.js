document.addEventListener('DOMContentLoaded', function() {
    // Kullanıcı sayfayı açtığında boş ekran görmesin diye
    // Date nesnesiyle otomatik olarak "Son 1 Hafta" penceresini oluşturuyoruz.
    const today = new Date();
    const weekAgo = new Date();
    weekAgo.setDate(today.getDate()- 7);
    
    document.getElementById('baslangicTarih').valueAsDate = weekAgo;
    document.getElementById('bitisTarih').valueAsDate = today;
    
    loadRaporVerileri();
    
    document.getElementById('filterBtn').addEventListener('click', loadRaporVerileri);

    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', function() {
            const baslangic = document.getElementById('baslangicTarih').value;
            const bitis = document.getElementById('bitisTarih').value;

            // Python'daki In-Memory CSV akışını (Stream) tetiklemek için
            // fetch() kullanmak yerine pencereyi doğrudan endpoint'e yönlendiriyoruz.
            window.location.href = `/api/raporlar/export?baslangic=${baslangic}&bitis=${bitis}`;
        });
    }
});

document.addEventListener('DOMContentLoaded', function() {
    // --- YAPAY ZEKA PATRON ASİSTANI UI KODLARI ---
    const aiSummaryBtn = document.getElementById('aiSummaryBtn');
    const aiAdminModal = document.getElementById('aiAdminModal');
    const closeAiModal = document.querySelector('.close-ai-modal');

    if (aiSummaryBtn && aiAdminModal) {
        aiSummaryBtn.addEventListener('click', function() {
            aiAdminModal.style.display = 'flex'; 
            document.getElementById('aiAdminLoading').style.display = 'block'; 
            document.getElementById('aiAdminContent').style.display = 'none'; 

            // Patron "AI Özeti Al" butonuna bastığında
            // veritabanına yeni bir sorgu atıp (N+1 query) sunucuyu şişirmiyoruz. Zaten JS'nin 
            // halihazırda grafik çizmek için çektiği veriyi kazıyıp gönderiyoruz.
            let ciro = document.getElementById('toplamCiro').textContent;
            let siparis = document.getElementById('toplamSiparis').textContent;
            
            let kategoriOzet = "";
            if (adetChart && adetChart.data) {
                let labels = adetChart.data.labels;
                let data = adetChart.data.datasets[0].data;
                for(let i=0; i<labels.length; i++) {
                    kategoriOzet += `${labels[i]}: ${data[i]} adet, `;
                }
            }

            fetch('/api/ai/patron-ozeti', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ciro: ciro,
                    siparis_adedi: siparis,
                    kategoriler: kategoriOzet
                })
            })
            .then(res => res.json())
            .then(data => {
                document.getElementById('aiAdminLoading').style.display = 'none';
                document.getElementById('aiAdminContent').style.display = 'block';
                
                if(data.success) {
                    // Python'dan gelen saf HTML bloklarını (HTML Injection) innerHTML ile direkt basıyoruz.
                    document.getElementById('aiAdminResultText').innerHTML = data.ozet;
                } else {
                    document.getElementById('aiAdminResultText').innerHTML = `<p style="color:#e63946;">Asistan şu an yanıt veremiyor. Detay: ${data.message}</p>`;
                }
            })
            .catch(err => {
                document.getElementById('aiAdminLoading').style.display = 'none';
                document.getElementById('aiAdminContent').style.display = 'block';
                document.getElementById('aiAdminResultText').innerHTML = `<p style="color:#e63946;">Sunucu ile bağlantı koptu.</p>`;
            });
        });

        closeAiModal.addEventListener('click', () => { aiAdminModal.style.display = 'none'; });
        
        window.addEventListener('click', (e) => {
            if (e.target === aiAdminModal) aiAdminModal.style.display = 'none';
        });
    }
});

function loadRaporVerileri() {
    const baslangic = document.getElementById('baslangicTarih').value;
    const bitis = document.getElementById('bitisTarih').value;
    
    fetch(`/api/raporlar?baslangic=${baslangic}&bitis=${bitis}`)
        .then(response => response.json())
        .then(data => {
            document.getElementById('toplamSiparis').textContent = data.toplam_siparis;
            document.getElementById('toplamCiro').textContent = data.toplam_ciro.toFixed(2) + ' ₺';
            
            // 0'a bölünme (Divide by Zero) hatasını engelliyoruz.
            const ortTutar = data.toplam_siparis > 0 ? data.toplam_ciro / data.toplam_siparis : 0;
            document.getElementById('ortSiparisTutar').textContent = ortTutar.toFixed(2) + ' ₺';
            
            renderCharts(data.kategori_satislari);

            const tbody = document.getElementById('sonSiparislerBody');
            tbody.innerHTML = '';
            
            data.son_siparisler.forEach(siparis => {
                const row = document.createElement('tr');
                
                const date = new Date(siparis.siparis_zamani);
                const formattedDate = `${date.getDate().toString().padStart(2, '0')}.${(date.getMonth() + 1).toString().padStart(2, '0')}.${date.getFullYear()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
                
                row.innerHTML = `
                    <td>${formattedDate}</td>
                    <td>Masa ${siparis.masa_no}</td>
                    <td>${siparis.urunler}</td>
                    <td>${siparis.toplam_tutar.toFixed(2)} ₺</td>
                    <td><span class="badge badge-${siparis.durum}">${getDurumText(siparis.durum)}</span></td>
                `;
                
                tbody.appendChild(row);
            });
        })
        .catch(error => {
            console.error('Veriler yüklenirken hata:', error);
        });
}

let adetChart = null;
let ciroChart = null;

function renderCharts(kategoriData) {
    if (!kategoriData || kategoriData.length === 0) return;

    const labels = kategoriData.map(item => item.kategori);
    const adetData = kategoriData.map(item => item.adet);
    const ciroData = kategoriData.map(item => item.ciro);

    const colors = [
        '#FF6384', '#FF9F40', '#FFCD56', '#4BC0C0', '#36A2EB', '#9966FF', '#C9CBCF' 
    ];

    const adetCtx = document.getElementById('satisAdetChart').getContext('2d');
    
    // Chart.js kütüphanesinde grafiği yeniden çizmeden önce 
    // eski Canvas instance'ını destroy() etmezseniz bellek sızıntısına ve grafikte "Titreşime" yol açar.
    if (adetChart) adetChart.destroy();

    adetChart = new Chart(adetCtx, {
        type: 'pie',
        data: {
            labels: labels,
            datasets: [{
                label: 'Satış Adedi',
                data: adetData,
                backgroundColor: colors,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Kategori Bazlı Satış Adedi'
                },
                legend: {
                    position: 'bottom'
                }
            }
        }
    });

    const ciroCtx = document.getElementById('satisCiroChart').getContext('2d');

    if (ciroChart) ciroChart.destroy();

    ciroChart = new Chart(ciroCtx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Ciro (₺)',
                data: ciroData,
                backgroundColor: colors,
                borderColor: colors.map(c => c), 
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Kategori Bazlı Ciro'
                },
                legend: {
                    display: false 
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return value + ' ₺';
                        }
                    }
                }
            }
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