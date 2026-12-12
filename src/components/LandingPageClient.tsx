"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  BARBERSHOP,
  FALLBACK_INSTAGRAM_POSTS,
  PROFESSIONALS,
  SERVICES,
  SPACE_HIGHLIGHTS,
  VERIFIED_GOOGLE_REVIEWS,
  type ReviewItem,
  type ServiceItem
} from "@/config/barbershop";
import { buildGoogleCalendarUrl, downloadICS } from "@/lib/calendar";

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAYS_FULL = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const TATTOO_PRO = "Fernando Martins (Tatuador)";

interface InstagramPost {
  id: string;
  image_url: string;
  permalink: string;
  caption?: string;
}

interface InstagramProfile {
  username?: string;
  profile_picture_url?: string | null;
  followers_count?: number | null;
}

function getBrazilNowParts() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BARBERSHOP.timezone,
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

function addDaysToIso(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getWeekdayFromIso(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function formatDateBR(isoDate: string) {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function formatDayFull(isoDate: string) {
  if (!isoDate) return "A combinar";
  return `${WEEKDAYS_FULL[getWeekdayFromIso(isoDate)]}, ${formatDateBR(isoDate)}`;
}

function formatBRL(value: number | null) {
  if (!value || value <= 0) return "A consultar";
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function LandingPageClient() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nowParts, setNowParts] = useState<{ dateStr: string; hour: number; minute: number } | null>(null);

  const [professional, setProfessional] = useState<string>(PROFESSIONALS[0].value);
  const [serviceId, setServiceId] = useState<string>(SERVICES[0].id);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");
  const [clientNotes, setClientNotes] = useState<string>("");
  const [feedback, setFeedback] = useState<{ type: "is-warn" | "is-ok"; text: string } | null>(null);
  const [showReminder, setShowReminder] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  // Feeds dinâmicos (Instagram & Google Reviews)
  const [instaProfile, setInstaProfile] = useState<InstagramProfile | null>(null);
  const [instaPosts, setInstaPosts] = useState<InstagramPost[] | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>(VERIFIED_GOOGLE_REVIEWS);
  const [ratingInfo, setRatingInfo] = useState<{
    rating: number;
    count: number;
    mapsUrl: string;
    weeklySynced: boolean;
  }>({
    rating: BARBERSHOP.rating,
    count: BARBERSHOP.reviewCount,
    mapsUrl: BARBERSHOP.googleMapsUrl,
    weeklySynced: false
  });

  const reviewsTrackRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  // Atualiza horário real de Esteio/RS no cliente (evita hydration mismatch)
  useEffect(() => {
    const refresh = () => setNowParts(getBrazilNowParts());
    refresh();
    const timer = setInterval(refresh, 60000);
    return () => clearInterval(timer);
  }, []);

  // Carrega feeds opcionais das API Routes seguras
  useEffect(() => {
    fetch("/api/instagram", { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.configured && !data.unavailable) {
          if (data.profile) setInstaProfile(data.profile);
          if (Array.isArray(data.posts) && data.posts.length > 0) setInstaPosts(data.posts);
        }
      })
      .catch(() => {});

    fetch("/api/reviews", { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.configured && !data.unavailable) {
          if (data.rating != null && data.user_rating_count != null) {
            setRatingInfo({
              rating: Number(data.rating),
              count: Number(data.user_rating_count),
              mapsUrl: data.google_maps_uri || BARBERSHOP.googleMapsUrl,
              weeklySynced: true
            });
          }
          if (Array.isArray(data.reviews) && data.reviews.length > 0) {
            setReviews(data.reviews);
          }
        }
      })
      .catch(() => {});
  }, []);

  const filteredServices = useMemo(() => {
    const category = professional === TATTOO_PRO ? "tattoo" : "barber";
    return SERVICES.filter((s) => s.category === category);
  }, [professional]);

  useEffect(() => {
    if (!filteredServices.some((s) => s.id === serviceId) && filteredServices[0]) {
      setServiceId(filteredServices[0].id);
    }
  }, [filteredServices, serviceId]);

  const isSlotPast = (dateStr: string, timeStr: string) => {
    if (!nowParts) return false;
    if (dateStr < nowParts.dateStr) return true;
    if (dateStr > nowParts.dateStr) return false;
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m <= nowParts.hour * 60 + nowParts.minute + 15;
  };

  const daysOptions = useMemo(() => {
    if (!nowParts) return [];
    return Array.from({ length: 14 }, (_, i) => {
      const dateStr = addDaysToIso(nowParts.dateStr, i);
      const dow = getWeekdayFromIso(dateStr);
      const isSunday = dow === 0;
      const freeSlots = isSunday ? [] : BARBERSHOP.timeSlots.filter((t) => !isSlotPast(dateStr, t));
      const disabled = isSunday || freeSlots.length === 0;
      const prefix = i === 0 ? "Hoje — " : i === 1 ? "Amanhã — " : "";
      const suffix = isSunday ? " (Domingo — Fechado)" : freeSlots.length === 0 ? " (Encerrado)" : "";
      return {
        dateStr,
        disabled,
        freeSlots,
        label: `${prefix}${WEEKDAYS_FULL[dow]}, ${formatDateBR(dateStr)}${suffix}`,
        shortPrefix: i === 0 ? "Hoje" : i === 1 ? "Amanhã" : `${WEEKDAYS_SHORT[dow]} (${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)})`
      };
    });
  }, [nowParts]);

  useEffect(() => {
    if (daysOptions.length === 0) return;
    const current = daysOptions.find((d) => d.dateStr === selectedDate && !d.disabled);
    const chosenDay = current || daysOptions.find((d) => !d.disabled);
    if (chosenDay && chosenDay.dateStr !== selectedDate) {
      setSelectedDate(chosenDay.dateStr);
    }
  }, [daysOptions, selectedDate]);

  const availableTimes: string[] = useMemo(() => {
    const dayObj = daysOptions.find((d) => d.dateStr === selectedDate);
    return dayObj ? [...dayObj.freeSlots] : [];
  }, [daysOptions, selectedDate]);

  useEffect(() => {
    if (availableTimes.length > 0 && !availableTimes.includes(selectedTime)) {
      setSelectedTime(availableTimes[0]);
    }
  }, [availableTimes, selectedTime]);

  const liveStatus = useMemo(() => {
    if (!nowParts) return { isOpen: false, text: "Verificando horário..." };
    const dow = getWeekdayFromIso(nowParts.dateStr);
    const currentMin = nowParts.hour * 60 + nowParts.minute;
    const isOpen = dow !== 0 && currentMin >= 9 * 60 && currentMin < 21 * 60;
    return {
      isOpen,
      text: isOpen
        ? "Aberto agora · até 21:00"
        : dow === 0
          ? "Fechado agora · Abre seg às 09:00"
          : "Fechado agora · Seg a Sáb 09:00–21:00"
    };
  }, [nowParts]);

  const nextAvailableText = useMemo(() => {
    const first = daysOptions.find((d) => !d.disabled && d.freeSlots.length > 0);
    if (!first) return "Consulte pelo WhatsApp";
    return `${first.shortPrefix} às ${first.freeSlots[0]}`;
  }, [daysOptions]);

  const selectedService: ServiceItem =
    SERVICES.find((s) => s.id === serviceId) || filteredServices[0] || SERVICES[0];

  const whatsappMessage = useMemo(() => {
    const name = clientName.trim();
    const notes = clientNotes.trim();
    return [
      "Olá! Tenho interesse neste horário na Mano Barbershop — poderia verificar se está disponível?",
      `• Profissional: ${professional}`,
      `• Serviço: ${selectedService.name}`,
      `• Dia: ${formatDayFull(selectedDate)}`,
      `• Horário de interesse: ${selectedTime || "A combinar"}`,
      name ? `• Nome: ${name}` : "• Nome: (preencha acima)",
      notes ? `• Observação: ${notes}` : null
    ]
      .filter(Boolean)
      .join("\n");
  }, [professional, selectedService, selectedDate, selectedTime, clientName, clientNotes]);

  const handleSelectServiceCard = (srv: ServiceItem) => {
    if (srv.category === "tattoo") {
      setProfessional(TATTOO_PRO);
    } else if (professional === TATTOO_PRO) {
      setProfessional(PROFESSIONALS[0].value);
    }
    setServiceId(srv.id);
    document.getElementById("agendar")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!selectedDate || !selectedTime) {
      setFeedback({ type: "is-warn", text: "Escolha um dia e um horário antes de enviar pelo WhatsApp." });
      return;
    }
    if (clientName.trim().length < 2) {
      setFeedback({ type: "is-warn", text: "Informe seu nome para enviarmos a mensagem certinha no WhatsApp." });
      nameInputRef.current?.focus();
      return;
    }

    const url = `${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent(whatsappMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setFeedback({
      type: "is-ok",
      text: "WhatsApp aberto! A equipe vai verificar a disponibilidade e confirmar com você por lá."
    });
    setShowReminder(true);
  };

  const scrollReviews = (direction: -1 | 1) => {
    const track = reviewsTrackRef.current;
    if (!track) return;
    const firstCard = track.querySelector<HTMLElement>(".review-card");
    const step = firstCard ? firstCard.getBoundingClientRect().width + 16 : 340;
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(BARBERSHOP.addressFull);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2200);
    } catch {
      setCopiedAddress(false);
    }
  };

  const calendarBooking =
    selectedDate && selectedTime
      ? {
          serviceName: selectedService.name,
          professionalName: professional,
          bookingDate: selectedDate,
          bookingTime: selectedTime,
          durationMinutes: selectedService.durationMinutes
        }
      : null;

  return (
    <>
      {/* Cabeçalho */}
      <header className="site-header">
        <div className="container header-inner">
          <a href="#inicio" className="brand" aria-label="Mano Barbershop — Início">
            <div className="brand-emblem">
              <Image src="/assets/logo.png" alt="Logo Mano Barber Shop" fill sizes="46px" style={{ objectFit: "cover" }} priority />
            </div>
            <div className="brand-text">
              <strong>{BARBERSHOP.name}</strong>
              <span>{BARBERSHOP.since} · {BARBERSHOP.city}</span>
            </div>
          </a>

          <nav className="nav-links" aria-label="Navegação principal">
            <a href="#servicos">Serviços</a>
            <a href="#agendar">Agendar</a>
            <a href="#espaco">O Espaço</a>
            <a href="#avaliacoes">Avaliações</a>
            <a href="#localizacao">Localização</a>
          </nav>

          <div className="header-actions">
            <a href="#agendar" className="btn btn-primary btn-sm">Ver Horários</a>
            <button
              type="button"
              className="menu-toggle"
              aria-label="Abrir menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              ☰
            </button>
          </div>
        </div>

        <nav className={`mobile-nav ${mobileMenuOpen ? "open" : ""}`} aria-label="Menu mobile">
          <a href="#servicos" onClick={() => setMobileMenuOpen(false)}>Serviços</a>
          <a href="#agendar" onClick={() => setMobileMenuOpen(false)}>Horário de Interesse</a>
          <a href="#espaco" onClick={() => setMobileMenuOpen(false)}>O Espaço</a>
          <a href="#avaliacoes" onClick={() => setMobileMenuOpen(false)}>Avaliações</a>
          <a href="#localizacao" onClick={() => setMobileMenuOpen(false)}>Localização</a>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="hero" id="inicio">
          <div className="hero-bg-wrap" aria-hidden="true">
            <Image src="/assets/interior.jpg" alt="" fill sizes="100vw" style={{ objectFit: "cover" }} priority />
          </div>
          <div className="hero-bg-overlay" aria-hidden="true" />

          <div className="container hero-grid">
            <div>
              <div className="eyebrow">{BARBERSHOP.eyebrow}</div>
              <h1>{BARBERSHOP.slogan}</h1>
              <p className="hero-lead">
                Mais que um corte, uma experiência. Com <strong>Ederson Mirapalhete (Mano)</strong>, <strong>Handerson</strong>, <strong>Luis Rosales</strong> e o tatuador <strong>Fernando Martins</strong> no coração de Esteio — escolha o serviço, dia e horário de interesse e pergunte a disponibilidade direto no nosso WhatsApp.
              </p>

              <div className="hero-badges">
                <span className="rating-pill" aria-label={`Nota ${ratingInfo.rating.toFixed(1)} de 5 com ${ratingInfo.count} avaliações no Google`}>
                  <span className="stars" aria-hidden="true">★★★★★</span>
                  <strong>{ratingInfo.rating.toFixed(1)}</strong> ({ratingInfo.count.toLocaleString("pt-BR")} avaliações no Google)
                </span>
                <span className={`status-pill ${nowParts ? (liveStatus.isOpen ? "is-open" : "is-closed") : ""}`}>
                  <span className="dot" aria-hidden="true" />
                  <span>{liveStatus.text}</span>
                </span>
              </div>

              <div className="hero-cta">
                <a href="#agendar" className="btn btn-primary">Escolher Horário de Interesse</a>
                <a
                  href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Vim pelo site da Mano Barbershop e gostaria de verificar horários disponíveis.")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-whatsapp"
                >
                  Falar no WhatsApp
                </a>
              </div>
            </div>

            {/* Oculto no celular (< 768px) via CSS */}
            <aside className="hero-card" aria-label="Informações rápidas da barbearia">
              <div className="hero-card-badge">
                <Image src="/assets/logo.png" alt="Logo oficial Mano Barber Shop — Desde 2018" fill sizes="112px" style={{ objectFit: "cover" }} priority />
              </div>
              <h2>{BARBERSHOP.displayName}</h2>
              <p className="hero-card-sub">{BARBERSHOP.addressShort}</p>
              <ul className="hero-meta-list">
                <li><span>Funcionamento</span><strong>Seg a Sáb · 09h às 21h</strong></li>
                <li><span>Domingo</span><strong>Fechado</strong></li>
                <li><span>Próximo horário</span><strong>{nextAvailableText}</strong></li>
                <li>
                  <span>WhatsApp</span>
                  <strong>
                    <a href={BARBERSHOP.whatsappUrl} target="_blank" rel="noopener noreferrer" className="phone-link">
                      {BARBERSHOP.whatsappDisplay}
                    </a>
                  </strong>
                </li>
                <li>
                  <span>Instagram</span>
                  <strong>
                    <a href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer" className="phone-link">
                      {BARBERSHOP.instagramHandle}
                    </a>
                  </strong>
                </li>
              </ul>
            </aside>
          </div>
        </section>

        {/* Catálogo de Serviços */}
        <section className="section" id="servicos">
          <div className="container">
            <div className="section-head">
              <h2>Serviços</h2>
              <p>Toque em qualquer serviço abaixo para selecionar automaticamente na agenda e enviar pelo WhatsApp.</p>
            </div>
            <div className="services-grid">
              {SERVICES.map((srv) => (
                <article key={srv.id} className="service-card">
                  <div className="service-top">
                    <div>
                      <h3>{srv.name}</h3>
                      <p>{srv.description}</p>
                    </div>
                    <div className="service-price">{formatBRL(srv.price)}</div>
                  </div>
                  <div className="service-meta">
                    <span>Duração média: {srv.durationMinutes} min</span>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => handleSelectServiceCard(srv)}>
                      Tenho interesse
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Horário de Interesse — 1 único card limpo */}
        <section className="section section-alt" id="agendar">
          <div className="container">
            <div className="section-head" style={{ textAlign: "center", marginLeft: "auto", marginRight: "auto" }}>
              <h2>Escolha seu Horário de Interesse</h2>
              <p style={{ marginLeft: "auto", marginRight: "auto" }}>
                Selecione o profissional, o serviço, o dia e o horário desejado. A mensagem vai pronta no WhatsApp para a barbearia verificar a disponibilidade e confirmar com você.
              </p>
            </div>

            <div className="panel booking-single-card">
              <form className="form-grid" onSubmit={handleBookingSubmit} noValidate>
                <div className="field">
                  <label htmlFor="barberSelect">Profissional</label>
                  <select id="barberSelect" value={professional} onChange={(e) => setProfessional(e.target.value)} required>
                    {PROFESSIONALS.map((pro) => (
                      <option key={pro.value} value={pro.value}>{pro.label}</option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="serviceSelect">Serviço</label>
                  <select id="serviceSelect" value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
                    {filteredServices.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} ({srv.durationMinutes} min)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-grid form-grid-2">
                  <div className="field">
                    <label htmlFor="dateSelect">Dia (próximos 14 dias)</label>
                    <select id="dateSelect" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} required>
                      {daysOptions.map((day) => (
                        <option key={day.dateStr} value={day.dateStr} disabled={day.disabled}>
                          {day.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="timeSelect">Horário de interesse</label>
                    <select id="timeSelect" value={selectedTime} onChange={(e) => setSelectedTime(e.target.value)} required>
                      {availableTimes.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="clientName">Seu nome *</label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    id="clientName"
                    placeholder="Ex.: Lucas"
                    minLength={2}
                    maxLength={80}
                    required
                    autoComplete="name"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="clientNotes">Observação (opcional)</label>
                  <textarea
                    id="clientNotes"
                    rows={2}
                    maxLength={300}
                    placeholder="Ex.: degradê na zero, barba alinhada..."
                    value={clientNotes}
                    onChange={(e) => setClientNotes(e.target.value)}
                  />
                </div>

                <div className="wa-preview-box" aria-live="polite">
                  <div className="wa-preview-title">Mensagem pronta para o WhatsApp</div>
                  <pre className="wa-preview-text">{whatsappMessage}</pre>
                </div>

                {feedback && (
                  <div className={`notice-banner ${feedback.type}`} role="alert">
                    {feedback.text}
                  </div>
                )}

                <div className="booking-actions">
                  <button type="submit" className="btn btn-whatsapp">
                    Marcar no WhatsApp
                  </button>
                </div>

                {showReminder && calendarBooking && (
                  <div className="reminder-strip">
                    <span className="reminder-label">
                      Assim que a barbearia confirmar seu horário no WhatsApp, salve o lembrete no seu celular:
                    </span>
                    <div className="calendar-actions">
                      <a
                        href={buildGoogleCalendarUrl(calendarBooking)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline btn-sm"
                      >
                        Google Agenda
                      </a>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadICS(calendarBooking)}>
                        Salvar no Celular (.ics)
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        </section>

        {/* O Espaço */}
        <section className="section" id="espaco">
          <div className="container">
            <div className="section-head">
              <h2>O Espaço Mano Barbershop</h2>
              <p>Ambiente climatizado, acolhedor e familiar no centro de Esteio.</p>
            </div>

            <div className="space-grid">
              {SPACE_HIGHLIGHTS.map((item) => (
                <article key={item.title} className="space-card">
                  <div className="space-photo-slot">
                    <Image src={item.image} alt={item.alt} fill sizes="(max-width: 768px) 100vw, 25vw" style={{ objectFit: "cover" }} />
                  </div>
                  <div className="space-card-body">
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Instagram @manobarber_oficial */}
        <section className="section section-alt" id="instagram">
          <div className="container">
            <div className="section-head">
              <h2>Acompanhe no Instagram</h2>
              <p>Cortes reais, dia a dia da barbearia, novidades e bastidores no perfil oficial <strong>{BARBERSHOP.instagramHandle}</strong>.</p>
            </div>

            <div className="panel">
              <div className="insta-header">
                <div className="brand">
                  <div className="brand-emblem">
                    {instaProfile?.profile_picture_url ? (
                      <img src={instaProfile.profile_picture_url} alt="Foto de perfil @manobarber_oficial" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <Image src="/assets/logo.png" alt="Foto de perfil @manobarber_oficial" fill sizes="46px" style={{ objectFit: "cover" }} />
                    )}
                  </div>
                  <div className="brand-text">
                    <strong>@{instaProfile?.username || "manobarber_oficial"}</strong>
                    <span>
                      {instaProfile?.followers_count
                        ? `${instaProfile.followers_count.toLocaleString("pt-BR")} seguidores · Esteio – RS`
                        : "Esteio – RS · Onde estilo e amizade se encontram"}
                    </span>
                  </div>
                </div>
                <a href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer" className="btn btn-instagram btn-sm">
                  Seguir no Instagram
                </a>
              </div>

              <div className="insta-grid">
                {instaPosts
                  ? instaPosts.map((post) => (
                      <a key={post.id} href={post.permalink} target="_blank" rel="noopener noreferrer" className="insta-card">
                        <div className="insta-post-media">
                          <img src={post.image_url} alt={post.caption || "Publicação da Mano Barbershop"} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        </div>
                        {post.caption && <div className="insta-post-caption">{post.caption}</div>}
                      </a>
                    ))
                  : FALLBACK_INSTAGRAM_POSTS.map((post) => (
                      <a key={post.image} href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer" className="insta-card">
                        <div className="insta-post-media">
                          <Image src={post.image} alt={post.alt} fill sizes="(max-width: 768px) 50vw, 25vw" style={{ objectFit: "cover" }} />
                        </div>
                      </a>
                    ))}
              </div>
            </div>
          </div>
        </section>

        {/* Avaliações Reais no Google (Carrossel sem barra de rolagem) */}
        <section className="section" id="avaliacoes">
          <div className="container">
            <div className="section-head reviews-head-row">
              <div>
                <h2>Avaliações Reais no Google</h2>
                <p>
                  Nota máxima <strong>{ratingInfo.rating.toFixed(1)} estrelas</strong> baseada em{" "}
                  <strong>{ratingInfo.count.toLocaleString("pt-BR")} avaliações</strong> de clientes em Esteio e região
                  {ratingInfo.weeklySynced ? " (atualização semanal)." : "."}
                </p>
              </div>
              <div className="carousel-controls" aria-label="Navegar avaliações">
                <button type="button" className="carousel-btn" aria-label="Avaliação anterior" onClick={() => scrollReviews(-1)}>‹</button>
                <button type="button" className="carousel-btn" aria-label="Próxima avaliação" onClick={() => scrollReviews(1)}>›</button>
              </div>
            </div>

            <div className="reviews-carousel" ref={reviewsTrackRef} tabIndex={0} aria-label="Carrossel de avaliações reais do Google">
              {reviews.map((rev, idx) => {
                const stars = "★".repeat(Math.min(5, Math.max(1, rev.rating)));
                const dateLabel = [rev.relativeTime, rev.publishDate, "Ver avaliação no Google Maps ↗"].filter(Boolean).join(" · ");
                return (
                  <a
                    key={`${rev.authorName}-${idx}`}
                    href={ratingInfo.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="review-card"
                  >
                    <div className="review-stars" aria-label={`${rev.rating} estrelas`}>{stars}</div>
                    <blockquote>“{rev.text}”</blockquote>
                    <div className="review-footer">
                      <div className="review-author">{rev.authorName}</div>
                      <div className="review-date">{dateLabel}</div>
                    </div>
                  </a>
                );
              })}
            </div>

            <div className="reviews-cta-row">
              <a href={ratingInfo.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                Ver todas as {ratingInfo.count.toLocaleString("pt-BR")} avaliações no Google Maps ↗
              </a>
            </div>
          </div>
        </section>

        {/* Tire suas Dúvidas direto no WhatsApp */}
        <section className="section section-alt" id="duvidas">
          <div className="container">
            <div className="panel faq-wa-panel">
              <div className="eyebrow">Atendimento rápido</div>
              <h2 style={{ margin: "0 0 8px", fontFamily: "var(--font-cinzel), Georgia, serif", fontSize: "clamp(1.35rem, 3vw, 1.85rem)" }}>
                Ficou com alguma dúvida?
              </h2>
              <p style={{ margin: "0 0 18px", color: "var(--text-muted)", maxWidth: "58ch" }}>
                Tire suas dúvidas diretamente no WhatsApp da Mano Barbershop — valores, encaixes, formas de pagamento ou orçamento de tatuagem com o Fernando Martins.
              </p>
              <div className="faq-quick-topics">
                <a href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Gostaria de saber os valores dos serviços da Mano Barbershop.")}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                  Consultar valores
                </a>
                <a href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Gostaria de fazer um orçamento de tatuagem com o Fernando Martins.")}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                  Orçamento de tatuagem
                </a>
                <a href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Vocês atendem por encaixe ou somente com horário marcado?")}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                  Encaixe / hora marcada
                </a>
                <a href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Vim pelo site da Mano Barbershop e gostaria de tirar uma dúvida.")}`} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm">
                  Tire sua dúvida no WhatsApp
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Localização & Horários */}
        <section className="section" id="localizacao">
          <div className="container">
            <div className="section-head">
              <h2>Localização &amp; Horários</h2>
              <p>Fácil acesso no Centro de Esteio, com entrada e banheiro acessíveis para cadeirantes.</p>
            </div>

            <div className="location-grid">
              <div className="panel">
                <h3>Endereço &amp; Contato</h3>
                <p style={{ margin: "0 0 12px" }}>
                  <strong>{BARBERSHOP.name}</strong><br />
                  Rua Caxias, 54 — Centro<br />
                  Esteio – RS, CEP 93260-050
                </p>
                <p style={{ margin: "0 0 20px", color: "var(--text-muted)" }}>
                  WhatsApp / Telefone:{" "}
                  <strong>
                    <a href={BARBERSHOP.whatsappUrl} target="_blank" rel="noopener noreferrer" className="phone-link">
                      {BARBERSHOP.whatsappDisplayFull}
                    </a>
                  </strong>
                  <br />
                  Instagram:{" "}
                  <strong>
                    <a href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer" className="phone-link">
                      {BARBERSHOP.instagramHandle}
                    </a>
                  </strong>
                </p>
                <div className="calendar-actions">
                  <a href={BARBERSHOP.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-maps btn-sm">
                    Google Maps
                  </a>
                  <a href={BARBERSHOP.wazeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-waze btn-sm">
                    Abrir no Waze
                  </a>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyAddress}>
                    {copiedAddress ? "Endereço copiado!" : "Copiar Endereço"}
                  </button>
                  <a href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer" className="btn btn-instagram btn-sm">
                    Instagram
                  </a>
                  <a href={BARBERSHOP.whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm">
                    WhatsApp
                  </a>
                </div>
              </div>

              <div className="panel">
                <h3>Horário de Funcionamento</h3>
                <table className="hours-table" aria-label="Horários de funcionamento">
                  <tbody>
                    <tr><td>Segunda-feira</td><td>09:00 – 21:00</td></tr>
                    <tr><td>Terça-feira</td><td>09:00 – 21:00</td></tr>
                    <tr><td>Quarta-feira</td><td>09:00 – 21:00</td></tr>
                    <tr><td>Quinta-feira</td><td>09:00 – 21:00</td></tr>
                    <tr><td>Sexta-feira</td><td>09:00 – 21:00</td></tr>
                    <tr><td>Sábado</td><td>09:00 – 21:00</td></tr>
                    <tr className="is-closed-row"><td>Domingo</td><td>Fechado</td></tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="map-embed-wrap">
              <iframe
                title="Mapa — Mano Barbershop, Rua Caxias, 54, Centro, Esteio - RS"
                src={BARBERSHOP.googleMapsEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>© {new Date().getFullYear()} {BARBERSHOP.name} — {BARBERSHOP.city}. Todos os direitos reservados.</div>
          <div className="footer-links">
            <a href={BARBERSHOP.instagramUrl} target="_blank" rel="noopener noreferrer">Instagram</a>
            <a href={BARBERSHOP.googleMapsUrl} target="_blank" rel="noopener noreferrer">Google Maps</a>
            <a href={BARBERSHOP.whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
      </footer>

      <a
        href={`${BARBERSHOP.whatsappUrl}?text=${encodeURIComponent("Olá! Vim pelo site da Mano Barbershop e gostaria de agendar.")}`}
        target="_blank"
        rel="noopener noreferrer"
        className="whatsapp-float"
        aria-label="Falar no WhatsApp da Mano Barbershop"
      >
        WhatsApp
      </a>
    </>
  );
}
