import { $, h, api, money, formatDate, snackIndex } from './common.mjs';

const state = { page: 1, status: '', plan: '', q: '' };
let snacks = new Map();
let listRequestId = 0;

const loginEl = $('#login');
const dashEl = $('#dash');
const dashboardMsg = $('#dashboardMsg');
let refreshing = false;

const dials = (t) => `🍯${t.sweet} 🧂${t.salty} 🌶️${t.spicy} 🔊${t.crunch}`;
const snackNames = (slugs) => slugs.map((s) => snacks.get(s)?.name || s).join(', ');

function showLogin() { dashEl.hidden = true; loginEl.hidden = false; $('#password').focus(); }

async function showDashboard() {
  loginEl.hidden = true;
  dashEl.hidden = false;
  await refreshDashboard();
}

async function refreshDashboard() {
  if (refreshing || dashEl.hidden) return;
  refreshing = true;
  const button = $('#refreshBtn');
  button.disabled = true;
  button.textContent = 'Refreshing…';
  $('#lastUpdated').textContent = 'Loading latest data…';
  dashboardMsg.hidden = true;
  try {
    snacks = snackIndex(await api('/api/snacks'));
    await Promise.all([loadStats(), loadList()]);
    $('#lastUpdated').textContent = `Updated ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    dashboardMsg.textContent = err.message;
    dashboardMsg.hidden = false;
  } finally {
    refreshing = false;
    button.disabled = false;
    button.textContent = 'Refresh data';
  }
}

/** Any 401 from the API means the session ended, so go back to the sign-in form. */
async function guarded(fn) {
  try { return await fn(); } catch (err) { if (err.status === 401) showLogin(); else throw err; }
}

async function loadStats() {
  const s = await guarded(() => api('/api/admin/stats'));
  if (!s) return;
  const kpi = (label, value) => h('div', { class: 'kpi' }, h('span', {}, label), h('strong', {}, value));
  $('#kpis').replaceChildren(
    kpi('Subscribers', s.total), kpi('Active', s.active), kpi('Paused', s.paused),
    kpi('Cancelled', s.cancelled), kpi('Monthly revenue', money(s.monthlyRevenue)));
  $('#topSnacks').replaceChildren(...s.topSnacks.map((t) => {
    const snack = snacks.get(t.slug);
    return h('li', {}, `${snack?.emoji || ''} ${snack?.name || t.slug} · ${t.count}`);
  }));
}

const statusPill = (status) => h('span', { class: `status-pill status-${status}` }, status);

async function loadList() {
  const requestId = ++listRequestId;
  const params = new URLSearchParams({ page: state.page, ...(state.status && { status: state.status }), ...(state.plan && { plan: state.plan }), ...(state.q && { q: state.q }) });
  const data = await guarded(() => api(`/api/admin/subscribers?${params}`));
  if (!data || requestId !== listRequestId) return;

  $('#none').hidden = data.items.length > 0;
  $('#pageInfo').textContent = `Page ${data.page} of ${data.pages} · ${data.total} subscribers`;
  $('#prev').disabled = data.page <= 1;
  $('#next').disabled = data.page >= data.pages;

  // Phones get cards, desktops get a table. Both are built here, CSS decides which one shows.
  $('#cards').replaceChildren(...data.items.map((s) => h('article', { class: 'sub-card' },
    h('div', { class: 'top' }, h('div', {}, h('strong', {}, s.name), h('div', { class: 'muted' }, `${s.email} · ${s.city}`)), statusPill(s.status)),
    h('div', {}, `${s.plan} · ${dials(s.tastes)}`),
    h('div', { class: 'muted' }, snackNames(s.snacks)),
    h('div', { class: 'muted' }, s.status === 'cancelled' ? `Cancelled: ${s.cancelReason || 'no reason given'}` : `Next box ${s.nextShipDate ? formatDate(s.nextShipDate) : '-'}`),
    h('div', { class: 'muted' }, `Updated ${formatDate(s.updatedAt || s.createdAt)}`))));

  $('#rows').replaceChildren(...data.items.map((s) => h('tr', {},
    h('td', {}, h('strong', {}, s.name), h('div', { class: 'fine' }, s.email), h('div', { class: 'fine' }, `${s.city} ${s.pincode}`)),
    h('td', {}, s.plan),
    h('td', {}, statusPill(s.status), s.status === 'cancelled' && s.cancelReason && h('div', { class: 'fine' }, s.cancelReason)),
    h('td', {}, dials(s.tastes), s.diet.length > 0 && h('div', { class: 'fine' }, s.diet.join(', '))),
    h('td', { class: 'snacks-cell' }, snackNames(s.snacks)),
    h('td', {}, s.nextShipDate ? formatDate(s.nextShipDate) : '-'),
    h('td', {}, formatDate(s.createdAt)),
    h('td', {}, formatDate(s.updatedAt || s.createdAt)))));

  const exportParams = new URLSearchParams({ ...(state.status && { status: state.status }), ...(state.plan && { plan: state.plan }), ...(state.q && { q: state.q }) });
  $('#exportBtn').href = `/api/admin/export.csv?${exportParams}`;
}

function refilter() {
  state.page = 1;
  loadListSafely();
}

function loadListSafely() {
  loadList().catch((err) => {
    dashboardMsg.textContent = err.message;
    dashboardMsg.hidden = false;
  });
}

let debounce;
$('#q').addEventListener('input', (e) => { clearTimeout(debounce); debounce = setTimeout(() => { state.q = e.target.value.trim(); refilter(); }, 250); });
$('#statusFilter').addEventListener('change', (e) => { state.status = e.target.value; refilter(); });
$('#planFilter').addEventListener('change', (e) => { state.plan = e.target.value; refilter(); });
$('#prev').addEventListener('click', () => { state.page -= 1; loadListSafely(); });
$('#next').addEventListener('click', () => { state.page += 1; loadListSafely(); });
$('#refreshBtn').addEventListener('click', refreshDashboard);

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#loginMsg').textContent = '';
  try {
    await api('/api/admin/login', { method: 'POST', body: { password: $('#password').value } });
    $('#password').value = '';
    showDashboard();
  } catch (err) {
    $('#loginMsg').textContent = err.message;
  }
});

$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }); showLogin(); });

(async () => {
  try {
    const { authenticated } = await api('/api/admin/session');
    if (authenticated) await showDashboard();
    else showLogin();
  } catch (err) {
    showLogin();
    $('#loginMsg').textContent = err.message;
  }
})();

setInterval(() => {
  if (!dashEl.hidden && document.visibilityState === 'visible') refreshDashboard();
}, 30000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshDashboard();
});
