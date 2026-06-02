from flask import render_template, request, redirect, url_for, flash, Blueprint
from flask_login import login_user, logout_user, login_required, current_user
from werkzeug.security import check_password_hash
from urllib.parse import urlparse
from database import query_db
from models import User

# Yetkilendirme işlemlerini ana app.py'den ayırarak
# mikroservis mantığına uygun bir Blueprint ('auth') oluşturduk.
auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    # Kullanıcı zaten giriş yapmışsa, DB'yi yormadan veya 
    # login sayfasını boşuna render etmeden direkt admin paneline yönlendiriyoruz.
    if current_user.is_authenticated:
        return redirect(url_for('pages.admin_panel'))

    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')

        # query_db içindeki parametrik yapı sayesinde
        # ' OR 1=1 -- gibi klasik SQL Injection saldırılarından koruyoruz.
        user_data = query_db("SELECT * FROM users WHERE username = ?", (username,), one=True)

        # Veritabanından gelen hashlenmiş şifreyi, 
        # kullanıcının girdiği düz metin şifreyle güvenli bir şekilde karşılaştırıyoruz.
        if user_data and check_password_hash(user_data['password_hash'], password):
            user = User(user_data['id'], user_data['username'], user_data['password_hash'])
            # Flask-Login, sunucu tarafında güvenli ve şifreli (HttpOnly) session cookie'leri oluşturur.
            login_user(user)

            next_page = request.form.get('next') or request.args.get('next')

            if not next_page or urlparse(next_page).netloc != '':
                next_page = url_for('pages.admin_panel')
    
            return redirect(next_page)
        else:
            flash('Hatalı kullanıcı adı veya şifre.', 'error')

    return render_template('login.html')


@auth_bp.route('/logout')
@login_required
def logout():
    logout_user()
    return redirect(url_for('auth.login'))
