# Mukanda — registo e confirmação de pagamentos (22-12-2026)

## O que foi alterado
- Cada cliente que toca em **Enviar comprovativo pelo WhatsApp** cria primeiro um pedido no serviço de dados já existente.
- O pedido recebe um código único `MKO-...`; esse código segue na mensagem pré-preenchida do WhatsApp para relacionar o comprovativo com o registo.
- O pedido fica inicialmente como `PENDENTE` no painel privado do dono.
- O dono confere o comprovativo no WhatsApp e confirma a entrada do dinheiro fora do Mukanda. Só então escolhe **Confirmar pagamento**.
- Se escolher **Não pago**, o pedido fica rejeitado e o documento continua bloqueado.
- O cliente regressa ao mesmo aparelho, toca em **Verificar pagamento** ou tenta descarregar. O Mukanda consulta o estado no servidor e só libera o PDF depois de `PAGO`.
- Cada pagamento confirmado dá direito a dois downloads. O servidor controla os dois créditos; tentativas repetidas não reabrem o acesso.
- Quando a venda veio de um parceiro activo, a confirmação cria também o registo de comissão no sistema de parceiros. Clientes próprios não recebem atribuição de parceiro.

## Ficheiros alterados
- `backend/app.py`: tabela de pedidos, criação pública, consulta de estado, consumo de download e acções privadas do dono.
- `public/index.html`: criação do pedido antes de abrir o WhatsApp, envio do código único e verificação do estado antes do download.
- `public/dono.html`: lista de pedidos com acções Confirmar pagamento / Não pago.

## Publicação
- Actualizar o código do **serviço de dados/API que já existe** com a pasta `backend/` deste ZIP. Não criar outro serviço Render.
- Actualizar o Static Site existente com a pasta `public/` deste ZIP. Não mudar o domínio nem os restantes serviços.
- Manter as variáveis já existentes, em especial `DATABASE_URL`, `FRONTEND_ORIGIN` e `MUKANDA_API_URL`.
- A nova tabela PostgreSQL é criada automaticamente pela inicialização normal da API. Não é preciso criar uma folha Google nem um novo Apps Script para este fluxo.

## Verificação obrigatória após publicar
1. Criar um pedido de teste no site e confirmar que aparece no painel como `PENDENTE`.
2. Confirmar que o download continua bloqueado enquanto estiver pendente.
3. No painel, marcar o pedido de teste como `Não pago` e confirmar que continua bloqueado.
4. Criar outro pedido de teste, marcar como `Confirmar pagamento` e confirmar que o site passa a permitir o download.
5. Confirmar que só são permitidos dois downloads para o mesmo pedido.
6. Confirmar que um pedido associado a parceiro activo aparece nas métricas de comissão depois da confirmação.

## Limites
- O Mukanda não recebe confirmação bancária automática. O dono tem de verificar o recebimento real antes de marcar `PAGO`.
- A imagem do comprovativo continua a ser enviada directamente pelo cliente no WhatsApp; o Mukanda guarda o pedido e o código de ligação, não a imagem.
- Os testes locais de integração com PostgreSQL/Render e WhatsApp reais ainda dependem do ambiente publicado e das credenciais existentes.
