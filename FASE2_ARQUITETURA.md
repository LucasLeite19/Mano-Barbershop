# Fase 2 — Arquitetura Técnica: Agenda Online, Painel Financeiro e Automação de WhatsApp

> **Branch:** `qa` (ambiente de homologação/testes — isolado da Landing Page pública em `main`).

---

## 1. Visão Geral da Arquitetura

```mermaid
flowchart LR
  Cliente["Cliente (Celular / PC)"] -->|Agenda online| Site["Site / PWA Mano Barbershop"]
  Barbeiro["Ederson / Equipe (PC / Celular)"] -->|Login Supabase Auth| Admin["Painel Admin (/admin.html)"]

  Site -->|RPC pública sem PII| Supa[("Supabase PostgreSQL + RLS")]
  Admin -->|Leitura / Caixa / Bloqueios| Supa

  Cron["Vercel Cron (Agendador Seguro)"] -->|Verifica fila com CRON_SECRET| ApiAuto["/api/cron-whatsapp.js"]
  ApiAuto -->|Consulta e marca envios| Supa
  ApiAuto -->|Templates oficiais aprovados| Meta["WhatsApp Cloud API (Oficial Meta)"]
  Meta -->|Lembrete / Pós-corte / Reativação| Cliente
```

---

## 2. Os 3 Fluxos Automáticos no WhatsApp

### A. Lembrete Anti-Falta (2 horas antes do horário)
- **Gatilho:** Cron rodando a cada 30 minutos (`08:00` às `20:30`, seg a sáb).
- **Regra SQL:** busca agendamentos com `status = 'pendente'`, `whatsapp_opt_in = true`, `reminder_sent_at is null` e horário entre `now() + 90 min` e `now() + 150 min`.
- **Template Meta:**
  > *"Fala {{1}}! Lembrando do seu horário hoje às {{2}} na Mano Barbershop com {{3}}. Rua Caxias, 54 — Centro, Esteio. Te esperamos!"*
- **Pós-envio:** grava `reminder_sent_at = now()` para nunca duplicar o disparo.

### B. Pós-Atendimento + Avaliação no Google Maps (1 hora após dar baixa no caixa)
- **Gatilho:** Cron rodando a cada 30 minutos.
- **Regra SQL:** busca atendimentos com `status = 'finalizado'`, `whatsapp_opt_in = true`, `review_sent_at is null` e `updated_at <= now() - interval '1 hour'`.
- **Template Meta:**
  > *"Valeu pela presença hoje, {{1}}! Se curtiu o corte na Mano Barbershop, deixa sua avaliação de 5 estrelas no Google pra fortalecer a casa: {{2}}"*
- **Pós-envio:** grava `review_sent_at = now()`.

### C. Reativação de Clientes Sumidos (30 dias sem corte)
- **Gatilho:** Cron rodando 1× por dia às `10:00` (fuso `America/Sao_Paulo`).
- **Regra SQL:** agrupa por telefone clientes cujo último atendimento `finalizado` foi há **>= 30 dias**, que **não** tenham agendamento futuro `pendente`, com `whatsapp_opt_in = true`, e cujo último disparo de reativação foi há mais de 30 dias (ou nulo).
- **Template Meta:**
  > *"Fala {{1}}, tudo certo? Já faz um mês desde o seu último corte na Mano Barbershop! Bora dar aquele trato no visual essa semana?"*
- **Pós-envio:** grava `reactivation_sent_at = now()`.

---

## 3. Extensão Planejada do Banco (`supabase/schema.sql`)

Colunas extras na tabela `public.appointments` para controlar os disparos sem duplicação:

```sql
alter table public.appointments
  add column if not exists whatsapp_opt_in boolean not null default false,
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists review_sent_at timestamptz,
  add column if not exists reactivation_sent_at timestamptz;
```

---

## 4. Segurança, LGPD e Variáveis de Ambiente

- **Zero segredos no navegador:** todas as credenciais ficam exclusivamente nas variáveis de ambiente da Vercel:
  - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` *(usada APENAS no backend `/api/cron-whatsapp.js`, nunca no front-end)*
  - `WHATSAPP_CLOUD_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` *(Meta WhatsApp Cloud API oficial — zero risco de banimento do chip)*
  - `CRON_SECRET` *(validado no header `Authorization: Bearer <CRON_SECRET>` para impedir que terceiros acionem a rota do cron)*
- **LGPD:** checkbox explícito no formulário (*"Aceito receber lembretes do meu horário pelo WhatsApp"*) + opção de descadastro (`SAIR`).
- **Tratamento de erro:** falhas da API da Meta são registradas apenas em log interno do servidor, nunca expostas ao usuário final.

---

## 5. Ordem de Implantação na `qa`

1. Criar projeto no **Supabase** (região São Paulo) e rodar `supabase/schema.sql` + migração das colunas de automação.
2. Conectar o **Painel Admin (`/admin.html`)** com login real do Ederson e da equipe.
3. Configurar a conta **WhatsApp Cloud API (Meta Business)** e aprovar os 3 templates de mensagem.
4. Implementar `/api/cron-whatsapp.js` + agenda de cron no `vercel.json` na branch `qa`.
5. Validar ponta a ponta na prévia da branch `qa` antes de fazer merge para `main`.
