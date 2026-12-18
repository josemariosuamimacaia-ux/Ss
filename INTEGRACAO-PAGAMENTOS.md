# Mukanda — validação manual e atribuição de parceiros

## O que esta integração faz
- Regista pedidos como `PENDENTE — não confirmado`.
- Guarda nome de quem pagou, telefone opcional, serviço, valor, referência, origem, parceiro, data e hora declaradas e hora de recepção no servidor; guarda também o hash SHA-256 do comprovativo. A imagem/PDF não é enviada nem fica visível no painel.
- Detecta reutilização da mesma referência ou do mesmo ficheiro.
- Regista visitas atribuídas a um identificador de parceiro (slug).
- Só associa uma compra ao parceiro quando existe uma visita registada com o mesmo slug e a mesma referência Mukanda do pedido; depois a compra ainda precisa de ser confirmada manualmente.
- Regista o parceiro no pedido de pagamento.
- Compara a data/hora declaradas com a hora actual de Angola no servidor e rejeita datas futuras. Isto verifica coerência temporal, não autenticidade do comprovativo.
- O painel privado lista todos os pedidos, separa clientes próprios (sem parceiro) dos clientes atribuídos a parceiros e mostra nome, contacto, data/hora declaradas, hora de recepção, referência e estado.
- Gera uma folha de comissões: 15% apenas sobre pedidos de parceiro cujo estado foi alterado manualmente para `CONFIRMADO`; clientes próprios não geram comissão.

## Activação da integração pública
1. Abre `script.google.com` numa conta controlada pelo responsável adulto.
2. Cria um projecto Apps Script e cola `integracao/Code.gs`.
3. Executa `setup()` e autoriza. Guarda o URL da folha criada.
4. Executa `definirParceirosAprovados('slug-da-empresa1,slug-da-empresa2')` com apenas os slugs das empresas que aceitaram a parceria. Exemplo: `jobartis,portal-carreiras`.
5. Cria uma implementação Web para os registos públicos: **Executar como: a tua conta** e **Quem tem acesso: qualquer pessoa**. Esta implementação recebe visitas e pedidos de pagamento; não é o painel privado.
6. Copia o URL `/exec` desta implementação para `verificadorUrl` em `public/config.js`.
7. Publica novamente o site.

Se já existia uma folha configurada, o `setup()` tenta reutilizar o ID guardado e acrescenta a coluna Parceiro e a folha Visitas. Faz primeiro uma cópia de segurança da folha antiga.

## Dados que o cliente preenche
O cliente escreve o nome, pode indicar um telefone de contacto, introduz a referência, valor, data e hora que aparecem no comprovativo e anexa o ficheiro. O navegador calcula o hash do ficheiro, mas não o envia. O nome/data/hora não são extraídos automaticamente da imagem: são dados declarados pelo próprio cliente e devem ser comparados manualmente com o comprovativo recebido por um canal de atendimento.

## Como confirmar vendas e comissões
1. Consulta o extracto da conta fora do Mukanda.
2. Só depois de confirmares que o dinheiro entrou, altera a coluna Estado do pedido para exactamente `CONFIRMADO`.
3. O `setup()` instala um gatilho autorizado `onEdit`; a folha `Comissões` actualiza-se quando o estado muda. Também podes executar `atualizarComissoes_()` manualmente.
4. A comissão é 15% do valor efectivamente confirmado registado na coluna Valor declarado. Confere se esse valor corresponde ao montante recebido antes de confirmar.
5. Cliques, visitas e pedidos pendentes não geram comissão. Para atribuir a comissão, o registo exige a combinação do slug aprovado, uma visita registada com a mesma referência Mukanda e o pedido de pagamento confirmado.

## Limites importantes
- O Apps Script não consulta o banco e não confirma automaticamente a entrada do dinheiro.
- O endpoint é público; pode receber visitas falsas ou pedidos abusivos. Visitas são métricas indicativas, não base de pagamento.
- O hash do ficheiro e a referência ajudam a detectar duplicados, mas não provam autenticidade. A data/hora também pode ser falsificada pelo cliente; a comparação com a hora do servidor apenas rejeita datas futuras. O sistema não consulta a conta bancária.
- O código actual não implementa reembolsos, estornos, atribuição multi-dispositivo nem uma área de parceiro autenticada.
- A atribuição é de primeiro clique, dura até 90 dias no mesmo navegador/aparelho e pode ser apagada pelo utilizador; não é garantida entre dispositivos.
- Não guardes BI, morada, palavras-passe ou dados de autenticação nesta folha.
- Não publiques dados bancários nem contactos pessoais no `config.js` sem autorização expressa do titular.

## Segurança operacional
Limita o acesso de edição à folha. Mantém uma cópia de segurança. Define por escrito com cada parceiro o período de atribuição, calendário de relatórios e pagamentos, tratamento de cancelamentos e a forma de resolver divergências.


## Painel privado do responsável
1. No editor Apps Script, cria um ficheiro HTML chamado `Gestao` e cola o conteúdo de `integracao/Gestao.html`.
2. No editor, executa manualmente `definirEmailDono('TEU_EMAIL_GOOGLE')`, substituindo pelo email Google que será o único autorizado. Faz isto numa conta controlada pelo responsável adulto do negócio.
3. Cria uma **segunda implementação Web** (não alteres a implementação pública dos pagamentos) com **Executar como: utilizador que acede à aplicação** e **Quem tem acesso: apenas eu**. Não escolhas acesso público para o painel.
4. Copia o URL `/exec` desta segunda implementação para `gestaoUrl` em `public/config.js`. Mantém o URL da primeira implementação em `verificadorUrl`. O link discreto `CV` no topo do Mukanda abrirá o painel privado. Se não estiver configurado, o botão não aparece.
5. Usa o link público `parcerias.html` para demonstrar o programa às empresas. Não partilhes o link privado do painel nem a folha de cálculo.

O painel mostra, por parceiro, visitas indicativas, vendas confirmadas, número de pedidos pagos, comissão de 15%, parte bruta do Mukanda de 85% e valores pendentes. Também mostra totais e vendas por dia. A data de confirmação é gravada quando o responsável muda o estado para `CONFIRMADO`. Só slugs incluídos na lista `MUKANDA_PARCEIROS` são aceites pelo registo de visitas e pedidos; atualiza essa lista quando uma parceria for aprovada.

**Segurança:** o botão discreto não é uma medida de segurança. A proteção real depende da implementação do Apps Script limitada à conta Google autorizada e da validação do email guardado nas propriedades do script. Se o email não for identificado pelo Apps Script, o painel recusa o acesso. Não publiques o painel como acessível a qualquer pessoa. São necessárias duas implementações separadas do mesmo projecto: uma pública para registar visitas/pedidos e outra privada para o painel do responsável.
