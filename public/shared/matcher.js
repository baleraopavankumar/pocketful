/**
 * Taste matcher - shared by the server (validation, seeding) and the browser (live box preview).
 * One file, two runtimes, so the box a visitor sees is exactly the box we validate and save.
 *
 * Every snack and every visitor is described by four dials (0-5): sweet, salty, spicy, crunch.
 * A snack's match is how close its dials sit to the visitor's dials.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Matcher = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DIALS = ['sweet', 'salty', 'spicy', 'crunch'];
  const MAX_DIAL = 5;
  const MAX_DISTANCE = DIALS.length * MAX_DIAL;

  const clampDial = (n) => Math.min(MAX_DIAL, Math.max(0, Math.round(Number(n) || 0)));

  function normaliseTastes(tastes = {}) {
    return Object.fromEntries(DIALS.map((d) => [d, clampDial(tastes[d])]));
  }

  /** 0-100. 100 means every dial lines up exactly. */
  function matchPercent(snack, tastes) {
    const distance = DIALS.reduce((sum, d) => sum + Math.abs(snack[d] - tastes[d]), 0);
    return Math.round((1 - distance / MAX_DISTANCE) * 100);
  }

  /** A snack is allowed only if it satisfies every diet flag the visitor picked. */
  function fitsDiet(snack, diet = []) {
    return diet.every((flag) => snack.diet.includes(flag));
  }

  function ranked(snacks, tastes, diet, exclude = []) {
    const t = normaliseTastes(tastes);
    const skip = new Set(exclude);
    return snacks
      .filter((s) => fitsDiet(s, diet) && !skip.has(s.slug))
      .map((s) => ({ slug: s.slug, category: s.category, match: matchPercent(s, t) }))
      // Highest match first; slug as a stable tie-breaker so results never flicker.
      .sort((a, b) => b.match - a.match || a.slug.localeCompare(b.slug));
  }

  /**
   * Build a box of `size` snacks.
   * - `pinned` slugs (picked or swapped in by the visitor) always stay, if they still fit the diet.
   * - No single category may fill more than a third of the box, so it never feels repetitive.
   */
  function buildBox(snacks, { tastes, diet = [], size = 8, pinned = [], exclude = [] } = {}) {
    const list = ranked(snacks, tastes, diet, exclude);
    const bySlug = new Map(list.map((s) => [s.slug, s]));
    const cap = Math.max(1, Math.ceil(size / 3));
    const perCategory = {};
    const box = [];

    const take = (item) => {
      box.push({ slug: item.slug, match: item.match });
      perCategory[item.category] = (perCategory[item.category] || 0) + 1;
    };

    for (const slug of pinned) {
      const item = bySlug.get(slug);
      if (item && box.length < size && !box.some((b) => b.slug === slug)) take(item);
    }
    for (const item of list) {
      if (box.length >= size) break;
      if (box.some((b) => b.slug === item.slug)) continue;
      if ((perCategory[item.category] || 0) >= cap) continue;
      take(item);
    }
    // If the category cap left gaps (small pantry after diet filters), fill from what remains.
    for (const item of list) {
      if (box.length >= size) break;
      if (!box.some((b) => b.slug === item.slug)) take(item);
    }
    return box;
  }

  /** Best replacements for a snack: not already in the box, best match first. */
  function alternatives(snacks, { tastes, diet = [], box = [], exclude = [] } = {}) {
    const taken = new Set(box.map((b) => b.slug));
    return ranked(snacks, tastes, diet, exclude).filter((s) => !taken.has(s.slug));
  }

  function averageMatch(box) {
    if (!box.length) return 0;
    return Math.round(box.reduce((sum, b) => sum + b.match, 0) / box.length);
  }

  return {
    DIALS,
    MAX_DIAL,
    clampDial,
    normaliseTastes,
    matchPercent,
    fitsDiet,
    buildBox,
    alternatives,
    averageMatch,
  };
});
