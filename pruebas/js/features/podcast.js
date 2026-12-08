import { escapeHtml } from '../catalog.js';
import { crumb, heading, link, missing, shell } from '../ui/templates.js';
import { initPagination, paginationMarkup } from '../ui/pagination.js';

const podcastIntro = () => `<div class="podcast-intro">
        <div>
          ${heading('Podcast', 'Sus Voces', 'ESPACIOaRQUITECTA: diseñando y creando con la voz de mujeres en la arquitectura')}
          <p class="prose">Conversaciones inspiradoras con arquitectas, abogadas, agrónomas e ingenieras que están dando forma al entorno que habitamos. Desde espacios públicos accesibles hasta espacios seguros, del buen construir y otras complejidades del campo, escuchamos cómo se lidera, se crea y se colabora desde una mirada femenina.</p>
        </div>
        <div class="podcast-intro-video">
          <video controls autoplay muted playsinline aria-label="Introducción al podcast de ESPACIOaRQUITECTA">
            <source src="assets/video_podcast.mp4" type="video/mp4">
            Tu navegador no puede reproducir el video. <a href="assets/video_podcast.mp4">Descargar el video de introducción</a>.
          </video>
        </div>
      </div>
      <p><a class="button" target="_blank" rel="noopener noreferrer" href="https://open.spotify.com/show/2gKyb8o620HxBYZ4spyAE0">Escuchar ESPACIOaRQUITECTA en Spotify ↗</a></p>
      ${link('contacto', '¿Quieres contar tu historia?', 'button secondary')}`;

const dateFormat = new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeZone: 'UTC' });
const episodePath = episode => 'voces/' + episode.id;

function episodeImage({ title, image, participants }, inList = false) {
  const candidates = participants
    .filter(person => person.photo && person.role.toLowerCase() === 'invitada')
    .map(person => ({ src: person.photo, alt: person.name ? `Retrato de ${person.name}` : 'Retrato de una invitada' }));
  if (image) candidates.push({ src: image, alt: `Imagen del episodio «${title}»` });
  candidates.push({ src: 'assets/logo-cuadros.jpeg', alt: 'Logotipo de ESPACIOaRQUITECTA' });

  const bySource = new Map();
  for (const candidate of candidates) {
    if (!bySource.has(candidate.src)) bySource.set(candidate.src, candidate);
  }
  const [first, ...fallbacks] = bySource.values();
  return `<img class="podcast-episode-image" src="${escapeHtml(first.src)}" alt="${escapeHtml(first.alt)}"
    data-podcast-fallbacks="${escapeHtml(JSON.stringify(fallbacks))}" referrerpolicy="no-referrer"
    ${inList ? 'loading="lazy" width="600" height="450"' : ''}>`;
}

export function initPodcastImageFallbacks(root) {
  root.addEventListener('error', event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.hasAttribute('data-podcast-fallbacks')) return;
    const [next, ...remaining] = JSON.parse(image.dataset.podcastFallbacks);
    if (!remaining.length) delete image.dataset.podcastFallbacks;
    else image.dataset.podcastFallbacks = JSON.stringify(remaining);
    if (!next) return;
    image.alt = next.alt;
    image.src = next.src;
  }, true);
}

function metadata(episode) {
  const date = episode.date
    ? `<time datetime="${episode.date}">${dateFormat.format(new Date(episode.date))}</time>`
    : '';
  return [date, escapeHtml(episode.duration)].filter(Boolean).join(' · ');
}

function episodeCard(episode) {
  const { title, featured, participants, guests } = episode;
  const names = participants.map(person => person.name).filter(Boolean).join(', ') || guests;
  const description = Array.from(episode.description.replace(/\s+/g, ' '));
  const summary = description.length > 220 ? description.slice(0, 220).join('').trimEnd() + '…' : description.join('');
  const details = metadata(episode);
  return `<article><a class="card" href="#/${episodePath(episode)}">
    ${episodeImage(episode, true)}
    ${featured ? '<span class="tag">Destacado</span>' : ''}
    <h3>${escapeHtml(title)}</h3>
    ${summary ? `<p>${escapeHtml(summary)}</p>` : ''}
    ${details ? `<p class="meta">${details}</p>` : ''}
    ${names ? `<p>${escapeHtml(names)}</p>` : ''}
    <span class="arrow">Ver episodio ↗</span>
  </a></article>`;
}

function podcastState(state) {
  if (state === 'error') return '<p role="alert">No fue posible cargar el podcast.</p><button type="button" id="podcast-retry">Reintentar</button>';
  return '<p role="status">Cargando episodios…</p>';
}

