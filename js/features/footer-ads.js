import { agendaClock, calendarDate, externalUrl } from '../agenda.js?v=3';
import { publicImageUrl } from '../catalog.js';
import { fetchAdvertisingRows } from '../integrations/sheets.js?v=5';

function isCurrent(row, today) {
  if (row?.ubicacion !== 'FOOTER' || row.tipo !== 'BANNER') return false;
  const start = calendarDate(row.fecha_inicio);
  const end = calendarDate(row.fecha_fin);
  return (!row.fecha_inicio || (start && start <= today)) &&
    (!row.fecha_fin || (end && today <= end));
}

function createBanner(row) {
  const main = publicImageUrl(row.imagen_url);
  if (!main) return null;
  const mobile = publicImageUrl(row.imagen_movil_url);
  const destination = externalUrl(row.destino_url);
  const banner = document.createElement(destination ? 'a' : 'span');
  banner.hidden = true;
  if (destination) {
    banner.href = destination;
    banner.target = '_blank';
    banner.rel = 'noopener noreferrer';
  }

  const picture = document.createElement('picture');
  const image = new Image();
  image.alt = [row.titulo, row.anunciante].find(value => typeof value === 'string' && value.trim()) || 'Publicidad';
  if (mobile && mobile !== main) {
    const source = document.createElement('source');
    source.media = '(max-width: 720px)';
    source.srcset = mobile;
    picture.append(source);
  }
  picture.append(image);
  banner.append(picture);
  image.onload = () => { banner.hidden = false; };
  image.onerror = () => {
    banner.hidden = true;
    const source = picture.querySelector('source');
    if (source && image.currentSrc === mobile) source.remove();
    else banner.remove();
  };
  image.src = main;
  return banner;
}

export async function initFooterAds(container) {
  try {
    const rows = await fetchAdvertisingRows();
    const today = agendaClock().slice(0, 10);
    container.replaceChildren(...rows.filter(row => isCurrent(row, today)).map(createBanner).filter(Boolean));
  } catch {
    container.replaceChildren();
  }
}
