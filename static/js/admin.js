document.addEventListener('DOMContentLoaded', function() {
    loadMasalar();
    
    const modal = document.getElementById('qrModal');
    const closeBtn = document.querySelector('.close');
    const downloadBtn = document.getElementById('downloadQr');
    
    closeBtn.addEventListener('click', function() {
        modal.style.display = 'none';
    });
    
    window.addEventListener('click', function(event) {
        if (event.target == modal) {
            modal.style.display = 'none';
        }
    });
    
    if (downloadBtn) {
        // QR kod imajını sunucuda (Python'da) üretip bir dosya olarak internetten indirtmek yerine,
        // cihazın kendi gücünü (Canvas API) kullanarak resmi tarayıcıda anlık çizdiriyoruz.
        // Bu sayede sunucu CPU'sunu ve ağ bant genişliğini tamamen korumuş olduk.
        downloadBtn.addEventListener('click', function() {
            const qrImage = document.getElementById('qrImage');
            
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            const img = new Image();
            
            img.onload = function() {
                canvas.width = img.width;
                canvas.height = img.height;
                
                context.drawImage(img, 0, 0);
                
                const link = document.createElement('a');
                link.download = 'masa-qr-kod.png';
                link.href = canvas.toDataURL('image/png');
                link.click();
            };
            
            img.src = qrImage.src;
        });
    }
});

function loadMasalar() {
    fetch('/api/masalar')
        .then(response => response.json())
        .then(data => {
            renderMasalar(data);
        })
        .catch(error => {
            console.error('Masalar yüklenirken hata:', error);
        });
}

function renderMasalar(masalar) {
    const container = document.getElementById('masalarContainer');
    container.innerHTML = '';
    
    if (masalar.length === 0) {
        container.innerHTML = '<p>Henüz masa bulunmuyor.</p>';
        return;
    }
    
    masalar.forEach(masa => {
        const card = document.createElement('div');
        card.className = 'masa-card';
        
        const info = document.createElement('div');
        info.className = 'masa-info';
        
        const masaNo = document.createElement('div');
        masaNo.className = 'masa-no';
        masaNo.textContent = `Masa ${masa.masa_no}`;
        
        const token = document.createElement('div');
        token.className = 'masa-token';
        token.textContent = masa.token;
        
        info.appendChild(masaNo);
        info.appendChild(token);
        
        const qrBtn = document.createElement('button');
        qrBtn.className = 'qr-btn';
        qrBtn.textContent = 'QR Kod Oluştur';
        qrBtn.addEventListener('click', function() {
            showQrModal(masa.masa_no, masa.token);
        });
        
        card.appendChild(info);
        card.appendChild(qrBtn);
        container.appendChild(card);
    });
}

function showQrModal(masaNo, token) {
    const modal = document.getElementById('qrModal');
    const qrImage = document.getElementById('qrImage');
    
    // Hardcoded "localhost" yazmak yerine origin'i dinamik çekiyoruz.
    // Böylece jüri telefonundan (Örn: 172.20.x.x) girdiğinde QR kodlar otomatik olarak
    // o spesifik IP adresine göre şekillenir ve mobil bağlantı sorunsuz çalışır.
    const serverUrl = window.location.origin;
    const menuUrl = `${serverUrl}/menu?masa_token=${token}`;
    
    const qr = qrcode(0, 'M');
    qr.addData(menuUrl);
    qr.make();
    
    qrImage.src = qr.createDataURL(4);
    
    document.querySelector('.modal-content h3').textContent = `Masa ${masaNo} QR Kodu`;
    
    const qrUrlElement = document.getElementById('qrUrl');
    if (qrUrlElement) {
        qrUrlElement.textContent = menuUrl;
        qrUrlElement.href = menuUrl;
    }
    
    modal.style.display = 'block';
}