export function podcastList(episodes, state) {
  const intro = crumb('inicio', 'Inicio') + podcastIntro();
  if (state !== 'ready') return shell(intro + podcastState(state));
  if (!episodes.length) return shell(intro + '<p role="status">Todavía no hay episodios publicados.</p>');

  const participants = new Map();
  for (const episode of episodes) {
    const names = new Map(episode.participants.map(person => [person.id, person.name]));
    for (const id of episode.architectIds) {
      if (!participants.get(id)) participants.set(id, names.get(id));
    }
  }
  const architects = [...participants].map(([id, name]) => [id, name || 'Perfil ' + id])
    .sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const topics = [...new Set(episodes.flatMap(episode => episode.categories))].sort((a, b) => a.localeCompare(b, 'es'));
  return shell(intro + `
    <form class="filters editorial-filters" id="podcast-filters" aria-label="Filtros de episodios">
      <label><span id="podcast-architect-label">Arquitecta</span><select name="architect" aria-labelledby="podcast-architect-label"><option value="">Todas las arquitectas</option>
        ${architects.map(([id, name]) => `<option value="${id}">${escapeHtml(name)}</option>`).join('')}
        <option value=":unassigned">Sin arquitectas vinculadas</option>
      </select></label>
      <label><span id="podcast-topic-label">Temática</span><select name="topic" aria-labelledby="podcast-topic-label"><option value="">Todas las temáticas</option>
        ${topics.map(topic => `<option value="${escapeHtml(topic)}">${escapeHtml(topic)}</option>`).join('')}
      </select></label>
      <button type="reset" class="small">Limpiar filtros</button>
    </form>
    <p id="podcast-count" class="count" role="status"></p>
    <div class="grid podcast-results" id="podcast-results" tabindex="-1"></div>
    ${paginationMarkup('podcast', 'Paginación de episodios', 'podcast-results')}`);
}

export function initPodcastFilters(root, episodes) {
  const form = root.querySelector('#podcast-filters');
  const results = root.querySelector('#podcast-results');
  const count = root.querySelector('#podcast-count');
  const showPage = initPagination(root, 'podcast', results, 6, visible => {
    results.innerHTML = visible.length ? visible.map(episodeCard).join('') :
      '<p class="empty">No encontramos episodios con estos filtros.</p>';
  });

  function update() {
    const { architect, topic } = form.elements;
    const filtered = episodes.filter(episode => {
      const matchesArchitect = architect.value === ':unassigned' ? !episode.architectIds.length :
        !architect.value || episode.architectIds.includes(architect.value);
      return matchesArchitect && (!topic.value || episode.categories.includes(topic.value));
    });
    count.textContent = `${filtered.length} de ${episodes.length} episodios`;
    showPage(filtered);
  }
  form.addEventListener('change', update);
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => setTimeout(update, 0));
  update();
}

function externalLink(url, label) {
  return url ? `<a class="button secondary" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>` : '';
}

export function podcastEpisode(id, episodes, state) {
  const breadcrumb = crumb('voces', 'Sus Voces');
  if (state !== 'ready') return shell(breadcrumb + heading('Podcast', 'Episodio') + podcastState(state));
  const episode = episodes.find(item => item.id === id);
  if (!episode) return missing();
  const { title, description, season, number, categories, audio, spotify, youtube, featured, guests } = episode;
  const details = [season && 'Temporada ' + escapeHtml(season), number && 'Episodio ' + escapeHtml(number), metadata(episode)].filter(Boolean);
  const participants = new Map(episode.participants.map(person => [person.id, person]));
  return shell(breadcrumb + heading('Podcast', escapeHtml(title)) + `
    ${featured ? '<span class="tag">Destacado</span>' : ''}
    ${details.length ? `<p>${details.join(' · ')}</p>` : ''}
    ${episodeImage(episode)}
    ${description ? `<p class="prose podcast-description">${escapeHtml(description)}</p>` : ''}
    ${categories.length ? `<p>Temáticas · ${categories.map(escapeHtml).join(', ')}</p>` : ''}
    ${guests ? `<p>Invitadas · ${escapeHtml(guests)}</p>` : ''}
    ${audio ? `<audio class="podcast-audio" controls preload="none" aria-label="Audio del episodio" src="${escapeHtml(audio)}"></audio>` : ''}
    ${spotify || youtube ? `<div class="actions">${externalLink(spotify, 'Abrir en Spotify')}${externalLink(youtube, 'Ver en YouTube')}</div>` : ''}
    ${episode.architectIds.length ? `<section class="prose"><h2>Arquitectas participantes</h2>
      <ul class="podcast-participants">${episode.architectIds.map(architectId => {
        const { name, photo, role } = participants.get(architectId) || {};
        return `<li>${photo ? `<img src="${escapeHtml(photo)}" alt="" width="56" height="56" loading="lazy">` : ''}
          <span>${link('perfil/' + architectId, escapeHtml(name || 'Ver perfil de arquitecta'))}
          ${role ? `<br><small>${escapeHtml(role)}</small>` : ''}</span></li>`;
      }).join('')}</ul></section>` : ''}`);
}

export function renderProfileEpisodes(root, id, episodes) {
  const section = root.querySelector('#profile-podcast');
  if (!section) return;
  const related = episodes.filter(episode => episode.architectIds.includes(id));
  section.hidden = !related.length;
  section.innerHTML = related.length ? `<h2>Participaciones en el podcast</h2><ul>
    ${related.map(episode => `<li>${link(episodePath(episode), escapeHtml(episode.title))}</li>`).join('')}
  </ul>` : '';
}
