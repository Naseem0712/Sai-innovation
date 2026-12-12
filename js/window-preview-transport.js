// Calculator calls are read-only. Retry a transient failure once, but never
// retry a cancelled selection or turn an unpriced selection into a price.
(() => {
  const transient = new Set([408, 429, 500, 502, 503, 504]);
  async function getJson(url, options = {}) {
    const {signal, ...init} = options;
    for (const timeout of [20000, 18000]) {
      if (signal?.aborted) throw signal.reason || new Error('Cancelled');
      const attempt = new AbortController();
      const cancel = () => attempt.abort();
      signal?.addEventListener('abort', cancel, {once:true});
      const timer = setTimeout(cancel, timeout);
      try {
        const response = await fetch(url, {...init, signal:attempt.signal});
        if (!response.ok) {
          const err = new Error('Window service HTTP ' + response.status);
          err.status = response.status;
          throw err;
        }
        return await response.json();
      } catch (error) {
        if (signal?.aborted || (error.status != null && !transient.has(error.status)) || timeout === 18000) throw error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
      }
    }
  }
  window.woodenMaxWindowJson = getJson;
})();
