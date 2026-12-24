import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const exec = promisify(execFile);
const root = new URL('../', import.meta.url);
const referenceCommit = '7f381312a6efc0ce683928108f5837dcba7bec17';
const referenceFiles = new Map();
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
};
const sheetRows = [{
  id: 'perfil-prueba',
  name: 'Ángela Prueba',
  city: 'Santiago',
  field: 'Vivienda',
  bio: 'Perfil sintético para la prueba',
  career: [['Trayectoria', ['Proyecto de prueba']]],
  works: [{ id: 'patio-prueba', title: 'Patio de prueba', year: 2026 }],
}];

const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const [, reference, relative] = path.match(/^\/(referencia\/)?(?:pruebas\/)?(.*)$/);
  const file = relative || 'index.html';
  if (!/^(?:index\.html|(?:js|css|data|assets)\/(?:[\w-]+\/)*[\w.-]+)$/.test(file)) {
    response.writeHead(404).end();
    return;
  }
  try {
    let body;
    if (reference) {
      if (!referenceFiles.has(file)) {
        const result = await exec('git', ['show', `${referenceCommit}:${file}`], {
          cwd: fileURLToPath(root), encoding: 'buffer', maxBuffer: 16 * 1024 * 1024,
        });
        referenceFiles.set(file, result.stdout);
      }
      body = referenceFiles.get(file);
    } else {
      body = await readFile(new URL(file, root));
    }
    response.writeHead(200, { 'Content-Type': contentTypes[extname(file)] }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});

let baseUrl;
let browser;
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  });
});
after(async () => {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
});

async function withPage(viewport, check, sheetsResponse = { json: sheetRows }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(baseUrl) && !response.ok()) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  try {
    await mockTurnstile(page);
    await page.route('https://script.google.com/**', route => route.fulfill(
      ['podcasts', 'publicidad'].includes(new URL(route.request().url()).searchParams.get('tipo')) ? { json: [] } : sheetsResponse,
    ));
    await page.route('**/*.mp4', route => route.abort());
    await check(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

for (const viewport of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
  test(`paridad visual en ${viewport.width}px`, async () => {
    await withPage(viewport, async page => {
      for (const route of ['inicio', 'directorio', 'perfil/perfil-prueba', 'contacto', 'comunidad', 'membresias', 'servicios']) {
        const capture = async prefix => {
          await page.goto(`${baseUrl}${prefix}#/${route}`);
          await page.locator('main h1').waitFor();
          if (route.startsWith('perfil/') || route === 'directorio') {
            await page.getByText('Ángela Prueba', { exact: true }).waitFor();
          }
          await page.evaluate(async isReference => {
            if (isReference) {
              const banner = document.querySelector('.demo-bar').firstChild;
              banner.textContent = banner.textContent.replace('MAQUETA DEMOSTRATIVA', 'SITIO EN DESARROLLO');
              document.querySelector('footer > small').textContent = 'Sitio en desarrollo · Incluye contenidos de prueba';
              document.querySelector('.art-caption span')?.remove();
            }
            document.activeElement?.blur();
            for (const image of document.images) image.loading = 'eager';
            await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
            await document.fonts.ready;
            window.scrollTo(0, 0);
          }, prefix.startsWith('referencia/'));
          const screenshot = await page.screenshot({
            fullPage: true, animations: 'disabled', style: 'video { visibility: hidden }',
          });
          return createHash('sha256').update(screenshot).digest('hex');
        };
        assert.equal(await capture('pruebas/'), await capture('referencia/pruebas/'), route);
      }
    });
  });
}

for (const prefix of ['', 'pruebas/']) {
  test(`directorio, obras y formulario en /${prefix}`, async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      await page.goto(`${baseUrl}${prefix}`);
      await page.getByRole('button', { name: 'Menú' }).click();
      await page.getByRole('link', { name: 'Arquitectas | Oficios y Obras' }).click();
      await page.getByText('Ángela Prueba', { exact: true }).waitFor();
      const search = page.getByRole('searchbox');
      await search.fill('angela');
      await search.press('Tab');
      assert.equal(await page.locator('#results .person').count(), 1);
      await page.locator('#results a[href="#/perfil/perfil-prueba"]').click();
      await page.waitForURL('**/#/perfil/perfil-prueba');
      assert.equal(await page.locator('nav a[aria-current=page]').getAttribute('href'), '#/directorio');
      await page.getByRole('link', { name: 'Ver sus obras' }).click();
      await page.getByRole('link', { name: /Patio de prueba/ }).click();
      await page.getByRole('heading', { name: 'Patio de prueba' }).waitFor();
      assert.equal(await page.locator('#editorial-participation').count(), 0);
      await page.goBack();
      await page.getByRole('heading', { name: 'Obras de Ángela Prueba' }).waitFor();
      await page.goto(`${baseUrl}${prefix}#/contacto`);
      await page.getByRole('button', { name: /Enviar solicitud/ }).click();
      assert.equal(await page.locator('[aria-invalid=true]').count(), 4);
      assert.equal(await page.locator(':focus').getAttribute('name'), 'nombre');
    });
  });
}

