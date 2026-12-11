import { $, $$, h, api, money, formatDate, toast, store, snackIndex } from './common.mjs';

const M = window.Matcher;

const DIALS = [
  { key: 'sweet', label: 'Sweet', icon: '🍯', words: ['No sugar', 'A hint', 'Mild', 'Sweet', 'Very sweet', 'Dessert mode'] },
  { key: 'salty', label: 'Salty', icon: '🧂', words: ['Unsalted', 'A pinch', 'Mild', 'Salty', 'Very salty', 'Salt bomb'] },
  { key: 'spicy', label: 'Spicy', icon: '🌶️', words: ['No heat', 'A tingle', 'Mild', 'Spicy', 'Very spicy', 'Fire alarm'] },
  { key: 'crunch', label: 'Crunch', icon: '🔊', words: ['Soft & chewy', 'Gentle', 'Light crunch', 'Crunchy', 'Very crunchy', 'Loud crunch'] },
];
const DIET = [
  { key: 'vegan', label: 'Vegan' },
  { key: 'gluten-free', label: 'Gluten-free' },
  { key: 'nut-free', label: 'Nut-free' },
];
const MOODS = ['Late-night coding, spicy and crunchy', 'Cosy rainy evening with chai', 'Movie night with friends', 'Something sweet but not heavy'];

const state = {
  snacks: [], index: new Map(), plans: [],
  plan: 'classic',
  tastes: { sweet: 2, salty: 3, spicy: 3, crunch: 4 },
  diet: [],
  pinned: [],   // snacks the visitor swapped in, kept when dials move
  excluded: [], // snacks the visitor swapped out, kept out
  seen: {},     // per slot: replacements already offered, so Swap cycles through new ones
  box: [],
};

const currentPlan = () => state.plans.find((p) => p.id === state.plan);

// ---------------------------------------------------------------- box

/** Rebuild the box, keeping cards in their existing positions so the grid doesn't jump around. */
function recompute() {
  const next = M.buildBox(state.snacks, {
    tastes: state.tastes, diet: state.diet, size: currentPlan().size, pinned: state.pinned, exclude: state.excluded,
  });
  const nextBySlug = new Map(next.map((b) => [b.slug, b]));
  const kept = state.box.filter((b) => nextBySlug.has(b.slug)).map((b) => nextBySlug.get(b.slug));
  const keptSlugs = new Set(kept.map((b) => b.slug));
  state.box = [...kept, ...next.filter((b) => !keptSlugs.has(b.slug))];
  renderBox();
}

const cards = new Map(); // slug -> <li>, reused between renders

function makeCard(item) {
  const snack = state.index.get(item.slug);
  return h('li', { class: 'snack-card', 'data-slug': item.slug, style: `--bg:${snack.color}` },
    h('span', { class: 'emoji', 'aria-hidden': 'true' }, snack.emoji),
    h('h4', {}, snack.name),
    h('span', { class: 'match' }),
    h('p', { class: 'blurb' }, snack.blurb),
    h('button', { class: 'swap', type: 'button', 'aria-label': `Swap ${snack.name}` }, '↻ Swap'));
}

function renderBox() {
  const grid = $('#boxGrid');
  const wanted = new Set(state.box.map((b) => b.slug));
  for (const [slug, node] of cards) if (!wanted.has(slug)) { node.remove(); cards.delete(slug); }

  state.box.forEach((item, i) => {
    let node = cards.get(item.slug);
    if (!node) cards.set(item.slug, (node = makeCard(item)));
    $('.match', node).textContent = `${item.match}% match`;
    if (grid.children[i] !== node) grid.insertBefore(node, grid.children[i] || null);
  });

  const avg = M.averageMatch(state.box);
  const plan = currentPlan();
  $('#boxEmpty').hidden = state.box.length > 0;
  $('#resetSwaps').hidden = !(state.pinned.length || state.excluded.length);
  $('#boxMatch').textContent = `${avg}%`;
  $('#boxSub').textContent = state.box.length < plan.size
    ? `Only ${state.box.length} snacks fit your filters`
    : `${plan.size} snacks · ${plan.name} box`;

  // Subscribe summary + sticky bar
  $('#sumList').replaceChildren(...state.box.map((b) => {
    const s = state.index.get(b.slug);
    return h('li', {}, h('span', { class: 'e', 'aria-hidden': 'true' }, s.emoji), s.name, h('small', {}, `${b.match}%`));
  }));
  $('#sumPlan').textContent = `${plan.name} · ${plan.size} snacks`;
  $('#sumPrice').textContent = money(plan.price);
  $('#barBox').textContent = `${state.box.length} snacks · ${avg}% match`;
  $('#barSub').textContent = `${plan.name} · ${money(plan.price)}/month`;
}

