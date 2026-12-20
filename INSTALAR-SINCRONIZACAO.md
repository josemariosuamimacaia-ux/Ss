# Mukanda — ativar sincronização PostgreSQL

## O que este pacote preserva

- O site público continua a ser o Static Site atual.
- Mantém o mesmo endereço público e os ficheiros de `public/`.
- Não altera os botões, a criação de CV/documentos, fotografias, fluxo de pagamento por WhatsApp nem downloads.
- Acrescenta/organiza apenas o serviço de API que sincroniza a tabela de parceiros do painel do dono com a página pública de parcerias.

**Importante:** este pacote sincroniza o ranking de parceiros e o respetivo painel. Ainda não implementa mensagens gerais nem manutenção programada; essas funcionalidades exigem desenvolvimento adicional depois de a ligação à base de dados estar confirmada.

## 1. Colocar os ficheiros no GitHub

1. Faz uma cópia de segurança do repositório atual.
2. Extrai este ZIP.
3. Abre a pasta `mukanda` que está dentro do ZIP.
4. Coloca o conteúdo dessa pasta na raiz do repositório GitHub que já publica o Mukanda (a pasta `public`, `backend`, `render.yaml`, etc.). Evita criar uma pasta duplicada `mukanda/mukanda`.
5. Não apagues nem alteres a configuração atual do Static Site no Render. O diretório publicado continua a ser `public`.

## 2. Criar o serviço técnico da API no mesmo repositório

O site continua Static Site. A API é apenas o serviço técnico que executa Python e comunica com PostgreSQL; não é outro produto nem outro site para os clientes visitarem.

No Render, cria um **Web Service** ligado ao mesmo repositório GitHub e configura:

- **Name:** `mukanda-ranking-api`
- **Runtime:** Python 3
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `gunicorn app:app`

Se o Render oferecer a opção de criar a partir do Blueprint `render.yaml`, este ficheiro define apenas a API; não inclui nem substitui o Static Site atual.

## 3. Adicionar a variável ao serviço certo

Dentro do serviço `mukanda-ranking-api`, abre Environment e adiciona:

- **Key:** `DATABASE_URL`
- **Value:** a connection string PostgreSQL que já tens, começada por `postgresql://` (ou a forma PostgreSQL que o teu fornecedor forneceu).

A variável que eventualmente esteja no Static Site não é automaticamente partilhada com o Web Service. É necessário colocá-la também no serviço `mukanda-ranking-api`. Não publiques nem envies o valor a ninguém.

A variável `FRONTEND_ORIGIN` já fica definida no `render.yaml` para o endereço público conhecido do Mukanda: `https://ss-7uzy.onrender.com`. Se o teu endereço público for diferente, altera esse valor para o endereço exato do Static Site.

## 4. Confirmar a ligação

Depois do deploy, abre no navegador:

`https://mukanda-ranking-api.onrender.com/api/health`

O resultado esperado é um JSON com `"ok": true` e `"database": "connected"`. Se aparecer erro 503, verifica se `DATABASE_URL` foi adicionada ao serviço da API e se a ligação PostgreSQL continua válida. Se aparecer erro 404 ou o domínio não abrir, confirma o nome/domínio atribuído ao serviço no Render.

Depois testa:

1. Abre `https://ss-7uzy.onrender.com/dono.html`.
2. Entra no painel e altera a tabela de parceiros.
3. Guarda a tabela.
4. Abre `https://ss-7uzy.onrender.com/parcerias.html` noutro telemóvel ou navegador.
5. Confirma que os dados aparecem também no outro dispositivo.

O código inicial do painel continua a ser o que está definido no backend deste pacote. Depois do primeiro acesso, altera-o imediatamente para uma palavra-passe forte com pelo menos 12 caracteres. Mantém o repositório privado.

## O que NÃO fazer

- Não converter o Static Site atual em Web Service.
- Não apagar o serviço atual do Mukanda.
- Não substituir o PostgreSQL nem criar outra base de dados só por causa deste pacote.
- Não colocar a connection string em `config.js`, HTML, JavaScript público ou mensagens.
- Não alterar manualmente os botões e funcionalidades existentes.

## Limite desta atualização

O backend atual guarda e sincroniza o ranking de parceiros e o acesso do dono. Não sincroniza automaticamente todos os dados operacionais do Mukanda, nem inclui ainda os controlos de avisos globais/manutenção. Primeiro confirma a ligação da API e o ranking entre dois aparelhos; só depois deve ser feita a expansão para esses controlos.
