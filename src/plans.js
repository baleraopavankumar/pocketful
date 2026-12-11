// Single source of truth for plans. Prices are in INR per month.
const PLANS = [
  {
    id: 'taster',
    name: 'Taster',
    size: 5,
    price: 349,
    tagline: 'Try us out. Five snacks, zero pressure.',
  },
  {
    id: 'classic',
    name: 'Classic',
    size: 8,
    price: 599,
    tagline: 'Our most-loved box. Eight snacks, one for every mood.',
    popular: true,
  },
  {
    id: 'feast',
    name: 'Feast',
    size: 12,
    price: 849,
    tagline: 'Twelve snacks for sharing (or not).',
  },
];

const PLAN_IDS = PLANS.map((p) => p.id);
const getPlan = (id) => PLANS.find((p) => p.id === id);

module.exports = { PLANS, PLAN_IDS, getPlan };
