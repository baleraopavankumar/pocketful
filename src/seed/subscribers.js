const crypto = require('node:crypto');
const Matcher = require('../../public/shared/matcher');
const { getPlan, PLAN_IDS } = require('../plans');
const { nextShipDate, shipDateInMonths } = require('../lib/dates');

const DEMO_TOKEN = 'demo-pocketful';
const DAY = 24 * 60 * 60 * 1000;

// Small deterministic PRNG so every fresh seed produces the same, believable data.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEOPLE = [
  ['Aarav Reddy', 'Hyderabad', '500081'], ['Ishita Sharma', 'Bengaluru', '560034'],
  ['Rohan Mehta', 'Mumbai', '400053'], ['Ananya Iyer', 'Chennai', '600020'],
  ['Kabir Singh', 'Delhi', '110017'], ['Meera Nair', 'Kochi', '682016'],
  ['Vihaan Gupta', 'Pune', '411045'], ['Diya Patel', 'Ahmedabad', '380015'],
  ['Arjun Rao', 'Hyderabad', '500034'], ['Saanvi Joshi', 'Jaipur', '302001'],
  ['Aditya Verma', 'Lucknow', '226010'], ['Kavya Menon', 'Bengaluru', '560102'],
  ['Reyansh Das', 'Kolkata', '700019'], ['Tara Kapoor', 'Gurugram', '122002'],
  ['Neel Bhatia', 'Mumbai', '400076'], ['Riya Chowdhury', 'Kolkata', '700091'],
  ['Dev Malhotra', 'Chandigarh', '160022'], ['Pooja Pillai', 'Thiruvananthapuram', '695004'],
  ['Yash Agarwal', 'Indore', '452001'], ['Nisha Kulkarni', 'Pune', '411038'],
  ['Karthik Subramanian', 'Chennai', '600042'], ['Aisha Khan', 'Hyderabad', '500016'],
  ['Manav Saxena', 'Noida', '201301'], ['Sneha Deshmukh', 'Nagpur', '440010'],
  ['Harsh Vora', 'Surat', '395007'], ['Lakshmi Prasad', 'Visakhapatnam', '530003'],
  ['Ritvik Bansal', 'Delhi', '110024'],
];

const CANCEL_REASONS = [
  'Too many snacks for me right now', 'Taking a break from subscriptions',
  'Moving to a new city', 'Watching my budget this month', 'Just wanted to try one box',
];
const DIETS = [[], [], [], ['vegan'], ['gluten-free'], ['nut-free'], ['vegan', 'gluten-free']];
const NOTES = [
  '', '', '',
  'A spicy, crunchy box for long coding nights, with a sweet treat to finish.',
  'Light on heat, big on sweetness. Perfect for chai time.',
  'Salty, crispy and a little bit fiery. This one is made for movie nights.',
];

/** Build the sample subscribers (plain objects, ready for insertMany). */
function buildSubscribers(snacks, now = new Date()) {
  const rand = mulberry32(2026);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const dial = () => Math.floor(rand() * 6);
  const slugify = (s) => s.toLowerCase().replace(/[^a-z]+/g, '.');

  const make = ([name, city, pincode], i) => {
    const plan = getPlan(i % 5 === 0 ? 'taster' : i % 4 === 0 ? 'feast' : 'classic');
    const tastes = { sweet: dial(), salty: dial(), spicy: dial(), crunch: dial() };
    const diet = pick(DIETS);
    const box = Matcher.buildBox(snacks, { tastes, diet, size: plan.size });
    const createdAt = new Date(now.getTime() - Math.floor(rand() * 150) * DAY);

    // A guaranteed spread of states (roughly 55% active, 25% paused, 20% cancelled),
    // so the admin dashboard always shows a realistic mix.
    const status = i % 5 === 2 || i % 5 === 4 ? (i % 2 ? 'paused' : 'cancelled') : i % 4 === 1 ? 'paused' : 'active';
    const upcoming = nextShipDate(now);

    return {
      name, city, pincode, plan: plan.id, tastes, diet,
      email: `${slugify(name)}@example.com`.replace(/\.+/g, '.'),
      phone: `98${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`,
      address: `${10 + Math.floor(rand() * 90)}, ${pick(['Lake View Road', 'MG Road', 'Park Street', 'Temple Lane', 'Green Avenue'])}`,
      snacks: box.map((b) => b.slug),
      matchScore: Matcher.averageMatch(box),
      note: pick(NOTES),
      status,
      nextShipDate: status === 'cancelled' ? undefined : status === 'paused' ? shipDateInMonths(upcoming, 1 + Math.floor(rand() * 2)) : upcoming,
      pausedUntil: status === 'paused' ? shipDateInMonths(upcoming, 1 + Math.floor(rand() * 2)) : null,
      cancelledAt: status === 'cancelled' ? new Date(createdAt.getTime() + 30 * DAY) : null,
      cancelReason: status === 'cancelled' ? pick(CANCEL_REASONS) : '',
      manageToken: crypto.randomBytes(16).toString('hex'),
      createdAt, updatedAt: createdAt,
    };
  };

  const subscribers = PEOPLE.map(make);

  // A fixed, always-active account so reviewers can try Skip / Pause / Cancel immediately.
  const demoTastes = { sweet: 2, salty: 4, spicy: 4, crunch: 5 };
  const demoBox = Matcher.buildBox(snacks, { tastes: demoTastes, size: 8 });
  subscribers.unshift({
    name: 'Demo Subscriber', email: 'demo@pocketful.example', phone: '9800000000',
    address: '12, Demo Street', city: 'Hyderabad', pincode: '500001',
    plan: 'classic', tastes: demoTastes, diet: [],
    snacks: demoBox.map((b) => b.slug), matchScore: Matcher.averageMatch(demoBox),
    note: 'A fiery, crunchy box built for someone who likes their snacks loud.',
    status: 'active', nextShipDate: nextShipDate(now), manageToken: DEMO_TOKEN,
    createdAt: new Date(now.getTime() - 20 * DAY), updatedAt: now,
  });
  return subscribers;
}

module.exports = { buildSubscribers, DEMO_TOKEN, PLAN_IDS };