function swap(slug) {
  const slot = state.box.findIndex((b) => b.slug === slug);
  if (slot < 0) return;
  const seen = (state.seen[slug] ||= [slug]);
  let options = M.alternatives(state.snacks, { tastes: state.tastes, diet: state.diet, box: state.box, exclude: [...state.excluded, ...seen] });
  if (!options.length) {
    // We've shown every alternative once. Start the cycle again.
    state.seen[slug] = [slug];
    options = M.alternatives(state.snacks, { tastes: state.tastes, diet: state.diet, box: state.box, exclude: state.excluded });
  }
  if (!options.length) return toast('Nothing else fits your filters.');

  const replacement = options[0];
  state.seen[replacement.slug] = [...(state.seen[slug] || []), replacement.slug];
  state.excluded.push(slug);
  state.pinned = state.pinned.filter((s) => s !== slug).concat(replacement.slug);
  state.box[slot] = { slug: replacement.slug, match: replacement.match };
  renderBox();
}

// ---------------------------------------------------------------- controls

const dialOutput = (key) => $(`.dial[data-dial="${key}"] output`);

function paintDial(key) {
  const meta = DIALS.find((d) => d.key === key);
  const input = $(`#dial-${key}`);
  input.value = state.tastes[key];
  input.style.setProperty('--fill', `${(state.tastes[key] / M.MAX_DIAL) * 100}%`);
  input.setAttribute('aria-valuetext', meta.words[state.tastes[key]]);
  dialOutput(key).textContent = meta.words[state.tastes[key]];
}

function renderControls() {
  $('#dials').replaceChildren(...DIALS.map((d) => {
    const input = h('input', { type: 'range', id: `dial-${d.key}`, min: 0, max: M.MAX_DIAL, step: 1, 'aria-label': d.label });
    input.addEventListener('input', () => {
      state.tastes[d.key] = Number(input.value);
      paintDial(d.key);
      recompute();
    });
    return h('div', { class: 'dial', 'data-dial': d.key },
      h('div', { class: 'dial-top' }, h('label', { for: `dial-${d.key}` }, `${d.icon} ${d.label}`), h('output')),
      input);
  }));
  DIALS.forEach((d) => paintDial(d.key));

  $('#diet').replaceChildren(...DIET.map((d) => {
    const box = h('input', { type: 'checkbox', value: d.key });
    box.addEventListener('change', () => {
      state.diet = $$('#diet input:checked').map((i) => i.value);
      recompute();
    });
    return h('label', { class: 'pill' }, box, h('span', {}, d.label));
  }));

  $('#plans').replaceChildren(...state.plans.map((p) => {
    const radio = h('input', { type: 'radio', name: 'plan', value: p.id, checked: p.id === state.plan });
    radio.addEventListener('change', () => { state.plan = p.id; recompute(); });
    return h('label', { class: 'plan-option' }, radio,
      h('span', {},
        h('span', {}, h('strong', {}, p.name), p.popular && h('span', { class: 'badge' }, 'POPULAR'), h('small', {}, `${p.size} snacks`)),
        h('b', {}, `${money(p.price)}/mo`)));
  }));

  $('#moodChips').replaceChildren(...MOODS.map((m) => h('button', {
    type: 'button',
    onclick: () => { $('#mood').value = m; $('#mood').focus(); },
  }, m)));

  $('#boxGrid').addEventListener('click', (e) => {
    const button = e.target.closest('.swap');
    if (button) swap(button.closest('.snack-card').dataset.slug);
  });
  $('#resetSwaps').addEventListener('click', () => {
    state.pinned = []; state.excluded = []; state.seen = {};
    recompute();
  });
}

// ---------------------------------------------------------------- AI Sommelier

/** Glide the dials to their new values so the visitor sees the AI "turn the knobs". */
function animateDials(target, duration = 700) {
  const start = { ...state.tastes };
  const t0 = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return new Promise((resolve) => {
    const tick = (now) => {
      const p = reduce ? 1 : Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - p) ** 3;
      let changed = false;
      for (const { key } of DIALS) {
        const value = Math.round(start[key] + (target[key] - start[key]) * eased);
        if (value !== state.tastes[key]) { state.tastes[key] = value; paintDial(key); changed = true; }
      }
      if (changed) recompute();
      p < 1 ? requestAnimationFrame(tick) : resolve();
    };
    requestAnimationFrame(tick);
  });
}

function initSommelier() {
  $('#sommForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mood = $('#mood').value.trim();
    const msg = $('#sommMsg');
    const button = $('#sommBtn');
    msg.className = 'form-msg';
    if (mood.length < 3) { msg.textContent = 'Tell me a little about your mood first.'; msg.classList.add('error'); return; }

    button.disabled = true;
    button.textContent = 'Thinking…';
    msg.textContent = '';
    try {
      const res = await api('/api/ai/sommelier', { method: 'POST', body: { mood, diet: state.diet, plan: state.plan } });
      state.pinned = []; state.excluded = []; state.seen = {};
      await animateDials(res.tastes);

      const note = $('#sommNote');
      note.replaceChildren(
        h('span', { class: `ai-tag ${res.source === 'ai' ? '' : 'fallback'}` }, res.source === 'ai' ? 'AI SOMMELIER' : 'SMART MATCH'),
        ' ', res.note);
      note.hidden = false;
      note.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add('error');
    } finally {
      button.disabled = false;
      button.textContent = 'Tune my box';
    }
  });
}

