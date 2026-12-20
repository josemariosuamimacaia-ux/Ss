# Revisão de sincronização — 20-12-2026

- Preservados os ficheiros do site público e os fluxos existentes.
- Mantido o Static Site principal.
- `render.yaml` agora define apenas o Web Service técnico `mukanda-ranking-api`, evitando definir novamente/criar uma cópia do Static Site quando usado como Blueprint.
- A API usa a variável `DATABASE_URL` no próprio serviço de backend.
- A API existente sincroniza o ranking de parceiros e o painel do dono.
- Mensagens globais e manutenção programada não fazem parte desta entrega.
- Ver `INSTALAR-SINCRONIZACAO.md` para instalação e testes.
