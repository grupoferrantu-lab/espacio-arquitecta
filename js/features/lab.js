import { initShare } from './share.js';
import { encounterArticle } from '../../data/encuentro-mujeres-arquitectas.js';
import { offerings } from '../../data/lab.js';
import * as participation from '../participation.js';
import { crumb, heading, link, missing, shell } from '../ui/templates.js';

export function services() {
  return shell(
    heading('ESPACIOaRQUITECTA LAB', 'ESPACIOaRQUITECTA LAB') +
    '<div class="grid">' + offerings.map(([title, description, path, label]) =>
      `<article class="person"><h2>${title}</h2><p>${description}</p>${path ? link(path, label, 'button secondary') : ''}</article>`
    ).join('') + '</div>'
  );
}

export function encounters() {
  return shell(crumb('servicios', 'ESPACIOaRQUITECTA LAB') +
    heading('ESPACIOaRQUITECTA LAB', 'Encuentros',
      'Artículos elaborados a partir de encuentros realizados por ESPACIOaRQUITECTA y sus colaboradores y colaboradoras.') + `
    <div class="grid">
      <article class="person">
        <h2>${link('encuentros/' + encounterArticle.id, encounterArticle.title)}</h2>
        <p class="card-participation">${participation.summary(encounterArticle.id)}</p>
      </article>
    </div>`);
}

export function encounterPublication(id) {
  if (id !== encounterArticle.id) return missing();
  return `
    <div class="wrap encounter-navigation">${crumb('servicios/encuentros', 'Encuentros')}</div>
    <article class="encounter-article">
      <div class="encounter-hero">
        <p class="encounter-brand">ESPACIOaRQUITECTA</p>
        <p class="encounter-eyebrow">Conversación abierta · Arquitectura y liderazgo</p>
        <h1>${encounterArticle.title}</h1>
        <p class="encounter-description">${encounterArticle.description}</p>
      </div>
      <div class="encounter-body">${encounterArticle.body}</div>
      <section class="encounter-closing">${encounterArticle.closing}</section>
    </article>
    ${shell(shareArticle() + link('servicios/encuentros', 'Volver a Encuentros', 'button secondary'))}`;
}

export function mentoring() {
  return shell('<div class="intro"><h1>Mentorías y Coaching</h1><p class="lead">En construcción</p></div>');
}

function shareArticle() {
  return `<section class="article-share" aria-labelledby="article-share-title">
    <h2 id="article-share-title">Compartir artículo</h2>
    <div class="actions">
      <a class="button secondary small" id="article-whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a class="button secondary small" id="article-facebook" target="_blank" rel="noopener noreferrer">Facebook</a>
      <a class="button secondary small" id="article-linkedin" target="_blank" rel="noopener noreferrer">LinkedIn</a>
      <button class="button secondary small" id="article-copy" type="button">Copiar enlace</button>
      <button class="button secondary small" id="article-native-share" type="button" hidden>Más opciones</button>
    </div>
    <label id="article-copy-fallback" hidden>Enlace directo<input type="url" readonly></label>
    <p id="article-share-status" role="status"></p>
  </section>`;
}

export function initArticleShare(root) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const url = new URL('./', local ? 'https://pruebas.espacioarquitecta.cl/' : location.href);
  url.hash = '/encuentros/' + encounterArticle.id;
  const encoded = encodeURIComponent(url.href);
  root.querySelector('#article-facebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encoded;
  root.querySelector('#article-linkedin').href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encoded;
  initShare(root, 'article', { title: encounterArticle.title, url: url.href });
}
