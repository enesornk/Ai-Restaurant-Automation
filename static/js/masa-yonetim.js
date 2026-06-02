document.addEventListener('DOMContentLoaded', function() {
    ensureSweetAlert().catch(() => {
        console.warn('SweetAlert2 yüklenemedi, uyarılar sınırlı kalabilir.');
    });

    if (typeof setupQrCodeFunctions === 'function') {
        setupQrCodeFunctions();
    } else {
        console.error('setupQrCodeFunctions fonksiyonu bulunamadı');
    }
    
    loadMasalar();
    
    const addButton = document.getElementById('showAddForm');
    if (addButton) {
        addButton.addEventListener('click', function() {
            document.getElementById('masaId').value = '';
            document.getElementById('masaNo').value = '';
            document.getElementById('masaToken').value = '';
            document.getElementById('formTitle').textContent = 'Yeni Masa';
            
            document.getElementById('masaForm').style.display = 'block';
        });
    } else {
        console.error('showAddForm bulunamadı');
    }
    
    const cancelButton = document.getElementById('cancelForm');
    if (cancelButton) {
        cancelButton.addEventListener('click', function() {
            document.getElementById('masaForm').style.display = 'none';
        });
    } else {
        console.error('cancelForm bulunamadı');
    }
    
    const saveButton = document.getElementById('saveMasa');
    if (saveButton) {
        saveButton.addEventListener('click', saveMasaHandler);
    } else {
        console.error('saveMasa bulunamadı');
    }
    
    bindExistingButtons();
});

let sweetAlertPromise;

// Ağır JS kütüphanelerini (SweetAlert) sayfa ilk açıldığında yükleyip render'ı bloklamak yerine, 
// sadece ihtiyaç duyulduğu anda DOM'a dinamik olarak asenkron script enjekte ediyoruz.
// Bu sayede sayfanın First Contentful Paint (FCP) süresini minimuma indirdik.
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

// Callback hell (iç içe then'ler) yapısından kurtulmak için
// modern ES8 async/await mimarisini kullanarak kodu senkron okunabilirliğe kavuşturduk.
async function showSwal(options) {
    const Swal = await ensureSweetAlert();
    return Swal.fire(options);
}

function loadMasalar() {
    fetch('/api/masalar')
        .then(response => response.json())
        .then(data => {
            renderMasalar(data);
        })
        .catch(error => {
            alert('Masalar yüklenirken ağ hatası oluştu.');
        });
}

// Python (Flask) tarafında Jinja şablonlarıyla HTML üretip sunucu işlemcisini yormak yerine,
// sadece ham JSON verisini (Data) çekip HTML elementlerini doğrudan tarayıcı (DOM API) üzerinde inşa ediyoruz.
function renderMasalar(masalar) {
    const container = document.getElementById('masalarContainer');
    if (!container) {
        console.error('masalarContainer bulunamadı');
        return;
    }
    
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
        
        const actionDiv = document.createElement('div');
        actionDiv.style.display = 'flex';
        actionDiv.style.gap = '5px';
        
        const editBtn = document.createElement('button');
        editBtn.className = 'action-btn edit-btn';
        editBtn.textContent = 'Düzenle';
        // Masa verilerini global değişkenlerde tutmak yerine, güvenli bir şekilde HTML5 Data Attributes (dataset) içerisine gömüyoruz.
        editBtn.dataset.id = masa.id;
        editBtn.dataset.no = masa.masa_no;
        editBtn.dataset.token = masa.token;
        editBtn.addEventListener('click', function() {
            editMasaHandler(this);
        });
        
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'action-btn delete-btn';
        deleteBtn.textContent = 'Sil';
        deleteBtn.dataset.id = masa.id;
        deleteBtn.addEventListener('click', function() {
            deleteMasaHandler(this);
        });
        
        const qrBtn = document.createElement('button');
        qrBtn.className = 'action-btn qr-btn';
        qrBtn.textContent = 'QR Kod';
        qrBtn.dataset.no = masa.masa_no;
        qrBtn.dataset.token = masa.token;
        qrBtn.addEventListener('click', function() {
            if (typeof showQrModal === 'function') {
                showQrModal(this.dataset.no, this.dataset.token);
            } else {
                console.error('showQrModal fonksiyonu bulunamadı');
                alert('QR kod özelliği yüklenemedi. Sayfayı yenileyin.');
            }
        });
        
        actionDiv.appendChild(editBtn);
        actionDiv.appendChild(deleteBtn);
        actionDiv.appendChild(qrBtn);
        
        card.appendChild(info);
        card.appendChild(actionDiv);
        container.appendChild(card);
    });
}

