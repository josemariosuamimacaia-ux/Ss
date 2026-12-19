# Mukanda — verificação de pagamento no servidor (19-12-2026)

## O que mudou (só programação)
- **Créditos no servidor.** Já não é preciso entregar códigos à mão. Quando confirmas um pedido, o servidor liberta 2 descarregamentos e conta cada um. O cliente toca em "Ver estado do pagamento" e depois em Descarregar.
- **Botões Confirmar / Rejeitar / Anular no painel** (dois toques para evitar enganos). Confirmar já regista a hora e actualiza as comissões. Continuas a poder mudar o estado na folha `Pedidos`.
- **Comprovativo guardado** numa pasta privada do Drive, com o link na folha e no painel. O servidor confere o tipo real do ficheiro (JPEG, PNG ou PDF).
- **Alertas automáticos** (coluna `Alertas automáticos`): comprovativo com mais de 3 dias, sem telefone, referência curta, nome sem apelido, mesmo telefone com 3 ou mais pedidos em 24 h, e link de parceiro sem visita registada (a comissão não conta). A partir do 7.º pedido do mesmo telefone em 24 h o servidor recusa.
- **Sem variáveis novas no `config.js`.** O segredo de segurança e a pasta do Drive criam-se sozinhos no `setup()`.

## Como activar (por esta ordem)
1. No Apps Script, substitui `Code.gs` e `Gestao.html` pelos novos.
2. Executa `setup()` outra vez e **autoriza o acesso ao Drive** quando pedido (é o Google do responsável).
3. Em Implementar > Gerir implementações, cria uma **nova versão** da aplicação Web (sem isto o site continua a falar com o código antigo).
4. Publica a pasta `public/` no Render como antes (o `sw.js` já sobe a versão da cache para `mk-v9`).
5. Teste: faz um pedido de 200/500 Kz com o teu telefone, confirma no painel, toca em "Ver estado do pagamento" e descarrega.

## Limites que continuam
- O PDF é gerado no telemóvel do cliente. O servidor controla quem tem direito a descarregar, mas quem alterar o código do site no próprio aparelho pode contornar isto. Controlo total exigiria gerar o PDF no servidor.
- A confirmação do dinheiro continua humana: compara referência, valor e hora com o extracto do banco.
- Os dados de recebimento (IBAN, titular, WhatsApp) continuam vazios em `config.js` até o titular autorizar.
- Falta ainda: painel individual para cada parceiro e registo das comissões já pagas.
