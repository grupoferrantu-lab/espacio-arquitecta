export function initShare(root, prefix, data) {
  const feedback = root.querySelector('#' + prefix + '-share-status');
  const whatsapp = root.querySelector('#' + prefix + '-whatsapp');
  whatsapp.href = 'https://wa.me/?text=' + encodeURIComponent(data.title + '\n' + data.url);

  const field = root.querySelector('#' + prefix + '-copy-fallback');
  root.querySelector('#' + prefix + '-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(data.url);
      feedback.textContent = 'Enlace copiado.';
    } catch {
      field.hidden = false;
      const input = field.querySelector('input');
      input.value = data.url;
      input.focus();
      input.select();
      feedback.textContent = 'Selecciona y copia el enlace.';
    }
  });

  const nativeShare = root.querySelector('#' + prefix + '-native-share');
  if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(data))) {
    nativeShare.hidden = false;
    nativeShare.addEventListener('click', async () => {
      try {
        await navigator.share(data);
      } catch (error) {
        if (error.name !== 'AbortError') feedback.textContent = 'No se pudo compartir. Puedes copiar el enlace.';
      }
    });
  }
}
