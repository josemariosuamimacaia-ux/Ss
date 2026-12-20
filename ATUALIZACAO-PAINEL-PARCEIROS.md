# Mukanda — painel privado dos parceiros e confirmação de pagamentos

## O que foi acrescentado
- Cada parceiro pode receber uma chave privada individual, diferente do slug/link público.
- O painel `public/painel-parceiro.html` apresenta apenas os dados do parceiro autenticado.
- A meta mensal é fixa em 20 pagamentos confirmados.
- O painel calcula clientes confirmados, vendas confirmadas e comissão acumulada no mês corrente (fuso horário de Angola).
- O responsável pode criar parceiros e confirmar pagamentos a partir do painel `public/dono.html`.
- A referência de pagamento é única na base de dados. Uma segunda confirmação da mesma referência é recusada e não duplica clientes nem comissão.
- A comissão é definida ao criar o parceiro (20% por padrão; pode ser 30% ou outro valor entre 1% e 50%, conforme o acordo aprovado).

## Como funciona
1. O responsável entra no painel `dono.html` com a sessão já protegida por token e CSRF.
2. Cria o parceiro com nome, slug igual ao código usado no link público e percentagem acordada.
3. O servidor gera uma chave privada aleatória. Copia-a e entrega-a ao parceiro uma única vez, por canal privado. A base de dados guarda apenas o hash da chave.
4. O parceiro abre `painel-parceiro.html` e introduz a chave privada. A chave fica apenas na sessão do navegador e pode ser terminada pelo botão “Terminar sessão”.
5. Quando receber um pagamento, o responsável confirma primeiro a entrada real do dinheiro fora do Mukanda. Depois introduz referência, slug e valor recebido em `dono.html`.
6. O servidor calcula a comissão, grava a confirmação e passa a contar um cliente no mês corrente.

## Endpoints adicionados
- `POST /api/admin/parceiros` — cria um parceiro e devolve a chave privada uma única vez. Requer sessão do dono e CSRF.
- `GET /api/admin/parceiros` — lista os parceiros privados. Requer sessão do dono e CSRF/token válido.
- `POST /api/admin/confirmar-pagamento` — confirma pagamento e atribui comissão. Requer sessão do dono e CSRF.
- `GET /api/painel` — devolve apenas os indicadores do parceiro autenticado com `Authorization: Bearer <chave-privada>`.

## Publicação no Render existente
- Não criar um novo serviço Render.
- Actualizar o código do Web Service existente com o conteúdo de `backend/` (o `app.py` e `requirements.txt`). Manter `DATABASE_URL` como variável de ambiente do Render.
- Não colocar a ligação PostgreSQL, palavras-passe, chaves privadas ou tokens em ficheiros públicos.
- Publicar os ficheiros da pasta `public/` no alojamento estático já usado pelo site.
- `MUKANDA_API_URL` continua a apontar para o serviço API actual. `FRONTEND_ORIGIN` deve continuar exactamente igual ao domínio oficial do site.

## Notas de segurança e operação
- O endpoint de confirmação é protegido pela autenticação existente do dono (token assinado e CSRF); não se deve colocar uma chave administrativa secreta em JavaScript público.
- CORS permite o domínio oficial definido em `FRONTEND_ORIGIN`, mas CORS não substitui autenticação.
- A confirmação manual não verifica o banco automaticamente: o responsável deve conferir o extracto/recebimento antes de confirmar.
- A chave privada do parceiro é apresentada apenas na criação. Se for perdida, a abordagem segura é criar uma nova credencial através de uma futura função de rotação, em vez de tentar recuperar a chave original.
- A tabela de ranking público existente continua separada da contabilidade de comissões; não alterar manualmente a tabela de ranking para simular pagamentos.
- O painel conta pagamentos confirmados no mês de Angola. Não há ainda fluxo de estorno/reembolso, alteração de comissão retroactiva, nem migração automática de registos antigos do Apps Script.
