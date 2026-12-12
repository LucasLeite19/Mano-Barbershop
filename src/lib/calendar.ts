import { BARBERSHOP } from "@/config/barbershop";

export interface CalendarBooking {
  serviceName: string;
  professionalName: string;
  bookingDate: string; // YYYY-MM-DD
  bookingTime: string; // HH:mm
  durationMinutes: number;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parseStartEnd(dateStr: string, timeStr: string, durationMinutes: number) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  const duration = durationMinutes > 0 ? durationMinutes : 40;

  const startTotal = hour * 60 + minute;
  const endTotal = startTotal + duration;
  const endHour = Math.floor(endTotal / 60);
  const endMinute = endTotal % 60;

  return {
    startCompact: `${year}${pad(month)}${pad(day)}T${pad(hour)}${pad(minute)}00`,
    endCompact: `${year}${pad(month)}${pad(day)}T${pad(endHour)}${pad(endMinute)}00`
  };
}

function escapeICS(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function buildGoogleCalendarUrl(booking: CalendarBooking): string {
  const { startCompact, endCompact } = parseStartEnd(
    booking.bookingDate,
    booking.bookingTime,
    booking.durationMinutes
  );

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${BARBERSHOP.name} — ${booking.serviceName}`,
    dates: `${startCompact}/${endCompact}`,
    ctz: BARBERSHOP.timezone,
    location: `${BARBERSHOP.name} — ${BARBERSHOP.addressFull}`,
    details: [
      `Serviço: ${booking.serviceName}`,
      `Profissional: ${booking.professionalName}`,
      `WhatsApp da barbearia: ${BARBERSHOP.whatsappDisplayFull}`,
      "Chegue com 5 a 10 minutos de antecedência."
    ].join("\n")
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadICS(booking: CalendarBooking): void {
  const { startCompact, endCompact } = parseStartEnd(
    booking.bookingDate,
    booking.bookingTime,
    booking.durationMinutes
  );

  const now = new Date();
  const dtstamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const uid = `${booking.bookingDate}-${booking.bookingTime.replace(":", "")}@manobarbershop`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mano Barbershop//Agendamento//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    `TZID:${BARBERSHOP.timezone}`,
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
    `DTSTART;TZID=${BARBERSHOP.timezone}:${startCompact}`,
    `DTEND;TZID=${BARBERSHOP.timezone}:${endCompact}`,
    `SUMMARY:${escapeICS(`${BARBERSHOP.name} — ${booking.serviceName}`)}`,
    `LOCATION:${escapeICS(`${BARBERSHOP.name} — ${BARBERSHOP.addressFull}`)}`,
    `DESCRIPTION:${escapeICS(`Serviço: ${booking.serviceName}\nProfissional: ${booking.professionalName}\nWhatsApp: ${BARBERSHOP.whatsappDisplayFull}`)}`,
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

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mano-barbershop-${booking.bookingDate}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
