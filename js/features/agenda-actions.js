import { agendaClock } from '../agenda.js';

const icsText = value => value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n')
  .replace(/[;,]/g, character => '\\' + character);
const compactDate = value => value.replace(/[-:]/g, '');

function utcTime(date, time) {
  const local = `${date}T${time}`;
  const wallTime = Date.parse(local + 'Z');
  // Compare the requested civil time with the same instant in Santiago.
  const offset = Date.parse(agendaClock(new Date(wallTime)) + 'Z') - wallTime;
  const firstGuess = wallTime - offset;
  const correction = wallTime - Date.parse(agendaClock(new Date(firstGuess)) + 'Z');
  const instant = new Date(firstGuess + correction);
  return agendaClock(instant) === local ? compactDate(instant.toISOString().replace(/\.\d+Z$/, 'Z')) : '';
}

function calendarDates(event) {
  if (!event.startDate || (event.endDate && event.endDate < event.startDate)) return [];
  const endDate = event.endDate || event.startDate;
  if (!event.startTime && !event.endTime) {
    const end = new Date(Date.parse(endDate + 'T00:00Z') + 86_400_000).toISOString().slice(0, 10);
    return ['DTSTART;VALUE=DATE:' + compactDate(event.startDate), 'DTEND;VALUE=DATE:' + compactDate(end)];
  }
  if (!event.startTime) return [];
  const start = utcTime(event.startDate, event.startTime);
  const end = event.endTime && utcTime(endDate, event.endTime);
  if (!start || (event.endTime && (!end || end < start))) return [];
  return ['DTSTART:' + start, ...(end && end > start ? ['DTEND:' + end] : [])];
}

function foldLine(line) {
  const encoder = new TextEncoder();
  let size = 0;
  let folded = '';
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      folded += '\r\n ';
      size = 1;
    }
    folded += character;
    size += bytes;
  }
  return folded;
}

function calendarFile(event, dates) {
  const fields = {
    SUMMARY: event.title,
    DESCRIPTION: event.description || event.summary,
    LOCATION: [event.location, event.city].filter(Boolean).join(' · '),
  };
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Espacio Arquitecta//Agenda//ES', 'BEGIN:VEVENT',
    'UID:' + event.id + '@' + location.host,
    'DTSTAMP:' + compactDate(new Date().toISOString().replace(/\.\d+Z$/, 'Z')),
    ...dates,
    ...Object.entries(fields).filter(([, value]) => value).map(([key, value]) => key + ':' + icsText(value)),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldLine).join('\r\n');
}

export function canAddToCalendar(event) {
  return calendarDates(event).length > 0;
}

export function initActivityActions(root, event) {
  const url = new URL(location.href);
  url.hash = '#/actividad/' + event.id;
  const data = { title: event.title, url: url.href };
  const feedback = root.querySelector('#agenda-share-status');
  const whatsapp = root.querySelector('#agenda-whatsapp');
  whatsapp.href = 'https://wa.me/?text=' + encodeURIComponent(event.title + '\n' + data.url);

  const field = root.querySelector('#agenda-copy-fallback');
  root.querySelector('#agenda-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(data.url);
      feedback.textContent = 'Enlace copiado.';
    } catch {
      field.hidden = false;
      const input = field.querySelector('input');
      input.value = data.url;
      input.focus();
      input.select();
      feedback.textContent = 'Selecciona y copia el enlace.';
    }
  });

  const nativeShare = root.querySelector('#agenda-native-share');
  if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(data))) {
    nativeShare.hidden = false;
    nativeShare.addEventListener('click', async () => {
      try {
        await navigator.share(data);
      } catch (error) {
        if (error.name !== 'AbortError') feedback.textContent = 'No se pudo compartir. Puedes copiar el enlace.';
      }
    });
  }

  root.querySelector('#agenda-calendar')?.addEventListener('click', () => {
    const file = new Blob([calendarFile(event, calendarDates(event))], { type: 'text/calendar;charset=utf-8' });
    const downloadUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = event.id + '.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  });
}