async function mockTurnstile(page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render(container, options) {
        window.testWidget = options;
        options.callback('token-' + options.action);
        return options.action;
      },
      reset() {
        window.widgetResets = (window.widgetResets || 0) + 1;
        window.testWidget.callback('token-' + window.testWidget.action);
      },
      remove() {},
    };`,
  }));
}

test('solicitudes reales con API y Turnstile simulados', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const submissions = [];
    let catalogAvailable = false;
    let releaseContact;
    const holdContact = new Promise(resolve => { releaseContact = resolve; });
    await page.route(/https:\/\/script\.google\.com\/macros\/s\/AKfycbzByIsypoNw_NUDdKyjuX4XKKAPjEq2BspWu3BRf-mv0fh3NO5wlCdoTyufQy5Dp7pv\/exec/, async route => {
      const request = route.request();
      if (request.method() === 'GET') {
        await route.fulfill({ json: catalogAvailable ? {
          ok: true,
          datos: [
            { codigo: 'B', nombre: 'Segunda opción', orden: 2 },
            { codigo: 'A', nombre: '<b>Primera opción</b>', orden: 1 },
          ],
        } : { ok: false } });
        return;
      }
      assert.equal(request.headers()['content-type'], 'text/plain;charset=UTF-8');
      const payload = JSON.parse(request.postData());
      submissions.push(payload);
      if (payload.tipo === 'contacto') await holdContact;
      await route.fulfill({ json: payload.tipo === 'contacto'
        ? { ok: false, mensaje: '<b>Intenta nuevamente</b>' }
        : { ok: true, mensaje: 'Obra registrada.', id: 'OB-100' } });
    });

    const form = page.locator('#request-form');
    const status = page.locator('#request-status');
    const fillContact = async () => {
      await form.locator('[name=nombre]').fill('Andrea Demo');
      await form.locator('[name=correo]').fill('andrea@example.com');
    };
    await page.goto(`${baseUrl}pruebas/#/contacto/publicidad`);
    await page.getByText(/Usa datos ficticios/).waitFor();
    await page.waitForFunction(() => window.testWidget?.action === 'contacto');
    await fillContact();
    await form.locator('[name=telefono]').fill('912345678');
    await form.locator('[name=mensaje]').fill('Mensaje ficticio de contacto.');
    const send = form.locator('[type=submit]');
    await send.click();
    assert.equal(await form.locator('[name=telefono]').getAttribute('aria-invalid'), 'true');
    await form.locator('[name=telefono]').fill('+56912345678');
    await page.evaluate(() => window.testWidget['expired-callback']());
    await send.click();
    await status.getByText(/Completa la verificación/).waitFor();
    assert.equal(submissions.length, 0);
    await page.evaluate(() => window.testWidget['error-callback']('110200'));
    await page.locator('#request-challenge-status').getByText(/dominio.*110200/).waitFor();
    await page.getByRole('button', { name: 'Reintentar verificación' }).click();
    await send.click();
    assert.equal(await send.isDisabled(), true);
    await form.evaluate(element => element.requestSubmit());
    releaseContact();
    await status.getByText('<b>Intenta nuevamente</b>', { exact: true }).waitFor();
    assert.equal(await status.locator('b').count(), 0);
    assert.equal(await form.locator('[name=nombre]').inputValue(), 'Andrea Demo');
    assert.deepEqual(submissions, [{
      tipo: 'contacto', nombre: 'Andrea Demo', correo: 'andrea@example.com',
      telefono: '+56912345678', tipo_contacto: 'PARTNER', mensaje: 'Mensaje ficticio de contacto.',
      turnstile_token: 'token-contacto',
    }]);
    assert.equal(await page.evaluate(() => window.widgetResets), 2);

    await page.evaluate(() => { location.hash = '#/participa/obra'; });
    await page.getByText(/No pudimos cargar los tipos/).waitFor();
    assert.equal(await send.isDisabled(), true);
    assert.equal(await form.locator('input[type=file]').count(), 0);
    catalogAvailable = true;
    await page.getByRole('button', { name: 'Reintentar carga' }).click();
    await form.getByRole('option', { name: '<b>Primera opción</b>' }).waitFor({ state: 'attached' });
    assert.deepEqual(await form.locator('[name=tipo_obra] option').evaluateAll(options => options.map(option => option.value)), ['', 'A', 'B']);
    await page.waitForFunction(() => window.testWidget?.action === 'obra');
    await fillContact();
    await form.locator('[name=nombre_obra]').fill('Obra de prueba');
    await form.locator('[name=tipo_obra]').selectOption('A');
    await form.locator('[name=superficie_m2]').fill('0');
    await form.locator('[name=ubicacion]').fill('Santiago');
    await form.locator('[name=descripcion]').fill('Descripción ficticia de la obra.');
    await send.click();
    assert.equal(await form.locator('[name=superficie_m2]').getAttribute('aria-invalid'), 'true');
    await form.locator('[name=superficie_m2]').fill('123.5');
    await send.click();
    await status.getByText(/Identificador: OB-100/).waitFor();
    assert.equal(await form.locator('[name=nombre]').inputValue(), '');
    assert.deepEqual(submissions[1], {
      tipo: 'obra', nombre: 'Andrea Demo', correo: 'andrea@example.com', telefono: '',
      nombre_obra: 'Obra de prueba', tipo_obra: 'A', superficie_m2: 123.5, ubicacion: 'Santiago',
      descripcion: 'Descripción ficticia de la obra.', turnstile_token: 'token-obra',
    });
  });
});

