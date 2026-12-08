/**
 * Painel Administrativo Seguro — Mano Barbershop
 *
 * Princípios de segurança:
 * - Autenticação real via Supabase Auth + verificação `is_admin()` no servidor.
 * - Zero PIN hardcoded no JavaScript.
 * - Zero `innerHTML` com dados do banco (somente `textContent` e criação via DOM).
 * - Proteção contra CSV Injection na exportação para Excel/Google Sheets.
 * - Mensagens de erro genéricas na interface (nunca expõe detalhes SQL/stack trace).
 */

(function () {
  const TIMEZONE = "America/Sao_Paulo";
  const TIME_SLOTS = [
    "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
    "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
    "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
    "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"
  ];
  const PAYMENT_METHODS = ["Pix", "Dinheiro", "Cartão Débito", "Cartão Crédito"];

  const state = {
    period: "today",
    appointments: [],
    blockedSlots: [],
    services: []
  };

  function getTodayBR() {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  function formatDateBR(isoDate) {
    if (!isoDate) return "";
    const [y, m, d] = String(isoDate).split("-");
    return `${d}/${m}/${y}`;
  }

  function formatMoney(val) {
    const num = Number(val || 0);
    return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function showBanner(el, msg, variant) {
    el.className = "notice-banner";
    if (variant) el.classList.add(variant);
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function hideBanner(el) {
    el.classList.add("hidden");
    el.textContent = "";
  }

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  // ---------- Proteção contra CSV Injection ----------
  function safeCsvCell(value) {
    let str = String(value == null ? "" : value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  // ---------- Filtro por Período ----------
  function getPeriodAppointments() {
    const today = getTodayBR();
    const monthPrefix = today.slice(0, 7);
    return state.appointments.filter((a) => {
      if (state.period === "today") return a.booking_date === today;
      if (state.period === "month") return String(a.booking_date).startsWith(monthPrefix);
      return true;
    });
  }

  function getFilteredAppointments() {
    const search = document.getElementById("filterSearch").value.trim().toLowerCase();
    const status = document.getElementById("filterStatus").value;
    const payment = document.getElementById("filterPayment").value;
    const barber = document.getElementById("filterBarber").value;

    return getPeriodAppointments().filter((a) => {
      if (status !== "all" && a.status !== status) return false;
      if (payment !== "all" && a.payment_method !== payment) return false;
      if (barber !== "all" && a.barber_name !== barber) return false;
      if (search) {
        const hay = `${a.client_name} ${a.client_phone} ${a.booking_code} ${a.service_name}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  // ---------- Renderização de KPIs e Quebras ----------
  function renderIndicators() {
    const list = getPeriodAppointments();
    const served = list.filter((a) => a.status === "finalizado");
    const pending = list.filter((a) => a.status === "pendente");
    const cancelled = list.filter((a) => a.status === "cancelado" || a.status === "falta");

    const revenue = served.reduce((sum, a) => sum + Number(a.final_price || 0), 0);
    const ticket = served.length > 0 ? revenue / served.length : 0;
    const pendingVal = pending.reduce((sum, a) => sum + Number(a.final_price || 0), 0);

    document.getElementById("kpiServed").textContent = String(served.length);
    document.getElementById("kpiTicket").textContent = `Ticket médio: ${formatMoney(ticket)}`;
    document.getElementById("kpiRevenue").textContent = formatMoney(revenue);
    document.getElementById("kpiPendingCount").textContent = String(pending.length);
    document.getElementById("kpiPendingValue").textContent = `Previsto: ${formatMoney(pendingVal)}`;
    document.getElementById("kpiCancelled").textContent = String(cancelled.length);

    // Formas de Pagamento
    const payBox = document.getElementById("paymentBreakdown");
    clearEl(payBox);
    PAYMENT_METHODS.forEach((method) => {
      const items = served.filter((a) => a.payment_method === method);
      const total = items.reduce((s, a) => s + Number(a.final_price || 0), 0);
      const pct = revenue > 0 ? ((total / revenue) * 100).toFixed(1) : "0.0";

      const row = document.createElement("div");
      row.className = "breakdown-row";

      const nameEl = document.createElement("strong");
      nameEl.textContent = method;
      const countEl = document.createElement("span");
      countEl.style.color = "var(--text-muted)";
      countEl.textContent = `${items.length} atend. (${pct}%)`;
      const valEl = document.createElement("strong");
      valEl.style.color = "var(--gold)";
      valEl.textContent = formatMoney(total);

      row.append(nameEl, countEl, valEl);
      payBox.appendChild(row);
    });

    // Divisão por Barbeiro
    const barberBox = document.getElementById("barberBreakdown");
    clearEl(barberBox);
    const barbers = ["Ederson Mirapalhete (Mano)", "Handerson", "Luis Rosales", "Sem preferência"];
    barbers.forEach((bName) => {
      const items = served.filter((a) => a.barber_name === bName);
      const total = items.reduce((s, a) => s + Number(a.final_price || 0), 0);

      const row = document.createElement("div");
      row.className = "breakdown-row";

      const nameEl = document.createElement("strong");
      nameEl.textContent = bName;
      const countEl = document.createElement("span");
      countEl.style.color = "var(--text-muted)";
      countEl.textContent = `${items.length} atend.`;
      const valEl = document.createElement("strong");
      valEl.style.color = "var(--gold)";
      valEl.textContent = formatMoney(total);

      row.append(nameEl, countEl, valEl);
      barberBox.appendChild(row);
    });
  }

  // ---------- Renderização da Tabela de Atendimentos ----------
  function renderAppointmentsTable() {
    const tbody = document.getElementById("appointmentsTbody");
    clearEl(tbody);

    const rows = getFilteredAppointments();
    if (rows.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.style.color = "var(--text-dim)";
      td.style.textAlign = "center";
      td.textContent = "Nenhum atendimento encontrado para os filtros selecionados.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    rows.forEach((a) => {
      const tr = document.createElement("tr");

      // Data / Hora
      const tdDate = document.createElement("td");
      const strongDate = document.createElement("strong");
      strongDate.textContent = `${formatDateBR(a.booking_date)} · ${a.booking_time}`;
      const codeSub = document.createElement("div");
      codeSub.style.fontSize = "0.76rem";
      codeSub.style.color = "var(--text-dim)";
      codeSub.textContent = a.booking_code;
      tdDate.append(strongDate, codeSub);

      // Cliente
      const tdClient = document.createElement("td");
      const cName = document.createElement("strong");
      cName.textContent = a.client_name;
      const cPhone = document.createElement("div");
      cPhone.style.fontSize = "0.78rem";
      cPhone.style.color = "var(--text-muted)";
      cPhone.textContent = window.ManoBackend.formatPhoneDisplay(a.client_phone);
      tdClient.append(cName, cPhone);
      if (a.notes) {
        const cNote = document.createElement("div");
        cNote.style.fontSize = "0.75rem";
        cNote.style.color = "var(--gold)";
        cNote.textContent = `Obs: ${a.notes}`;
        tdClient.appendChild(cNote);
      }

      // Serviço / Barbeiro
      const tdService = document.createElement("td");
      const sName = document.createElement("div");
      sName.textContent = a.service_name;
      const bName = document.createElement("div");
      bName.style.fontSize = "0.78rem";
      bName.style.color = "var(--text-dim)";
      bName.textContent = a.barber_name;
      tdService.append(sName, bName);

      // Valor
      const tdVal = document.createElement("td");
      tdVal.textContent = formatMoney(a.final_price);

      // Status / Pagamento
      const tdStatus = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `badge badge-${a.status}`;
      badge.textContent = a.status;
      tdStatus.appendChild(badge);
      if (a.payment_method) {
        const pSub = document.createElement("div");
        pSub.style.fontSize = "0.76rem";
        pSub.style.color = "var(--text-muted)";
        pSub.style.marginTop = "4px";
        pSub.textContent = a.payment_method;
        tdStatus.appendChild(pSub);
      }

      // Ações
      const tdActions = document.createElement("td");
      const actions = document.createElement("div");
      actions.className = "row-actions";

      if (a.status === "pendente") {
        const btnFin = document.createElement("button");
        btnFin.type = "button";
        btnFin.className = "btn btn-primary btn-xs";
        btnFin.textContent = "Finalizar";
        btnFin.addEventListener("click", () => openFinalizeModal(a));
        actions.appendChild(btnFin);

        const btnCancel = document.createElement("button");
        btnCancel.type = "button";
        btnCancel.className = "btn btn-danger btn-xs";
        btnCancel.textContent = "Cancelar";
        btnCancel.addEventListener("click", () => updateAppointmentStatus(a.id, "cancelado"));
        actions.appendChild(btnCancel);

        const btnNoShow = document.createElement("button");
        btnNoShow.type = "button";
        btnNoShow.className = "btn btn-ghost btn-xs";
        btnNoShow.textContent = "Falta";
        btnNoShow.addEventListener("click", () => updateAppointmentStatus(a.id, "falta"));
        actions.appendChild(btnNoShow);
      }

      const cleanPhone = String(a.client_phone || "").replace(/\D/g, "");
      if (cleanPhone.length >= 10) {
        const waNum = cleanPhone.startsWith("55") ? cleanPhone : `55${cleanPhone}`;
        const msg = `Olá, ${a.client_name}! Passando para lembrar do seu horário na Mano Barbershop: ${a.service_name} com ${a.barber_name} no dia ${formatDateBR(a.booking_date)} às ${a.booking_time}. Rua Caxias, 54 — Centro, Esteio.`;
        const waLink = document.createElement("a");
        waLink.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
        waLink.target = "_blank";
        waLink.rel = "noopener noreferrer";
        waLink.className = "btn btn-whatsapp btn-xs";
        waLink.textContent = "WhatsApp";
        actions.appendChild(waLink);
      }

      tdActions.appendChild(actions);
      tr.append(tdDate, tdClient, tdService, tdVal, tdStatus, tdActions);
      tbody.appendChild(tr);
    });
  }

  // ---------- Renderização de Bloqueio de Horários ----------
  function renderBlockSlots() {
    const grid = document.getElementById("adminBlockSlotsGrid");
    clearEl(grid);
    const dateStr = document.getElementById("blockDate").value;
    const barber = document.getElementById("blockBarber").value;
    if (!dateStr) return;

    TIME_SLOTS.forEach((timeStr) => {
      const existing = state.blockedSlots.find(
        (b) => b.block_date === dateStr && b.block_time === timeStr && b.barber_name === barber
      );

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn admin-slot-btn";
      btn.textContent = existing ? `${timeStr} (Bloq.)` : timeStr;
      if (existing) btn.classList.add("is-blocked");

      btn.addEventListener("click", () => toggleBlockSlot(dateStr, timeStr, barber, existing));
      grid.appendChild(btn);
    });
  }

  async function toggleBlockSlot(dateStr, timeStr, barber, existing) {
    const client = window.ManoBackend.getClient();
    const banner = document.getElementById("adminGlobalFeedback");
    hideBanner(banner);

    try {
      if (existing) {
        const { error } = await client.from("blocked_slots").delete().eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await client.from("blocked_slots").insert({
          barber_name: barber,
          block_date: dateStr,
          block_time: timeStr,
          reason: "Bloqueado pelo painel"
        });
        if (error) throw error;
      }
      await loadAllAdminData();
    } catch {
      showBanner(banner, "Não foi possível atualizar o bloqueio de horário.", "is-error");
    }
  }

  // ---------- Base de Clientes ----------
  function renderClientsBase() {
    const tbody = document.getElementById("clientsTbody");
    clearEl(tbody);

    const map = new Map();
    state.appointments.forEach((a) => {
      const phone = String(a.client_phone || "").replace(/\D/g, "");
      if (!phone) return;
      const cur = map.get(phone) || {
        name: a.client_name,
        phone,
        visits: 0,
        lastDate: "",
        totalSpent: 0
      };
      if (a.status === "finalizado") {
        cur.visits += 1;
        cur.totalSpent += Number(a.final_price || 0);
      }
      if (!cur.lastDate || a.booking_date > cur.lastDate) {
        cur.lastDate = a.booking_date;
        cur.name = a.client_name;
      }
      map.set(phone, cur);
    });

    const clients = Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
    if (clients.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.style.textAlign = "center";
      td.style.color = "var(--text-dim)";
      td.textContent = "Nenhum cliente registrado ainda.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    clients.forEach((c) => {
      const tr = document.createElement("tr");
      const tdName = document.createElement("td");
      tdName.textContent = c.name;
      const tdPhone = document.createElement("td");
      tdPhone.textContent = window.ManoBackend.formatPhoneDisplay(c.phone);
      const tdVisits = document.createElement("td");
      tdVisits.textContent = String(c.visits);
      const tdLast = document.createElement("td");
      tdLast.textContent = formatDateBR(c.lastDate);
      const tdSpent = document.createElement("td");
      tdSpent.textContent = formatMoney(c.totalSpent);

      const tdWa = document.createElement("td");
      const waNum = c.phone.startsWith("55") ? c.phone : `55${c.phone}`;
      const a = document.createElement("a");
      a.href = `https://wa.me/${waNum}`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "btn btn-whatsapp btn-xs";
      a.textContent = "WhatsApp";
      tdWa.appendChild(a);

      tr.append(tdName, tdPhone, tdVisits, tdLast, tdSpent, tdWa);
      tbody.appendChild(tr);
    });
  }

  // ---------- Gestão de Serviços & Valores ----------
  function renderServicesAdmin() {
    const tbody = document.getElementById("servicesAdminTbody");
    const manualSelect = document.getElementById("manualService");
    clearEl(tbody);
    clearEl(manualSelect);

    state.services.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = `${s.name} (${formatMoney(s.price)})`;
      manualSelect.appendChild(opt);

      const tr = document.createElement("tr");
      const tdName = document.createElement("td");
      tdName.textContent = s.name;

      const tdDur = document.createElement("td");
      const inDur = document.createElement("input");
      inDur.type = "number";
      inDur.min = "10";
      inDur.max = "240";
      inDur.value = String(s.duration_minutes);
      inDur.style.width = "90px";
      tdDur.appendChild(inDur);

      const tdPrice = document.createElement("td");
      const inPrice = document.createElement("input");
      inPrice.type = "number";
      inPrice.min = "0";
      inPrice.step = "0.50";
      inPrice.value = String(s.price);
      inPrice.style.width = "110px";
      tdPrice.appendChild(inPrice);

      const tdActive = document.createElement("td");
      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.checked = Boolean(s.active);
      tdActive.appendChild(chk);

      const tdSave = document.createElement("td");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline btn-xs";
      btn.textContent = "Salvar";
      btn.addEventListener("click", async () => {
        const client = window.ManoBackend.getClient();
        const banner = document.getElementById("adminGlobalFeedback");
        try {
          const { error } = await client
            .from("services")
            .update({
              duration_minutes: Number(inDur.value),
              price: Number(inPrice.value),
              active: chk.checked,
              updated_at: new Date().toISOString()
            })
            .eq("id", s.id);
          if (error) throw error;
          showBanner(banner, `Serviço "${s.name}" atualizado com sucesso.`, "is-ok");
          await loadAllAdminData();
        } catch {
          showBanner(banner, "Não foi possível salvar o serviço.", "is-error");
        }
      });
      tdSave.appendChild(btn);

      tr.append(tdName, tdDur, tdPrice, tdActive, tdSave);
      tbody.appendChild(tr);
    });
  }

  // ---------- Ações de Atendimento ----------
  function openFinalizeModal(a) {
    document.getElementById("finalizeId").value = a.id;
    document.getElementById("finalizeSummary").textContent = `${a.client_name} — ${a.service_name} (${formatDateBR(a.booking_date)} às ${a.booking_time})`;
    document.getElementById("finalizePrice").value = String(a.final_price || a.base_price || 0);
    openModal("finalizeModal");
  }

  async function handleFinalizeSubmit(e) {
    e.preventDefault();
    const id = document.getElementById("finalizeId").value;
    const payment = document.getElementById("finalizePayment").value;
    const price = Number(document.getElementById("finalizePrice").value);
    const client = window.ManoBackend.getClient();
    const banner = document.getElementById("adminGlobalFeedback");

    try {
      const { error } = await client
        .from("appointments")
        .update({
          status: "finalizado",
          payment_method: payment,
          final_price: price,
          updated_at: new Date().toISOString()
        })
        .eq("id", id);
      if (error) throw error;
      closeModal("finalizeModal");
      showBanner(banner, "Atendimento finalizado e lançado no caixa.", "is-ok");
      await loadAllAdminData();
    } catch {
      showBanner(banner, "Erro ao finalizar o atendimento.", "is-error");
    }
  }

  async function updateAppointmentStatus(id, newStatus) {
    const client = window.ManoBackend.getClient();
    const banner = document.getElementById("adminGlobalFeedback");
    try {
      const { error } = await client
        .from("appointments")
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
      showBanner(banner, `Status atualizado para "${newStatus}".`, "is-ok");
      await loadAllAdminData();
    } catch {
      showBanner(banner, "Não foi possível atualizar o status.", "is-error");
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    const client = window.ManoBackend.getClient();
    const banner = document.getElementById("adminGlobalFeedback");

    const serviceId = document.getElementById("manualService").value;
    const srv = state.services.find((s) => s.id === serviceId);
    const status = document.getElementById("manualStatus").value;
    const payment = status === "finalizado" ? document.getElementById("manualPayment").value : null;
    const price = Number(document.getElementById("manualPrice").value);
    const code = "MANO-" + Math.random().toString(16).slice(2, 8).toUpperCase();

    try {
      const { error } = await client.from("appointments").insert({
        booking_code: code,
        client_name: document.getElementById("manualName").value.trim(),
        client_phone: document.getElementById("manualPhone").value.replace(/\D/g, ""),
        service_id: serviceId,
        service_name: srv ? srv.name : "Serviço",
        barber_name: document.getElementById("manualBarber").value,
        booking_date: document.getElementById("manualDate").value,
        booking_time: document.getElementById("manualTime").value,
        status,
        payment_method: payment,
        base_price: srv ? Number(srv.price) : price,
        final_price: price,
        notes: document.getElementById("manualNotes").value.trim() || null,
        source: "manual"
      });
      if (error) throw error;
      closeModal("manualModal");
      document.getElementById("manualForm").reset();
      showBanner(banner, "Atendimento manual registrado com sucesso.", "is-ok");
      await loadAllAdminData();
    } catch {
      showBanner(banner, "Não foi possível salvar o atendimento. Verifique se o horário já está ocupado.", "is-error");
    }
  }

  // ---------- Exportação CSV Segura ----------
  function exportCsv() {
    const rows = getFilteredAppointments();
    const headers = [
      "Codigo", "Data", "Horario", "Cliente", "WhatsApp",
      "Servico", "Barbeiro", "Status", "Forma_Pagamento", "Valor_Final", "Origem", "Observacao"
    ];
    const lines = [headers.map(safeCsvCell).join(";")];
    rows.forEach((a) => {
      lines.push([
        a.booking_code,
        formatDateBR(a.booking_date),
        a.booking_time,
        a.client_name,
        a.client_phone,
        a.service_name,
        a.barber_name,
        a.status,
        a.payment_method || "",
        Number(a.final_price || 0).toFixed(2).replace(".", ","),
        a.source || "",
        a.notes || ""
      ].map(safeCsvCell).join(";"));
    });

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mano-barbershop-relatorio-${getTodayBR()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Carregamento & Autenticação ----------
  async function loadAllAdminData() {
    const client = window.ManoBackend.getClient();
    const banner = document.getElementById("adminGlobalFeedback");

    try {
      const [appRes, blkRes, srvRes] = await Promise.all([
        client.from("appointments").select("*").order("booking_date", { ascending: false }).order("booking_time", { ascending: false }).limit(1000),
        client.from("blocked_slots").select("*").order("block_date", { ascending: true }),
        client.from("services").select("*").order("sort_order", { ascending: true })
      ]);

      if (appRes.error || blkRes.error || srvRes.error) {
        throw appRes.error || blkRes.error || srvRes.error;
      }

      state.appointments = appRes.data || [];
      state.blockedSlots = blkRes.data || [];
      state.services = srvRes.data || [];

      renderIndicators();
      renderAppointmentsTable();
      renderBlockSlots();
      renderClientsBase();
      renderServicesAdmin();
    } catch {
      showBanner(banner, "Erro ao carregar dados do servidor. Tente atualizar.", "is-error");
    }
  }

  async function verifyAdminSession() {
    const client = window.ManoBackend.getClient();
    const configNotice = document.getElementById("adminConfigNotice");
    const btnLogin = document.getElementById("btnLogin");

    if (!client) {
      btnLogin.disabled = true;
      showBanner(
        configNotice,
        "Supabase ainda não configurado. Crie o arquivo config.js (baseado em config.example.js) e execute supabase/schema.sql conforme SECURITY.md.",
        "is-warn"
      );
      return;
    }

    const { data: { session } } = await client.auth.getSession();
    if (!session) {
      showLoginView();
      return;
    }

    const { data: isAdmin, error } = await client.rpc("is_admin");
    if (error || !isAdmin) {
      await client.auth.signOut();
      showLoginView();
      showBanner(
        document.getElementById("loginFeedback"),
        "Esta conta não possui permissão de administrador.",
        "is-error"
      );
      return;
    }

    document.getElementById("adminUserLabel").textContent = session.user.email || "Admin";
    document.getElementById("loginSection").classList.add("hidden");
    document.getElementById("dashboardSection").classList.remove("hidden");
    document.getElementById("btnLogout").classList.remove("hidden");
    await loadAllAdminData();
  }

  function showLoginView() {
    document.getElementById("loginSection").classList.remove("hidden");
    document.getElementById("dashboardSection").classList.add("hidden");
    document.getElementById("btnLogout").classList.add("hidden");
    document.getElementById("adminUserLabel").textContent = "";
  }

  async function handleLogin(e) {
    e.preventDefault();
    const feedback = document.getElementById("loginFeedback");
    hideBanner(feedback);

    const client = window.ManoBackend.getClient();
    if (!client) return;

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const btn = document.getElementById("btnLogin");
    btn.disabled = true;
    btn.textContent = "Verificando...";

    try {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        showBanner(feedback, "E-mail ou senha inválidos.", "is-error");
        return;
      }
      await verifyAdminSession();
    } catch {
      showBanner(feedback, "Não foi possível realizar o login agora.", "is-error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Entrar no Painel";
    }
  }

  // ---------- Inicialização ----------
  function init() {
    const today = getTodayBR();
    document.getElementById("blockDate").value = today;
    document.getElementById("manualDate").value = today;

    const manualTime = document.getElementById("manualTime");
    TIME_SLOTS.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      manualTime.appendChild(opt);
    });

    // Abas
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        const tab = btn.dataset.tab;
        ["overview", "blocks", "clients", "services"].forEach((id) => {
          document.getElementById(`tab-${id}`).classList.toggle("hidden", id !== tab);
        });
      });
    });

    // Período
    document.querySelectorAll(".period-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".period-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.period = btn.dataset.period;
        renderIndicators();
        renderAppointmentsTable();
      });
    });

    // Filtros
    ["filterSearch", "filterStatus", "filterPayment", "filterBarber"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderAppointmentsTable);
      document.getElementById(id).addEventListener("change", renderAppointmentsTable);
    });

    document.getElementById("blockDate").addEventListener("change", renderBlockSlots);
    document.getElementById("blockBarber").addEventListener("change", renderBlockSlots);

    document.getElementById("manualStatus").addEventListener("change", (e) => {
      document.getElementById("manualPaymentWrap").classList.toggle("hidden", e.target.value !== "finalizado");
    });

    document.getElementById("manualService").addEventListener("change", (e) => {
      const srv = state.services.find((s) => s.id === e.target.value);
      if (srv) document.getElementById("manualPrice").value = String(srv.price);
    });

    document.getElementById("btnOpenManualModal").addEventListener("click", () => {
      const srv = state.services[0];
      if (srv) document.getElementById("manualPrice").value = String(srv.price);
      openModal("manualModal");
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });

    document.getElementById("loginForm").addEventListener("submit", handleLogin);
    document.getElementById("finalizeForm").addEventListener("submit", handleFinalizeSubmit);
    document.getElementById("manualForm").addEventListener("submit", handleManualSubmit);
    document.getElementById("btnExportCsv").addEventListener("click", exportCsv);
    document.getElementById("btnRefresh").addEventListener("click", loadAllAdminData);
    document.getElementById("btnLogout").addEventListener("click", async () => {
      const client = window.ManoBackend.getClient();
      if (client) await client.auth.signOut();
      showLoginView();
    });

    verifyAdminSession();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