function bindExistingButtons() {
    document.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            editMasaHandler(this);
        });
    });
    
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            deleteMasaHandler(this);
        });
    });
    
    document.querySelectorAll('.qr-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            if (typeof showQrModal === 'function') {
                showQrModal(this.dataset.no, this.dataset.token);
            } else {
                console.error('showQrModal fonksiyonu bulunamadı');
                alert('QR kod özelliği yüklenemedi. Sayfayı yenileyin.');
            }
        });
    });
}

function editMasaHandler(button) {
    const id = button.dataset.id;
    const no = button.dataset.no;
    const token = button.dataset.token;
    
    document.getElementById('masaId').value = id;
    document.getElementById('masaNo').value = no;
    document.getElementById('masaToken').value = token;
    document.getElementById('formTitle').textContent = 'Masa Düzenle';
    
    document.getElementById('masaForm').style.display = 'block';
}

// Silme operasyonlarında yanlışlıkla tıklamaları (Missclick)
// önlemek için işlem bloke edici (blocking) olmayan bir asenkron Promise onay penceresi çalıştırıyoruz.
async function deleteMasaHandler(button) {
    const id = button.dataset.id;

    const onay = await showSwal({
        icon: 'warning',
        title: 'Emin misiniz?',
        text: 'Bu masayı silmek istediğinize emin misiniz?',
        showCancelButton: true,
        confirmButtonText: 'Evet, sil',
        cancelButtonText: 'Vazgeç'
    });

    if (!onay.isConfirmed) {
        return;
    }

    try {
        const response = await fetch('/api/masa/sil', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                id: id
            })
        });

        const data = await response.json();

        if (data.success) {
            await showSwal({
                icon: 'success',
                title: 'İşlem Başarılı',
                text: 'Masa başarıyla silindi!'
            });
            loadMasalar();
        } else {
            await showSwal({
                icon: 'warning',
                title: 'Uyarı',
                text: data.message || 'Bir hata oluştu.'
            });
        }
    } catch (error) {
        await showSwal({
            icon: 'error',
            title: 'Ağ Hatası',
            text: 'Ağ iletişim hatası.'
        });
    }
}

async function saveMasaHandler() {
    const id = document.getElementById('masaId').value;
    const no = document.getElementById('masaNo').value.trim();
    const token = document.getElementById('masaToken').value;

    if (!no) {
        await showSwal({
            icon: 'warning',
            title: 'Eksik Bilgi',
            text: 'Lütfen masa numarasını girin!'
        });
        return;
    }

    const isNew = id === '';
    const url = isNew ? '/api/masa/ekle' : '/api/masa/guncelle';

    try {
        // Hem "Ekleme" hem "Güncelleme" işlemlerini tek bir RESTful fonksiyon üzerinden yürüterek kod tekrarından kaçındık.
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                id: id,
                masa_no: parseInt(no, 10),
                token: token
            })
        });

        const data = await response.json();

        if (data.success) {
            await showSwal({
                icon: 'success',
                title: 'İşlem Başarılı',
                text: isNew ? 'Masa başarıyla eklendi!' : 'Masa başarıyla güncellendi!'
            });
            document.getElementById('masaForm').style.display = 'none';
            loadMasalar();
        } else {
            await showSwal({
                icon: 'warning',
                title: 'Uyarı',
                text: data.message || 'Bir hata oluştu.'
            });
        }
    } catch (error) {
        await showSwal({
            icon: 'error',
            title: 'Ağ Hatası',
            text: 'Ağ bağlantı hatası.'
        });
    }
}