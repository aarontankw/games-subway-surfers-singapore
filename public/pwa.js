// Install button, iPhone instructions, and the "Update" button when a new version has been deployed.
(() => {
  const $ = id => document.getElementById(id), btn = $('install'), sheet = $('ios');
  const installed = matchMedia('(display-mode:standalone)').matches || matchMedia('(display-mode:fullscreen)').matches || navigator.standalone === true;
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ask = null;

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (!installed) btn.hidden = false; });
  addEventListener('appinstalled', () => { ask = null; btn.hidden = true; });
  if (apple && !installed) btn.hidden = false; // iPhones and iPads have no install prompt, so explain it instead
  btn.onclick = async () => {
    if (!ask) { sheet.hidden = false; $('iosok').focus(); return; }
    const p = ask; ask = null; btn.hidden = true; p.prompt();
    try { await p.userChoice; } catch (e) {}
  };
  $('iosok').onclick = () => { sheet.hidden = true; btn.focus(); };

  if (!('serviceWorker' in navigator)) return;
  const offer = w => { $('update').hidden = false; $('update').onclick = () => { $('update').disabled = true; navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('update'); }; };
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    } catch (e) { console.warn('Offline play is not available:', e); }
  });
})();