test('el directorio filtra todos los perfiles antes de paginar', async () => {
  const profiles = Array.from({ length: 13 }, (_, index) => ({
    ...sheetRows[0],
    id: `perfil-${index + 1}`,
    name: `Arquitecta ${index + 1}`,
    city: index < 6 ? 'Santiago' : 'Valparaíso',
    field: index < 12 ? 'Vivienda' : 'Urbanismo',
  }));

  await withPage({ width: 390, height: 844 }, async page => {
    await page.goto(`${baseUrl}pruebas/#/directorio`);
    const cards = page.locator('#results .person');
    const pagination = page.getByRole('navigation', { name: 'Paginación del directorio' });
    const previous = pagination.getByRole('button', { name: 'Anterior' });
    const next = pagination.getByRole('button', { name: 'Siguiente' });
    await pagination.getByText('Página 1 de 3').waitFor();
    assert.equal(await cards.count(), 6);
    assert.equal(await previous.isDisabled(), true);
    await next.press('Enter');
    await pagination.getByText('Página 2 de 3').waitFor();
    assert.equal(await page.locator(':focus').getAttribute('id'), 'results');
    assert.equal(await cards.count(), 6);
    await next.click();
    await pagination.getByText('Página 3 de 3').waitFor();
    assert.equal(await cards.count(), 1);
    assert.equal(await next.isDisabled(), true);
    await previous.click();
    await pagination.getByText('Página 2 de 3').waitFor();

    await page.getByLabel('Ciudad').selectOption('Valparaíso');
    await pagination.getByText('Página 1 de 2').waitFor();
    await cards.getByText('Arquitecta 7', { exact: true }).waitFor();
    await page.getByLabel('Especialidad').selectOption('Urbanismo');
    await page.getByRole('searchbox').fill('valparaiso');
    await cards.getByText('Arquitecta 13', { exact: true }).waitFor();
    assert.equal(await cards.count(), 1);
    assert.equal(await page.locator('#count').textContent(), '1 de 13 perfiles');
    assert.equal(await pagination.isVisible(), false);

    await page.getByRole('button', { name: 'Limpiar' }).click();
    await pagination.getByText('Página 1 de 3').waitFor();
    assert.equal(await cards.count(), 6);
  }, { json: profiles });
});

test('Encuentros permite compartir el artículo y volver al listado sin mostrar reacciones', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    const article = `${baseUrl}pruebas/#/encuentros/mujeres-arquitectas`;
    await page.goto(article);
    await page.locator('.encounter-article h1').waitFor();
    assert.equal(await page.locator('#editorial-participation, #comment-text').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Me gusta' }).count(), 0);
    const url = 'https://pruebas.espacioarquitecta.cl/#/encuentros/mujeres-arquitectas';
    for (const [id, key] of [['whatsapp', 'text'], ['facebook', 'u'], ['linkedin', 'url']]) {
      const href = await page.locator('#article-' + id).getAttribute('href');
      assert.ok(new URL(href).searchParams.get(key).endsWith(url));
    }
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.locator('#article-copy').click();
    assert.equal(await page.locator('#article-copy-fallback input').inputValue(), url);
    await page.getByRole('link', { name: /Volver a Encuentros/ }).click();
    await page.waitForURL('**/#/servicios/encuentros');
  });
});
test('el directorio distingue una lista vacía de un fallo de Sheets', async () => {
  const viewport = { width: 1366, height: 900 };
  const directory = `${baseUrl}pruebas/#/directorio`;
  await withPage(viewport, async page => {
    await page.goto(directory);
    await page.getByRole('heading', { name: 'No encontramos coincidencias.' }).waitFor();
    await page.locator('.skip').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#main' && document.activeElement?.id === 'main');
  }, { json: [] });
  await withPage(viewport, async page => {
    await page.goto(directory);
    await page.getByRole('alert').filter({ hasText: 'No fue posible cargar el directorio' }).waitFor();
  }, { status: 503 });
});
test('las vistas extraídas conservan enlaces de LAB, agenda y membresías', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    await page.route('**/exec?tipo=agenda', route => route.fulfill({ json: [
      { id: 'AGE001', titulo: 'Miradas que construyen comunidad', fecha_inicio: '2099-11-12',
        estado_temporal: 'PROXIMO', inscripcion_url: 'https://example.com/inscripcion' },
    ] }));
    await page.goto(`${baseUrl}pruebas/#/servicios`);
    await page.getByRole('link', { name: 'Ver Agenda' }).click();
    await page.getByRole('link', { name: 'Miradas que construyen comunidad' }).click();
    await page.waitForURL('**/#/actividad/AGE001');
    assert.equal(await page.getByRole('link', { name: /Inscribirme/ }).getAttribute('href'),
      'https://example.com/inscripcion');
    await page.goto(`${baseUrl}pruebas/#/membresias`);
    await page.getByRole('link', { name: 'Publicidad' }).click();
    assert.equal(await page.locator('select[name=tipo_contacto]').inputValue(), 'PARTNER');
  });
});

