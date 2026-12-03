import { activityStatus, selectAgenda } from '../agenda.js';
import { escapeHtml } from '../catalog.js';
import { initPagination, paginationMarkup } from '../ui/pagination.js';
import { crumb, heading, link, shell } from '../ui/templates.js';
import { personCard } from './directory.js';
import { canAddToCalendar, initActivityActions } from './agenda-actions.js';

const views = {
  upcoming: ['Próximas actividades', 'No hay próximas actividades.'],
  past: ['Actividades realizadas', 'No hay actividades realizadas.'],
  all: ['Todas las actividades', 'No hay actividades en la agenda.'],
};

const statusLabels = {
  upcoming: 'Próxima actividad',
  ongoing: 'En curso',
  past: 'Actividad finalizada',
  cancelled: 'Cancelada',
  postponed: 'Postergada',
};
const detailStatusLabels = { ...statusLabels, cancelled: 'Actividad cancelada', postponed: 'Actividad postergada' };
let selectedView = 'upcoming';
let selectedPage = 1;

const formatDate = date => date.split('-').reverse().join('/');
const longDate = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'long', timeZone: 'UTC',
});
function timeRange(start, end, format, separator) {
  return [...new Set([start, end].filter(Boolean))]
    .map(value => `<time datetime="${value}">${format(value)}</time>`).join(separator);
}

function price(event) {
  if (event.free) return 'Actividad gratuita';
  if (/^\d+$/.test(event.price) && Number.isSafeInteger(Number(event.price))) {
    return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(Number(event.price));
  }
  return event.price;
}

const infoIcons = {
  date: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  modality: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  location: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  price: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2"/>',
};

function information(event, phase) {
  const fields = [
    ['date', 'Fecha', timeRange(event.startDate, event.endDate, date => longDate.format(new Date(date + 'T00:00Z')), ' — ')],
    ['time', 'Horario', timeRange(event.startTime, event.endTime, time => time, '–')],
    ['modality', 'Modalidad', escapeHtml(event.modality)],
    ['location', 'Ubicación', escapeHtml([...new Set([event.location, event.city].filter(Boolean))].join(' · '))],
    ['price', 'Valor', escapeHtml(price(event))],
  ];
  const details = fields.filter(([, , value]) => value).map(([icon, label, value]) => `<div>
    <dt><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${infoIcons[icon]}</svg>${label}</dt>
    <dd>${value}</dd></div>`).join('');
  const links = actions(event, phase);
  if (!details && !links) return '';
  return `<aside class="agenda-info"><h2>Información del evento</h2>
    ${details ? `<dl class="agenda-details">${details}</dl>` : ''}${links}</aside>`;
}

function badge(phase, labels = statusLabels) {
  const label = labels[phase];
  return label ? `<span class="tag agenda-status" data-phase="${phase}">${escapeHtml(label)}</span>` : '';
}

function actions(event, phase) {
  const active = phase === 'upcoming' || phase === 'ongoing';
  const registration = active ? event.registration : '';
  const external = (url, label, classes) => url
    ? `<a class="button small ${classes}" href="${escapeHtml(url)}" rel="noreferrer">${label} ↗</a>` : '';
  const calendar = active && canAddToCalendar(event)
    ? '<button class="button secondary small" type="button" id="agenda-calendar">Agregar a mi calendario</button>' : '';
  const links = external(registration, 'Inscribirme en la actividad', '')
    + external(event.information, 'Más información', 'secondary') + calendar;
  return links ? `<div class="actions">${links}</div>` : '';
}

const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

function dateBadge(date) {
  if (!date) return '';
  const [, month, day] = date.split('-');
  return `<time class="date" datetime="${date}" aria-label="${formatDate(date)}"><strong>${day}</strong>${months[Number(month) - 1]}</time>`;
}

function activityRow(event) {
  const path = 'actividad/' + event.id;
  const subtitle = [event.type, event.modality].filter(Boolean).map(escapeHtml).join(' · ');
  const showStatus = ['ongoing', 'cancelled', 'postponed'].includes(event.phase);
  return `<article class="event agenda-row">
    ${dateBadge(event.startDate)}
    <div class="agenda-summary">
      <h2>${link(path, escapeHtml(event.title))}</h2>
      ${subtitle ? `<p>${subtitle}</p>` : ''}
      ${event.summary ? `<p class="agenda-row-summary">${escapeHtml(event.summary)}</p>` : ''}
      ${showStatus ? badge(event.phase) : ''}
    </div>
    ${link(path, 'Ver actividad ↗', 'button secondary small')}
  </article>`;
}

function loadMessage(state) {
  if (state === 'error') return `<p role="alert">No fue posible cargar la agenda.</p>
    <button type="button" class="small" id="agenda-retry">Reintentar</button>`;
  return '<p role="status">Cargando actividades…</p>';
}

export function agenda(state) {
  const intro = heading('Agenda', 'Encontrarnos abre caminos.');
  if (state !== 'ready') return shell(intro + loadMessage(state));
  return shell(intro + `
    <div class="agenda-views" role="group" aria-label="Vista de Agenda">
      ${Object.entries(views).map(([view, [label]]) => `<button type="button" class="small" data-view="${view}"
        aria-controls="agenda-results" aria-pressed="${view === selectedView}">${label}</button>`).join('')}
    </div>
    <p class="count" id="agenda-count" role="status"></p>
    <div id="agenda-results" tabindex="-1"></div>
    ${paginationMarkup('agenda', 'Paginación de la agenda', 'agenda-results')}`);
}

