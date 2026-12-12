import { $, h, api, money, formatDate, toast, store, snackIndex } from './common.mjs';

const REASONS = ['Too many snacks right now', 'Taking a break', 'Watching my budget', 'Moving house', 'Just wanted to try one box'];

let token = '';
let snacks = new Map();
let busy = false;

const accountEl = $('#account');
const lookupEl = $('#lookup');

/** Accept a bare code or a whole pasted link. */
function extractToken(input) {
  const text = input.trim();
  try { return new URL(text).searchParams.get('token') || ''; } catch { return text; }
}

async function open(code) {
  try {
    const sub = await api(`/api/manage/${encodeURIComponent(code)}`);
    token = code;
    store.set('pf_token', code);
    history.replaceState(null, '', `/manage?token=${encodeURIComponent(code)}`);
    lookupEl.hidden = true;
    render(sub);
    return true;
  } catch (err) {
    return err;
  }
}

async function act(body, successMessage) {
  if (busy) return;
  busy = true;
  accountEl.setAttribute('aria-busy', 'true');
  try {
    render(await api(`/api/manage/${encodeURIComponent(token)}`, { method: 'PATCH', body }));
    toast(successMessage);
  } catch (err) {
    toast(err.message);
  } finally {
    busy = false;
    accountEl.removeAttribute('aria-busy');
  }
}

function action({ title, text, controls }) {
  return h('div', { class: 'action' }, h('div', {}, h('h3', {}, title), h('p', {}, text)), h('div', { class: 'inline-row' }, controls));
}

function render(sub) {
  const next = sub.nextShipDate ? formatDate(sub.nextShipDate) : null;

  const heading = {
    active: [`Next box ships`, next],
    paused: [`Paused. Your box restarts`, sub.pausedUntil ? formatDate(sub.pausedUntil) : next],
    cancelled: ['Subscription cancelled', sub.cancelledAt ? `on ${formatDate(sub.cancelledAt)}` : ''],
  }[sub.status];

  const controls = [];
  if (sub.status === 'active') {
    controls.push(
      action({
        title: sub.canUndoSkip ? 'Next box skipped' : 'Skip next box',
        text: sub.canUndoSkip ? 'Your next box moves a month later. Changed your mind?' : 'Not this month? We will move your date forward by one month.',
        controls: sub.canUndoSkip
          ? h('button', { class: 'btn btn-small', onclick: () => act({ action: 'undo-skip' }, 'Skip undone. Your box is back on.') }, 'Undo skip')
          : h('button', { class: 'btn btn-small', onclick: () => act({ action: 'skip' }, 'Done. We skipped your next box.') }, 'Skip it'),
      }),
      action({
        title: 'Pause',
        text: 'Taking a break? Pick how long. We restart automatically.',
        controls: [1, 2, 3].map((n) => h('button', { class: 'btn btn-small btn-ghost', onclick: () => act({ action: 'pause', months: n }, `Paused for ${n} month${n > 1 ? 's' : ''}.`) }, `${n} month${n > 1 ? 's' : ''}`)),
      }));
  }
  if (sub.status === 'paused') {
    controls.push(action({
      title: 'Restart early',
      text: 'Missing the snacks already? Start again from the next open shipment.',
      controls: h('button', { class: 'btn btn-primary btn-small', onclick: () => act({ action: 'resume' }, 'Welcome back! Your box is on.') }, 'Resume now'),
    }));
  }
  if (sub.status !== 'cancelled') {
    controls.push(action({
      title: 'Cancel subscription',
      text: 'One tap, no calls and no catch.',
      controls: h('button', { class: 'btn btn-danger btn-small', onclick: openCancel }, 'Cancel'),
    }));
  } else {
    controls.push(action({
      title: 'Changed your mind?',
      text: 'Come back with the same box. Nothing to re-enter.',
      controls: h('button', { class: 'btn btn-primary btn-small', onclick: () => act({ action: 'reactivate' }, 'Welcome back! Your box is on.') }, 'Come back'),
    }));
  }

  accountEl.replaceChildren(
    h('div', { class: 'inline-row', style: 'justify-content:space-between' },
      h('div', {}, h('p', { class: 'eyebrow', style: 'margin:0' }, `Hi ${sub.firstName}`), h('h1', { style: 'font-size:1.9rem' }, `${sub.plan.name} box`)),
      h('span', { class: `status-pill status-${sub.status}` }, sub.status)),
    h('div', { class: 'next-box' }, h('span', {}, heading[0]), h('strong', {}, heading[1] || '')),
    sub.note && h('p', { class: 'fine', style: 'font-style:italic' }, `“${sub.note}”`),
    h('p', { class: 'fine', style: 'margin-top:8px' }, `${sub.plan.size} snacks · ${money(sub.plan.price)}/month · ${sub.matchScore}% taste match`),
    h('ul', { class: 'mini-box' }, sub.snacks.map((slug) => {
      const s = snacks.get(slug);
      return s && h('li', { style: `--bg:${s.color}` }, `${s.emoji} ${s.name}`);
    })),
    h('div', { class: 'action-list' }, controls));

  accountEl.hidden = false;
  $('#demoNote').hidden = !sub.isDemo;
}

// ---- cancel dialog ----
const dialog = $('#cancelDialog');
let reason = '';

function openCancel() {
  reason = '';
  $('#reasons').replaceChildren(...REASONS.map((r) => {
    const radio = h('input', { type: 'radio', name: 'reason', value: r });
    radio.addEventListener('change', () => { reason = r; });
    return h('label', { class: 'pill' }, radio, h('span', {}, r));
  }));
  dialog.showModal();
}

dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'confirm') act({ action: 'cancel', reason }, 'Cancelled. Thanks for trying Pocketful.');
  dialog.returnValue = '';
});

// ---- lookup + boot ----
$('#lookupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const result = await open(extractToken($('#code').value));
  if (result !== true) $('#lookupMsg').textContent = result.message;
});
$('#useDemo').addEventListener('click', () => { $('#code').value = 'demo-pocketful'; $('#lookupForm').requestSubmit(); });
$('#resetDemo').addEventListener('click', async () => {
  try { render(await api(`/api/manage/${token}/reset-demo`, { method: 'POST' })); toast('Demo account reset.'); } catch (err) { toast(err.message); }
});

(async function boot() {
  try {
    snacks = snackIndex(await api('/api/snacks'));
  } catch (err) {
    snacks = new Map();
    toast(`Snack details couldn't load: ${err.message}`);
  }
  const fromUrl = new URLSearchParams(location.search).get('token');
  const code = fromUrl || store.get('pf_token');
  if (code) {
    const result = await open(code);
    if (result === true) return;
    lookupEl.hidden = false;
    $('#lookupMsg').textContent = result.status === 404
      ? "We couldn't find that subscription. Check your manage link or code."
      : result.message;
    return;
  }
  lookupEl.hidden = false;
})();