test('Agenda filtra y ordena la lista completa antes de paginar', async () => {
  const row = (id, titulo, fecha_inicio, extra) => ({
    id, titulo, fecha_inicio, estado_temporal: 'PROXIMO', inscripcion_url: 'https://example.com/inscribir',
    informacion_url: 'https://example.com/detalles', ...extra,
  });
  const rows = [
    ...Array.from({ length: 7 }, (_, index) => row('fut-' + index, 'Próxima ' + index,
      '2026-12-' + (20 - index))),
    row('pas-1', 'Realizada antigua', '2026-11-12', { estado_temporal: 'FINALIZADO' }),
    row('can', 'Cancelada', '2026-12-04', { estado_temporal: 'CANCELADO' }),
    row('pos', 'Postergada', '2026-12-04', { estado_temporal: 'POSTERGADO' }),
    row('pas-2', 'Realizada reciente', '2026-12-02', { estado_temporal: 'FINALIZADO' }),
    row('curso', 'En curso <img src="x">', '2026-12-03', {
      hora_inicio: '21:00', hora_fin: '23:59', gratuito: true, imagen_url: 'javascript:void(0)',
      tipo: 'Taller', modalidad: 'Presencial',
      estado_temporal: 'EN_CURSO',
    }),
  ];
  await withPage({ width: 390, height: 844 }, async page => {
    let requests = 0;
    await page.route('**/exec?tipo=agenda', route => {
      requests++;
      return route.fulfill({ json: rows });
    });
    await page.goto(`${baseUrl}pruebas/#/agenda`);
    const results = page.locator('#agenda-results');
    const titles = results.getByRole('heading', { level: 2 });
    const pagination = page.getByRole('navigation', { name: 'Paginación de la agenda' });
    await pagination.getByText('Página 1 de 2').waitFor();
    assert.equal(await titles.count(), 6);
    const current = results.locator('.agenda-row').first();
    assert.equal(await titles.first().textContent(), 'En curso <img src="x">');
    await current.getByText('En curso', { exact: true }).waitFor();
    await current.getByText('Taller · Presencial', { exact: true }).waitFor();
    assert.equal(await current.locator('.date').getAttribute('datetime'), '2026-12-03');
    assert.equal(await current.locator('.date').textContent(), '03DIC');
    await current.getByRole('link', { name: /Ver actividad/ }).click();
    await page.waitForURL('**/#/actividad/curso');
    await page.getByText('3 de diciembre de 2026', { exact: true }).waitFor();
    await page.getByText('Actividad gratuita', { exact: true }).waitFor();
    assert.equal(await page.locator('main img').count(), 0);
    await page.goBack();
    await pagination.getByText('Página 1 de 2').waitFor();
    await pagination.getByRole('button', { name: 'Siguiente' }).press('Enter');
    await pagination.getByText('Página 2 de 2').waitFor();
    assert.deepEqual(await titles.allTextContents(), ['Próxima 1', 'Próxima 0']);
    await titles.first().getByRole('link').click();
    await page.getByRole('link', { name: /Volver a la Agenda/ }).click();
    await pagination.getByText('Página 2 de 2').waitFor();

    await page.getByRole('button', { name: 'Actividades realizadas' }).click();
    assert.deepEqual(await titles.allTextContents(), ['Realizada reciente', 'Realizada antigua']);
    assert.equal(await pagination.isVisible(), false);
    await page.getByRole('button', { name: 'Todas las actividades' }).click();
    await pagination.getByText('Página 1 de 2').waitFor();
    for (const phase of ['cancelled', 'postponed']) {
      const row = results.locator('.agenda-row').filter({ has: page.locator(`[data-phase="${phase}"]`) });
      assert.equal(await row.count(), 1);
      await row.getByRole('link', { name: /Ver actividad/ }).click();
      await page.getByRole('link', { name: /Más información/ }).waitFor();
      assert.equal(await page.getByRole('link', { name: /Inscribirme/ }).count(), 0);
      assert.equal(await page.getByRole('button', { name: /Agregar a mi calendario/ }).count(), 0);
      await page.goBack();
      await page.getByRole('button', { name: 'Todas las actividades' }).click();
    }
    await page.goto(`${baseUrl}pruebas/#/inscripcion/can`);
    await page.getByRole('heading', { name: 'Cancelada', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: /Inscribirme/ }).count(), 0);
    assert.equal(requests, 1);
  });
});

