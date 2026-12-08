/**
 * Cliente Supabase seguro — Mano Barbershop
 *
 * Regras de segurança:
 * - Nunca expõe chaves privadas ou service_role no front-end.
 * - Se `config.js` não estiver configurado, retorna `null` de forma explícita
 *   (nunca inventa ou simula dados falsos).
 * - Sanitiza mensagens de erro antes de exibir ao usuário final.
 */

(function () {
  const PLACEHOLDER_URL = "https://SEU-PROJETO.supabase.co";
  const PLACEHOLDER_KEY = "SUA-CHAVE-ANON-PUBLICA-AQUI";

  function isConfigured() {
    const cfg = window.MANO_CONFIG;
    if (!cfg || typeof cfg !== "object") return false;
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return false;
    if (cfg.SUPABASE_URL === PLACEHOLDER_URL || cfg.SUPABASE_ANON_KEY === PLACEHOLDER_KEY) return false;
    return /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.SUPABASE_URL.trim());
  }

  let clientInstance = null;

  function getClient() {
    if (clientInstance) return clientInstance;
    if (!isConfigured()) return null;
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      return null;
    }
    const cfg = window.MANO_CONFIG;
    clientInstance = window.supabase.createClient(
      cfg.SUPABASE_URL.trim(),
      cfg.SUPABASE_ANON_KEY.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      }
    );
    return clientInstance;
  }

  /**
   * Mensagens de negócio explicitamente autorizadas a aparecer para o cliente.
   * Qualquer outro erro interno (SQL, stack trace, nome de tabela) vira mensagem genérica.
   */
  const SAFE_BUSINESS_ERRORS = [
    "Data fora da janela permitida para agendamento online.",
    "A barbearia não funciona aos domingos.",
    "Informe um número de WhatsApp válido com DDD.",
    "Limite de agendamentos pendentes atingido para este WhatsApp. Caso precise alterar, fale conosco pelo WhatsApp.",
    "Serviço selecionado inválido ou indisponível.",
    "Este horário não está disponível.",
    "Este horário acabou de ser reservado por outro cliente. Escolha outro horário."
  ];

  function toSafeUserError(err, fallbackMsg) {
    const msg = err && typeof err.message === "string" ? err.message.trim() : "";
    if (SAFE_BUSINESS_ERRORS.includes(msg)) {
      return msg;
    }
    return fallbackMsg || "Não foi possível concluir a operação agora. Tente novamente ou fale conosco pelo WhatsApp.";
  }

  /**
   * Formatação segura de valores e datas (fuso America/Sao_Paulo)
   */
  function formatBRL(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return "A confirmar";
    return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function formatPhoneDisplay(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length === 11) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    }
    if (digits.length === 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return digits;
  }

  function maskPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length < 4) return "****";
    return `(**) *****-${digits.slice(-4)}`;
  }

  window.ManoBackend = {
    isConfigured,
    getClient,
    toSafeUserError,
    formatBRL,
    formatPhoneDisplay,
    maskPhone
  };
})();
