import os, secrets, hashlib, hmac, base64, json, time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from functools import wraps
from flask import Flask, jsonify, request
from sqlalchemy import create_engine, MetaData, Table, Column, Integer, String, BigInteger, DateTime, Boolean, UniqueConstraint, select, delete, insert, update, func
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
partners = Table("mukanda_private_partners", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("nome", String(100), nullable=False),
    Column("slug", String(80), nullable=False, unique=True),
    Column("key_hash", String(64), nullable=False, unique=True),
    Column("commission_percent", Integer, nullable=False, default=20),
    Column("active", Boolean, nullable=False, default=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)
payments = Table("mukanda_partner_payments", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("reference", String(80), nullable=False, unique=True),
    Column("partner_id", Integer, nullable=False),
    Column("customer_name", String(120), nullable=False, default=""),
    Column("amount_kz", BigInteger, nullable=False),
    Column("commission_kz", BigInteger, nullable=False),
    Column("confirmed_at", DateTime(timezone=True), nullable=False),
)
customer_requests = Table("mukanda_customer_payment_requests", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("ticket", String(32), nullable=False, unique=True),
    Column("customer_name", String(120), nullable=False),
    Column("phone", String(40), nullable=False, default=""),
    Column("service", String(80), nullable=False, default="Documento"),
    Column("amount_kz", BigInteger, nullable=False),
    Column("partner_slug", String(80), nullable=False, default=""),
    Column("origin", String(80), nullable=False, default=""),
    Column("mukanda_reference", String(40), nullable=False, default=""),
    Column("transaction_reference", String(100), nullable=False, default=""),
    Column("status", String(20), nullable=False, default="PENDENTE"),
    Column("downloads_remaining", Integer, nullable=False, default=0),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("reviewed_at", DateTime(timezone=True)),
)
customer_authorizations = Table("mukanda_customer_authorizations", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("ticket", String(32), nullable=False, unique=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("used_at", DateTime(timezone=True)),
)

app = Flask(__name__)
_login_attempts = {}
_login_global = []
# Código inicial de acesso do responsável; altera-o no painel após o primeiro acesso.
CODIGO_DONO = "159"
CODIGO_LIBERTACAO = "1959"  # Código manual de libertação comunicado pelo Mukanda após confirmar o pagamento.
MARCA_CODIGO = "migracao:codigo-dono-159-v2-20261223"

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
            marca = conn.execute(select(admin.c.password_hash).where(admin.c.id == 2)).first()
            agora = datetime.now(timezone.utc)
            if not row:
                conn.execute(insert(admin).values(id=1, password_hash=generate_password_hash(CODIGO_DONO), created_at=agora))
                conn.execute(insert(admin).values(id=2, password_hash=MARCA_CODIGO, created_at=agora))
            elif not marca:
                conn.execute(update(admin).where(admin.c.id == 1).values(password_hash=generate_password_hash(CODIGO_DONO), created_at=agora))
                conn.execute(insert(admin).values(id=2, password_hash=MARCA_CODIGO, created_at=agora))
            elif marca[0] != MARCA_CODIGO:
                conn.execute(update(admin).where(admin.c.id == 1).values(password_hash=generate_password_hash(CODIGO_DONO), created_at=agora))
                conn.execute(update(admin).where(admin.c.id == 2).values(password_hash=MARCA_CODIGO, created_at=agora))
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

@app.post("/api/pagamentos")
@db_required
def create_customer_payment_request():
    payload = request.get_json(silent=True) or {}
    name = " ".join(str(payload.get("nome", "")).strip().split())[:120]
    phone = " ".join(str(payload.get("telefone", "")).strip().split())[:40]
    service = " ".join(str(payload.get("servico", "Documento")).strip().split())[:80] or "Documento"
    partner_slug = "-".join(str(payload.get("parceiro", "")).strip().lower().split())[:80]
    origin = " ".join(str(payload.get("origem", "")).strip().split())[:80]
    mukanda_ref = str(payload.get("referencia_mukanda", "")).strip()[:40]
    tx_ref = " ".join(str(payload.get("referencia_transacao", "")).strip().split())[:100]
    try: amount = int(payload.get("valor_kz", 0))
    except (TypeError, ValueError): return jsonify(ok=False, error="Valor inválido."), 400
    if not name or amount < 1 or amount > 9000000000000000:
        return jsonify(ok=False, error="Indica o nome e um valor válido."), 400
    ticket = "MKO-" + secrets.token_hex(12).upper()
    with engine.begin() as conn:
        if partner_slug:
            partner = conn.execute(select(partners.c.id).where(partners.c.slug == partner_slug, partners.c.active == True)).first()
            if not partner: partner_slug = ""
        conn.execute(insert(customer_requests).values(ticket=ticket, customer_name=name, phone=phone, service=service,
            amount_kz=amount, partner_slug=partner_slug, origin=origin, mukanda_reference=mukanda_ref,
            transaction_reference=tx_ref, status="PENDENTE", created_at=datetime.now(timezone.utc)))
    return jsonify(ok=True, ticket=ticket, status="PENDENTE")

@app.get("/api/pagamentos/<ticket>")
@db_required
def customer_payment_status(ticket):
    ticket = str(ticket or "").strip().upper()
    with engine.connect() as conn:
        row = conn.execute(select(customer_requests.c.ticket, customer_requests.c.status, customer_requests.c.amount_kz, customer_requests.c.downloads_remaining)
            .where(customer_requests.c.ticket == ticket)).mappings().first()
    if not row: return jsonify(ok=False, error="Pedido não encontrado."), 404
    return jsonify(ok=True, ticket=row["ticket"], status=row["status"], valor_kz=int(row["amount_kz"]), downloads_remaining=int(row["downloads_remaining"]))

@app.post("/api/pagamentos/<ticket>/autorizar")
@db_required
def authorize_customer_document(ticket):
    ticket = str(ticket or "").strip().upper()
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("codigo", "")).strip()
    if not secrets.compare_digest(code, CODIGO_LIBERTACAO):
        return jsonify(ok=False, error="Código inválido. Confirma o código recebido da equipa Mukanda."), 403
    now = datetime.now(timezone.utc)
    expires = datetime.fromtimestamp(now.timestamp() + 5 * 60, timezone.utc)
    with engine.begin() as conn:
        request_row = conn.execute(select(customer_requests.c.status).where(customer_requests.c.ticket == ticket)).first()
        if not request_row:
            return jsonify(ok=False, error="Pedido não encontrado. Envia primeiro o comprovativo pelo botão do Mukanda."), 404
        if str(request_row[0]).upper() != "PAGO":
            return jsonify(ok=False, error="O pagamento deste pedido ainda não foi confirmado pela equipa Mukanda."), 403
        prior = conn.execute(select(customer_authorizations.c.expires_at, customer_authorizations.c.used_at).where(customer_authorizations.c.ticket == ticket)).first()
        if prior:
            if prior.used_at is not None:
                return jsonify(ok=False, error="Este código já foi utilizado neste documento. Contacta o Mukanda se precisares de ajuda."), 409
            return jsonify(ok=False, error="Já existe uma autorização para este documento. Usa-a antes de expirar."), 409
        conn.execute(insert(customer_authorizations).values(ticket=ticket, created_at=now, expires_at=expires, used_at=None))
    return jsonify(ok=True, ticket=ticket, expires_at=expires.isoformat(), validade_segundos=300, downloads=1)

@app.post("/api/pagamentos/<ticket>/usar")
@db_required
def use_customer_payment_download(ticket):
    ticket = str(ticket or "").strip().upper()
    now = datetime.now(timezone.utc)
    with engine.begin() as conn:
        row = conn.execute(select(customer_authorizations.c.id, customer_authorizations.c.expires_at, customer_authorizations.c.used_at)
            .where(customer_authorizations.c.ticket == ticket).with_for_update()).first()
        if not row:
            return jsonify(ok=False, error="Ainda não existe autorização para este documento. Introduz o código recebido pelo WhatsApp."), 403
        expiry = row.expires_at
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        if row.used_at is not None:
            return jsonify(ok=False, error="Este código já foi utilizado. Contacta o Mukanda para nova orientação."), 409
        if expiry <= now:
            return jsonify(ok=False, error="A autorização expirou. Contacta o Mukanda antes de fazer um novo pagamento."), 410
        conn.execute(update(customer_authorizations).where(customer_authorizations.c.id == row.id, customer_authorizations.c.used_at.is_(None)).values(used_at=now))
    return jsonify(ok=True, downloads_remaining=0, mensagem="Autorização utilizada.")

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

@app.get("/api/admin/pedidos")
@db_required
@owner_required
def admin_customer_requests():
    with engine.connect() as conn:
        rows = conn.execute(select(customer_requests).order_by(customer_requests.c.created_at.desc()).limit(500)).mappings().all()
    items = []
    for row in rows:
        item = dict(row)
        for key in ("created_at", "reviewed_at"):
            if item.get(key): item[key] = item[key].astimezone(ZoneInfo("Africa/Luanda")).strftime("%d/%m/%Y %H:%M")
        items.append(item)
    return jsonify(ok=True, pedidos=items)

@app.put("/api/admin/pedidos/<ticket>")
@db_required
@owner_required
def update_customer_request(ticket):
    payload = request.get_json(silent=True) or {}
    status = str(payload.get("status", "")).strip().upper()
    if status not in ("PAGO", "NAO_PAGO"):
        return jsonify(ok=False, error="Escolhe PAGO ou NÃO PAGO."), 400
    now = datetime.now(timezone.utc)
    with engine.begin() as conn:
        row = conn.execute(select(customer_requests).where(customer_requests.c.ticket == ticket.upper()).with_for_update()).mappings().first()
        if not row: return jsonify(ok=False, error="Pedido não encontrado."), 404
        if row["status"] != "PENDENTE":
            return jsonify(ok=False, error="Este pedido já foi analisado e não pode ser alterado novamente."), 409
        conn.execute(update(customer_requests).where(customer_requests.c.id == row["id"]).values(status=status, reviewed_at=now, downloads_remaining=(2 if status == "PAGO" else 0)))
        commission = 0
        if status == "PAGO" and row["partner_slug"]:
            partner = conn.execute(select(partners).where(partners.c.slug == row["partner_slug"], partners.c.active == True)).mappings().first()
            if partner:
                commission = (int(row["amount_kz"]) * int(partner["commission_percent"])) // 100
                conn.execute(insert(payments).values(reference=row["ticket"], partner_id=partner["id"],
                    customer_name=row["customer_name"], amount_kz=int(row["amount_kz"]),
                    commission_kz=commission, confirmed_at=now))
    return jsonify(ok=True, status=status, comissao_kz=commission)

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

def _month_window():
    now = datetime.now(ZoneInfo("Africa/Luanda"))
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start.astimezone(timezone.utc), end.astimezone(timezone.utc), now

def _key_digest(key):
    return hashlib.sha256(("mukanda-partner-v1:" + key).encode()).hexdigest()

@app.post("/api/admin/parceiros")
@db_required
@owner_required
def create_private_partner():
    payload = request.get_json(silent=True) or {}
    name = " ".join(str(payload.get("nome", "")).strip().split())
    slug = "-".join(str(payload.get("slug", "")).strip().lower().split())
    try: percent = int(payload.get("commission_percent", 20))
    except (TypeError, ValueError): return jsonify(ok=False, error="A comissão deve ser um número inteiro."), 400
    if not name or len(name) > 100 or not slug or len(slug) > 80 or not all(c.isalnum() or c == "-" for c in slug):
        return jsonify(ok=False, error="Indica um nome e um identificador válido (letras, números e hífen)."), 400
    if percent < 1 or percent > 50:
        return jsonify(ok=False, error="A comissão deve estar entre 1% e 50%."), 400
    key = "MKP-" + secrets.token_urlsafe(32)
    duplicate = False
    with engine.begin() as conn:
        try:
            with conn.begin_nested():
                conn.execute(insert(partners).values(nome=name, slug=slug, key_hash=_key_digest(key), commission_percent=percent, active=True, created_at=datetime.now(timezone.utc)))
        except IntegrityError:
            duplicate = True
    if duplicate:
        return jsonify(ok=False, error="Já existe um parceiro com esse identificador."), 409
    return jsonify(ok=True, parceiro={"nome":name,"slug":slug,"commission_percent":percent}, private_key=key)

@app.get("/api/admin/parceiros")
@db_required
@owner_required
def list_private_partners():
    with engine.connect() as conn:
        rows = conn.execute(select(partners.c.id, partners.c.nome, partners.c.slug, partners.c.commission_percent, partners.c.active).order_by(partners.c.nome)).mappings().all()
    return jsonify(ok=True, parceiros=[dict(r) for r in rows])

@app.post("/api/admin/confirmar-pagamento")
@db_required
@owner_required
def confirm_partner_payment():
    payload = request.get_json(silent=True) or {}
    reference = " ".join(str(payload.get("referencia", "")).strip().split())
    slug = str(payload.get("parceiro", "")).strip().lower()
    customer = " ".join(str(payload.get("cliente", "")).strip().split())[:120]
    try: amount = int(payload.get("valor_kz", 0))
    except (TypeError, ValueError): return jsonify(ok=False, error="O valor deve ser um número inteiro em Kz."), 400
    if not reference or len(reference) > 80 or not slug or amount <= 0 or amount > 9000000000000000:
        return jsonify(ok=False, error="Confere a referência, o parceiro e o valor recebido."), 400
    duplicate = False
    with engine.begin() as conn:
        partner = conn.execute(select(partners).where(partners.c.slug == slug, partners.c.active == True)).mappings().first()
        if not partner: return jsonify(ok=False, error="Parceiro não encontrado ou inactivo."), 404
        commission = (amount * int(partner["commission_percent"])) // 100
        try:
            with conn.begin_nested():
                conn.execute(insert(payments).values(reference=reference, partner_id=partner["id"], customer_name=customer, amount_kz=amount, commission_kz=commission, confirmed_at=datetime.now(timezone.utc)))
        except IntegrityError:
            duplicate = True
    if duplicate:
        return jsonify(ok=False, error="Esta referência já foi confirmada. Não foi contado novamente."), 409
    return jsonify(ok=True, mensagem="Pagamento confirmado e comissão atribuída.", comissao_kz=commission)

@app.get("/api/painel")
@db_required
def partner_dashboard():
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return jsonify(ok=False, error="Introduz a chave privada do parceiro."), 401
    digest = _key_digest(auth[7:].strip())
    with engine.connect() as conn:
        partner = conn.execute(select(partners).where(partners.c.key_hash == digest, partners.c.active == True)).mappings().first()
        if not partner: return jsonify(ok=False, error="Chave inválida ou parceiro inactivo."), 401
        start, end, now = _month_window()
        stats = conn.execute(select(func.count(payments.c.id).label("clientes"), func.coalesce(func.sum(payments.c.commission_kz), 0).label("comissao"), func.coalesce(func.sum(payments.c.amount_kz), 0).label("vendas")).where(payments.c.partner_id == partner["id"], payments.c.confirmed_at >= start, payments.c.confirmed_at < end)).mappings().one()
    return jsonify(ok=True, parceiro={"nome":partner["nome"],"slug":partner["slug"],"comissao_percent":partner["commission_percent"]}, mes=now.strftime("%m/%Y"), clientes_confirmados=int(stats["clientes"]), meta_clientes=20, progresso_meta=min(100, int(stats["clientes"])*5), comissao_kz=int(stats["comissao"]), vendas_confirmadas_kz=int(stats["vendas"]))

@app.get("/")
def root():
    return jsonify(ok=True, service="Mukanda ranking API", health="/api/health")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
