import { crumb, heading, link, missing, shell } from '../ui/templates.js';

const publicationCard = p => `<a class="card" href="#/publicacion/${p.id}">
  ${p.image ? `<img src="${p.image}" alt="${p.alt}" loading="lazy" width="600" height="450">` : ""}
  <p class="meta">${p.format} · ${p.themes.join(' / ')}</p>
  <h3>${p.title}</h3><p>${p.text}</p><p class="meta">${[p.city,p.year,p.category].filter(Boolean).join(" · ")}</p><span class="arrow">Ver obra ↗</span></a>`;

export function publicationSection(publication) {
  return publication?.format === 'Podcast' ? ['voces', 'Podcast'] : ['proyectos', 'Obras'];
}

export function publication(id, { people, publications }) {
  const p = publications.find(p => p.id === id);
  if (!p) return missing();
  return shell(crumb("proyectos","Obras") + heading("Obra",p.title,p.text) + `<p class="meta">${[p.city,p.year,p.category].filter(Boolean).join(" · ")}</p>${p.image ? `<img class="wide-image" src="${p.image}" alt="${p.alt}">` : ""}<p>${p.architectIds.map(id => people.find(a => a.id === id)).filter(Boolean).map(a => link("perfil/"+a.id,a.name)).join(" · ")}</p>`);
}

function collectionItems(publications) {
  return publications.filter(p => p.themes.includes('Proyectos'));
}

export function collectionPage(person, { people, publications }) {
  const title = person ? 'Obras de ' + person.name : 'Sus Proyectos';
  const description = person ? '' : 'Muestra tu obra, conéctate con quienes la hacen posible y aprende a llegar a tu meta';
  const topics = [...new Set(collectionItems(publications).flatMap(work => work.themes))];
  return shell((person ? crumb('perfil/' + person.id, person.name) : crumb('inicio', 'Inicio')) +
    heading(person ? 'Arquitectas|Oficios y Obras' : 'Obras', title, description) +
    `<form class="filters editorial-filters" id="collection-filters" aria-label="Filtros de ${title}">
      ${person ? '' : `<label>Arquitecta<select id="architect"><option value="">Todas las arquitectas</option>
        ${people.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
        <option value="unassigned">Sin arquitecta asignada</option></select></label>`}
      <label>Tema<select id="topic"><option value="">Todos los temas</option>
        ${topics.map(t => `<option>${t}</option>`).join('')}</select></label>
      <button type="reset" class="small">Limpiar filtros</button>
    </form><p id="collection-count" class="count" role="status"></p><div class="grid" id="collection-results"></div>`);
}
export function initCollectionFilters(root, person, { people, publications }) {
  const items = collectionItems(publications).filter(p => !person || p.architectIds?.includes(person.id));
  const form = root.querySelector('#collection-filters');
  function update() {
    const architect = form.querySelector('#architect')?.value, topic = form.querySelector('#topic').value;
    const found = items.filter(p => (!architect || (architect === 'unassigned' ? !p.architectIds?.length : p.architectIds?.includes(architect))) && (!topic || p.themes?.includes(topic)));
    root.querySelector('#collection-count').textContent = `${found.length} de ${items.length} publicaciones sobre proyectos`;
    root.querySelector('#collection-results').innerHTML = found.length ? found.map(p => `<article>${publicationCard(p)}<p class="micro">${(p.architectIds || []).map(id => people.find(person => person.id === id)?.name).filter(Boolean).join(', ') || 'Sin arquitecta asignada'}</p></article>`).join('') :
      person && !items.length
      ? '<div class="empty"><h2>Esta arquitecta aún no tiene obras publicadas.</h2></div>'
      : `<div class="empty"><h2>No encontramos contenidos.</h2><p>${person ? 'Prueba otro tema o limpia los filtros.' : 'Prueba otra arquitecta o tema, o limpia los filtros.'}</p></div>`;
  }
  form.addEventListener('change', update);
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('reset', () => setTimeout(update, 0));
  update();
}