test('la ficha editorial usa resumen, perfiles vinculados y calendario de Chile', async () => {
  const profiles = Array.from({ length: 5 }, (_, index) => ({
    ...sheetRows[0], id: 'perfil-' + index, name: 'Arquitecta ' + index,
  }));
  await withPage({ width: 390, height: 844 }, async page => {
    await page.route('**/exec?tipo=agenda', route => route.fulfill({ json: [
      { id: 'evento', titulo: 'Taller editorial', resumen: 'Resumen de prueba',
        descripcion: 'Línea uno\nLínea dos\n\nSegundo párrafo', destacado: true,
        organizador: 'Organización', estado_temporal: 'PROXIMO', fecha_inicio: '2026-12-15',
        fecha_fin: '2026-12-15', hora_inicio: '18:00', ubicacion: 'Edificio', ciudad: 'Santiago',
        arquitectas_ids: ['perfil-4', 'sin-publicar'] },
      { id: 'dia-completo', titulo: 'Día completo', resumen: 'Texto único', descripcion: 'Texto único',
        estado_temporal: 'PROXIMO', fecha_inicio: '2026-12-16', fecha_fin: '2026-12-17' },
    ] }));
    await page.goto(`${baseUrl}pruebas/#/agenda`);
    await page.getByText('Resumen de prueba', { exact: true }).waitFor();
    assert.equal(await page.getByText('Segundo párrafo', { exact: true }).count(), 0);
    await page.getByRole('link', { name: 'Taller editorial' }).click();
    await page.locator('.agenda-hero').getByText('Resumen de prueba', { exact: true }).waitFor();
    assert.deepEqual(await page.locator('.agenda-description').allTextContents(),
      ['Línea uno\nLínea dos', 'Segundo párrafo']);
    await page.getByText('Destacada', { exact: true }).waitFor();
    await page.getByText('Organización', { exact: true }).waitFor();
    assert.equal(await page.locator('.agenda-info time[datetime="2026-12-15"]').count(), 1);
    assert.equal(await page.locator('.agenda-info time[datetime="18:00"]').count(), 1);
    assert.equal(await page.getByText('Valor', { exact: true }).count(), 0);
    const related = page.locator('#agenda-related');
    await related.getByRole('link', { name: /Arquitecta 4/ }).waitFor();
    assert.equal(await related.getByRole('link').count(), 1);
    assert.equal(await page.getByRole('link', { name: /Compartir por WhatsApp/ }).getAttribute('href'),
      'https://wa.me/?text=' + encodeURIComponent('Taller editorial\n' + page.url()));

    async function downloadCalendar() {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Agregar a mi calendario' }).click();
      const download = await pending;
      return readFile(await download.path(), 'utf8');
    }
    const timed = await downloadCalendar();
    assert.match(timed, /DTSTART:20261215T210000Z/);
    assert.doesNotMatch(timed, /DTEND/);
    assert.match(timed, /LOCATION:Edificio · Santiago/);
    await page.goto(`${baseUrl}pruebas/#/actividad/dia-completo`);
    await page.getByText('Texto único', { exact: true }).waitFor();
    assert.equal(await page.getByText('Texto único', { exact: true }).count(), 1);
    assert.equal(await page.getByRole('heading', { name: 'Sobre la actividad' }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: /Arquitectas vinculadas/ }).count(), 0);
    const allDay = await downloadCalendar();
    assert.match(allDay, /DTSTART;VALUE=DATE:20261216/);
    assert.match(allDay, /DTEND;VALUE=DATE:20261218/);
  }, { json: profiles });
});

test('Agenda muestra carga, permite reintentar y distingue una lista vacía', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    let respond;
    const firstResponse = new Promise(resolve => { respond = resolve; });
    let requests = 0;
    await page.route('**/exec?tipo=agenda', async route => {
      if (++requests === 1) {
        await firstResponse;
        return route.fulfill({ status: 503 });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto(`${baseUrl}#/agenda`);
    await page.getByRole('status').filter({ hasText: 'Cargando actividades' }).waitFor();
    respond();
    await page.getByRole('alert').filter({ hasText: 'No fue posible cargar la agenda' }).waitFor();
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await page.getByText('No hay próximas actividades.').waitFor();
    assert.equal(requests, 2);
  });
});

test('Obras excluye las publicaciones de maqueta', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    await page.goto(`${baseUrl}pruebas/#/proyectos`);
    const works = page.locator('#collection-results a');
    await works.getByRole('heading', { name: 'Patio de prueba' }).waitFor();
    assert.equal(await works.count(), 1);
    assert.deepEqual(await page.locator('#topic option').allTextContents(), ['Todos los temas', 'Proyectos']);

    await page.goto(`${baseUrl}pruebas/#/publicacion/escuchar-territorio`);
    await page.getByRole('heading', { name: 'Volvamos a encontrarnos.' }).waitFor();
  });
});

