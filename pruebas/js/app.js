import { initFooterAds } from './features/footer-ads.js';
/* Navegación por hash para alojamiento estático. */
import { normalizePodcastRows } from './podcast.js';
import { normalizeAgendaRows } from './agenda.js?v=3';
import * as participation from './participation.js';
import { mergeSheetRows } from './catalog.js';
import { activeSection, needsCatalog, parseRoute } from './core/router.js';
import { fetchAgendaRows, fetchArchitectRows, fetchPodcastRows } from './integrations/sheets.js?v=5';
import { activity, agenda, initActivity, initAgenda, renderRelatedArchitects } from './features/agenda.js?v=4';
import { directory, initFilters, profile } from './features/directory.js?v=3';
import { participationForm, initForm } from './features/forms.js?v=2';
import { requestFormPage, initRequestForm } from './features/request-forms.js';
import { community, home, initHeroVideo, memberships } from './features/institutional.js';
import { encounterPublication, encounters, initArticleShare, mentoring, services } from './features/lab.js';
import { collectionPage, initCollectionFilters, publication, publicationSection } from './features/publications.js?v=2';
import { initPodcastFilters, initPodcastImageFallbacks, podcastEpisode, podcastList, renderProfileEpisodes } from './features/podcast.js?v=2';
import { heading, missing, shell } from './ui/templates.js';

const main = document.querySelector('main'),
  nav = document.querySelector('nav'),
  menu = document.querySelector('.menu');

const catalog = {
  people: [],
  publications: [],
};
const agendaPages = new Set(['agenda', 'actividad', 'inscripcion']);
const isActivity = page => page === 'actividad' || page === 'inscripcion';
let events = [];
let agendaLoadState = 'idle';
let architectLoadState = 'idle';
let episodes = [];
let podcastLoadState = 'idle';
let displayedRoute;
let disposeRequestForm;

function render() {
  const route = parseRoute(location.hash);
  if (route.skipToContent) {
    main.focus();
    return;
  }

  renderView(route);
}

function renderView(route) {
  displayedRoute = route;
  const { page, id } = route;
  const usesCatalog = needsCatalog(route);
  if (usesCatalog && architectLoadState === 'idle') loadSheetArchitects();
  if (agendaPages.has(page) && agendaLoadState === 'idle') loadAgenda();
  if ((page === 'voces' || page === 'perfil') && podcastLoadState === 'idle') loadPodcast();
  const agendaEvent = isActivity(page) ? events.find(event => event.id === id) : undefined;
  if (agendaEvent?.architectIds.length && architectLoadState === 'idle') loadSheetArchitects();
  const person = page === 'proyectos' && id
    ? catalog.people.find(p => p.id === id)
    : undefined;
  const waitsForCatalog = usesCatalog && page !== 'directorio';
  let html;
  if (waitsForCatalog && architectLoadState === 'loading') {
    html = shell(heading('Directorio', 'Cargando catálogo…') + '<p role="status">Buscando perfiles y obras.</p>');
  } else if (waitsForCatalog && architectLoadState === 'error') {
    html = shell(heading('Directorio', 'No fue posible cargar el catálogo.') +
      '<p role="alert">Recarga la página para volver a intentar.</p>');
  } else {
    switch (page) {
      case 'inicio':
        html = home();
        break;
      case 'comunidad':
        html = community();
        break;
      case 'servicios':
        if (id === 'encuentros') html = encounters();
        else html = id === 'mentoria' ? mentoring() : services();
        break;
      case 'encuentros':
        html = encounterPublication(id);
        break;
      case 'membresias':
        html = memberships();
        break;
      case 'directorio':
        html = directory(catalog.people);
        break;
      case 'perfil':
        html = profile(id, catalog.people);
        break;
      case 'voces':
        html = id ? podcastEpisode(id, episodes, podcastLoadState) : podcastList(episodes, podcastLoadState);
        break;
      case 'proyectos':
        html = id && !person ? missing() : collectionPage(person, catalog);
        break;
      case 'publicacion':
        html = publication(id, catalog);
        break;
      case 'agenda':
        html = agenda(agendaLoadState);
        break;
      case 'actividad':
      case 'inscripcion':
        html = activity(agendaEvent, agendaLoadState);
        break;
      case 'contacto':
        html = !id || id === 'publicidad' || id === 'membresia' || catalog.people.some(p => p.id === id)
          ? requestFormPage('contacto', id)
          : missing();
        break;
      case 'participa':
        html = id === 'membresia' ? memberships() : id === 'obra' ? requestFormPage('obra') : participationForm();
        break;
      default:
        html = missing();
    }
  }

  disposeRequestForm?.();
  disposeRequestForm = undefined;
  main.innerHTML = html;
  nav.querySelector('.join-menu').open = false;
  nav.classList.remove('open');
  menu.setAttribute('aria-expanded', 'false');

  const publicationPage = page === 'publicacion'
    ? publicationSection(catalog.publications.find(p => p.id === id))[0]
    : undefined;
  const activePage = activeSection(route, publicationPage);
  nav.querySelectorAll('a').forEach(a => {
    if (a.hash === '#/' + activePage) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  document.title = (main.querySelector('h1')?.textContent || 'Inicio') + ' · ESPACIOaRQUITECTA · Demo';
  window.scrollTo(0, 0);
  if (location.hash) main.focus({ preventScroll: true });

  if (main.querySelector('.article-share')) initArticleShare(main);
  if (page === 'inicio') initHeroVideo(main);
  if (page === 'directorio') initFilters(main, catalog.people, architectLoadState);
  if (page === 'agenda' && agendaLoadState === 'ready') initAgenda(main, events);
  if (agendaEvent) {
    initActivity(main, agendaEvent);
    renderRelatedArchitects(main, agendaEvent, catalog.people);
  }
  main.querySelector('#agenda-retry')?.addEventListener('click', () => {
    loadAgenda();
    renderView(route);
  });
  if (main.querySelector('#collection-filters')) initCollectionFilters(main, person, catalog);
  if (main.querySelector('#podcast-filters')) initPodcastFilters(main, episodes);
  if (page === 'perfil') renderProfileEpisodes(main, id, episodes);
  main.querySelector('#podcast-retry')?.addEventListener('click', () => {
    loadPodcast();
    renderView(route);
  });
  if (main.querySelector('#demo-form')) initForm(main);
  const requestForm = main.querySelector('#request-form');
  if (requestForm) disposeRequestForm = initRequestForm(requestForm);
  if (main.querySelector('#editorial-participation')) participation.mount(id);
}

document.addEventListener('click', e => {
  const dropdown = nav.querySelector('.join-menu');
  if (!dropdown.contains(e.target)) dropdown.open = false;
});

// Cerrar también al elegir la sección que ya está abierta en el menú móvil.
nav.addEventListener('click', e => {
  if (e.target.closest('a')) {
    nav.querySelector('.join-menu').open = false;
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
  }
});

menu.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', String(open));
});

