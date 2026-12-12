/**
 * Landing Page Pública — Mano Barbershop (Fluxo direto via WhatsApp)
 *
 * Princípios de segurança e integridade:
 * - Zero `innerHTML` com dados dinâmicos (renderização via DOM seguro / `textContent`).
 * - Preços exibidos como "A consultar" até confirmação dos valores oficiais com a barbearia.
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

  // Catálogo base — valores definidos como null ("A consultar") para não inventar preços
  const SERVICES = [
    { id: "corte-masculino", name: "Corte Masculino", description: "Corte tradicional ou degradê com acabamento na navalha.", duration_minutes: 40, price: null, category: "barber" },
    { id: "barba-completa", name: "Barba Completa na Navalha", description: "Modelagem, toalha quente e acabamento na navalha.", duration_minutes: 30, price: null, category: "barber" },
    { id: "combo-corte-barba", name: "Combo Corte + Barba", description: "Corte masculino completo + barba na navalha.", duration_minutes: 60, price: null, category: "barber" },
    { id: "corte-infantil", name: "Corte Infantil", description: "Atendimento paciente e cuidadoso para crianças.", duration_minutes: 30, price: null, category: "barber" },
    { id: "pezinho-sobrancelha", name: "Pezinho & Sobrancelha", description: "Acabamento de contorno e design de sobrancelha na navalha.", duration_minutes: 20, price: null, category: "barber" },
    { id: "pigmentacao-luzes", name: "Pigmentação / Luzes", description: "Realce de contornos ou luzes sob medida.", duration_minutes: 60, price: null, category: "barber" },
    { id: "tatuagem-orcamento", name: "Tatuagem — Orçamento / Avaliação", description: "Conversa e orçamento no estúdio parceiro com o tatuador Fernando Martins.", duration_minutes: 30, price: null, category: "tattoo" },
    { id: "tatuagem-sessao", name: "Tatuagem — Sessão", description: "Agendamento de sessão de tatuagem com o tatuador Fernando Martins.", duration_minutes: 60, price: null, category: "tattoo" }
  ];

  const TATTOO_PROFESSIONAL = "Fernando Martins (Tatuador)";

  const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const WEEKDAYS_FULL = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

  const state = {
    selectedDate: null,
    selectedTime: null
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

  function formatDayFull(isoDate) {
    if (!isoDate) return "A combinar";
    const dow = getWeekdayFromIso(isoDate);
    return `${WEEKDAYS_FULL[dow]}, ${formatDateBR(isoDate)}`;
  }

  function formatBRL(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return "A consultar";
    return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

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

  function isSlotPast(dateStr, timeStr) {
    const now = getBrazilNowParts();
    if (dateStr < now.dateStr) return true;
    if (dateStr > now.dateStr) return false;
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m <= now.hour * 60 + now.minute + 15;
  }

  function getAvailableSlotsForDay(dateStr) {
    if (getWeekdayFromIso(dateStr) === 0) return [];
    return TIME_SLOTS.filter((t) => !isSlotPast(dateStr, t));
  }

  function updateNextAvailableText() {
    const el = document.getElementById("nextSlotText");
    const now = getBrazilNowParts();
    for (let i = 0; i < 14; i++) {
      const dateStr = addDaysToIso(now.dateStr, i);
      const free = getAvailableSlotsForDay(dateStr);
      if (free.length > 0) {
        const prefix = i === 0 ? "Hoje" : i === 1 ? "Amanhã" : `${WEEKDAYS_SHORT[getWeekdayFromIso(dateStr)]} (${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)})`;
        el.textContent = `${prefix} às ${free[0]}`;
        return;
      }
    }
    el.textContent = "Consulte pelo WhatsApp";
  }

  // ---------- Renderização de Serviços ----------
  function renderServices() {
    const grid = document.getElementById("servicesGrid");
    clearEl(grid);

    SERVICES.forEach((srv) => {
      const card = document.createElement("article");
      card.className = "service-card";

      const top = document.createElement("div");
      top.className = "service-top";

      const info = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = srv.name;
      const desc = document.createElement("p");
      desc.textContent = srv.description;
      info.append(title, desc);

      const price = document.createElement("div");
      price.className = "service-price";
      price.textContent = formatBRL(srv.price);

      top.append(info, price);

      const meta = document.createElement("div");
      meta.className = "service-meta";
      const dur = document.createElement("span");
      dur.textContent = `Duração média: ${srv.duration_minutes} min`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline btn-sm";
      btn.textContent = "Tenho interesse";
      btn.addEventListener("click", () => {
        const barberSelect = document.getElementById("barberSelect");
        if (srv.category === "tattoo") {
          barberSelect.value = TATTOO_PROFESSIONAL;
        } else if (barberSelect.value === TATTOO_PROFESSIONAL) {
          barberSelect.value = "Ederson Mirapalhete (Mano)";
        }
        syncServicesForProfessional(srv.id);
        updateWhatsappPreview();
        document.getElementById("agendar").scrollIntoView({ behavior: "smooth" });
      });

      meta.append(dur, btn);
      card.append(top, meta);
      grid.appendChild(card);
    });
  }

  // ---------- Renderização de Dias (14 dias) e Horários ----------
  function renderDays() {
    const strip = document.getElementById("daysStrip");
    clearEl(strip);

    const now = getBrazilNowParts();
    let firstValidDate = null;

    for (let i = 0; i < 14; i++) {
      const dateStr = addDaysToIso(now.dateStr, i);
      const dow = getWeekdayFromIso(dateStr);
      const isSunday = dow === 0;
      const freeSlots = getAvailableSlotsForDay(dateStr);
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
        statusEl.textContent = "Encerrado";
      } else {
        statusEl.classList.add("free");
        statusEl.textContent = "Aberto";
      }

      btn.append(weekEl, numEl, statusEl);
      btn.addEventListener("click", () => {
        state.selectedDate = dateStr;
        const slots = getAvailableSlotsForDay(dateStr);
        state.selectedTime = slots.length > 0 ? slots[0] : null;
        renderDays();
        renderSlots();
        updateWhatsappPreview();
      });

      strip.appendChild(btn);
    }

    if (!state.selectedDate || getWeekdayFromIso(state.selectedDate) === 0 || getAvailableSlotsForDay(state.selectedDate).length === 0) {
      state.selectedDate = firstValidDate;
    }

    if (state.selectedDate && (!state.selectedTime || isSlotPast(state.selectedDate, state.selectedTime))) {
      const slots = getAvailableSlotsForDay(state.selectedDate);
      state.selectedTime = slots.length > 0 ? slots[0] : null;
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

    label.textContent = `— ${formatDayFull(state.selectedDate)}`;

    TIME_SLOTS.forEach((timeStr) => {
      const past = isSlotPast(state.selectedDate, timeStr);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      btn.textContent = timeStr;
      btn.disabled = past;
      if (past) btn.classList.add("is-busy");
      if (state.selectedTime === timeStr && !past) btn.classList.add("is-selected");

      btn.addEventListener("click", () => {
        state.selectedTime = timeStr;
        renderSlots();
        updateWhatsappPreview();
      });

      grid.appendChild(btn);
    });
  }

  // ---------- Mensagem do WhatsApp + Lembretes ----------
  function getSelectedService() {
    const id = document.getElementById("serviceSelect").value;
    return SERVICES.find((s) => s.id === id) || SERVICES[0];
  }

  function syncServicesForProfessional(preferredServiceId) {
    const barber = document.getElementById("barberSelect").value;
    const category = barber === TATTOO_PROFESSIONAL ? "tattoo" : "barber";
    const select = document.getElementById("serviceSelect");
    const prev = preferredServiceId || select.value;
    const list = SERVICES.filter((s) => s.category === category);

    clearEl(select);
    list.forEach((srv) => {
      const opt = document.createElement("option");
      opt.value = srv.id;
      opt.textContent = `${srv.name} (${srv.duration_minutes} min)`;
      select.appendChild(opt);
    });

    if (list.some((s) => s.id === prev)) {
      select.value = prev;
    }
  }

  function buildWhatsappMessage() {
    const srv = getSelectedService();
    const barber = document.getElementById("barberSelect").value;
    const name = document.getElementById("clientName").value.trim();
    const notes = document.getElementById("clientNotes").value.trim();

    return [
      "Olá! Tenho interesse neste horário na Mano Barbershop — poderia verificar se está disponível?",
      `• Profissional: ${barber}`,
      `• Serviço: ${srv.name}`,
      `• Dia: ${formatDayFull(state.selectedDate)}`,
      `• Horário de interesse: ${state.selectedTime || "A combinar"}`,
      name ? `• Nome: ${name}` : "• Nome: (preencha acima)",
      notes ? `• Observação: ${notes}` : null
    ]
      .filter(Boolean)
      .join("\n");
  }

  function updateWhatsappPreview() {
    const preview = document.getElementById("waPreviewText");
    preview.textContent = buildWhatsappMessage();

    if (state.selectedDate && state.selectedTime && window.ManoCalendar) {
      const srv = getSelectedService();
      const bookingData = {
        service_name: srv.name,
        barber_name: document.getElementById("barberSelect").value,
        booking_date: state.selectedDate,
        booking_time: state.selectedTime,
        duration_minutes: srv.duration_minutes
      };
      document.getElementById("btnGoogleCal").href = window.ManoCalendar.buildGoogleCalendarUrl(bookingData);
      document.getElementById("btnDownloadIcs").onclick = () => window.ManoCalendar.downloadICS(bookingData);
    }
  }

  function handleWhatsappSubmit(event) {
    event.preventDefault();
    const feedback = document.getElementById("bookingFeedback");
    hideNotice(feedback);

    const name = document.getElementById("clientName").value.trim();
    if (!state.selectedDate || !state.selectedTime) {
      setNotice(feedback, "Escolha um dia e um horário antes de enviar pelo WhatsApp.", "is-warn");
      return;
    }
    if (name.length < 2) {
      setNotice(feedback, "Informe seu nome para enviarmos a mensagem certinha no WhatsApp.", "is-warn");
      document.getElementById("clientName").focus();
      return;
    }

    const msg = buildWhatsappMessage();
    const url = `https://wa.me/${SHOP_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setNotice(feedback, "WhatsApp aberto! A equipe vai verificar a disponibilidade e confirmar com você por lá.", "is-ok");
    document.getElementById("reminderActions").classList.remove("hidden");
  }

  // ---------- Feed Oficial do Instagram via Serverless (/api/instagram) ----------
  async function loadInstagramFeed() {
    try {
      const res = await fetch("/api/instagram", { headers: { Accept: "application/json" } });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.configured || data.unavailable) return;

      if (data.profile) {
        const userEl = document.getElementById("instaUsername");
        const statsEl = document.getElementById("instaStats");
        const avatarEl = document.getElementById("instaAvatar");

        if (data.profile.username && userEl) {
          userEl.textContent = `@${data.profile.username}`;
        }
        if (data.profile.followers_count != null && statsEl) {
          const followers = Number(data.profile.followers_count).toLocaleString("pt-BR");
          statsEl.textContent = `${followers} seguidores · Esteio – RS`;
        }
        if (data.profile.profile_picture_url && avatarEl) {
          const img = document.createElement("img");
          img.src = data.profile.profile_picture_url;
          img.alt = "Foto de perfil @manobarber_oficial";
          img.loading = "lazy";
          clearEl(avatarEl);
          avatarEl.appendChild(img);
        }
      }

      if (Array.isArray(data.posts) && data.posts.length > 0) {
        const grid = document.getElementById("instaFeedGrid");
        clearEl(grid);

        data.posts.forEach((post) => {
          const card = document.createElement("a");
          card.className = "insta-card";
          card.href = post.permalink;
          card.target = "_blank";
          card.rel = "noopener noreferrer";

          const mediaWrap = document.createElement("div");
          mediaWrap.className = "insta-post-media";

          const img = document.createElement("img");
          img.src = post.image_url;
          img.alt = post.caption || "Publicação da Mano Barbershop no Instagram";
          img.loading = "lazy";
          mediaWrap.appendChild(img);
          card.appendChild(mediaWrap);

          if (post.caption) {
            const cap = document.createElement("div");
            cap.className = "insta-post-caption";
            cap.textContent = post.caption;
            card.appendChild(cap);
          }

          grid.appendChild(card);
        });
      }
    } catch {
      // Mantém o fallback visual silenciosamente caso o endpoint não esteja disponível localmente
    }
  }

  // ---------- Avaliações Reais do Google via Serverless (/api/reviews) + Carrossel ----------
  async function loadGoogleReviews() {
    try {
      const res = await fetch("/api/reviews", { headers: { Accept: "application/json" } });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.configured || data.unavailable) return;

      const mapsUrl = data.google_maps_uri || "https://maps.app.goo.gl/rQvK6eYVbVnEfx7bA?g_st=ac";

      if (data.rating != null && data.user_rating_count != null) {
        const sub = document.getElementById("reviewsSubtitle");
        if (sub) {
          sub.textContent = `Nota ${Number(data.rating).toFixed(1)} estrelas baseada em ${Number(data.user_rating_count).toLocaleString("pt-BR")} avaliações reais no Google (atualização semanal).`;
        }
        const allBtn = document.getElementById("btnAllGoogleReviews");
        if (allBtn) {
          allBtn.href = mapsUrl;
          allBtn.textContent = `Ver todas as ${Number(data.user_rating_count).toLocaleString("pt-BR")} avaliações no Google Maps ↗`;
        }
      }

      if (Array.isArray(data.reviews) && data.reviews.length > 0) {
        const track = document.getElementById("reviewsTrack");
        clearEl(track);

        data.reviews.forEach((rev) => {
          const card = document.createElement("a");
          card.className = "review-card review-card-link";
          card.href = mapsUrl;
          card.target = "_blank";
          card.rel = "noopener noreferrer";

          const stars = document.createElement("div");
          stars.className = "review-stars";
          const count = Math.min(5, Math.max(1, Number(rev.rating) || 5));
          stars.setAttribute("aria-label", `${count} estrelas`);
          stars.textContent = "★".repeat(count) + "☆".repeat(5 - count);

          const quote = document.createElement("blockquote");
          quote.textContent = `“${rev.text}”`;

          const footer = document.createElement("div");
          footer.className = "review-footer";

          const author = document.createElement("div");
          author.className = "review-author";
          author.textContent = rev.author_name;

          const dateEl = document.createElement("div");
          dateEl.className = "review-date";
          const dateParts = [rev.relative_time, rev.publish_date, "Ver no Google Maps ↗"].filter(Boolean);
          dateEl.textContent = dateParts.join(" · ");

          footer.append(author, dateEl);
          card.append(stars, quote, footer);
          track.appendChild(card);
        });
      }
    } catch {
      // Mantém as 3 avaliações reais verificadas caso o endpoint ainda não esteja configurado
    }
  }

  function initReviewsCarousel() {
    const track = document.getElementById("reviewsTrack");
    const prev = document.getElementById("reviewsPrev");
    const next = document.getElementById("reviewsNext");
    if (!track || !prev || !next) return;

    const getStep = () => {
      const card = track.querySelector(".review-card");
      return card ? card.getBoundingClientRect().width + 16 : 340;
    };

    prev.addEventListener("click", () => {
      track.scrollBy({ left: -getStep(), behavior: "smooth" });
    });
    next.addEventListener("click", () => {
      track.scrollBy({ left: getStep(), behavior: "smooth" });
    });
  }

  // ---------- Carregamento automático de fotos reais em assets/ ----------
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

    document.getElementById("barberSelect").addEventListener("change", () => {
      syncServicesForProfessional();
      updateWhatsappPreview();
    });

    ["serviceSelect", "clientName", "clientNotes"].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener("change", updateWhatsappPreview);
      el.addEventListener("input", updateWhatsappPreview);
    });

    document.getElementById("bookingForm").addEventListener("submit", handleWhatsappSubmit);

    updateOpenStatus();
    setInterval(updateOpenStatus, 60000);
    renderServices();
    syncServicesForProfessional();
    renderDays();
    renderSlots();
    updateNextAvailableText();
    updateWhatsappPreview();
    const copyBtn = document.getElementById("btnCopyAddress");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const addr = "Rua Caxias, 54 — Centro, Esteio – RS, CEP 93260-050";
        try {
          await navigator.clipboard.writeText(addr);
          copyBtn.textContent = "Endereço copiado!";
          setTimeout(() => {
            copyBtn.textContent = "Copiar Endereço";
          }, 2200);
        } catch {
          copyBtn.textContent = addr;
        }
      });
    }

    loadInstagramFeed();
    initReviewsCarousel();
    loadGoogleReviews();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
