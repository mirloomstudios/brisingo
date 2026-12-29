/* Light and dark for every Mirloom page. Put it in <head>, so the page never flashes in the wrong theme:
     <script src="../../../shared/js/theme.js" data-start="device" data-key="theme"></script>
   data-start: "device" follows the visitor's device, "dark" or "light" always starts there. A choice is remembered under data-key.
   Every <button class="m-icon" data-theme-button> on the page then switches the theme. */
(() => {
  const root = document.documentElement, { start = 'device', key = 'theme' } = document.currentScript.dataset;
  let saved = null;
  try { saved = localStorage.getItem(key); } catch (e) { /* storage can be blocked */ }
  root.dataset.theme = saved === 'dark' || saved === 'light' ? saved : start !== 'device' ? start : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  addEventListener('DOMContentLoaded', () => {
    const buttons = document.querySelectorAll('[data-theme-button]');
    const label = () => buttons.forEach((b) => b.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Use light mode' : 'Use dark mode'));
    buttons.forEach((b) => b.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch (e) { /* storage can be blocked */ }
      label();
    }));
    label();
  });
})();
