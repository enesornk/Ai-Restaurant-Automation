from flask import Blueprint
from flask import render_template, request, redirect, url_for
from flask_login import login_required
from database import query_db

# [MVC MİMARİSİ - CONTROLLER]: Bu dosya uygulamanın View (Görünüm) yönlendirmelerini yapan
# bir Controller modülü olarak tasarlanmıştır. Sadece sayfa render işlemlerinden sorumludur.
pages_bp = Blueprint('pages', __name__)


@pages_bp.route('/')
def index():
    return redirect(url_for('auth.login'))


@pages_bp.route('/menu')
def menu_with_token():
    # QR kod ile masalara özel bir deneyim sunmak için URL üzerinden gelen 'masa_token' parametresini kullanıyoruz.
    # Bu token olmazsa müşteri menüyü göremez, dışarıdan sahte sipariş verilmesinin önüne geçilir.
    token = request.args.get('masa_token')
    if not token:
        return "❌ Masa kodu (token) gerekli.", 400

    masa = query_db("SELECT masa_no FROM masalar WHERE token = ?", (token,), one=True)
    if not masa:
        return "❌ Geçersiz veya hatalı masa kodu.", 403

    # Sadece satıştaki (aktif) ürünleri getirerek "Soft Delete" mantığını uyguluyoruz.
    menu = query_db("SELECT * FROM menu WHERE aktif=1")
    return render_template("index.html", menu=menu, masa=masa['masa_no'])


@pages_bp.route('/sepet')
def sepet_sayfasi():
    # Sepet ekranı tamamen Client-Side çalıştığı için burada DB sorgusu yapmıyoruz. 
    return render_template("sepet.html")


@pages_bp.route('/admin')
@login_required
def admin_panel():
    return render_template("admin.html")


@pages_bp.route('/admin/menu')
@login_required
def admin_menu():
    menu = query_db("SELECT * FROM menu")
    return render_template("admin_menu.html", menu=menu)


@pages_bp.route('/admin/masalar')
@login_required
def admin_masalar():
    masalar = query_db("SELECT * FROM masalar ORDER BY masa_no")
    return render_template("admin_masalar.html", masalar=masalar)


@pages_bp.route('/admin/raporlar')
@login_required
def admin_raporlar():
    return render_template("admin_raporlar.html")


@pages_bp.route('/mutfak')
@login_required
def mutfak_ekrani():
    return render_template("mutfak.html")