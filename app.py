from flask import Flask
from flask_login import LoginManager
import google.generativeai as genai
from database import Config, query_db
from services.startup_tasks import initialize_check, create_dummy_data, train_association_rules
from models import User

# Uygulamanın ana instance'ı. Ayarları hardcoded yazmak yerine
# Object-Oriented yaklaşımıyla Config sınıfından çekiyoruz.
app = Flask(__name__)
app.config.from_object(Config)
genai.configure(api_key=Config.GEMINI_API_KEY)

# Oturum (Session) yönetimi için kendi tekerleğimizi yeniden icat etmek yerine
# Flask-Login kütüphanesinin güvenli session token yapısını entegre ettik.
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'auth.login'

@login_manager.user_loader
def load_user(user_id):
    u = query_db("SELECT * FROM users WHERE id = ?", (user_id,), one=True)
    if u:
        return User(u['id'], u['username'], u['password_hash'])
    return None

from routes.auth import auth_bp
from routes.pages import pages_bp
from routes.api_orders import api_orders_bp
from routes.api_admin import api_admin_bp
from routes.api_reports import api_reports_bp
from routes.api_ai import api_ai_bp

app.register_blueprint(auth_bp)
app.register_blueprint(pages_bp)
app.register_blueprint(api_orders_bp)
app.register_blueprint(api_admin_bp)
app.register_blueprint(api_reports_bp)
app.register_blueprint(api_ai_bp)

if __name__ == '__main__':
    # Sunucu ayağa kalkarken sırasıyla:
    # 1. DB bağlantısı ve Admin kontrolü yapılır.
    # 2. Apriori testi için dummy data yoksa basılır.
    # 3. En önemlisi: Müşteriyi bekletmemek için Yapay Zeka modeli önceden RAM'de eğitilir (Pre-computation).
    initialize_check()
    create_dummy_data()
    train_association_rules()
    app.run(debug=True, host='0.0.0.0', port=5000)