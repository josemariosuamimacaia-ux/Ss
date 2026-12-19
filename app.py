import os, secrets, hashlib, hmac, base64, json, time
from datetime import datetime, timezone
from functools import wraps
from flask import Flask, jsonify, request
from sqlalchemy import create_engine, MetaData, Table, Column, Integer, String, BigInteger, DateTime, select, delete, insert, update
from sqlalchemy.exc import IntegrityError
from werkzeug.security import generate_password_hash, check_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "https://ss-7uzy.onrender.com")
DATABASE_URL = os.getenv("DATABASE_URL", "")

def normalise_url(url):
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url

engine = create_engine(normalise_url(DATABASE_URL), pool_pre_ping=True) if DATABASE_URL else None
metadata = MetaData()
ranking = Table("mukanda_partner_ranking", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("nome", String(100), nullable=False),
    Column("clientes", Integer, nullable=False, default=0),
    Column("faturacao", BigInteger, nullable=False, default=0),
    Column("posicao", Integer, nullable=False, default=0),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)
admin = Table("mukanda_owner_auth", metadata,
    Column("id", Integer, primary_key=True),
    Column("password_hash", String(255), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

app = Flask(__name__)
_login_attempts = {}
_login_global = []
# Código inicial de acesso do responsável; altera-o no painel após o primeiro acesso.
CODIGO_DONO = "159"
MARCA_CODIGO = "migracao:codigo-dono-159"

def b64u(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

def token_key(password_hash):
    return hashlib.sha256(("mukanda-owner-token-v1:" + DATABASE_URL + password_hash).encode()).digest()

def make_owner_token(password_hash, csrf):
    payload = b64u(json.dumps({"exp": int(time.time()) + 8*60*60, "csrf": csrf}, separators=(",", ":")).encode())
    signature = b64u(hmac.new(token_key(password_hash), payload.encode(), hashlib.sha256).digest())
    return payload + "." + signature

def read_owner_token(token, password_hash):
    try:
        payload_part, signature = token.split(".", 1)
        expected = b64u(hmac.new(token_key(password_hash), payload_part.encode(), hashlib.sha256).digest())
        if not secrets.compare_digest(signature, expected): return None
        raw = payload_part + "=" * (-len(payload_part) % 4)
        data = json.loads(base64.urlsafe_b64decode(raw.encode()))
        if int(data.get("exp", 0)) < int(time.time()): return None
        if not isinstance(data.get("csrf"), str): return None
        return data
    except Exception:
        return None

def db_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if engine is None:
            return jsonify(ok=False, error="O armazenamento ainda não está configurado no serviço de dados."), 503
        try:
            metadata.create_all(engine)
            ensure_owner_record()
        except Exception:
            app.logger.exception("Falha ao preparar a base de dados")
            return jsonify(ok=False, error="Não foi possível ligar ao armazenamento. Confirma DATABASE_URL."), 503
        return fn(*args, **kwargs)
    return wrapped

def owner_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify(ok=False, error="Acesso reservado ao dono."), 401
        with engine.connect() as conn:
            row = conn.execute(select(admin.c.password_hash).where(admin.c.id == 1)).first()
        if not row:
            return jsonify(ok=False, error="Acesso reservado ao dono."), 401
        payload = read_owner_token(auth[7:].strip(), row[0])
        if not payload:
            return jsonify(ok=False, error="Sessão expirada. Entra novamente."), 401
        request.owner_csrf = payload["csrf"]
        if request.method in ("POST", "PUT", "DELETE"):
            sent = request.headers.get("X-CSRF-Token", "")
            if not sent or not secrets.compare_digest(sent, request.owner_csrf):
                return jsonify(ok=False, error="Sessão expirada. Entra novamente."), 403
        return fn(*args, **kwargs)
    return wrapped

def ensure_owner_record():
    # Cria o registo inicial do dono e migra uma única vez contas já existentes para 159.
    # A linha id=2 marca a migração para não repor o código após uma alteração do dono.
    try:
        with engine.begin() as conn:
            row = conn.execute(select(admin.c.id).where(admin.c.id == 1)).first()
            marca = conn.execute(select(admin.c.id).where(admin.c.id == 2)).first()
            agora = datetime.now(timezone.utc)
            if not row:
                conn.execute(insert(admin).values(id=1, password_hash=generate_password_hash(CODIGO_DONO), created_at=agora))
                conn.execute(insert(admin).values(id=2, password_hash=MARCA_CODIGO, created_at=agora))
            elif not marca:
                conn.execute(update(admin).where(admin.c.id == 1).values(password_hash=generate_password_hash(CODIGO_DONO), created_at=agora))
                conn.execute(insert(admin).values(id=2, password_hash=MARCA_CODIGO, created_at=agora))
    except IntegrityError:
        # Outro processo pode ter criado os registos ao mesmo tempo.
        pass

# Prepare schema and generate a one-time owner password on the first successful start.
if engine is not None:
    try:
        metadata.create_all(engine)
        ensure_owner_record()
    except Exception:
        app.logger.exception("Arranque sem ligação à base de dados; será tentado novamente no primeiro pedido.")

@app.after_request
def cors(response):
    origin = request.headers.get("Origin")
    if origin == FRONTEND_ORIGIN:
        response.headers["Access-Control-Allow-Origin"] = FRONTEND_ORIGIN
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-CSRF-Token"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, OPTIONS"
        response.headers["Vary"] = "Origin"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.route("/api/<path:_path>", methods=["OPTIONS"])
def api_options(_path):
    return ("", 204)

@app.get("/api/health")
@db_required
def health():
    return jsonify(ok=True, service="mukanda-ranking", database="connected")

@app.get("/api/ranking")
@db_required
def public_ranking():
    with engine.connect() as conn:
        rows = conn.execute(select(ranking.c.nome, ranking.c.clientes, ranking.c.faturacao).order_by(ranking.c.posicao, ranking.c.id)).mappings().all()
    return jsonify(ok=True, parceiros=[dict(r) for r in rows], atualizado=datetime.now(timezone.utc).isoformat())

@app.post("/api/admin/login")
@db_required
def login():
    ip = request.headers.get("X-Forwarded-For", request.remote_addr or "unknown").split(",")[0].strip()
    now = time.time()
    state = [t for t in _login_attempts.get(ip, []) if now - t < 900]
    _login_global[:] = [t for t in _login_global if now - t < 900]
    # Limite por IP e limite adicional no processo para reduzir tentativas ao código inicial.
    if len(state) >= 8 or len(_login_global) >= 20:
        _login_attempts[ip] = state
        return jsonify(ok=False, error="Muitas tentativas. Aguarda 15 minutos."), 429
    payload = request.get_json(silent=True) or {}
    password = str(payload.get("password", ""))
    with engine.connect() as conn:
        row = conn.execute(select(admin.c.password_hash).where(admin.c.id == 1)).first()
    if not row or not check_password_hash(row[0], password):
        state.append(now)
        _login_attempts[ip] = state
        _login_global.append(now)
        return jsonify(ok=False, error="Código incorrecto."), 401
    _login_attempts.pop(ip, None)
    csrf = secrets.token_urlsafe(32)
    return jsonify(ok=True, csrf=csrf, token=make_owner_token(row[0], csrf))

@app.get("/api/admin/session")
@db_required
@owner_required
def session_check():
    return jsonify(ok=True, csrf=request.owner_csrf)

@app.get("/api/admin/ranking")
@db_required
@owner_required
def admin_ranking():
    with engine.connect() as conn:
        rows = conn.execute(select(ranking.c.nome, ranking.c.clientes, ranking.c.faturacao).order_by(ranking.c.posicao, ranking.c.id)).mappings().all()
    return jsonify(ok=True, parceiros=[dict(r) for r in rows])

@app.put("/api/admin/ranking")
@db_required
@owner_required
def save_ranking():
    payload = request.get_json(silent=True) or {}; rows = payload.get("parceiros")
    if not isinstance(rows, list) or len(rows) > 200:
        return jsonify(ok=False, error="A tabela deve ter até 200 parceiros."), 400
    clean=[]; seen=set()
    for i, row in enumerate(rows):
        if not isinstance(row, dict): return jsonify(ok=False, error="Linha inválida."), 400
        name = " ".join(str(row.get("nome", "")).strip().split())
        if not name or len(name) > 100: return jsonify(ok=False, error="Cada parceiro precisa de um nome (máximo 100 caracteres)."), 400
        key=name.casefold()
        if key in seen: return jsonify(ok=False, error="Não repitas o mesmo nome de parceiro."), 400
        seen.add(key)
        try: clients=int(row.get("clientes", 0)); revenue=int(row.get("faturacao", 0))
        except (TypeError, ValueError): return jsonify(ok=False, error="Clientes e faturação devem ser números inteiros."), 400
        if clients < 0 or clients > 1000000000 or revenue < 0 or revenue > 9000000000000000:
            return jsonify(ok=False, error="Os números não podem ser negativos ou exceder o limite permitido."), 400
        clean.append({"nome":name,"clientes":clients,"faturacao":revenue,"posicao":i,"updated_at":datetime.now(timezone.utc)})
    with engine.begin() as conn:
        conn.execute(delete(ranking))
        if clean: conn.execute(insert(ranking), clean)
    return jsonify(ok=True, total=len(clean))

@app.post("/api/admin/password")
@db_required
@owner_required
def change_password():
    payload=request.get_json(silent=True) or {}; old=str(payload.get("old_password", "")); new=str(payload.get("new_password", ""))
    if len(new) < 12 or len(new) > 200: return jsonify(ok=False,error="A nova palavra-passe deve ter entre 12 e 200 caracteres."),400
    with engine.begin() as conn:
        row=conn.execute(select(admin.c.password_hash).where(admin.c.id==1)).first()
        if not row or not check_password_hash(row[0],old): return jsonify(ok=False,error="A palavra-passe actual está incorrecta."),401
        conn.execute(update(admin).where(admin.c.id==1).values(password_hash=generate_password_hash(new),created_at=datetime.now(timezone.utc)))
    return jsonify(ok=True)

@app.post("/api/admin/logout")
@db_required
@owner_required
def logout():
    return jsonify(ok=True)

@app.get("/")
def root():
    return jsonify(ok=True, service="Mukanda ranking API", health="/api/health")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
