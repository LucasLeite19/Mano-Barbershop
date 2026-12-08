/**
 * Gerador de Lembretes de Agenda — Google Calendar & Arquivo .ics (RFC 5545)
 * Inclui dois alarmes automáticos: 1 hora antes e 30 minutos antes.
 * Fuso horário fixo: America/Sao_Paulo.
 */

(function () {
  const SHOP_LOCATION = "Mano Barbershop — Rua Caxias, 54, Centro, Esteio - RS, CEP 93260-050";
  const SHOP_WHATSAPP = "+55 51 98535-3015";
  const TIMEZONE = "America/Sao_Paulo";

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function parseStartEnd(dateStr, timeStr, durationMinutes) {
    const [year, month, day] = String(dateStr).split("-").map(Number);
    const [hour, minute] = String(timeStr).split(":").map(Number);
    const duration = Number(durationMinutes) > 0 ? Number(durationMinutes) : 40;

    const startTotal = hour * 60 + minute;
    const endTotal = startTotal + duration;
    const endHour = Math.floor(endTotal / 60);
    const endMinute = endTotal % 60;

    const startCompact = `${year}${pad(month)}${pad(day)}T${pad(hour)}${pad(minute)}00`;
    const endCompact = `${year}${pad(month)}${pad(day)}T${pad(endHour)}${pad(endMinute)}00`;
    return { startCompact, endCompact };
  }

  function escapeICS(text) {
    return String(text || "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }

  function buildGoogleCalendarUrl(booking) {
    const { startCompact, endCompact } = parseStartEnd(
      booking.booking_date,
      booking.booking_time,
      booking.duration_minutes || 40
    );

    const title = `Mano Barbershop — ${booking.service_name}`;
    const detailsLines = [
      `Serviço: ${booking.service_name}`,
      `Profissional: ${booking.barber_name}`,
      booking.booking_code ? `Código da reserva: ${booking.booking_code}` : null,
      `WhatsApp da barbearia: ${SHOP_WHATSAPP}`,
      "Chegue com 5 a 10 minutos de antecedência."
    ].filter(Boolean);

    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      dates: `${startCompact}/${endCompact}`,
      ctz: TIMEZONE,
      location: SHOP_LOCATION,
      details: detailsLines.join("\n")
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function buildICSContent(booking) {
    const { startCompact, endCompact } = parseStartEnd(
      booking.booking_date,
      booking.booking_time,
      booking.duration_minutes || 40
    );

    const now = new Date();
    const dtstamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const uid = `${(booking.booking_code || Date.now()).toString().replace(/[^A-Za-z0-9-]/g, "")}@manobarbershop`;

    const summary = escapeICS(`Mano Barbershop — ${booking.service_name}`);
    const description = escapeICS(
      [
        `Serviço: ${booking.service_name}`,
        `Profissional: ${booking.barber_name}`,
        booking.booking_code ? `Código: ${booking.booking_code}` : null,
        `WhatsApp: ${SHOP_WHATSAPP}`,
        "Endereço: Rua Caxias, 54 — Centro, Esteio - RS"
      ]
        .filter(Boolean)
        .join("\n")
    );

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Mano Barbershop//Agendamento Online//PT-BR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VTIMEZONE",
      `TZID:${TIMEZONE}`,
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:-0300",
      "TZOFFSETTO:-0300",
      "TZNAME:BRT",
      "END:STANDARD",
      "END:VTIMEZONE",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=${TIMEZONE}:${startCompact}`,
      `DTEND;TZID=${TIMEZONE}:${endCompact}`,
      `SUMMARY:${summary}`,
      `LOCATION:${escapeICS(SHOP_LOCATION)}`,
      `DESCRIPTION:${description}`,
      "STATUS:CONFIRMED",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Lembrete Mano Barbershop: seu horário é em 1 hora!",
      "TRIGGER:-PT60M",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Lembrete Mano Barbershop: seu horário é em 30 minutos!",
      "TRIGGER:-PT30M",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];

    return lines.join("\r\n");
  }

  function downloadICS(booking) {
    const content = buildICSContent(booking);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeCode = String(booking.booking_code || booking.booking_date || "agendamento").replace(/[^A-Za-z0-9_-]/g, "");
    link.href = url;
    link.download = `mano-barbershop-${safeCode}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.ManoCalendar = {
    buildGoogleCalendarUrl,
    buildICSContent,
    downloadICS
  };
})();