test('Podcast filtra, pagina y enlaza episodios y perfiles con los datos oficiales', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const site = `${baseUrl}pruebas/`;
    const participant = { id: 'perfil-prueba', name: 'Ángela Prueba', rol: 'Entrevistadora', photo: 'javascript:alert(1)' };
    const episode = {
      id: 'POD-uno', titulo: 'Arquitectura & ciudad', fecha_publicacion: '2025-02-20', temporada: '2',
      episodio: '3', duracion: '00:23:44', categorias: 'Urbanismo; Ciudad; Urbanismo', destacado: true,
      descripcion: '<p>Una &amp; dos voces.</p><script>alert(1)</script><p>&lt;img id="injected"&gt;</p>',
      arquitectas_ids: [participant.id, participant.id, '../mal'], arquitectas: [participant, participant],
      imagen_url: 'https://example.test/portada.jpg',
      audio_url: 'https://example.test/audio.mp3', youtube_url: 'javascript:alert(1)',
      spotify_url: 'https://podcasters.spotify.com/pod/show/test/episodes/uno?x=1&y=2',
    };
    const extra = Array.from({ length: 6 }, (_, index) => ({
      id: 'POD-' + index, titulo: 'Episodio adicional ' + index, fecha_publicacion: '2024-01-0' + (index + 1),
    }));
    let podcastRequests = 0;
    let directoryRequests = 0;
    let audioRequests = 0;
    await page.route('https://example.test/**', route => {
      if (route.request().url().endsWith('.mp3')) audioRequests++;
      return route.abort();
    });
    await page.route(url => url.searchParams.get('tipo') === 'podcasts', route => {
      podcastRequests++;
      return route.fulfill({ json: [extra[0], episode, episode, ...extra.slice(1), { id: 'a/b', titulo: 'Inválido' }] });
    });
    await page.route(url => url.hostname === 'script.google.com' && !url.search, route => {
      directoryRequests++;
      return route.fulfill({ json: sheetRows });
    });

    await page.goto(site + '#/voces');
    await page.getByText('7 de 7 episodios').waitFor();
    const cards = page.locator('#podcast-results .card');
    assert.equal(await cards.count(), 6);
    assert.equal(await cards.first().locator('h3').textContent(), episode.titulo);
    await cards.first().getByText('Destacado').waitFor();
    assert.equal(directoryRequests, 0);
    assert.equal(audioRequests, 0);
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByText('Página 2 de 2').waitFor();
    assert.equal(await cards.count(), 1);

    const architect = page.getByLabel('Arquitecta', { exact: true });
    const topic = page.getByLabel('Temática', { exact: true });
    await architect.selectOption(':unassigned');
    await page.getByText('6 de 7 episodios').waitFor();
    await cards.first().click();
    await page.getByRole('heading', { name: 'Episodio adicional 5', level: 1 }).waitFor();
    assert.equal(await page.locator('main audio, main a[target="_blank"], .podcast-participants').count(), 0);
    await page.getByAltText('Logotipo de ESPACIOaRQUITECTA').and(page.locator('main img')).waitFor();
    await page.getByRole('link', { name: 'Sus Voces' }).click();
    await topic.selectOption('Urbanismo');
    await page.getByText('1 de 7 episodios').waitFor();
    await architect.selectOption(':unassigned');
    await page.getByText('No encontramos episodios con estos filtros.').waitFor();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await page.getByText('7 de 7 episodios').waitFor();
    await architect.selectOption(participant.id);
    await page.getByText('1 de 7 episodios').waitFor();
    await cards.first().click();
    await page.waitForURL('**/#/voces/POD-uno');
    await page.reload();
    await page.getByRole('heading', { name: episode.titulo }).waitFor();
    await page.getByText('Temporada 2', { exact: false }).waitFor();
    await page.getByText('Una & dos voces.', { exact: false }).waitFor();
    await page.getByText('<img id="injected">', { exact: false }).waitFor();
    assert.equal(await page.locator('#injected, main script, .podcast-participants img').count(), 0);
    assert.equal(await page.getByRole('link', { name: /YouTube/ }).count(), 0);
    assert.equal(await page.locator('audio').getAttribute('preload'), 'none');
    assert.equal(await page.locator('audio').getAttribute('autoplay'), null);
    assert.equal(await page.getByRole('link', { name: /Abrir en Spotify/ }).getAttribute('href'), episode.spotify_url);
    await page.getByText(participant.rol, { exact: true }).waitFor();
    const profileLinks = page.locator('.podcast-participants').getByRole('link', { name: participant.name });
    assert.equal(await profileLinks.count(), 1);
    await profileLinks.click();
    await page.waitForURL('**/#/perfil/perfil-prueba');
    await page.getByRole('heading', { name: 'Participaciones en el podcast' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Participaciones en el podcast' }).waitFor();
    await page.locator('#profile-podcast').getByRole('link', { name: episode.titulo }).click();
    await page.waitForURL('**/#/voces/POD-uno');
    assert.equal(directoryRequests, 2);
    assert.equal(podcastRequests, 3);
    assert.equal(audioRequests, 0);
  });
});

