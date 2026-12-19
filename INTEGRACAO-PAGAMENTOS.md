# Mukanda — registo de pedidos, confirmação e relatórios de parceiros

Esta versão acrescenta um painel privado do responsável, confirmação manual por botão e um relatório individual por parceiro. O sistema só calcula comissões depois de o responsável marcar um pedido como `CONFIRMADO`.

## O que fica funcional depois da configuração

- Regista pedidos de pagamento com ticket, nome, contacto opcional, serviço, valor declarado, referência, data/hora declaradas, origem e parceiro atribuído.
- Regista visitas dos links de parceiros.
- Mostra no painel privado todos os pedidos e o desempenho de cada parceiro.
- Permite confirmar um pagamento por botão no painel. A confirmação actualiza a folha de comissões.
- Permite gerar um link privado individual para cada parceiro aprovado. O parceiro vê apenas o total das suas vendas confirmadas, comissão, pedidos pendentes e os nomes/serviços/valores dos seus clientes pagos.
- Permite revogar o link de um parceiro e gerar outro.

## Antes de começar

1. Faz uma cópia de segurança da folha Google antiga, se já existir.
2. Usa uma conta Google controlada pelo responsável adulto do negócio.
3. Não publiques o painel de gestão como público.
4. Não anuncies pagamentos automáticos: o banco não está ligado ao Mukanda. A confirmação é manual.

## Passo 1 — actualizar o projecto Apps Script

1. Abre `https://script.google.com/` e entra na conta Google responsável.
2. Abre o projecto Apps Script que já usavas para o Mukanda (ou cria um projecto novo se ainda não tinhas nenhum).
3. Substitui todo o conteúdo do ficheiro `Code.gs` pelo ficheiro `integracao/Code.gs` deste ZIP.
4. Cria um ficheiro HTML chamado exactamente `Gestao` e cola `integracao/Gestao.html`.
5. Cria outro ficheiro HTML chamado exactamente `Parceiro` e cola `integracao/Parceiro.html`.
6. Guarda o projecto.
7. Executa `setup()` e aceita as permissões. A função cria/actualiza as folhas `Pedidos`, `Visitas` e `Comissões`.
8. Executa `definirEmailDono('O_TEU_EMAIL_GOOGLE')`, substituindo pelo email Google que será o único autorizado a abrir o painel privado.
9. Executa `definirParceirosAprovados('slug-do-parceiro1,slug-do-parceiro2')`, usando exactamente os identificadores que serão usados nos links. Só aprova parceiros que aceitaram a parceria.

## Passo 2 — publicar a ligação pública de registos

1. No Apps Script, abre **Implementar → Nova implementação → Aplicação Web**.
2. Escolhe **Executar como: Eu**.
3. Escolhe **Quem tem acesso: Qualquer pessoa**. Esta implementação recebe visitas e pedidos; não é o painel de gestão.
4. Implementa e copia o URL terminado em `/exec`.
5. No editor Apps Script, executa `definirUrlPublica('COLA_AQUI_O_URL_EXEC')` com o URL copiado.
6. Em `public/config.js`, coloca esse mesmo URL em `verificadorUrl`.

Exemplo (substitui pelo teu URL real):

```js
verificadorUrl: 'https://script.google.com/macros/s/ID_REAL/exec',
```

## Passo 3 — publicar o painel privado do responsável

1. No mesmo projecto Apps Script, abre **Implementar → Nova implementação → Aplicação Web**.
2. Escolhe **Executar como: Utilizador que acede à aplicação**.
3. Escolhe **Quem tem acesso: Apenas eu**. Não escolhas “Qualquer pessoa”.
4. Implementa e copia o URL terminado em `/exec`.
5. Em `public/config.js`, coloca esse URL em `gestaoUrl`.
6. Publica novamente o site Mukanda no Render/GitHub.
7. Abre o Mukanda e toca no pequeno botão `CV` no cabeçalho. Depois de entrares com a conta Google autorizada, o painel mostra os pedidos.

Exemplo (substitui pelo teu URL real):

```js
gestaoUrl: 'https://script.google.com/macros/s/ID_PRIVADO_REAL/exec',
```

## Passo 4 — criar o acesso de cada parceiro

1. Abre o painel privado do responsável.
2. Na secção **Acessos individuais dos parceiros**, escreve o slug aprovado, por exemplo `portal-emprego`.
3. Toca em **Gerar acesso**.
4. Copia o link privado apresentado e envia-o apenas ao parceiro correspondente.
5. O parceiro abre o link e vê apenas os dados atribuídos ao seu slug.

O link funciona como uma chave secreta: qualquer pessoa que o receba poderá abrir aquele relatório. Não o publiques. Se for partilhado ou perdido, executa `revogarAcessoParceiro('slug')` no editor Apps Script e gera um novo acesso no painel.

## Passo 5 — confirmar um pagamento

1. Abre a folha/conta bancária fora do Mukanda e confirma que o dinheiro entrou realmente.
2. No painel privado, localiza o pedido pelo nome, valor, referência e hora.
3. Compara os dados com o movimento bancário e com o comprovativo recebido pelo canal de atendimento.
4. Só depois toca em **Confirmar pagamento**.
5. O pedido passa a `CONFIRMADO`; a comissão é recalculada e aparece no painel do parceiro.

Nunca confirmes apenas porque o cliente carregou num ficheiro ou escreveu uma referência.

## Comissões configuradas

- Parceiros aprovados em geral: 20% do valor confirmado.
- Identificadores `ango-emprego`, `angoemprego` ou `ango_emprego`: 30%.
- Clientes próprios (sem parceiro atribuído): 0% de comissão.
- Pedidos pendentes e visitas: 0% de comissão.

Confirma que estas taxas correspondem aos acordos assinados antes de activar parceiros.

## Limitações importantes desta versão

- O banco não está integrado. A confirmação da entrada do dinheiro é manual.
- O formulário do site valida o ficheiro no aparelho e envia o seu hash SHA-256 para ajudar a detectar duplicados, mas **não envia nem guarda a imagem/PDF do comprovativo**. Para conferência visual, o cliente ainda tem de enviar o comprovativo pelo canal de atendimento definido pela equipa. Não digas ao cliente que o ficheiro foi recebido pelo painel.
- O nome, data, hora, valor e referência são dados declarados pelo cliente e podem ser falsificados. Não são prova de pagamento.
- As visitas são indicativas e podem ser duplicadas ou inválidas.
- A atribuição do parceiro depende do navegador/aparelho e pode perder-se se o visitante limpar os dados ou mudar de dispositivo.
- O link privado do parceiro é uma credencial secreta; quem o tiver pode ver o relatório daquele parceiro. Revoga-o se houver partilha indevida.
- Não guardes BI, morada, palavras-passe ou dados bancários pessoais nesta folha.

## Verificação depois da publicação

Faz primeiro um teste controlado com um parceiro de teste aprovado e um pedido de teste identificado claramente. Confirma que: (a) a visita aparece na folha `Visitas`; (b) o pedido aparece como pendente na folha `Pedidos`; (c) o painel privado lista o pedido; (d) o parceiro não vê a venda como paga enquanto estiver pendente; (e) ao confirmar o pedido de teste, a comissão aparece no painel do parceiro. Não uses um pagamento fictício como venda real nem pagues comissões com base em testes.
