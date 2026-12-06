import { fetchWorkTypes, submitRequest } from '../integrations/requests.js';
import { mountTurnstile } from '../integrations/turnstile.js';
import { crumb, heading, shell } from '../ui/templates.js';

const contactTypes = [
  ['CONSULTA', 'Consulta'],
  ['MEMBRESIA', 'Membresía'],
  ['PODCAST', 'Participar del podcast'],
  ['PARTNER', 'Ser Partner (patrocinio, publicidad u otro)'],
];

function field(name, label, control, help = '') {
  return `<div class="request-field">
    <label for="request-${name}">${label}</label>
    ${control}
    ${help ? `<p class="request-help" id="help-${name}">${help}</p>` : ''}
    <span class="error" id="err-${name}"></span>
  </div>`;
}

function input(name, label, attributes, help = '') {
  return field(name, label, `<input id="request-${name}" name="${name}" ${attributes}
    aria-describedby="${help ? `help-${name} ` : ''}err-${name}">`, help);
}

function select(name, label, options = '', disabled = '') {
  return field(name, label, `<select id="request-${name}" name="${name}" required ${disabled}
    aria-describedby="err-${name}${disabled ? ' work-catalog-status' : ''}">
    <option value="">Selecciona una opción</option>${options}</select>`);
}

function textarea(name, label) {
  return field(name, label, `<textarea id="request-${name}" name="${name}" required
    minlength="10" maxlength="3000" aria-describedby="err-${name}"></textarea>`);
}

export function requestFormPage(type, id) {
  const work = type === 'obra';
  const preselected = id === 'membresia' ? 'MEMBRESIA' : id === 'publicidad' ? 'PARTNER' : '';
  const options = contactTypes.map(([code, label]) =>
    `<option value="${code}"${code === preselected ? ' selected' : ''}>${label}</option>`).join('');
  const testing = /(?:^|\/)pruebas(?:\/|$)/.test(location.pathname);
  return shell(crumb('comunidad', 'Comunidad') +
    heading('Formulario', work ? 'Enviar obra' : 'Conversemos.',
      work ? 'Comparte tu obra con el equipo de Espacio Arquitecta.' : 'Envía tu solicitud al equipo de Espacio Arquitecta.') + `
    ${testing ? '<p class="notice">Sitio de pruebas. Usa datos ficticios: las solicitudes enviadas sí serán almacenadas.</p>' : ''}
    ${!work && id && !preselected ? '<p class="notice">Si tu consulta se refiere a una arquitecta del directorio, indica su nombre en el mensaje.</p>' : ''}
    <form id="request-form" data-request-type="${type}" method="post" novalidate>
      <p>Los campos marcados con * son obligatorios.</p>
      <fieldset class="request-fields">
        ${work ? '<h2>Datos de contacto</h2>' : ''}
        <div class="form-grid">
          ${input('nombre', 'Nombre *', 'required minlength="2" maxlength="150" autocomplete="name"')}
          ${input('correo', 'Correo *', 'type="email" required minlength="5" maxlength="254" autocomplete="email"')}
        </div>
        ${input('telefono', 'Teléfono / WhatsApp (opcional)',
          'type="tel" autocomplete="tel" placeholder="+56912345678"',
          'Usa el código internacional. Si proporcionas tu número, Espacio Arquitecta podrá contactarte mediante WhatsApp para gestionar tu solicitud.')}
        ${work ? `
          <h2>Información de la obra</h2>
          ${input('nombre_obra', 'Nombre de la obra *', 'required minlength="2" maxlength="200"')}
          ${select('tipo_obra', 'Tipo de obra *', '', 'disabled')}
          <p id="work-catalog-status" class="request-help" role="status"></p>
          <button type="button" class="secondary" id="work-catalog-retry" hidden>Reintentar carga</button>
          ${input('superficie_m2', 'Superficie en m² (opcional)', 'type="number" min="0" step="any" inputmode="decimal"')}
          ${input('ubicacion', 'Ubicación *', 'required minlength="2" maxlength="200"')}
          ${textarea('descripcion', 'Descripción *')}
          <p class="notice">Una vez recibida tu solicitud, el equipo de Espacio Arquitecta se pondrá en contacto contigo para solicitar las fotografías y el material complementario de tu obra.</p>
        ` : select('tipo_contacto', 'Tipo de contacto *', options) + textarea('mensaje', 'Mensaje *')}
      </fieldset>
      <div id="request-challenge" aria-label="Verificación de seguridad"></div>
      <p id="request-challenge-status" class="request-help" role="status"></p>
      <button type="button" class="secondary" id="request-challenge-retry" hidden>Reintentar verificación</button>
      <button type="submit" disabled>${work ? 'Enviar obra' : 'Enviar solicitud'} ↗</button>
      <div class="form-status" id="request-status" role="status" tabindex="-1" hidden></div>
    </form>`);
}

function validationError(control, value) {
  if (control.validity.badInput) return 'Introduce un número válido.';
  if (!value) return control.required ? 'Completa este campo.' : '';
  if (control.minLength > 0 && value.length < control.minLength) return `Escribe al menos ${control.minLength} caracteres.`;
  if (control.maxLength > 0 && value.length > control.maxLength) return `Escribe como máximo ${control.maxLength} caracteres.`;
  if (control.type === 'email' && control.validity.typeMismatch) return 'Usa un formato como nombre@example.com.';
  if (control.type === 'tel' && !/^\+[1-9]\d{1,14}$/.test(value)) return 'Usa el formato internacional, por ejemplo +56912345678.';
  if (control.type === 'number' && !(Number.isFinite(Number(value)) && Number(value) > 0)) return 'Introduce una superficie mayor que cero.';
  return '';
}