test('Podcast prioriza retratos de invitadas y pasa a RSS o al logotipo si fallan', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const rss = 'https://example.test/episodio.svg';
    const broken = 'https://example.test/rota.svg';
    const drive = 'https://drive.google.com/file/d/invitada_1/view?resourcekey=llave';
    const logo = 'assets/logo-cuadros.jpeg';
    const host = { id: 'host', name: 'Anfitriona', rol: 'Entrevistadora', photo: 'https://example.test/host.svg' };
    const first = { id: 'guest1', name: 'Primera invitada', rol: 'Invitada', photo: drive };
    const second = { id: 'guest2', name: 'Segunda invitada', rol: 'Invitada', photo: 'https://example.test/segunda.svg' };
    const cases = [
      { id: 'retrato', arquitectas: [host, first, second], imagen_url: rss,
        src: 'https://drive.google.com/thumbnail?id=invitada_1&sz=w1000&resourcekey=llave', alt: 'Retrato de Primera invitada' },
      { id: 'otra-invitada', arquitectas: [{ ...first, photo: broken }, second], imagen_url: rss,
        src: second.photo, alt: 'Retrato de Segunda invitada' },
      { id: 'rss', arquitectas: [{ ...first, photo: broken }], imagen_url: rss,
        src: rss, alt: 'Imagen del episodio «rss»' },
      { id: 'logo', arquitectas: [{ ...first, photo: 'javascript:alert(1)' }, host], imagen_url: broken,
        src: logo, alt: 'Logotipo de ESPACIOaRQUITECTA' },
      { id: 'sin-imagen', arquitectas: [], src: logo, alt: 'Logotipo de ESPACIOaRQUITECTA' },
    ];
    const imageResponse = { contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>' };
    await page.route('https://drive.google.com/thumbnail**', route => route.fulfill(imageResponse));
    await page.route('https://example.test/**', route => route.request().url() === broken
      ? route.fulfill({ status: 404 })
      : route.fulfill(imageResponse));
    await page.route(url => url.searchParams.get('tipo') === 'podcasts', route => route.fulfill({
      json: cases.map(({ id, arquitectas, imagen_url }) => ({ id, titulo: id, arquitectas, imagen_url })),
    }));

    async function assertImage(locator, expected) {
      await locator.scrollIntoViewIfNeeded();
      await page.waitForFunction(({ selector, src, alt }) => {
        const image = document.querySelector(selector);
        return image?.getAttribute('src') === src && image.alt === alt && image.complete && image.naturalWidth > 0;
      }, expected);
      assert.equal(await locator.evaluate(image => getComputedStyle(image).filter), 'none');
    }

    await page.goto(baseUrl + '#/voces');
    for (const { id, src, alt } of cases) {
      const selector = `#podcast-results a[href="#/voces/${id}"] img`;
      const image = page.locator(selector);
      await assertImage(image, { selector, src, alt });
      assert.equal(await image.evaluate(element => getComputedStyle(element).objectFit), 'contain');
    }

    for (const { id, src, alt, arquitectas } of cases) {
      await page.goto(baseUrl + '#/voces/' + id);
      await page.getByRole('heading', { name: id, level: 1, exact: true }).waitFor();
      const selector = 'main .podcast-episode-image';
      await assertImage(page.locator(selector), { selector, src, alt });
      assert.equal(await page.locator('.podcast-participants li').count(), arquitectas.length);
    }

    let logoRequests = 0;
    await page.route('**/assets/logo-cuadros.jpeg', route => {
      logoRequests++;
      return route.abort();
    });
    await page.goto(baseUrl + '#/voces/logo');
    const finalImage = page.locator('main .podcast-episode-image');
    await page.waitForFunction(() => {
      const image = document.querySelector('main .podcast-episode-image');
      return image?.complete && image.getAttribute('src') === 'assets/logo-cuadros.jpeg' && !image.naturalWidth;
    });
    assert.equal(await finalImage.getAttribute('data-podcast-fallbacks'), null);
    assert.equal(logoRequests, 1);
  });
});

