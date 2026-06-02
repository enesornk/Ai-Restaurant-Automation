function showQrModal(masaNo, token) {
    console.log("QR Modal gösteriliyor", masaNo, token);
    const modal = document.getElementById('qrModal');
    const qrImage = document.getElementById('qrImage');
    
    if (!window.qrcode) {
        console.error("qrcode kütüphanesi yüklenemedi");
        alert("QR kod oluşturulamadı. Lütfen sayfayı yenileyin.");
        return;
    }
    
    try {
        // IP adresini (localhost veya 192.168.x.x) hardcode etmek yerine 
        // window.location.origin ile dinamik olarak çözümlüyoruz. Bu sayede proje telefondan 
        // veya sunucudan test edilirken bağlantılar asla kırılmıyor.
        const serverUrl = window.location.origin;
        const menuUrl = `${serverUrl}/menu?masa_token=${token}`;
        
        // QR Kodu Python'da sunucuda üretip indirtmek yerine qrcode.js kütüphanesi ile tarayıcı RAM'inde anlık vektör olarak basıyoruz.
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
    } catch (error) {
        console.error("QR kod oluşturma hatası:", error);
        alert("QR kod oluşturulurken bir hata oluştu!");
    }
}

function setupQrDownload() {
    const downloadBtn = document.getElementById('downloadQr');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', function() {
            const qrImage = document.getElementById('qrImage');
            
            // PNG indirme işlemi için sunucuya istek atmak yerine,
            // HTML5 Canvas API ile bir tuval yaratıp resmi içerisine boyuyor ve Base64 formatında
            // zorunlu indirmeye tetikliyoruz. %100 Sunucusuz yaklaşım yapılıyor.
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
}

function setupModalCloseHandlers() {
    const modal = document.getElementById('qrModal');
    const closeBtn = document.querySelector('.close');
    
    if (closeBtn && modal) {
        closeBtn.addEventListener('click', function() {
            modal.style.display = 'none';
        });
        
        // Modalın dışındaki siyah alana tıklayınca kapatma UX dokunuşu
        window.addEventListener('click', function(event) {
            if (event.target == modal) {
                modal.style.display = 'none';
            }
        });
    }
}

function setupQrCodeFunctions() {
    setupQrDownload();
    setupModalCloseHandlers();
}