export function initAgenda(root, events) {
  const results = root.querySelector('#agenda-results');
  const count = root.querySelector('#agenda-count');
  const buttons = root.querySelectorAll('.agenda-views button');
  const showPage = initPagination(root, 'agenda', results, 6, (visible, page) => {
    selectedPage = page;
    results.innerHTML = visible.length ? visible.map(activityRow).join('')
      : `<p class="empty">${views[selectedView][1]}</p>`;
  });

  function showView() {
    const filtered = selectAgenda(events, selectedView);
    count.textContent = filtered.length === 1 ? '1 actividad' : `${filtered.length} actividades`;
    showPage(filtered, selectedPage);
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    selectedView = button.dataset.view;
    selectedPage = 1;
    buttons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    showView();
  }));
  showView();
}

export function activity(event, state) {
  const back = crumb('agenda', 'Agenda');
  if (state !== 'ready') return shell(back + heading('Agenda', 'Actividad') + loadMessage(state));
  if (!event) return shell(back + heading('Agenda', 'Actividad no encontrada.'));
  const phase = activityStatus(event);
  const description = event.description !== event.summary && event.description
    ? '<section><h2>Sobre la actividad</h2>' + event.description.split(/\r?\n\s*\r?\n/)
      .map(paragraph => `<p class="agenda-description">${escapeHtml(paragraph)}</p>`).join('') + '</section>' : '';
  const initials = event.organizer.split(/\s+/).slice(0, 2).map(word => [...word][0] || '').join('').toUpperCase();
  const organizer = event.organizer
    ? `<section class="agenda-organizer"><h2>Organiza</h2>
      <p><span class="agenda-organizer-initials" aria-hidden="true">${escapeHtml(initials)}</span><span>${escapeHtml(event.organizer)}</span></p></section>` : '';
  const info = information(event, phase);
  const related = event.architectIds.length ? '<div id="agenda-related" hidden></div>' : '';
  const editorial = description + organizer + related;
  const image = event.image ? `<img class="agenda-hero-image" src="${escapeHtml(event.image)}" alt="" referrerpolicy="no-referrer">` : '';

  return shell(`<article class="agenda-detail">
    <div class="breadcrumb agenda-crumb">${link('inicio', 'Inicio')} / ${link('agenda', 'Agenda')} / <span aria-current="page">Detalle de actividad</span></div>
    <header class="agenda-hero${image ? ' has-image' : ''}">
      <div>
        <div class="agenda-hero-tags">${event.type ? `<span class="agenda-type">${escapeHtml(event.type)}</span>` : ''}
          ${badge(phase, detailStatusLabels)}${event.featured ? '<span class="tag agenda-featured">Destacada</span>' : ''}</div>
        <h1>${escapeHtml(event.title)}</h1>
        ${event.summary ? `<p class="lead">${escapeHtml(event.summary)}</p>` : ''}
      </div>${image}
    </header>
    ${info || editorial ? `<div class="agenda-body${info && editorial ? ' has-columns' : ''}">
      ${info}${editorial ? `<div class="agenda-editorial">${editorial}</div>` : ''}</div>` : ''}
    <section class="agenda-share"><h2>Compartir actividad</h2>
      <div class="actions">
        <a class="button secondary small" id="agenda-whatsapp" target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>
        <button class="button secondary small" id="agenda-copy" type="button">Copiar el enlace</button>
        <button class="button secondary small" id="agenda-native-share" type="button" hidden>Compartir</button>
      </div>
      <label id="agenda-copy-fallback" hidden>Enlace directo<input type="url" readonly></label>
      <p id="agenda-share-status" role="status"></p>
      ${link('agenda', '← Volver a la Agenda', 'button secondary small')}
    </section></article>`);
}

export function renderRelatedArchitects(root, event, people) {
  const related = root.querySelector('#agenda-related');
  if (!related) return;
  const architects = event.architectIds.map(id => people.find(person => person.id === id)).filter(Boolean);
  related.innerHTML = architects.length ? `<section><h2>Arquitectas vinculadas a esta actividad</h2>
    <div class="agenda-architects">${architects.map(person => personCard(person, true)).join('')}</div></section>` : '';
  related.hidden = !architects.length;
  const body = root.querySelector('.agenda-body');
  const editor = root.querySelector('.agenda-editorial');
  const hasEditorial = Boolean(editor.querySelector('section'));
  body.classList.toggle('has-columns', hasEditorial && Boolean(body.querySelector('.agenda-info')));
  body.hidden = !hasEditorial && !body.querySelector('.agenda-info');
}

export function initActivity(root, event) {
  const heroImage = root.querySelector('.agenda-hero-image');
  if (heroImage) {
    const removeImage = () => {
      heroImage.parentElement.classList.remove('has-image');
      heroImage.remove();
    };
    if (heroImage.complete && !heroImage.naturalWidth) removeImage();
    else heroImage.addEventListener('error', removeImage, { once: true });
  }
  initActivityActions(root, event);
}
