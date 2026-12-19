# Serviço de dados do Mukanda (sem Apps Script)

Este backend serve apenas o ranking público e o painel privado do dono. O site principal continua no Static Site actual.

## Criar o serviço no Render
1. No Render, cria/sincroniza o serviço `mukanda-ranking-api` a partir do mesmo repositório GitHub. O `render.yaml` já inclui a definição do serviço.
2. O serviço usa Root Directory `backend`, Runtime Python, Build Command `pip install -r requirements.txt` e Start Command `gunicorn app:app`.
3. Adiciona apenas a variável `DATABASE_URL`, copiando a connection string PostgreSQL do Neon que decidiste usar. O backend cria apenas as tabelas `mukanda_partner_ranking` e `mukanda_owner_auth`; não altera as tabelas existentes do MyTech.
4. O domínio esperado é `https://mukanda-ranking-api.onrender.com`, já colocado em `public/config.js`. Se o Render atribuir outro domínio, altera `MUKANDA_API_URL` em `public/config.js` para esse endereço.
5. Não partilhes a connection string. A API pública só devolve nome, clientes e faturação; a edição exige a palavra-passe do dono.

## Primeiro acesso do dono
Na primeira inicialização, o servidor gera uma palavra-passe aleatória e imprime-a uma única vez nos Logs do serviço. Copia-a e guarda-a em local privado. Abre `https://ss-7uzy.onrender.com/dono.html`, entra com essa palavra-passe e altera-a logo no painel para uma palavra-passe tua com pelo menos 12 caracteres. Não partilhes os Logs nem a palavra-passe.

## Teste
- `GET /api/health` deve devolver `ok: true`.
- Abre `/dono.html`, entra, adiciona uma linha e carrega em `Atualizar tabela`.
- Abre `/parcerias.html` noutro navegador/aparelho: a linha deve aparecer.

O Static Site existente não precisa de mudar de tipo nem de perder o URL. O serviço novo é apenas a API de dados.
