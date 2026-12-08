# Arquitetura de Segurança e Publicação Comercial — Mano Barbershop

Este documento define a base de segurança do site público e do painel administrativo do **Mano Barbershop**, pensado para **venda ao cliente com domínio próprio** e baixa manutenção.

---

## 1. Stack Recomendada (Uso Comercial Gratuito + Domínio Próprio)

| Camada | Ferramenta Recomendada | Por quê? |
| :--- | :--- | :--- |
| **Hospedagem do Site** | **Cloudflare Pages** (Free) | Permite **uso comercial** no plano gratuito (diferente da Vercel Hobby), tem largura de banda ilimitada, SSL grátis para domínio `.com.br`, proteção DDoS/WAF nativa e suporte ao arquivo `_headers`. |
| **Banco + Auth + Tempo Real** | **Supabase** (Free) | PostgreSQL real com **Row Level Security (RLS)**, login real por e-mail/senha, sincronização imediata entre celular do cliente e PC/celular do barbeiro, e trava contra agendamentos duplicados no banco. |
| **Domínio Próprio** | **Registro.br** (~R$ 40/ano) | Domínio `.com.br` no nome do cliente (ex.: `manobarbershop.com.br`), apontando os DNS para a Cloudflare. |

> **Atenção importante sobre Vercel Free:** Os termos da Vercel proíbem uso comercial no plano Hobby (gratuito). Para entregar um site vendido a um cliente com tranquilidade jurídica e zero custo mensal de hospedagem, **Cloudflare Pages** (ou Netlify) é a escolha mais segura.

---

## 2. O que já foi blindado nesta etapa

1. **Autenticação Real (Sem PIN `1234` no JavaScript):**
   - O acesso ao painel administrativo usa **Supabase Auth** (e-mail e senha forte) + whitelist na tabela `admin_users`.
   - Mesmo que alguém inspecione o código-fonte (F12), não existe nenhuma senha nem bypass no front-end.
2. **Privacidade e LGPD (Separação Público × Admin):**
   - O arquivo [schema.sql](supabase/schema.sql) ativa **RLS** em todas as tabelas.
   - Visitantes públicos **não conseguem fazer `SELECT`** nas tabelas `appointments` ou `admin_users` — nunca veem nomes, telefones ou valores de outros clientes.
   - A agenda pública chama apenas funções RPC controladas (`get_busy_slots`, `create_public_booking`, `lookup_booking`).
3. **Validação no Servidor e Anti-Abuso:**
   - O preço do serviço é lido direto da tabela `services` no servidor (ninguém consegue adulterar o valor pelo navegador).
   - Trava `UNIQUE` no banco impede dois clientes de reservarem o mesmo barbeiro no mesmo horário.
   - Domingos, datas passadas e agendamentos acima de 14 dias são bloqueados no banco.
   - Limite de até **3 agendamentos pendentes por WhatsApp** para evitar spam/travamento malicioso da agenda.
4. **Headers de Segurança HTTP (`_headers`):**
   - Configurados `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` e `X-Robots-Tag: noindex` na rota `/admin`.
5. **Proteção do Repositório (`.gitignore`):**
   - Impede o envio acidental de arquivos `.env`, chaves privadas e planilhas `.csv` exportadas com dados de clientes.

---

## 3. Como ativar o Supabase (Passo a Passo Rápido)

1. Crie uma conta gratuita em [supabase.com](https://supabase.com) e crie um novo projeto (região **South America — São Paulo** para menor latência).
2. No menu **SQL Editor**, cole e execute todo o conteúdo de `supabase/schema.sql`.
3. Em **Authentication → Users**, crie o usuário administrador do barbeiro (e-mail + senha forte).
4. Copie o **User UID** criado e cadastre-o como dono no SQL Editor:
   ```sql
   insert into public.admin_users (user_id, name, role)
   values ('COLE-O-UUID-AQUI', 'Ederson Mirapalhete', 'owner');
   ```
5. Em **Project Settings → API**, copie `Project URL` e `anon public key` para o arquivo `config.js` (baseado em `config.example.js`).

> **Nota sobre o plano gratuito do Supabase:** projetos gratuitos pausam após 7 dias sem nenhuma requisição. Como o site da barbearia terá acessos/agendamentos frequentes, ele se mantém ativo — e se um dia crescer muito, o cliente pode fazer upgrade para o plano Pro sem precisar mudar o código.

---

## 4. Boas Práticas de Segurança no Front-End (Aplicaremos no código)

- **Anti-XSS:** toda renderização de dados vindos de clientes (nome, observação, telefone) usa `textContent` / DOM seguro, nunca `innerHTML` sem escape.
- **Anti-CSV Injection:** ao exportar relatórios CSV para Excel/Google Sheets, valores iniciados por `=`, `+`, `-` ou `@` são prefixados com aspas simples para evitar execução de fórmulas maliciosas.
- **LGPD no formulário:** aviso claro de uso do WhatsApp apenas para confirmação e lembrete do agendamento.
