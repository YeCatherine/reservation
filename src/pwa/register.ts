/**
 * Registers the service worker (public/sw.js) in production builds, so the
 * installed app opens offline. Development keeps the network only.
 */
export function registerServiceWorker(
  enabled = import.meta.env.PROD,
  nav: Navigator = navigator
) {
  if (!enabled || !('serviceWorker' in nav)) return;
  window.addEventListener('load', () => {
    nav.serviceWorker.register('/sw.js').catch(() => {
      // Not fatal: the app still works online.
    });
  });
}
