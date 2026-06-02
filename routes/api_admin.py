import pyodbc
from flask import Blueprint, request, jsonify
from flask_login import login_required
import uuid
from database import query_db, get_db_connection

api_admin_bp = Blueprint('api_admin', __name__)


@api_admin_bp.route('/api/menu/ekle', methods=['POST'])
@login_required
def api_menu_ekle():
    d = request.get_json()
    try:
        # Opsiyonel veriler (kalori, alerjen vs.) gelmezse None/Error patlaması
        # yaşanmaması için d.get() ile default değerler (0 veya '') atayarak sistemi koruyoruz.
        query_db("""
            INSERT INTO menu (ad, fiyat, kategori, aciklama, aktif, kalori, protein, yag, karbonhidrat, seker, gramaj, alerjenler) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (d['ad'], d['fiyat'], d['kategori'], d.get('aciklama'), d.get('aktif', 1), 
              d.get('kalori',0), d.get('protein',0), d.get('yag',0), d.get('karbonhidrat',0), 
              d.get('seker',0), d.get('gramaj',0), d.get('alerjenler','')))
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@api_admin_bp.route('/api/menu/guncelle', methods=['POST'])
@login_required
def api_menu_guncelle():
    d = request.get_json()
    try:
        query_db("""
            UPDATE menu 
            SET ad=?, fiyat=?, kategori=?, aciklama=?, aktif=?, kalori=?, protein=?, yag=?, karbonhidrat=?, seker=?, gramaj=?, alerjenler=?
            WHERE id=?
        """, (d['ad'], d['fiyat'], d['kategori'], d.get('aciklama'), d.get('aktif'), 
              d.get('kalori'), d.get('protein'), d.get('yag'), d.get('karbonhidrat'), d.get('seker'), 
              d.get('gramaj'), d.get('alerjenler'), d['id']))
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@api_admin_bp.route('/api/menu/sil', methods=['POST'])
@login_required
def api_menu_sil():
    # Soft delete mantığı.
    query_db("UPDATE menu SET aktif = 0 WHERE id = ?", (request.get_json().get('id'),))
    return jsonify({"success": True})


@api_admin_bp.route('/api/masalar')
def api_get_masalar():
    return jsonify(query_db("SELECT * FROM masalar ORDER BY masa_no"))


@api_admin_bp.route('/api/masa/ekle', methods=['POST'])
@login_required
def api_masa_ekle():
    d = request.get_json()
    # Eğer admin QR token girmezse, UUID ile kriptografik olarak güvenli 8 haneli rastgele bir token üretiyoruz.
    token = d.get('token') or str(uuid.uuid4())[:8].upper()
    try:
        query_db("INSERT INTO masalar (masa_no, token) VALUES (?, ?)", (d['masa_no'], token))
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "message": "Masa numarası veya token çakışması."}), 400


@api_admin_bp.route('/api/masa/sil', methods=['POST'])
@login_required
def api_masa_sil():
    data = request.get_json(silent=True) or {}
    masa_id = data.get('id')

    if masa_id in (None, ''):
        return jsonify({"success": False, "message": "Geçerli bir masa seçilmedi."}), 400

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("DELETE FROM masalar WHERE id = ?", (masa_id,))

        if cur.rowcount == 0:
            conn.rollback()
            return jsonify({"success": False, "message": "Silinecek masa bulunamadı."}), 404

        conn.commit()
        return jsonify({"success": True}), 200
    # Veritabanındaki Foreign Key bütünlüğünü bozmamak için masa geçmişi olanı sildirtmiyoruz.
    except pyodbc.IntegrityError:
        conn.rollback()
        return jsonify({
            "success": False,
            "message": "Bu masaya ait geçmiş siparişler bulunuyor. Veritabanı bütünlüğünü korumak adına bu masa silinemez. Kullanıma kapatmak isterseniz masa numarasını 0, 99 veya 999 gibi bir değere güncelleyebilirsiniz."
        }), 400
    except Exception:
        conn.rollback()
        return jsonify({"success": False, "message": "Masa silinirken beklenmeyen bir hata oluştu."}), 500
    finally:
        conn.close()


@api_admin_bp.route('/api/masa/guncelle', methods=['POST'])
@login_required
def api_masa_guncelle():
    data = request.get_json(silent=True) or {}
    masa_id = data.get('id')
    masa_no_raw = data.get('masa_no')
    token_raw = data.get('token')

    if masa_id in (None, ''):
        return jsonify({"success": False, "message": "Güncellenecek masa bulunamadı."}), 400

    if masa_no_raw is None or str(masa_no_raw).strip() == '':
        return jsonify({"success": False, "message": "Masa numarası boş bırakılamaz"}), 400

    try:
        masa_no = int(str(masa_no_raw).strip())
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "Masa numarası geçersiz."}), 400

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("SELECT id, token FROM masalar WHERE id = ?", (masa_id,))
        mevcut_masa = cur.fetchone()

        if not mevcut_masa:
            return jsonify({"success": False, "message": "Güncellenecek masa bulunamadı."}), 404

        yeni_token = (str(token_raw).strip() if token_raw is not None else '') or str(mevcut_masa[1]).strip()

        # Aynı masa_no veya token başka kayıtta varsa sessizce ezmek yerine burada kesiyoruz.
        cur.execute(
            """
            SELECT id
            FROM masalar
            WHERE (masa_no = ? OR token = ?) AND id <> ?
            """,
            (masa_no, yeni_token, masa_id)
        )
        cakisma = cur.fetchone()

        if cakisma:
            return jsonify({
                "success": False,
                "message": "Bu masa numarası veya token başka bir masada kullanımda!"
            }), 400

        cur.execute(
            """
            UPDATE masalar
            SET masa_no = ?, token = ?
            WHERE id = ?
            """,
            (masa_no, yeni_token, masa_id)
        )
        conn.commit()
        return jsonify({"success": True}), 200
    except Exception:
        conn.rollback()
        return jsonify({"success": False, "message": "Masa güncellenirken beklenmeyen bir hata oluştu."}), 500
    finally:
        conn.close()