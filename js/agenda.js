import { driveImageUrl } from './catalog.js';

const chileClock = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const text = value => typeof value === 'string' ? value.trim() : '';
const statusKey = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, '_');

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : '';
}

function time(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '';
}

function externalUrl(value) {
  try {
    const url = new URL(text(value));
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // La URL es opcional.
  }
  return '';
}

export function normalizeAgendaRows(rows) {
  const events = new Map();
  for (const row of rows) {
    const id = text(row?.id);
    const title = text(row?.titulo);
    if (!/^[\w-]+$/.test(id) || !title || events.has(id)) continue;

    const image = externalUrl(row.imagen_url);
    events.set(id, {
      id, title,
      summary: text(row.resumen),
      description: text(row.descripcion),
      type: text(row.tipo),
      startDate: date(row.fecha_inicio),
      startTime: time(row.hora_inicio),
      endDate: date(row.fecha_fin),
      endTime: time(row.hora_fin),
      modality: text(row.modalidad),
      location: text(row.ubicacion),
      city: text(row.ciudad),
      organizer: text(row.organizador),
      image: image ? driveImageUrl(new URL(image)) : '',
      registration: externalUrl(row.inscripcion_url),
      information: externalUrl(row.informacion_url),
      price: typeof row.precio === 'number' ? String(row.precio) : text(row.precio),
      free: row.gratuito === true,
      temporalStatus: statusKey(row.estado_temporal),
      featured: row.destacado === true,
      architectIds: Array.isArray(row.arquitectas_ids)
        ? [...new Set(row.arquitectas_ids.map(text).filter(id => /^[\w-]+$/.test(id)))]
        : [],
    });
  }
  return [...events.values()];
}

export function agendaClock(now = new Date()) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    chileClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function startOf(event) {
  return event.startDate ? `${event.startDate}T${event.startTime || '00:00'}` : '';
}

function endOf(event) {
  const endDate = event.endDate || event.startDate;
  return endDate ? `${endDate}T${event.endTime || '23:59'}` : '';
}

const phases = new Map([
  ['proximo', 'upcoming'],
  ['en_curso', 'ongoing'],
  ['finalizado', 'past'],
  ['cancelado', 'cancelled'],
  ['postergado', 'postponed'],
]);

export function activityStatus(event) {
  return phases.get(event.temporalStatus) || 'unknown';
}

export function selectAgenda(events, view) {
  return events.map(event => ({ ...event, phase: activityStatus(event) }))
    .filter(({ phase }) => view === 'all' || (view === 'past' ? phase === 'past' : phase === 'ongoing' || phase === 'upcoming'))
    .sort((a, b) => {
      const first = view === 'past' ? endOf(a) : startOf(a);
      const second = view === 'past' ? endOf(b) : startOf(b);
      if (!first || !second) return Number(!first) - Number(!second);
      return view === 'past' ? second.localeCompare(first) : first.localeCompare(second);
    });
}

export { date as calendarDate, externalUrl };
