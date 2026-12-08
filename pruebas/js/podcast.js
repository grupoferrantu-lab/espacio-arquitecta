import { isCatalogId, publicImageUrl } from './catalog.js';

const text = value => typeof value === 'string' ? value.trim() : '';

function descriptionText(value) {
  // El contenido del template es inerte y nunca se agrega al documento.
  const template = document.createElement('template');
  template.innerHTML = text(value).replace(/<br\s*\/?\s*>|<\/(?:p|div|li|h[1-6])\s*>/gi, '\n');
  template.content.querySelectorAll('script, style').forEach(element => element.remove());
  return template.content.textContent.trim();
}

function externalUrl(value) {
  try {
    const url = new URL(text(value));
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // Las URL son opcionales.
  }
  return '';
}

function publicationDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text(value))) return '';
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? value : '';
}

export function normalizePodcastRows(rows) {
  const episodes = new Map();
  for (const row of rows) {
    const title = text(row?.titulo);
    if (!isCatalogId(row?.id) || !title || episodes.has(row.id)) continue;

    const participants = new Map();
    for (const person of Array.isArray(row.arquitectas) ? row.arquitectas : []) {
      if (!isCatalogId(person?.id) || participants.has(person.id)) continue;
      participants.set(person.id, {
        id: person.id, name: text(person.name), photo: publicImageUrl(person.photo), role: text(person.rol),
      });
    }
    const relatedIds = Array.isArray(row.arquitectas_ids) ? row.arquitectas_ids.filter(isCatalogId) : [];
    const architectIds = [...new Set([...relatedIds, ...participants.keys()])];
    const categories = Array.isArray(row.categorias) ? row.categorias : text(row.categorias).split(/[,;\n]/);
    episodes.set(row.id, {
      id: row.id, title, architectIds, participants: [...participants.values()],
      description: descriptionText(row.descripcion),
      guests: text(row.invitadas),
      date: publicationDate(row.fecha_publicacion),
      season: text(row.temporada),
      number: text(row.episodio),
      duration: text(row.duracion),
      categories: [...new Set(categories.map(text).filter(Boolean))],
      image: publicImageUrl(row.imagen_url),
      spotify: externalUrl(row.spotify_url),
      youtube: externalUrl(row.youtube_url),
      audio: externalUrl(row.audio_url),
      featured: row.destacado === true,
    });
  }
  return [...episodes.values()].sort((a, b) => b.date.localeCompare(a.date));
}