nav.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const dropdown = nav.querySelector('.join-menu');
    if (dropdown.open) {
      dropdown.open = false;
      dropdown.querySelector('summary').focus();
      return;
    }
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    menu.focus();
  }
});

async function loadSheetArchitects() {
  architectLoadState = 'loading';
  try {
    mergeSheetRows(catalog, await fetchArchitectRows());
    architectLoadState = 'ready';
  } catch (error) {
    architectLoadState = 'error';
    console.warn('POC Google Sheets: no se pudieron cargar los perfiles.', error);
  }
  const locationRoute = parseRoute(location.hash);
  const route = locationRoute.skipToContent ? displayedRoute : locationRoute;
  if (route && needsCatalog(route)) renderView(route);
  else if (route && isActivity(route.page)) {
    const event = events.find(event => event.id === route.id);
    if (event) renderRelatedArchitects(main, event, catalog.people);
  }
}

async function loadAgenda() {
  agendaLoadState = 'loading';
  try {
    events = normalizeAgendaRows(await fetchAgendaRows());
    agendaLoadState = 'ready';
  } catch (error) {
    agendaLoadState = 'error';
    console.warn('No se pudieron cargar las actividades de Agenda.', error);
  }
  const locationRoute = parseRoute(location.hash);
  const route = locationRoute.skipToContent ? displayedRoute : locationRoute;
  if (route && agendaPages.has(route.page)) renderView(route);
}

async function loadPodcast() {
  podcastLoadState = 'loading';
  try {
    episodes = normalizePodcastRows(await fetchPodcastRows());
    podcastLoadState = 'ready';
  } catch (error) {
    podcastLoadState = 'error';
    console.warn('No se pudieron cargar los episodios del podcast.', error);
  }
  const locationRoute = parseRoute(location.hash);
  const route = locationRoute.skipToContent ? displayedRoute : locationRoute;
  if (route?.page === 'voces') renderView(route);
  if (route?.page === 'perfil') renderProfileEpisodes(main, route.id, episodes);
}

window.addEventListener('hashchange', render);
initPodcastImageFallbacks(main);
render();

initFooterAds(document.querySelector('.footer-ad'));
