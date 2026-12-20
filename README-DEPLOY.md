# Serviço de dados do Mukanda

O site público permanece no Static Site atual. Este backend é publicado como Web Service separado, a partir do mesmo repositório, apenas para a API de sincronização do ranking de parceiros.

Configuração: Root Directory `backend`; Build `pip install -r requirements.txt`; Start `gunicorn app:app`; variável obrigatória `DATABASE_URL` no serviço da API.

Ver o guia completo `INSTALAR-SINCRONIZACAO.md`.