// ---------------------------------------------------------------- pantry

function renderPantry() {
  $('#pantry').replaceChildren(...state.snacks.map((s) =>
    h('article', { class: 'pantry-card', style: `--bg:${s.color}` },
      h('div', { class: 'emoji', 'aria-hidden': 'true' }, s.emoji),
      h('h4', {}, s.name),
      h('p', {}, s.blurb),
      h('div', { class: 'meters' }, DIALS.map((d) =>
        h('div', { class: 'meter', style: `--v:${s[d.key]};--c:var(--${d.key})`, title: `${d.label}: ${s[d.key]}/5` }, h('span', {}, d.label.slice(0, 5)), h('i')))))));
}

// ---------------------------------------------------------------- subscribe

function initSubscribe() {
  const form = $('#subForm');
  const msg = $('#subMsg');

  const showErrors = (fields = {}) => {
    $$('.field', form).forEach((f) => {
      const name = $('input', f).name;
      f.classList.toggle('invalid', Boolean(fields[name]));
      $('.err', f).textContent = fields[name] || '';
    });
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showErrors();
    msg.className = 'form-msg';
    msg.textContent = '';
    if (!state.box.length) { msg.textContent = 'Your box is empty. Loosen a dietary filter first.'; msg.classList.add('error'); return; }

    const data = Object.fromEntries(new FormData(form));
    const button = $('#subBtn');
    button.disabled = true;
    button.textContent = 'Packing your box…';
    try {
      const res = await api('/api/subscribe', {
        method: 'POST',
        body: {
          ...data, plan: state.plan, tastes: state.tastes, diet: state.diet,
          snacks: state.box.map((b) => b.slug), note: $('#sommNote').hidden ? '' : $('#sommNote').textContent.replace(/^(AI SOMMELIER|SMART MATCH)\s*/, ''),
        },
      });
      store.set('pf_token', new URL(res.manageUrl, location.origin).searchParams.get('token'));
      showSuccess(res, data.name);
    } catch (err) {
      showErrors(err.fields);
      msg.textContent = err.fields ? 'Please fix the highlighted fields.' : err.message;
      msg.classList.add('error');
      button.disabled = false;
      button.textContent = 'Start my box';
    }
  });
}

function showSuccess(res, name) {
  const link = new URL(res.manageUrl, location.origin).href;
  const copy = h('button', { class: 'btn btn-small', type: 'button' }, 'Copy link');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Press and hold the link to copy it'); }
  });

  $('#formCard').replaceChildren(h('div', { class: 'success' },
    h('p', { class: 'eyebrow' }, 'You are in'),
    h('h3', {}, `Welcome, ${name.split(' ')[0]}! 🎉`),
    h('p', {}, `Your ${res.plan.name} box ships on ${formatDate(res.nextShipDate)}.`),
    h('div', { class: 'manage-box' }, h('strong', {}, 'Your private manage link'), h('br'), link),
    h('p', { class: 'fine' }, 'Save this link. It is how you skip, pause or cancel, with no password needed.'),
    h('div', { class: 'actions', style: 'margin-top:14px' },
      h('a', { class: 'btn btn-primary btn-small', href: res.manageUrl }, 'Open my manage page'), copy)));
  $('#formCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------------------------------------------------------------- boot

function initStickyBar() {
  const bar = $('#stickyBar');
  new IntersectionObserver(([entry]) => bar.classList.toggle('hide', entry.isIntersecting), { threshold: 0.15 })
    .observe($('#subscribe'));
}

function upgradeHeroImage() {
  const candidates = ['/img/hero-ai.jpg', '/img/hero-ai.svg'];
  const loadCandidate = (index) => {
    if (index >= candidates.length) return;
    const probe = new Image();
    probe.onload = () => { $('#heroImg').src = probe.src; };
    probe.onerror = () => loadCandidate(index + 1);
    probe.src = candidates[index];
  };
  loadCandidate(0);
}

async function init() {
  try {
    [state.snacks, state.plans] = await Promise.all([api('/api/snacks'), api('/api/plans')]);
  } catch (err) {
    $('#boxGrid').replaceChildren(h('li', { class: 'empty' }, err.message));
    return;
  }
  state.index = snackIndex(state.snacks);
  renderControls();
  renderPantry();
  initSommelier();
  initSubscribe();
  initStickyBar();
  recompute();
  upgradeHeroImage();
}

init();
