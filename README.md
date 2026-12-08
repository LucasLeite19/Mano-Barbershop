# Mano Barbershop — Site Oficial & Painel de Controle

Site público com agendamento online + painel interno de gestão financeira e agenda para a **Mano Barbershop** (Esteio – RS).

## Estrutura do Projeto

- `index.html` — Landing Page pública (catálogo de serviços, agenda de 14 dias, agendamento online/WhatsApp, consulta de reserva e lembretes Google Agenda + `.ics` com alarmes de 1h e 30min antes).
- `admin.html` — Painel Administrativo protegido por autenticação real (Supabase Auth + RLS), com indicadores, controle por forma de pagamento, bloqueio de horários, base de clientes, gestão de valores e exportação CSV.
- `css/styles.css` e `css/admin.css` — Identidade visual baseada no `@manobarber_oficial` (preto fosco, madeira/couro, dourado metálico e branco quente).
- `js/supabase-client.js`, `js/ics.js`, `js/app.js`, `js/admin.js` — Lógica front-end segura (sem segredos no cliente, sem `innerHTML` com dados dinâmicos).
- `supabase/schema.sql` — Schema PostgreSQL com Row Level Security (RLS) e funções RPC públicas sem exposição de dados pessoais (LGPD).
- `_headers` — Cabeçalhos de segurança HTTP para Cloudflare Pages / Netlify.
- `config.example.js` — Modelo de configuração (copie para `config.js` localmente; `config.js` é ignorado pelo Git).
- `assets/` — Pasta destinada às fotos reais da barbearia (veja `assets/README.md`).

## Como Configurar e Publicar

Consulte o passo a passo completo em [SECURITY.md](SECURITY.md) para:
1. Criar o projeto gratuito no **Supabase** e rodar `supabase/schema.sql`.
2. Cadastrar o usuário administrador em `Authentication → Users` e vinculá-lo em `public.admin_users`.
3. Publicar gratuitamente com domínio próprio (`.com.br`) na **Cloudflare Pages**.
