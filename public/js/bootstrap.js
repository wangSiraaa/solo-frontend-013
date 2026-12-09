import { escapeHtml } from './api.js';

const view = document.getElementById('view');
const backButton = document.getElementById('back-btn');
const searchInput = document.getElementById('catalog-search');
const toastElement = document.getElementById('toast');
const announcer = document.getElementById('announcer');

let activeCleanup = null;
let toastTimer = null;

export function toast(message, tone = 'info', duration = 3400) {
  toastElement.textContent = message;
  toastElement.className = `toast is-visible toast--${tone === 'error' ? 'error' : tone === 'success' ? 'success' : 'info'}`;
  toastElement.hidden = false;
  announcer.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastElement.classList.remove('is-visible');
    setTimeout(() => { toastElement.hidden = true; }, 220);
  }, duration);
}

export function navigate(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}

export function parseHashRoute() {
  const rawHash = location.hash.replace(/^#/, '') || '/';
  const [pathPart = '/', queryPart = ''] = rawHash.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart);
  return { rawHash, pathPart, segments, params };
}

export function currentSearchQuery() {
  return searchInput.value.trim();
}

export function setSearchQuery(value) {
  searchInput.value = value || '';
  window.dispatchEvent(new CustomEvent('app:search', { detail: { query: searchInput.value } }));
}

export function updateHashQuery(patch) {
  const route = parseHashRoute();
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined || value === '') route.params.delete(key);
    else route.params.set(key, String(value));
  }
  const query = route.params.toString();
  const nextHash = `#/${route.segments.join('/')}${query ? `?${query}` : ''}`;
  history.replaceState(null, '', nextHash);
  return nextHash;
}

function updateShellForRoute(route) {
  const [first] = route.segments;
  backButton.disabled = !first;
  // The back control is reserved in the same grid cell on every route. On the
  // directory it is disabled; on sub-pages it returns to the directory.
  backButton.setAttribute('aria-label', first === 'calendar' || first === 'desk' || first === 'receipt'
    ? '返回楼宇目录'
    : '已在楼宇目录');
  backButton.title = backButton.disabled ? '已在楼宇目录' : '返回楼宇目录';
  document.querySelectorAll('[data-role-link]').forEach((link) => {
    const target = link.getAttribute('href');
    const active = target === '#/desk' ? first === 'desk' : (!first || first === 'calendar' || first === 'receipt');
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

async function renderRoute() {
  const route = parseHashRoute();
  updateShellForRoute(route);
  if (activeCleanup) {
    try { activeCleanup(); } catch (error) { console.error('cleanup failed', error); }
    activeCleanup = null;
  }
  view.innerHTML = '<div class="loading-state"><span class="spinner" aria-hidden="true"></span> 正在打开交接站…</div>';
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

  try {
    const [first] = route.segments;
    if (first === 'calendar') {
      const { mountCalendar } = await import('./calendar.js');
      activeCleanup = await mountCalendar(view, route, { searchInput, toast });
    } else if (first === 'desk') {
      const { mountDesk } = await import('./desk.js');
      activeCleanup = await mountDesk(view, route, { searchInput, toast });
    } else if (first === 'receipt') {
      const { mountReceipt } = await import('./receipt.js');
      activeCleanup = await mountReceipt(view, route, { searchInput, toast });
    } else {
      const { mountDirectory } = await import('./directory.js');
      activeCleanup = await mountDirectory(view, route, { searchInput, toast });
    }
  } catch (error) {
    console.error(error);
    view.innerHTML = `<section class="error-state" role="alert">
      <h1>页面未能打开</h1>
      <p>${escapeHtml(error.message || '未知错误')}</p>
      <p><a class="button control-btn--primary" href="#/">返回楼宇目录</a></p>
    </section>`;
  }
}

backButton.addEventListener('click', () => {
  const route = parseHashRoute();
  const [first] = route.segments;
  if (first && first !== '/') {
    location.hash = '#/';
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    searchInput.focus();
  }
});

searchInput.addEventListener('input', () => {
  window.dispatchEvent(new CustomEvent('app:search', { detail: { query: searchInput.value } }));
});

window.addEventListener('hashchange', renderRoute);

window.__bookingStation = {
  toast,
  navigate,
  parseHashRoute,
  updateHashQuery,
  currentSearchQuery,
  setSearchQuery,
  version: '1.0.0',
};

renderRoute();
