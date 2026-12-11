const test = require('node:test');
const assert = require('node:assert/strict');
const Matcher = require('../public/shared/matcher');
const snacks = require('../src/seed/snacks');

const tastes = { sweet: 1, salty: 4, spicy: 4, crunch: 5 };

test('buildBox returns the requested number of unique snacks', () => {
  const box = Matcher.buildBox(snacks, { tastes, size: 8 });
  assert.equal(box.length, 8);
  assert.equal(new Set(box.map((b) => b.slug)).size, 8);
});

test('best matches come first and a perfect snack scores 100', () => {
  const peri = snacks.find((s) => s.slug === 'peri-peri-cassava');
  const perfect = { sweet: peri.sweet, salty: peri.salty, spicy: peri.spicy, crunch: peri.crunch };
  const box = Matcher.buildBox(snacks, { tastes: perfect, size: 5 });
  assert.equal(box[0].slug, 'peri-peri-cassava');
  assert.equal(box[0].match, 100);
});

test('dietary filters are never violated', () => {
  const box = Matcher.buildBox(snacks, { tastes, diet: ['vegan', 'nut-free'], size: 12 });
  const bySlug = new Map(snacks.map((s) => [s.slug, s]));
  for (const { slug } of box) {
    assert.ok(bySlug.get(slug).diet.includes('vegan'), `${slug} should be vegan`);
    assert.ok(bySlug.get(slug).diet.includes('nut-free'), `${slug} should be nut-free`);
  }
});

test('no category fills more than a third of the box', () => {
  const box = Matcher.buildBox(snacks, { tastes, size: 8 });
  const counts = {};
  const bySlug = new Map(snacks.map((s) => [s.slug, s]));
  for (const { slug } of box) counts[bySlug.get(slug).category] = (counts[bySlug.get(slug).category] || 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= 3);
});

test('pinned snacks stay, excluded snacks stay out', () => {
  const box = Matcher.buildBox(snacks, { tastes, size: 5, pinned: ['date-fig-balls'], exclude: ['peri-peri-cassava'] });
  assert.ok(box.some((b) => b.slug === 'date-fig-balls'));
  assert.ok(!box.some((b) => b.slug === 'peri-peri-cassava'));
});

test('a pinned snack that breaks the diet filter is dropped', () => {
  const box = Matcher.buildBox(snacks, { tastes, diet: ['vegan'], size: 5, pinned: ['honey-cashews'] });
  assert.ok(!box.some((b) => b.slug === 'honey-cashews'));
});

test('alternatives never include snacks already in the box', () => {
  const box = Matcher.buildBox(snacks, { tastes, size: 5 });
  const alts = Matcher.alternatives(snacks, { tastes, box });
  assert.ok(alts.every((a) => !box.some((b) => b.slug === a.slug)));
  assert.equal(alts.length, snacks.length - 5);
});

test('box shrinks gracefully when filters leave too few snacks', () => {
  const box = Matcher.buildBox(snacks, { tastes, diet: ['vegan', 'gluten-free', 'nut-free'], size: 12 });
  assert.ok(box.length > 0 && box.length <= 12);
});

test('tastes are clamped and sanitised', () => {
  assert.deepEqual(Matcher.normaliseTastes({ sweet: 99, salty: -3, spicy: 'x' }), { sweet: 5, salty: 0, spicy: 0, crunch: 0 });
});

test('results are deterministic', () => {
  const a = Matcher.buildBox(snacks, { tastes, size: 8 });
  const b = Matcher.buildBox(snacks, { tastes, size: 8 });
  assert.deepEqual(a, b);
});
