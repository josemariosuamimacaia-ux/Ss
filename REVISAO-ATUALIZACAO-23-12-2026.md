# Mukanda — atualização de 23/12/2026

## O que foi alterado
- Recuperação local do PDF: o documento gerado é guardado no IndexedDB do mesmo navegador e associado ao ticket do pedido quando este é criado.
- A área “Documento guardado neste aparelho” fica disponível mesmo depois de fechar e voltar a abrir a página. Permite consultar o estado do pedido e descarregar a cópia quando o servidor indicar PAGO e houver download disponível.
- Aviso de horário baseado no fuso Africa/Luanda: 10:00–20:59 (normalmente mais rápido) e 21:00–09:59 (pode ficar para o dia seguinte). Em ambos os casos fica explícito que a confirmação é manual e depende da verificação da transferência.
- Painel do dono: mostra a origem do cliente e os pedidos registados no servidor; texto esclarece que o PDF permanece no mesmo telefone/navegador do cliente. A sessão do dono fica guardada neste navegador por até 30 dias, evitando pedir o código em cada entrada. O primeiro acesso continua protegido por código.
- Backend: migração única para repor o código inicial do dono em 1959 na próxima inicialização após a atualização. Os restantes dados da base de dados não são apagados.

## Limites importantes
- A cópia do documento fica apenas no mesmo telefone e navegador. Não sincroniza com a conta Google, não passa para outro telefone e pode ser perdida se forem apagados os dados do site/navegador.
- A confirmação continua manual. Enviar comprovativo ou criar pedido não confirma que o dinheiro entrou.
- A recuperação consome um dos downloads autorizados pelo servidor.
- A atualização foi validada localmente (sintaxe Python/JavaScript e integridade do ZIP); não foi testada contra a instância real do Render nem contra a base de dados de produção. A sessão persistente só evita novo código no mesmo navegador enquanto o token estiver válido; não remove a autenticação do servidor.

## Instalação
1. Atualizar o serviço Web/API existente no Render com a pasta `backend` deste ZIP, sem criar um serviço novo.
2. Atualizar o Static Site existente com o conteúdo da pasta `public` deste ZIP.
3. Aguardar o deploy do backend e do site. Depois abrir `dono.html` e entrar com o código inicial `1959`.
4. Após entrar, recomenda-se alterar o código no próprio painel para uma palavra-passe forte.
