const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const Subscriber = require('../models/Subscriber');
const { PLANS, PLAN_IDS, getPlan } = require('../plans');
const { COOKIE, checkPassword, createToken, cookieOptions, requireAdmin, isAdmin } = require('../lib/auth');
const { HttpError, parse } = require('../lib/http');

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in 15 minutes.' },
});

// ---- Session ----
router.get('/session', (req, res) => res.json({ authenticated: isAdmin(req) }));

router.post('/login', loginLimiter, (req, res) => {
  const { password } = parse(z.object({ password: z.string().min(1).max(200) }), req.body);
  if (!checkPassword(password)) throw new HttpError(401, 'Wrong password.');
  res.cookie(COOKIE, createToken(), cookieOptions());
  res.json({ ok: true });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

// Everything below needs the cookie.
router.use(requireAdmin);

const listSchema = z.object({
  status: z.enum(['active', 'paused', 'cancelled']).optional(),
  plan: z.enum(PLAN_IDS).optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildFilter({ status, plan, q }) {
  const filter = {};
  if (status) filter.status = status;
  if (plan) filter.plan = plan;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { city: rx }];
  }
  return filter;
}

const row = (s) => ({
  id: s._id,
  name: s.name,
  email: s.email,
  phone: s.phone,
  city: s.city,
  pincode: s.pincode,
  plan: s.plan,
  tastes: s.tastes,
  diet: s.diet,
  snacks: s.snacks,
  note: s.note,
  matchScore: s.matchScore,
  status: s.status,
  nextShipDate: s.nextShipDate,
  cancelReason: s.cancelReason,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

router.get('/subscribers', async (req, res) => {
  const query = parse(listSchema, req.query);
  const filter = buildFilter(query);
  const [items, total] = await Promise.all([
    Subscriber.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    Subscriber.countDocuments(filter),
  ]);
  res.json({ items: items.map(row), total, page: query.page, pages: Math.max(1, Math.ceil(total / query.limit)) });
});

router.get('/stats', async (_req, res) => {
  const [byStatus, byPlan, topSnacks] = await Promise.all([
    Subscriber.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Subscriber.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$plan', n: { $sum: 1 } } }]),
    Subscriber.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $unwind: '$snacks' },
      { $group: { _id: '$snacks', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const count = (status) => byStatus.find((s) => s._id === status)?.n || 0;
  const planCounts = Object.fromEntries(byPlan.map((p) => [p._id, p.n]));
  res.json({
    total: byStatus.reduce((sum, s) => sum + s.n, 0),
    active: count('active'),
    paused: count('paused'),
    cancelled: count('cancelled'),
    monthlyRevenue: PLANS.reduce((sum, p) => sum + (planCounts[p.id] || 0) * getPlan(p.id).price, 0),
    plans: PLANS.map((p) => ({ id: p.id, name: p.name, active: planCounts[p.id] || 0 })),
    topSnacks: topSnacks.map((s) => ({ slug: s._id, count: s.n })),
  });
});

// Spreadsheet formulas in a name or address could run when opened in Excel. Defuse them.
const csvCell = (value) => {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

router.get('/export.csv', async (req, res) => {
  const filter = buildFilter(parse(listSchema.pick({ status: true, plan: true, q: true }), req.query));
  const subs = await Subscriber.find(filter).sort({ createdAt: -1 }).lean();
  const header = ['Name', 'Email', 'Phone', 'City', 'Pincode', 'Plan', 'Status', 'Diet', 'Snacks', 'Next shipment', 'Joined'];
  const lines = subs.map((s) =>
    [
      s.name, s.email, s.phone, s.city, s.pincode, s.plan, s.status, s.diet.join(' / '), s.snacks.join(' / '),
      s.nextShipDate ? s.nextShipDate.toISOString().slice(0, 10) : '',
      s.createdAt.toISOString().slice(0, 10),
    ]
      .map(csvCell)
      .join(',')
  );
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="pocketful-subscribers.csv"');
  res.send([header.map(csvCell).join(','), ...lines].join('\n'));
});

module.exports = router;
