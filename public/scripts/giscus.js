// Pick the saved blog theme before Giscus creates its frame, including on lazy loads.
(() => {
  const loader = document.currentScript;
  const root = loader.parentElement;
  const { client: src, ...config } = loader.dataset;
  const theme = () => document.body.classList.contains('theme-light')
    ? 'noborder_light'
    : 'transparent_dark';

  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.crossOrigin = 'anonymous';
  Object.assign(script.dataset, config, { theme: theme() });

  function syncTheme() {
    const next = theme();
    script.dataset.theme = next;
    const frame = root.querySelector('iframe.giscus-frame');
    frame?.contentWindow?.postMessage(
      { giscus: { setConfig: { theme: next } } },
      'https://giscus.app'
    );
  }

  // A visitor can switch themes while the iframe is still loading.
  root.addEventListener('load', event => {
    if (event.target.matches('iframe.giscus-frame')) syncTheme();
  }, true);
  new MutationObserver(syncTheme).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
  // Remember counts only when Giscus has reported a value for this note.
  if (config.emitMetadata === '1') {
    window.addEventListener('message', event => {
      if (event.origin !== 'https://giscus.app' ||
          event.source !== root.querySelector('iframe.giscus-frame')?.contentWindow) return;
      const data = event.data?.giscus;
      const discussion = data?.discussion;
      let count = discussion?.totalCommentCount;
      if (Number.isSafeInteger(count)) count += discussion.totalReplyCount || 0;
      else if (data?.error?.includes?.('Discussion not found')) count = 0;
      if (!Number.isSafeInteger(count) || count < 0) return;
      try {
        const key = 'note-comments:' + location.pathname.replace(/\/$/, '');
        localStorage.setItem(key, JSON.stringify({count, time: Date.now()}));
      } catch {}
    });
  }
  root.append(script);
})();
