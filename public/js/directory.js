import { api, escapeHtml } from './api.js';

export async function mountDirectory(root, route, { searchInput, toast }) {
  const abortController = new AbortController();
  let directory = null;
  let retryToken = 0;

  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Campus Rehearsal Directory</p>
      <h1 class="page-title">选择楼宇，核对安静时段，再把凭条交给值班台</h1>
      <p class="page-subtitle">目录覆盖 ${''}至少 18 个房间与连续 12 周；所有墙上时间按校园时区 America/New_York 解析。首次浏览目录不会加载日历编辑脚本或远周数据。</p>
    </section>
    <div class="loading-state"><span class="spinner" aria-hidden="true"></span> 正在读取楼宇目录…</div>
  `;

  const filterHandler = () => applyFilter(searchInput.value);
  window.addEventListener('app:search', filterHandler);

  function renderDirectory() {
    const semester = directory.semester;
    root.innerHTML = `
      <section class="page-head">
        <p class="eyebrow">Campus Rehearsal Directory</p>
        <h1 class="page-title">选择楼宇，核对安静时段，再把凭条交给值班台</h1>
        <p class="page-subtitle">共 ${directory.roomCount} 个房间、${semester.weeks} 个连续周（${semester.start} 至 ${semester.end}）。所有墙上时间按 ${directory.timeZone} 解析；秋季回拨的两个同名 01:00 具有不同真实瞬间。</p>
        <div class="stats-row" aria-label="目录统计">
          <span class="stat-chip"><strong>${directory.buildings.length}</strong> 栋楼宇</span>
          <span class="stat-chip"><strong>${directory.roomCount}</strong> 个房间</span>
          <span class="stat-chip"><strong>${directory.buildings.reduce((sum, b) => sum + b.quietRoomCount, 0)}</strong> 间安静房间</span>
          <span class="stat-chip">学期周 <strong>1–12</strong></span>
        </div>
      </section>
      <section aria-label="楼宇列表">
        <div id="building-grid" class="building-grid">
          ${directory.buildings.map(renderBuildingCard).join('')}
        </div>
        <div id="directory-empty" class="empty-state" hidden>没有匹配“${escapeHtml(searchInput.value)}”的楼宇或房间。</div>
      </section>
    `;
    applyFilter(searchInput.value);
  }

  function renderBuildingCard(building) {
    const searchText = [
      building.name, building.shortName, building.campus, building.address,
      building.description, building.highlight, building.roomIds.join(' '),
    ].join(' ').toLowerCase();
    return `
      <article class="building-card" data-building-card="${building.id}" data-search="${escapeHtml(searchText)}">
        <div class="building-card__top">
          <span class="building-card__icon" aria-hidden="true">${escapeHtml(building.id)}</span>
          <div>
            <h2 class="building-card__name">${escapeHtml(building.name)}</h2>
            <p class="building-card__campus">${escapeHtml(building.campus)} · ${escapeHtml(building.address)}</p>
          </div>
        </div>
        <p class="building-card__desc">${escapeHtml(building.description)}</p>
        <div class="building-card__meta">
          <span class="chip chip--primary">${building.roomCount} 个房间</span>
          <span class="chip chip--quiet">${building.quietRoomCount} 间安静</span>
          <span class="chip">12 周日历</span>
          <span class="chip chip--warn">${escapeHtml(building.highlight)}</span>
        </div>
        <a class="building-card__cta" href="#/calendar/${encodeURIComponent(building.id)}?week=${encodeURIComponent(directory.semester.start)}" data-open-building="${building.id}">
          <span>打开 ${escapeHtml(building.shortName)} 日历</span>
          <span aria-hidden="true">→</span>
        </a>
      </article>
    `;
  }

  function applyFilter(query) {
    const normalized = (query || '').trim().toLowerCase();
    const cards = Array.from(root.querySelectorAll('[data-building-card]'));
    let visible = 0;
    for (const card of cards) {
      const matches = !normalized || card.dataset.search.includes(normalized);
      card.hidden = !matches;
      if (matches) visible += 1;
    }
    const empty = root.querySelector('#directory-empty');
    if (empty) {
      empty.hidden = visible !== 0;
      empty.textContent = normalized
        ? `没有匹配“${query}”的楼宇、房间或标签。`
        : '当前没有可显示的楼宇。';
    }
  }

  async function load() {
    const token = ++retryToken;
    try {
      const payload = await api.buildings(abortController.signal);
      if (token !== retryToken) return;
      directory = payload.directory;
      renderDirectory();
      window.__directoryController = {
        getDirectory: () => directory,
        applyFilter,
      };
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error(error);
      root.innerHTML = `
        <section class="error-state" role="alert">
          <h1>楼宇目录读取失败</h1>
          <p>${escapeHtml(error.message)}</p>
          <button class="button control-btn--primary" type="button" id="directory-retry">重新读取目录</button>
        </section>`;
      root.querySelector('#directory-retry')?.addEventListener('click', load);
      toast('楼宇目录读取失败，请重试', 'error');
    }
  }

  await load();

  return () => {
    abortController.abort();
    window.removeEventListener('app:search', filterHandler);
    delete window.__directoryController;
  };
}
