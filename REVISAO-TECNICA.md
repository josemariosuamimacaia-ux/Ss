# Relatório de revisão técnica — Mukanda Ultra

## Alterações realizadas
1. Mantidas as ferramentas e os ficheiros de identidade visual da versão `Mukanda-Documentos-Plus`.
2. Preço padrão do serviço principal actualizado para 500 Kz; os preços específicos de documentos, escola, fotografia e salário foram preservados.
3. Criada a página de parcerias com explicação da comissão de 15%, simulador e gerador de links individuais.
4. Implementada a atribuição do primeiro parceiro por até 90 dias no mesmo navegador e inclusão do parceiro nos pedidos de pagamento.
5. Actualizado o Apps Script para registar visitas, associar pedidos ao parceiro e calcular 15% apenas quando o estado for manualmente alterado para `CONFIRMADO`.
6. Criadas páginas de privacidade e utilização.
7. Actualizado o sitemap e o service worker.
8. Removidos do `config.js` público os dados bancários identificáveis e o número pessoal/comercial que constavam no ZIP de origem. Os campos estão vazios e precisam de ser configurados por pessoa autorizada antes de reactivar pagamentos.

## Testes executados
- Sintaxe JavaScript do script principal: OK.
- Sintaxe de `config.js`: OK.
- Sintaxe do service worker: OK.
- Sintaxe do Apps Script: OK (verificação de sintaxe Node; não substitui teste dentro do Google Apps Script).
- Sintaxe do gerador de códigos: OK.
- Sitemap XML: válido.
- Manifest JSON: válido.
- IDs HTML duplicados: nenhum nas páginas completas.
- Referências de IDs do JavaScript principal: todas encontradas.
- Links internos locais: todos resolvem.
- Dados bancários e número de telefone do ficheiro original: não aparecem na versão nova.

## Limitações que continuam a exigir configuração/testes reais
- O Apps Script ainda não foi implementado na conta Google do responsável nem ligado ao Render.
- O site não confirma transferências automaticamente. Uma pessoa autorizada deve confirmar o recebimento no banco e só então marcar o pedido como `CONFIRMADO`.
- O registo de visitas pode ser manipulado; visitas não são base para pagar comissões.
- A atribuição de parceiros depende do armazenamento local do navegador e pode falhar entre dispositivos ou após limpeza de dados.
- Não existe ainda painel autenticado para cada parceiro, integração bancária, gestão de reembolsos, OCR de CV por fotografia ou pagamentos automáticos.
- As fórmulas legais/tributárias e os modelos de documentos devem ser revistos com fontes oficiais actualizadas antes de serem usados como aconselhamento ou documentos oficiais.

## Antes de publicar
1. Configurar e testar o endpoint Apps Script.
2. Configurar os dados de recebimento e contacto comercial autorizados.
3. Fazer uma compra de teste e confirmar que aparece como pendente.
4. Confirmar manualmente a transacção e verificar a comissão de 15% na folha `Comissões`.
5. Testar criação e descarga de PDF em Android e desktop.
6. Confirmar o domínio real e actualizar canonical/sitemap caso seja diferente do domínio actualmente presente no ZIP.


## Complemento final — origem declarada do cliente
- Foi acrescentado ao formulário de pagamento um campo opcional «Onde conheceste o Mukanda?» com os portais e canais conhecidos, incluindo Jobartis, AngoEmprego, Angola Emprego, KambaWork, Vagas.AO, APEJ, Empregos Yoyota, Portal Carreiras e Bué de Empregos.
- A resposta é registada na coluna «Origem declarada» da folha Pedidos.
- Esta resposta manual serve para análise e não gera comissão automaticamente. A comissão de 15% continua dependente do identificador recebido pelo link exclusivo do parceiro e de o pedido ser marcado como CONFIRMADO após verificação real do recebimento.
- Os nomes incluídos na lista são opções de origem, não significam que exista parceria aceite com essas entidades.


## Painel privado de comissões (nova revisão)
- Adicionado painel HTML do responsável servido pelo Apps Script.
- O painel agrega visitas, pedidos pendentes, pagamentos confirmados, comissão de 15%, receita bruta Mukanda de 85% e resumo diário.
- A data de confirmação é registada ao alterar o estado para CONFIRMADO.
- O link discreto «CV» só aparece quando `gestaoUrl` está configurado.
- Acesso condicionado ao email autorizado guardado nas Script Properties; a implementação deve ser publicada como «apenas eu».
- As empresas devem ver a página pública de parcerias, nunca o painel privado.
- O painel e a integração ainda precisam de ativação e teste no Google Apps Script e no Render; a verificação local não confirma o comportamento real da conta Google.
- Adicionada lista de slugs autorizados (`definirParceirosAprovados`) para impedir que nomes de parceiros não aprovados sejam contabilizados.
- Atribuição de comissão reforçada: slug aprovado + visita registada com a mesma referência Mukanda + pedido confirmado. Visitas repetidas com o mesmo parceiro/referência são deduplicadas.


## Actualização do painel de validação (18/12/2026)
- O formulário pede nome de quem pagou, telefone opcional, referência, valor, data e hora declaradas no comprovativo.
- O servidor regista a hora de recepção e compara a data/hora declaradas com a hora actual de `Africa/Luanda`, rejeitando valores futuros.
- O painel privado apresenta a lista de pedidos com nome, contacto, data/hora declaradas, recepção, origem, parceiro/cliente próprio, referência e estado.
- A comissão de 15% é atribuída apenas a pedidos confirmados que tenham parceiro validamente associado.
- Limitação: o ficheiro do comprovativo não é enviado ao servidor; apenas o hash SHA-256 é guardado. O nome e a data/hora são preenchidos pelo cliente, não extraídos automaticamente da imagem. A confirmação bancária continua manual.
- Activação continua necessária: configurar e implementar o Apps Script público e privado e preencher `verificadorUrl` e `gestaoUrl` em `public/config.js`. O ZIP não significa que o site publicado já esteja actualizado.
