const siteKey = '0x4AAAAAAGhqIJGIn-wMrQ1f';
let loading;

function loadTurnstile() {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      const timer = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new Error('Turnstile no disponible'));
      }
      script.addEventListener('error', fail, { once: true });
      script.addEventListener('load', () => {
        if (!window.turnstile?.render) {
          fail();
          return;
        }
        clearTimeout(timer);
        resolve(window.turnstile);
      }, { once: true });
      document.head.append(script);
    }).catch(error => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

export async function mountTurnstile(container, action, callbacks) {
  const api = await loadTurnstile();
  if (!container.isConnected) return;
  const widget = api.render(container, {
    sitekey: siteKey,
    action,
    size: container.clientWidth < 300 ? 'compact' : 'flexible',
    language: 'es',
    'response-field': false,
    'refresh-expired': 'manual',
    'refresh-timeout': 'manual',
    callback: callbacks.verified,
    'expired-callback': callbacks.expired,
    'timeout-callback': callbacks.expired,
    'error-callback': callbacks.failed,
  });
  return {
    reset: () => api.reset(widget),
    remove: () => api.remove(widget),
  };
}
