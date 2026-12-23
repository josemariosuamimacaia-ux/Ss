# Mukanda — versão de trabalho Ultra

Site estático (HTML, CSS e JavaScript) para preparar CVs, cartas, documentos, capas escolares, recibos/orçamentos, fotografias e cálculos salariais no navegador.

## Publicação
1. Envia a pasta para o repositório GitHub.
2. No Render, usa Static Site e `public` como Publish Directory.
3. Mantém o domínio e os ficheiros de verificação Google existentes.

## Melhorias desta versão
- Programa de parceria com comissão de 20% (30% para Ango Emprego) sobre vendas atribuídas, pagas e confirmadas.
- Simulador de comissão e gerador de links individuais na página `parcerias.html`.
- Atribuição de parceiro por link `?parceiro=nome-do-parceiro`, com retenção até 90 dias no navegador. O pedido só recebe o parceiro se houver visita registada com o mesmo slug e a mesma referência Mukanda.
- Registo de visitas e parceiro nos pedidos, quando a integração Apps Script estiver configurada.
- Folha de comissões calculada apenas após confirmação manual de pagamento.
- Painel privado do responsável com totais por parceiro, comissão de 20% (30% para Ango Emprego), receita bruta Mukanda de 85%, pendentes e resumo diário; acesso limitado à conta Google autorizada.
- Lista de parceiros autorizados no Apps Script; slugs fora da lista não geram atribuição de comissão.
- Página de privacidade e utilização.
- Service worker actualizado para as novas páginas e fallback offline mais seguro.
- Remoção de dados bancários e contacto pessoal do ficheiro público `config.js`.

## Configuração antes de aceitar pagamentos
`public/config.js` mantém `gestaoUrl` vazio até o painel privado ser implementado e autorizado. O pequeno link «CV» só aparece depois de configurar esse endereço.

`public/config.js` mantém `nib`, `iban`, `titular` e `whatsapp` vazios por segurança. Só os preencher depois de confirmar autorização do titular e de escolher um contacto comercial. `verificadorUrl` também está vazio até a integração ser implementada.

**Não anunciar pagamentos activos enquanto os dados de recebimento e o endpoint não estiverem configurados e testados.** O modo actual não confirma transferências automaticamente.

## Preços
Os preços da versão base foram preservados. Revê cada preço antes de publicar.

## Limitações técnicas conhecidas
- O site é estático; o utilizador pode manipular código no navegador. A validação de códigos no cliente não é um sistema de pagamento seguro.
- A folha Apps Script é um registo e não uma integração bancária.
- O serviço PDF depende do jsPDF carregado de CDN; o site tenta carregar duas fontes.
- OCR/importação automática de CV por fotografia ainda não está implementada.


### Origem declarada e comissão de parceiros
No formulário de pagamento existe uma pergunta opcional sobre onde o cliente conheceu o Mukanda. A resposta fica guardada como «Origem declarada» e ajuda a comparar canais. Não é prova suficiente para pagar comissão: os 15% são calculados apenas a partir do código do parceiro presente no link exclusivo e em pedidos com estado CONFIRMADO. Os portais listados no seletor são opções de origem, não parcerias já aprovadas.


A integração requer duas implementações Web separadas do mesmo Apps Script: uma pública (executar como proprietário, acesso para qualquer pessoa) para registos de visitas/pagamentos e outra privada (executar como utilizador que acede, acesso apenas ao responsável) para o painel. O painel privado é servido pelo Apps Script, não por uma palavra escondida no site. O link discreto não substitui a segurança: configurar o email autorizado e publicar a aplicação web com acesso «apenas eu» é obrigatório. As empresas recebem apenas a página pública de parcerias e os seus links individuais, nunca o painel do responsável.


## Revisão de 19-12-2026
Consultar `REVISAO-19-12-2026.md` para as alterações incluídas e as funcionalidades que ainda não estão implementadas.


## Tabela pública de resultados (sem Apps Script)
- O site continua estático e preserva o URL actual.
- O painel `public/dono.html` edita nome do parceiro, clientes conseguidos e faturação.
- A página `public/parcerias.html` consulta apenas esses três campos na API.
- A API está em `backend/` e usa PostgreSQL via `DATABASE_URL`; não usa Apps Script.
- Para activar, sincronizar o serviço Render `mukanda-ranking-api` definido no `render.yaml`, seguindo `backend/README-DEPLOY.md`.
- O código inicial do dono é `159`. No primeiro acesso, entra em `dono.html` e altera-o imediatamente para uma palavra-passe forte com pelo menos 12 caracteres. Mantém o repositório privado enquanto o código inicial estiver no código-fonte.

## Registo e confirmação de pagamentos (22-12-2026)
O fluxo novo usa o serviço de dados/API que já existe: cada pedido criado pelo cliente fica pendente no painel privado do dono; após conferir o recebimento real e o comprovativo no WhatsApp, o dono marca PAGO ou NÃO PAGO. O documento só é liberado quando o estado é PAGO. Ver `REVISAO-PAGAMENTOS-22-12-2026.md`. Não criar um novo serviço Render.


## Libertação manual de documentos (23-12-2026)

- O cliente cria o documento, toca em **Enviar comprovativo pelo WhatsApp** e envia o comprovativo.
- A equipa Mukanda confirma manualmente a entrada do dinheiro no Unitel Money.
- Só depois da confirmação, a equipa comunica ao cliente o código **1959**.
- O cliente introduz o código no campo **Código de libertação** e, em seguida, toca em **Descarregar PDF**.
- A autorização fica associada ao ticket daquele pedido, permite um único download e expira cinco minutos depois de o código ser aceite.
- Se expirar ou for utilizado, o mesmo pedido não pode receber outra autorização; o cliente deve contactar a equipa Mukanda para orientação.
- O código 1959 é um código partilhado de libertação manual, não um código individual. Pode ser usado em pedidos diferentes, mas apenas uma vez por ticket. Deve ser enviado apenas depois de confirmar o pagamento.
- A tabela PostgreSQL `mukanda_customer_authorizations` regista a validade e a utilização. Não é criado outro serviço Render nem outra variável de ambiente.
- A área privada de dono deixa de mostrar pedidos e confirmações de pagamentos; mantém-se apenas para gestão dos parceiros.
