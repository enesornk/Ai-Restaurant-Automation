import os
import pyodbc
from dotenv import load_dotenv

# .env dosyasındaki gizli değişkenleri sisteme yükler
load_dotenv() 

class Config:
    SECRET_KEY = os.getenv('SECRET_KEY', 'cok_gizli_anahtar_burasi_degismeli')
    
    DB_SERVER = os.getenv('DB_SERVER')
    DB_NAME = os.getenv('DB_NAME')
    DB_USER = os.getenv('DB_USER')
    DB_PASSWORD = os.getenv('DB_PASSWORD')
    DB_DRIVER = '{ODBC Driver 17 for SQL Server}'  # Driver ismi gizli bilgi olmadığı için kalabilir
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')

    # Bağlantı dizesini statik bir metot içinde üretiyoruz.
    # Yarın projeyi Azure SQL veya AWS RDS'e taşırsak sadece bu metodu değiştirmemiz yetecek.
    @staticmethod
    def get_connection_string():
        return f'DRIVER={Config.DB_DRIVER};SERVER={Config.DB_SERVER};DATABASE={Config.DB_NAME};UID={Config.DB_USER};PWD={Config.DB_PASSWORD};TrustServerCertificate=yes'

def get_db_connection():
    """Veritabanı bağlantısı oluşturur ve döner."""
    try:
        conn = pyodbc.connect(Config.get_connection_string())
        return conn
    except pyodbc.Error as ex:
        print(f"❌ Veritabanı Bağlantı Hatası: {ex}")
        raise ex

# pyodbc kütüphanesi verileri varsayılan olarak 'Tuple' (Demet) halinde döndürür.
# Biz burada cur.description ve zip() fonksiyonlarını kullanarak gelen ham T-SQL verisini
# anında Dictionary (JSON) formatına map'liyoruz. Bu sayede Frontend'e API çıkışı verirken
# O(n) maliyetli ekstra veri dönüşümlerinden kurtulup sistem hızını artırıyoruz.
def query_db(query, args=(), one=False):
    """
    SQL sorgusu çalıştırır ve sonuçları dictionary (sözlük) listesi olarak döner.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(query, args)

        if cur.description is None:
            conn.commit()
            return None

        columns = [column[0] for column in cur.description]
        results = [dict(zip(columns, row)) for row in cur.fetchall()]

        return (results[0] if results else None) if one else results

    except Exception as e:
        print(f"❌ Sorgu Hatası: {e} | Sorgu: {query}")
        if conn:
            conn.rollback()
        raise e
    finally:
        # Memory Leak olmaması için connection'ı kesinlikle kapatıyoruz.
        if conn:
            conn.close()