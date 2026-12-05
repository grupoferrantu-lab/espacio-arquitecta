const endpoint = 'https://script.google.com/macros/s/AKfycbzByIsypoNw_NUDdKyjuX4XKKAPjEq2BspWu3BRf-mv0fh3NO5wlCdoTyufQy5Dp7pv/exec';

export async function fetchWorkTypes(signal) {
  const response = await fetch(endpoint + '?tipo=tipos_obra', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Catálogo no disponible');
  const result = await response.json();
  if (result?.ok !== true || !Array.isArray(result.datos)) throw new Error('Catálogo no disponible');

  const codes = new Set();
  const types = [];
  for (const item of result.datos) {
    if (typeof item?.codigo !== 'string' || !item.codigo.trim() || codes.has(item.codigo) ||
        typeof item.nombre !== 'string' || !item.nombre.trim() || !Number.isFinite(item.orden)) continue;
    codes.add(item.codigo);
    types.push(item);
  }
  if (!types.length) throw new Error('Catálogo vacío');
  return types.sort((a, b) => a.orden - b.orden);
}

export async function submitRequest(payload) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  return {
    ok: response.ok && result?.ok === true,
    message: typeof result?.mensaje === 'string' ? result.mensaje.trim() : '',
    id: result?.id,
  };
}