export function initRequestForm(form) {
  const type = form.dataset.requestType;
  const fields = form.querySelector('.request-fields');
  const controls = [...fields.querySelectorAll('input, select, textarea')];
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector('#request-status');
  const catalog = form.elements.tipo_obra;
  const catalogStatus = form.querySelector('#work-catalog-status');
  const catalogRetry = form.querySelector('#work-catalog-retry');
  const challenge = form.querySelector('#request-challenge');
  const challengeStatus = form.querySelector('#request-challenge-status');
  const challengeRetry = form.querySelector('#request-challenge-retry');
  const lifetime = new AbortController();
  let catalogReady = !catalog;
  let sending = false;
  let widget;
  let token = '';

  function updateSubmit() {
    submit.disabled = sending || !catalogReady;
  }

  async function loadCatalog() {
    catalogReady = false;
    catalog.disabled = true;
    catalogRetry.hidden = true;
    catalogStatus.textContent = 'Cargando tipos de obra…';
    updateSubmit();
    try {
      const types = await fetchWorkTypes(AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)]));
      if (lifetime.signal.aborted) return;
      catalog.append(...types.map(({ codigo, nombre }) => new Option(nombre, codigo)));
      catalog.disabled = false;
      catalogReady = true;
      catalogStatus.textContent = '';
    } catch {
      if (lifetime.signal.aborted) return;
      catalogStatus.textContent = 'No pudimos cargar los tipos de obra. Reintenta la carga para poder enviar.';
      catalogRetry.hidden = false;
    }
    updateSubmit();
  }

  function challengeError(message) {
    if (lifetime.signal.aborted) return;
    token = '';
    challengeStatus.textContent = message;
    challengeRetry.hidden = false;
  }

  async function startChallenge() {
    token = '';
    challengeRetry.hidden = true;
    challengeStatus.textContent = 'Cargando verificación de seguridad…';
    try {
      if (widget) {
        widget.reset();
      } else {
        widget = await mountTurnstile(challenge, type, {
          verified(value) {
            if (lifetime.signal.aborted) return;
            token = value;
            challengeStatus.textContent = '';
            challengeRetry.hidden = true;
          },
          expired: () => challengeError('La verificación venció. Vuelve a verificarte para enviar.'),
          failed(code) {
            const messages = {
              110100: 'La clave de verificación no es válida.',
              110110: 'La clave de verificación no existe.',
              110200: 'La verificación no está habilitada para este dominio.',
              200500: 'No pudimos conectar con Cloudflare. Comprueba tu conexión y reintenta.',
            };
            const reference = /^\d{6}$/.test(String(code)) ? ` (código ${code})` : '';
            const message = Object.hasOwn(messages, code) ? messages[code] :
              'No pudimos completar la verificación de seguridad. Reintenta.';
            challengeError(message + reference);
            return true;
          },
        });
      }
    } catch {
      challengeError('No pudimos cargar la verificación de seguridad. Reintenta.');
    }
  }

  function showResult(message) {
    status.textContent = message;
    status.hidden = false;
    status.focus();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !catalogReady) return;
    status.hidden = true;
    status.textContent = '';
    const payload = { tipo: type };
    let firstInvalid;
    for (const control of controls) {
      const value = control.value.trim();
      const error = validationError(control, value);
      form.querySelector('#err-' + control.name).textContent = error;
      if (error) {
        control.setAttribute('aria-invalid', 'true');
        firstInvalid ??= control;
      } else {
        control.removeAttribute('aria-invalid');
      }
      payload[control.name] = control.type === 'number' ? (value ? Number(value) : null) : value;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    if (!token) {
      showResult('Completa la verificación de seguridad antes de enviar.');
      return;
    }

    payload.turnstile_token = token;
    token = '';
    sending = true;
    fields.disabled = true;
    challengeRetry.disabled = true;
    updateSubmit();
    showResult('Enviando tu solicitud…');
    try {
      const result = await submitRequest(payload);
      if (lifetime.signal.aborted) return;
      if (result.ok) {
        form.reset();
        const id = typeof result.id === 'string' || typeof result.id === 'number' ? result.id : '';
        showResult((result.message || 'Tu solicitud fue registrada.') + (id ? ` Identificador: ${id}.` : ''));
      } else {
        showResult(result.message || 'No pudimos registrar tu solicitud. Puedes volver a intentarlo.');
      }
    } catch {
      if (!lifetime.signal.aborted) {
        showResult('No pudimos confirmar el registro de tu solicitud. Tus datos siguen en el formulario.');
      }
    } finally {
      if (!lifetime.signal.aborted) {
        fields.disabled = false;
        challengeRetry.disabled = false;
        sending = false;
        updateSubmit();
        void startChallenge();
      }
    }
  });

  catalogRetry?.addEventListener('click', loadCatalog);
  challengeRetry.addEventListener('click', startChallenge);
  if (catalog) void loadCatalog();
  updateSubmit();
  void startChallenge();
  return () => {
    lifetime.abort();
    token = '';
    widget?.remove();
  };
}