test('un fallo de podcasts permite usar el perfil y reintentar hasta obtener una lista vacía', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    let requests = 0;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(url => url.searchParams.get('tipo') === 'podcasts', async route => {
      if (++requests === 1) {
        await pending;
        await route.fulfill({ status: 503 });
      } else {
        await route.fulfill({ json: [] });
      }
    });
    try {
      await page.goto(baseUrl + '#/voces');
      await page.getByText('Cargando episodios…').waitFor();
      await page.goto(baseUrl + '#/perfil/perfil-prueba');
      await page.getByRole('heading', { name: 'Ángela Prueba' }).waitFor();
      await page.goto(baseUrl + '#/voces');
      release();
      await page.getByRole('alert').filter({ hasText: 'No fue posible cargar el podcast' }).waitFor();
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await page.getByText('Todavía no hay episodios publicados.').waitFor();
      await page.goto(baseUrl + '#/perfil/perfil-prueba');
      await page.getByRole('heading', { name: 'Ángela Prueba' }).waitFor();
      assert.equal(await page.locator('#profile-podcast').isVisible(), false);
      assert.equal(requests, 2);
    } finally {
      release();
    }
  });
});

test('carga el catálogo bajo demanda y comparte la consulta durante la navegación', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    const site = `${baseUrl}pruebas/`;
    let requests = 0;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('https://script.google.com/**', async route => {
      if (['podcasts', 'publicidad'].includes(new URL(route.request().url()).searchParams.get('tipo'))) return route.fulfill({ json: [] });
      requests++;
      await pending;
      await route.fulfill({ json: sheetRows });
    });

    try {
      await page.goto(site);
      await page.getByRole('heading', { name: /Un espacio para/ }).waitFor();
      await page.goto(`${site}#/contacto`);
      await page.locator('#request-form').waitFor();
      assert.equal(requests, 0);

      await page.goto(`${site}#/perfil/perfil-prueba`);
      await page.getByRole('heading', { name: 'Cargando catálogo…' }).waitFor();
      await page.goto(`${site}#/publicacion/sheet-work-patio-prueba`);
      await page.getByRole('heading', { name: 'Cargando catálogo…' }).waitFor();
      await page.locator('.skip').focus();
      await page.keyboard.press('Enter');
      await page.waitForURL('**/#main');
      release();
      await page.getByRole('heading', { name: 'Patio de prueba' }).waitFor();
      assert.equal(await page.locator(':focus').getAttribute('id'), 'main');
      await page.goto(`${site}#/directorio`);
      await page.getByRole('heading', { name: 'Ángela Prueba' }).waitFor();
      assert.equal(requests, 1);
    } finally {
      release();
    }
  });
});

test('Publicidad del footer filtra por vigencia en Chile y conserva orden, enlaces e imagen móvil', async () => {
  await withPage({ width: 1366, height: 900 }, async page => {
    await page.clock.setFixedTime(new Date('2026-12-24T01:00:00Z'));
    const ad = {
      ubicacion: 'FOOTER', tipo: 'BANNER', fecha_inicio: '2026-12-23', fecha_fin: '2026-12-23',
      imagen_url: 'https://drive.google.com/file/d/banner/view', anunciante: 'Marca',
    };
    await page.route('**/exec?tipo=publicidad', route => route.fulfill({ json: [
      { ...ad, titulo: 'Primero', destino_url: 'https://example.org/', imagen_movil_url: 'https://example.org/mobile.png' },
      { ...ad, destino_url: 'javascript:alert(1)' },
      { ...ad, fecha_inicio: '2026-12-24', fecha_fin: '' },
      { ...ad, fecha_inicio: '', fecha_fin: '2026-12-22' },
      { ...ad, ubicacion: 'HOME' }, { ...ad, tipo: 'VIDEO' },
    ] }));
    const logo = route => route.fulfill({ path: 'assets/logo-cuadros.jpeg' });
    await page.route('https://drive.google.com/**', logo);
    await page.route('https://example.org/**', logo);
    await page.goto(baseUrl + 'pruebas/#/comunidad');
    const images = page.locator('.footer-ad img');
    await images.nth(1).waitFor();
    await images.first().waitFor();
    assert.deepEqual(await images.evaluateAll(list => list.map(img => img.alt)), ['Primero', 'Marca']);
    assert.match(await images.first().getAttribute('src'), /thumbnail\?id=banner/);
    const link = page.locator('.footer-ad a');
    assert.equal(await link.getAttribute('href'), 'https://example.org/');
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('.footer-ad img').currentSrc.endsWith('/mobile.png'));
    assert.match(await images.nth(1).evaluate(img => img.currentSrc), /thumbnail/);
  });
});

test('El footer mantiene la invitación sin reservar espacio si falla la publicidad', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    for (const response of [{ status: 503 }, { json: [] }, { json: [
      { ubicacion: 'FOOTER', tipo: 'BANNER', imagen_url: 'https://example.org/broken.png' },
    ] }]) {
      await page.route('**/exec?tipo=publicidad', route => route.fulfill(response));
      await page.route('https://example.org/**', route => route.abort());
      await page.goto(baseUrl + '#/comunidad', { waitUntil: 'networkidle' });
      assert.equal(await page.locator('.footer-ad').isVisible(), false);
      assert.equal(await page.locator('.footer-ad img').count(), 0);
      assert.ok(await page.getByText(/Tu marca y producto/).isVisible());
    }
  });
});
