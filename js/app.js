/**
 * Landing Page Pública — Mano Barbershop
 *
 * Princípios de segurança e integridade:
 * - Zero `innerHTML` com dados dinâmicos (renderização via DOM seguro / `textContent`).
 * - Nunca inventa ou simula disponibilidade ou confirmação quando o Supabase não está configurado.
 * - Preços exibidos como "A confirmar" até que sejam carregados do banco real.
 * - Fuso horário consistente: America/Sao_Paulo.
 */

(function () {
  const SHOP_WHATSAPP_NUMBER = "5551985353015";
  const TIMEZONE = "America/Sao_Paulo";
  const TIME_SLOTS = [
    "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
    "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
    "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
    "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"
  ];

  // Catálogo base apenas para exibição estrutural quando o banco ainda não foi conectado.
  // Valores ficam explicitamente como null ("A confirmar") para nunca inventar preços.
  const FALLBACK_SERVICES = [
    { id: "corte-masculino", name: "Corte Masculino", description: "Corte tradicional ou degradê com acabamento na navalha.", duration_minutes: 40, price: null },
    { id: "barba-completa", name: "Barba Completa na Navalha", description: "Modelagem, toalha quente e acabamento na navalha.", duration_minutes: 30, price: null },
    { id: "combo-corte-barba", name: "Combo Corte + Barba", description: "Corte masculino completo + barba na navalha.", duration_minutes: 60, price: null },
    { id: "corte-infantil", name: "Corte Infantil", description: "Atendimento paciente e cuidadoso para crianças.", duration_minutes: 30, price: null },
    { id: "pezinho-sobrancelha", name: "Pezinho & Sobrancelha", description: "Acabamento de contorno e design de sobrancelha na navalha.", duration_minutes: 20, price: null },
    { id: "pigmentacao-luzes", name: "Pigmentação / Luzes", description: "Realce de contornos ou luzes sob medida.", duration_minutes: 60, price: null }
  ];

  const state = {
    backendReady: false,
    services: [...FALLBACK_SERVICES],
    busySlots: [], // { booking_date, booking_time, barber_name, slot_type }
    selectedDate: null,
    selectedTime: null,
    lastBooking: null,
    lookupBooking: null
  };

  // ---------- Helpers de Data (America/Sao_Paulo) ----------
  function getBrazilNowParts() {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((p) => [p.type, p.value]));
    return {
      dateStr: `${parts.year}-${parts.month}-${parts.day}`,
      hour: Number(parts.hour),
      minute: Number(parts.minute)
    };
  }

  function addDaysToIso(isoDate, days) {
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function getWeekdayFromIso(isoDate) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Domingo
  }

  function formatDateBR(isoDate) {
    const [y, m, d] = isoDate.split("-");
    return `${d}/${m}/${y}`;
  }

  const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  // ---------- Helpers DOM seguros ----------
  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function setNotice(el, message, variant) {
    el.className = "notice-banner";
    if (variant) el.classList.add(variant);
    el.textContent = message;
    el.classList.remove("hidden");
  }

  function hideNotice(el) {
    el.classList.add("hidden");
    el.textContent = "";
  }

  // ---------- Status Aberto / Fechado em Tempo Real ----------
  function updateOpenStatus() {
    const pill = document.getElementById("liveStatusPill");
    const text = document.getElementById("liveStatusText");
    const now = getBrazilNowParts();
    const dow = getWeekdayFromIso(now.dateStr);
    const currentMin = now.hour * 60 + now.minute;
    const isOpen = dow !== 0 && currentMin >= 9 * 60 && currentMin < 21 * 60;

    pill.classList.remove("is-open", "is-closed");
    if (isOpen) {
      pill.classList.add("is-open");
      text.textContent = "Aberto agora · até 21:00";
    } else {
      pill.classList.add("is-closed");
      text.textContent = dow === 0 ? "Fechado agora · Abre seg às 09:00" : "Fechado agora · Seg a Sáb 09:00–21:00";
    }
  }

  // ---------- Regras de Ocupação de Horários ----------
  function isSlotPast(dateStr, timeStr) {
    const now = getBrazilNowParts();
    if (dateStr < now.dateStr) return true;
    if (dateStr > now.dateStr) return false;
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m <= now.hour * 60 + now.minute + 15;
  }

  function isSlotBusy(dateStr, timeStr, barberName) {
    if (isSlotPast(dateStr, timeStr)) return true;
    return state.busySlots.some((slot) => {
      if (slot.booking_date !== dateStr || slot.booking_time !== timeStr) return false;
      if (slot.barber_name === "Todos") return true;
      if (barberName === "Sem preferência") {
        // Sem preferência só fica indisponível se ambos barbeiros estiverem ocupados
        return false;
      }
      return slot.barber_name === barberName;
    });
  }

  function getAvailableSlotsForDay(dateStr, barberName) {
    if (getWeekdayFromIso(dateStr) === 0) return [];
    return TIME_SLOTS.filter((t) => !isSlotBusy(dateStr, t, barberName));
  }

  function updateNextAvailableText() {
    const el = document.getElementById("nextSlotText");
    if (!state.backendReady) {
      el.textContent = "Consulte pelo WhatsApp";
      return;
    }
    const now = getBrazilNowParts();
    const barber = document.getElementById("barberSelect").value;
    for (let i = 0; i < 14; i++) {
      const dateStr = addDaysToIso(now.dateStr, i);
      const free = getAvailableSlotsForDay(dateStr, barber);
      if (free.length > 0) {
        const prefix = i === 0 ? "Hoje" : i === 1 ? "Amanhã" : formatDateBR(dateStr);
        el.textContent = `${prefix} às ${free[0]}`;
        return;
      }
    }
    el.textContent = "Agenda cheia nos próximos 14 dias";
  }

  // ---------- Renderização de Serviços ----------
  function renderServices() {
    const grid = document.getElementById("servicesGrid");
    const select = document.getElementById("serviceSelect");
    const previousValue = select.value;

    clearEl(grid);
    clearEl(select);

    state.services.forEach((srv) => {
      // Option no select
      const opt = document.createElement("option");
      opt.value = srv.id;
      const priceLabel = srv.price ? ` — ${window.ManoBackend.formatBRL(srv.price)}` : "";
      opt.textContent = `${srv.name} (${srv.duration_minutes} min)${priceLabel}`;
      select.appendChild(opt);

      // Card no catálogo
      const card = document.createElement("article");
      card.className = "service-card";

      const top = document.createElement("div");
      top.className = "service-top";

      const info = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = srv.name;
      const desc = document.createElement("p");
      desc.textContent = srv.description || "";
      info.appendChild(title);
      info.appendChild(desc);

      const price = document.createElement("div");
      price.className = "service-price";
      price.textContent = window.ManoBackend.formatBRL(srv.price);

      top.appendChild(info);
      top.appendChild(price);

      const meta = document.createElement("div");
      meta.className = "service-meta";
      const dur = document.createElement("span");
      dur.textContent = `Duração média: ${srv.duration_minutes} min`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline btn-sm";
      btn.textContent = "Selecionar";
      btn.addEventListener("click", () => {
        select.value = srv.id;
        document.getElementById("agendar").scrollIntoView({ behavior: "smooth" });
      });

      meta.appendChild(dur);
      meta.appendChild(btn);

      card.appendChild(top);
      card.appendChild(meta);
      grid.appendChild(card);
    });

    if (previousValue && state.services.some((s) => s.id === previousValue)) {
      select.value = previousValue;
    }
  }

  // ---------- Renderização de Dias (14 dias) e Horários ----------
  function renderDays() {
    const strip = document.getElementById("daysStrip");
    clearEl(strip);

    const now = getBrazilNowParts();
    const barber = document.getElementById("barberSelect").value;
    let firstValidDate = null;

    for (let i = 0; i < 14; i++) {
      const dateStr = addDaysToIso(now.dateStr, i);
      const dow = getWeekdayFromIso(dateStr);
      const isSunday = dow === 0;
      const freeSlots = isSunday ? [] : getAvailableSlotsForDay(dateStr, barber);
      const isDisabled = isSunday || freeSlots.length === 0;

      if (!isDisabled && !firstValidDate) {
        firstValidDate = dateStr;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-btn";
      btn.disabled = isDisabled;
      btn.dataset.date = dateStr;

      const weekEl = document.createElement("span");
      weekEl.className = "day-week";
      weekEl.textContent = i === 0 ? "Hoje" : WEEKDAYS_SHORT[dow];

      const numEl = document.createElement("span");
      numEl.className = "day-num";
      numEl.textContent = `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;

      const statusEl = document.createElement("span");
      statusEl.className = "day-status";
      if (isSunday) {
        statusEl.classList.add("closed");
        statusEl.textContent = "Fechado";
      } else if (freeSlots.length === 0) {
        statusEl.classList.add("full");
        statusEl.textContent = "Lotado";
      } else if (freeSlots.length <= 4) {
        statusEl.classList.add("few");
        statusEl.textContent = "Últimos";
      } else {
        statusEl.classList.add("free");
        statusEl.textContent = "Livre";
      }

      btn.appendChild(weekEl);
      btn.appendChild(numEl);
      btn.appendChild(statusEl);

      btn.addEventListener("click", () => {
        state.selectedDate = dateStr;
        state.selectedTime = null;
        renderDays();
        renderSlots();
      });

      strip.appendChild(btn);
    }

    if (!state.selectedDate || getWeekdayFromIso(state.selectedDate) === 0) {
      state.selectedDate = firstValidDate;
    }

    strip.querySelectorAll(".day-btn").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.date === state.selectedDate);
    });
  }

  function renderSlots() {
    const grid = document.getElementById("slotsGrid");
    const label = document.getElementById("selectedDateLabel");
    clearEl(grid);

    if (!state.selectedDate) {
      label.textContent = "";
      return;
    }

    label.textContent = `— ${formatDateBR(state.selectedDate)}`;
    const barber = document.getElementById("barberSelect").value;

    TIME_SLOTS.forEach((timeStr) => {
      const busy = isSlotBusy(state.selectedDate, timeStr, barber);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      btn.textContent = timeStr;
      btn.disabled = busy;
      if (busy) btn.classList.add("is-busy");
      if (state.selectedTime === timeStr && !busy) btn.classList.add("is-selected");

      btn.addEventListener("click", () => {
        state.selectedTime = timeStr;
        renderSlots();
      });

      grid.appendChild(btn);
    });
  }

  // ---------- Renderização de Comprovante Seguro ----------
  function renderBookingReceipt(targetCodeEl, targetListEl, googleBtn, icsBtn, booking) {
    targetCodeEl.textContent = `Código: ${booking.booking_code}`;
    clearEl(targetListEl);

    const rows = [
      ["Serviço", booking.service_name],
      ["Profissional", booking.barber_name],
      ["Data", formatDateBR(booking.booking_date)],
      ["Horário", booking.booking_time],
      ["Status", booking.status || "pendente"]
    ];
    if (booking.price || booking.final_price) {
      rows.push(["Valor", window.ManoBackend.formatBRL(booking.price || booking.final_price)]);
    }

    rows.forEach(([k, v]) => {
      const li = document.createElement("li");
      const label = document.createTextNode(`${k}: `);
      const strong = document.createElement("strong");
      strong.textContent = String(v);
      li.appendChild(label);
      li.appendChild(strong);
      targetListEl.appendChild(li);
    });

    googleBtn.href = window.ManoCalendar.buildGoogleCalendarUrl(booking);
    icsBtn.onclick = () => window.ManoCalendar.downloadICS(booking);
  }

  // ---------- Carregamento do Supabase ----------
  async function loadBackendData() {
    const notice = document.getElementById("backendNotice");
    const btnOnline = document.getElementById("btnConfirmOnline");
    const client = window.ManoBackend.getClient();

    if (!client) {
      state.backendReady = false;
      btnOnline.disabled = true;
      setNotice(
        notice,
        "Agenda online em configuração (Supabase ainda não conectado). Você já pode escolher serviço, data e horário abaixo e confirmar direto pelo botão 'Agendar pelo WhatsApp'.",
        "is-warn"
      );
      renderServices();
      renderDays();
      renderSlots();
      updateNextAvailableText();
      return;
    }

    try {
      const now = getBrazilNowParts();
      const endIso = addDaysToIso(now.dateStr, 14);

      const [servicesRes, busyRes] = await Promise.all([
        client.from("services").select("id, name, description, duration_minutes, price").eq("active", true).order("sort_order", { ascending: true }),
        client.rpc("get_busy_slots", { p_start_date: now.dateStr, p_end_date: endIso })
      ]);

      if (servicesRes.error || busyRes.error) {
        throw servicesRes.error || busyRes.error;
      }

      if (Array.isArray(servicesRes.data) && servicesRes.data.length > 0) {
        state.services = servicesRes.data;
      }
      state.busySlots = Array.isArray(busyRes.data) ? busyRes.data : [];
      state.backendReady = true;
      btnOnline.disabled = false;
      hideNotice(notice);
    } catch {
      state.backendReady = false;
      btnOnline.disabled = true;
      setNotice(
        notice,
        "Agenda online temporariamente indisponível. Você pode agendar agora mesmo pelo WhatsApp clicando no botão verde abaixo.",
        "is-error"
      );
    }

    renderServices();
    renderDays();
    renderSlots();
    updateNextAvailableText();
  }

  // ---------- Eventos do Formulário ----------
  async function handleOnlineBooking(event) {
    event.preventDefault();
    const feedback = document.getElementById("bookingFeedback");
    hideNotice(feedback);

    // Honeypot anti-bot
    if (document.getElementById("hpWebsite").value.trim() !== "") {
      return;
    }

    if (!state.backendReady) {
      setNotice(feedback, "Agendamento online indisponível no momento. Utilize o botão 'Agendar pelo WhatsApp'.", "is-warn");
      return;
    }

    const serviceId = document.getElementById("serviceSelect").value;
    const barberName = document.getElementById("barberSelect").value;
    const clientName = document.getElementById("clientName").value.trim();
    const clientPhone = document.getElementById("clientPhone").value.trim();
    const notes = document.getElementById("clientNotes").value.trim();

    if (!state.selectedDate || !state.selectedTime) {
      setNotice(feedback, "Selecione uma data e um horário livre antes de confirmar.", "is-warn");
      return;
    }
    if (clientName.length < 2) {
      setNotice(feedback, "Informe seu nome completo.", "is-warn");
      return;
    }
    if (clientPhone.replace(/\D/g, "").length < 10) {
      setNotice(feedback, "Informe um número de WhatsApp válido com DDD.", "is-warn");
      return;
    }

    const btn = document.getElementById("btnConfirmOnline");
    btn.disabled = true;
    btn.textContent = "Confirmando...";

    try {
      const client = window.ManoBackend.getClient();
      const { data, error } = await client.rpc("create_public_booking", {
        p_client_name: clientName,
        p_client_phone: clientPhone,
        p_service_id: serviceId,
        p_barber_name: barberName,
        p_booking_date: state.selectedDate,
        p_booking_time: state.selectedTime,
        p_notes: notes || null
      });

      if (error) throw error;

      const serviceObj = state.services.find((s) => s.id === serviceId);
      const booking = {
        ...data,
        duration_minutes: serviceObj ? serviceObj.duration_minutes : 40
      };
      state.lastBooking = booking;

      const receiptBox = document.getElementById("receiptBox");
      renderBookingReceipt(
        document.getElementById("receiptCode"),
        document.getElementById("receiptDetails"),
        document.getElementById("btnGoogleCal"),
        document.getElementById("btnDownloadIcs"),
        booking
      );
      receiptBox.classList.remove("hidden");

      setNotice(feedback, "Horário reservado com sucesso!", "is-ok");
      document.getElementById("bookingForm").reset();
      state.selectedTime = null;
      await loadBackendData();
    } catch (err) {
      setNotice(feedback, window.ManoBackend.toSafeUserError(err), "is-error");
    } finally {
      btn.disabled = !state.backendReady;
      btn.textContent = "Confirmar Agendamento Online";
    }
  }

  function handleWhatsappBooking() {
    const serviceId = document.getElementById("serviceSelect").value;
    const serviceObj = state.services.find((s) => s.id === serviceId);
    const barberName = document.getElementById("barberSelect").value;
    const clientName = document.getElementById("clientName").value.trim();
    const notes = document.getElementById("clientNotes").value.trim();

    const lines = [
      "Olá! Gostaria de agendar na Mano Barbershop:",
      `• Serviço: ${serviceObj ? serviceObj.name : "A definir"}`,
      `• Profissional: ${barberName}`,
      `• Data: ${state.selectedDate ? formatDateBR(state.selectedDate) : "A combinar"}`,
      `• Horário: ${state.selectedTime || "A combinar"}`,
      clientName ? `• Nome: ${clientName}` : null,
      notes ? `• Obs.: ${notes}` : null
    ].filter(Boolean);

    const url = `https://wa.me/${SHOP_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function handleLookup(event) {
    event.preventDefault();
    const feedback = document.getElementById("lookupFeedback");
    const resultBox = document.getElementById("lookupResult");
    hideNotice(feedback);
    resultBox.classList.add("hidden");

    const client = window.ManoBackend.getClient();
    if (!client) {
      setNotice(feedback, "Consulta online indisponível enquanto o banco de dados não estiver conectado.", "is-warn");
      return;
    }

    const code = document.getElementById("lookupCode").value.trim();
    const last4 = document.getElementById("lookupLast4").value.replace(/\D/g, "");
    if (!code || last4.length !== 4) {
      setNotice(feedback, "Informe o código da reserva e os 4 últimos dígitos do WhatsApp.", "is-warn");
      return;
    }

    try {
      const { data, error } = await client.rpc("lookup_booking", {
        p_booking_code: code,
        p_phone_last4: last4
      });
      if (error) throw error;
      if (!data) {
        setNotice(feedback, "Nenhuma reserva encontrada com esses dados. Verifique o código e os 4 últimos dígitos.", "is-warn");
        return;
      }

      state.lookupBooking = data;
      renderBookingReceipt(
        document.getElementById("lookupResultCode"),
        document.getElementById("lookupResultDetails"),
        document.getElementById("lookupGoogleCal"),
        document.getElementById("lookupDownloadIcs"),
        data
      );
      resultBox.classList.remove("hidden");
    } catch {
      setNotice(feedback, "Não foi possível consultar sua reserva no momento.", "is-error");
    }
  }

  // ---------- Carregamento automático de fotos reais se existirem em assets/ ----------
  function hydrateRealPhotos() {
    document.querySelectorAll(".space-photo-slot[data-asset]").forEach((slot) => {
      const src = slot.getAttribute("data-asset");
      const img = new Image();
      img.alt = "Foto real da Mano Barbershop";
      img.onload = () => {
        clearEl(slot);
        slot.style.padding = "0";
        slot.appendChild(img);
      };
      img.src = src;
    });
  }

  // ---------- Inicialização ----------
  function init() {
    document.getElementById("currentYear").textContent = String(new Date().getFullYear());

    // Menu mobile
    const toggle = document.getElementById("menuToggle");
    const mobileNav = document.getElementById("mobileNav");
    toggle.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    mobileNav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        mobileNav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });

    // Máscara simples de WhatsApp
    document.getElementById("clientPhone").addEventListener("input", (e) => {
      const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
      if (digits.length > 6) {
        e.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      } else if (digits.length > 2) {
        e.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      } else {
        e.target.value = digits;
      }
    });

    document.getElementById("barberSelect").addEventListener("change", () => {
      state.selectedTime = null;
      renderDays();
      renderSlots();
      updateNextAvailableText();
    });

    document.getElementById("bookingForm").addEventListener("submit", handleOnlineBooking);
    document.getElementById("btnBookWhatsapp").addEventListener("click", handleWhatsappBooking);
    document.getElementById("lookupForm").addEventListener("submit", handleLookup);

    updateOpenStatus();
    setInterval(updateOpenStatus, 60000);
    hydrateRealPhotos();
    loadBackendData();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
