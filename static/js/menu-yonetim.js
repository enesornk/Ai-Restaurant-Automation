document.addEventListener('DOMContentLoaded', function () {     
    // DOM elemanlarına değer atarken "Cannot set property 'value' of null" hatası almamak için 
    // bir Wrapper (Sarıcı) fonksiyon yazdık. Kod tekrarını engelliyor.
    function setElementValue(id, value, defaultValue = '') {
        const element = document.getElementById(id);
        if (element) {
            element.value = (value !== null && value !== undefined) ? value : defaultValue;
        } else {
            console.error(`Element bulunamadı: ${id}`);
        }
    }

    function getElementValue(id, defaultValue = '') {
        const element = document.getElementById(id);
        if (element) {
            return element.value;
        } else {
            console.error(`Element bulunamadı: ${id}`);
            return defaultValue;
        }
    }

    const btnEkle = document.getElementById('showAddForm');
    if (btnEkle) {
        btnEkle.addEventListener('click', function () {
            setElementValue('menuId', '');
            setElementValue('edit_ad', '');
            setElementValue('edit_fiyat', '');
            setElementValue('edit_kategori', 'Ana Yemek');
            setElementValue('edit_aciklama', '');
            setElementValue('edit_aktif', '1');

            setElementValue('edit_kalori', '');
            setElementValue('edit_protein', '');
            setElementValue('edit_yag', '');
            setElementValue('edit_karbonhidrat', '');
            setElementValue('edit_seker', '');
            setElementValue('edit_gramaj', '');
            setElementValue('edit_alerjenler', '');

            const formTitle = document.getElementById('formTitle');
            if (formTitle) formTitle.textContent = 'Yeni Menü Öğesi';

            const menuForm = document.getElementById('menuForm');
            if (menuForm) menuForm.style.display = 'block';
        });
    } else {
        console.error('Ekle butonu (showAddForm) bulunamadı!');
    }

    const btnCancel = document.getElementById('cancelForm');
    if (btnCancel) {
        btnCancel.addEventListener('click', function () {
            const menuForm = document.getElementById('menuForm');
            if (menuForm) menuForm.style.display = 'none';
        });
    }

    // Menü elemanları dinamik olarak render edildiği için, her butona ayrı ayrı listener eklemek
    // Memory Leak yaratır. Bunun yerine Listener'ı doğrudan "body" nesnesine atayıp, 
    // Event Bubbling (Olay Kabarması) sayesinde tıklanan elemanın class'ını (e.target.closest) yakalıyoruz.
    document.body.addEventListener('click', function (e) {
        if (e.target.closest('.edit-btn')) {
            const btn = e.target.closest('.edit-btn');
            
            // Veritabanına gidip ürünü tekrar çekmek yerine, tabloya bastığımız Data Attribute'lardan
            // değerleri O(1) maliyetle DOM üzerinden okuyup formu dolduruyoruz.
            const id = btn.getAttribute('data-id');
            const ad = btn.getAttribute('data-ad');
            const fiyat = btn.getAttribute('data-fiyat');
            const kategori = btn.getAttribute('data-kategori');
            const aciklama = btn.getAttribute('data-aciklama');
            const aktif = btn.getAttribute('data-aktif');

            const kalori = btn.getAttribute('data-kalori');
            const protein = btn.getAttribute('data-protein');
            const yag = btn.getAttribute('data-yag');
            const karbonhidrat = btn.getAttribute('data-karbonhidrat');
            const seker = btn.getAttribute('data-seker');
            const gramaj = btn.getAttribute('data-gramaj');
            const alerjenler = btn.getAttribute('data-alerjenler');

            setElementValue('menuId', id);
            setElementValue('edit_ad', ad);
            setElementValue('edit_fiyat', fiyat);
            setElementValue('edit_kategori', kategori);
            setElementValue('edit_aciklama', aciklama);
            setElementValue('edit_aktif', aktif);

            setElementValue('edit_kalori', kalori, 0);
            setElementValue('edit_protein', protein, 0);
            setElementValue('edit_yag', yag, 0);
            setElementValue('edit_karbonhidrat', karbonhidrat, 0);
            setElementValue('edit_seker', seker, 0);
            setElementValue('edit_gramaj', gramaj, 0);
            setElementValue('edit_alerjenler', alerjenler);

            const formTitle = document.getElementById('formTitle');
            if (formTitle) formTitle.textContent = 'Menü Öğesini Düzenle';

            const menuForm = document.getElementById('menuForm');
            if (menuForm) {
                menuForm.style.display = 'block';
                
                menuForm.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        }

        if (e.target.closest('.delete-btn')) {
            const btn = e.target.closest('.delete-btn');
            const id = btn.getAttribute('data-id');

            if (confirm('Bu ürünü silmek istediğinize emin misiniz?')) {
                fetch('/api/menu/sil', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        id: id
                    })
                })
                    .then(response => response.json())
                    .then(data => {
                        if (data.success) {
                            alert('Ürün başarıyla silindi!');
                            window.location.reload(); 
                        } else {
                            alert('Bir hata oluştu: ' + data.message);
                        }
                    })
                    .catch(error => {
                        alert('Bir iletişim hatası oluştu!');
                    });
            }
        }
    });

    const btnSave = document.getElementById('saveMenu');
    if (btnSave) {
        btnSave.addEventListener('click', function () {
            const id = getElementValue('menuId');
            const ad = getElementValue('edit_ad');
            const fiyat = getElementValue('edit_fiyat');
            const kategori = getElementValue('edit_kategori');
            const aciklama = getElementValue('edit_aciklama');
            const aktif = getElementValue('edit_aktif');

            const kalori = getElementValue('edit_kalori', '0');
            const protein = getElementValue('edit_protein', '0');
            const yag = getElementValue('edit_yag', '0');
            const karbonhidrat = getElementValue('edit_karbonhidrat', '0');
            const seker = getElementValue('edit_seker', '0');
            const gramaj = getElementValue('edit_gramaj', '0');
            const alerjenler = getElementValue('edit_alerjenler');

            if (!ad || !fiyat || !kategori) {
                alert('Lütfen gerekli alanları doldurun!');
                return;
            }

            // Ekleme ve Güncelleme için iki ayrı fonksiyon yazmak yerine ID varlık kontrolü üzerinden akışı dinamik yönetiyoruz.
            const isNew = id === '';
            const url = isNew ? '/api/menu/ekle' : '/api/menu/guncelle';

            fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    id: id,
                    ad: ad,
                    fiyat: parseFloat(fiyat),
                    kategori: kategori,
                    aciklama: aciklama,
                    aktif: parseInt(aktif),
                    kalori: parseInt(kalori) || 0,
                    protein: parseFloat(protein) || 0.0,
                    yag: parseFloat(yag) || 0.0,
                    karbonhidrat: parseFloat(karbonhidrat) || 0.0,
                    seker: parseFloat(seker) || 0.0,
                    gramaj: parseInt(gramaj) || 0,
                    alerjenler: alerjenler
                })
            })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        alert(isNew ? 'Ürün başarıyla eklendi!' : 'Ürün başarıyla güncellendi!');
                        window.location.reload(); 
                    } else {
                        alert('Bir hata oluştu: ' + data.message);
                    }
                })
                .catch(error => {
                    alert('Bir iletişim hatası oluştu!');
                });
        });
    }
});