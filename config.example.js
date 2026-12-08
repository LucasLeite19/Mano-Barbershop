/**
 * Configuração do Supabase — Mano Barbershop
 *
 * INSTRUÇÕES:
 * 1. Copie este arquivo para `config.js` (para produção com domínio próprio)
 *    ou configure via variáveis de ambiente no Cloudflare Pages.
 * 2. Use APENAS a chave pública `anon` (publishable key) do Supabase.
 * 3. NUNCA coloque a chave `service_role` aqui — ela ignora as regras RLS.
 *
 * Por que a `anon` key é segura no front-end?
 * Porque todas as tabelas no banco possuem Row Level Security (RLS) ativado:
 * visitantes públicos NÃO conseguem ler dados de clientes nem alterar o caixa;
 * eles só acessam funções RPC controladas (consultar horários ocupados e agendar).
 */

window.MANO_CONFIG = {
  // Substitua pelos dados do seu projeto no Supabase (Settings -> API)
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "SUA-CHAVE-ANON-PUBLICA-AQUI",

  // Modo demonstração (fallback local apenas enquanto o Supabase não é conectado)
  // Em produção com o cliente, deixe como `false`.
  ALLOW_LOCAL_FALLBACK: false
};
