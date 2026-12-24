const endpoint = 'https://script.google.com/macros/s/AKfycbz52MqPofoRNn_Q-EJ2YP8Y6dJCZUKszerr_kZbo1VnEfaxo3T_vfLeWuG6fEBJKIRa/exec';

async function fetchSheetData(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {signal: controller.signal, cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function requireRows(rows) {
  if (!Array.isArray(rows)) throw new Error('Formato inesperado');
  return rows;
}

export async function fetchArchitectRows() {
  return requireRows(await fetchSheetData(endpoint));
}

export async function fetchAgendaRows() {
  return requireRows(await fetchSheetData(endpoint + '?tipo=agenda'));
}

export async function fetchPodcastRows() {
  return requireRows(await fetchSheetData(endpoint + '?tipo=podcasts'));
}

export async function fetchAdvertisingRows() {
  return requireRows(await fetchSheetData(endpoint + '?tipo=publicidad'));
}
