export async function fetchArchitectRows() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('https://script.google.com/macros/s/AKfycbz52MqPofoRNn_Q-EJ2YP8Y6dJCZUKszerr_kZbo1VnEfaxo3T_vfLeWuG6fEBJKIRa/exec', {signal: controller.signal, cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Formato inesperado');
    return rows;
  } finally {
    clearTimeout(timeout);
  }
}
