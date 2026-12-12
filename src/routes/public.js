const crypto = require('node:crypto');
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const Matcher = require('../../public/shared/matcher');
const Snack = require('../models/Snack');
const Subscriber = require('../models/Subscriber');
const { PLANS, PLAN_IDS, getPlan } = require('../plans');
const { nextShipDate } = require('../lib/dates');
const { HttpError, parse } = require('../lib/http');

const DIET_FLAGS = ['vegan', 'gluten-free', 'nut-free'];
const dial = z.number().int().min(0).max(5);

const subscribeSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80),
  email: z.string().trim().toLowerCase().email('That email looks off.').max(120),
  phone: z.string().trim().regex(/^$|^\+?[\d\s-]{8,16}$/, 'Use digits only, e.g. 98765 43210.').default(''),
  address: z.string().trim().min(5, 'Please enter your address.').max(200),
  city: z.string().trim().min(2, 'Please enter your city.').max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits.'),
  plan: z.enum(PLAN_IDS),
  tastes: z.object({ sweet: dial, salty: dial, spicy: dial, crunch: dial }),
  diet: z.array(z.enum(DIET_FLAGS)).max(3).default([]),
  snacks: z.array(z.string().max(60)).max(12).default([]),
  note: z.string().trim().max(280).default(''),
  website: z.string().optional(), // honeypot: real people never see or fill this
});

const subscribeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-ups from this network. Please try again later.' },
});

function createPublicRouter({ SubscriberModel = Subscriber, SnackModel = Snack } = {}) {
  const router = Router();

  router.get('/plans', (_req, res) => res.json(PLANS));

  router.get('/snacks', async (_req, res) => {
    const snacks = await SnackModel.find({}, { _id: 0 }).sort({ name: 1 }).lean();
    res.set('Cache-Control', 'public, max-age=300');
    res.json(snacks);
  });

  router.post('/subscribe', subscribeLimiter, async (req, res) => {
    const data = parse(subscribeSchema, req.body);

    // Bots fill the hidden field. Pretend it worked so they learn nothing.
    if (data.website) return res.status(201).json({ ok: true });

    const existing = await SubscriberModel.findOne({ email: data.email }).lean();
    if (existing) {
      throw new HttpError(409, 'This email already has a Pocketful record. Use your manage link to reactivate or manage it.');
    }

    // Never trust the browser's box. Keep the visitor's picks that are real and diet-safe,
    // then let the matcher fill the rest. A tampered request still produces a valid box.
    const plan = getPlan(data.plan);
    const catalog = await SnackModel.find({}, { _id: 0 }).lean();
    const box = Matcher.buildBox(catalog, {
      tastes: data.tastes,
      diet: data.diet,
      size: plan.size,
      pinned: [...new Set(data.snacks)],
    });
    if (!box.length) throw new HttpError(400, 'No snacks match those dietary filters. Try removing one.');

    const manageToken = crypto.randomBytes(16).toString('hex');
    try {
      await SubscriberModel.create({
        name: data.name,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        pincode: data.pincode,
        plan: plan.id,
        tastes: Matcher.normaliseTastes(data.tastes),
        diet: data.diet,
        snacks: box.map((b) => b.slug),
        note: data.note,
        matchScore: Matcher.averageMatch(box),
        nextShipDate: nextShipDate(),
        manageToken,
      });
    } catch (error) {
      if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
        throw new HttpError(409, 'This email already has a Pocketful record. Use your manage link to reactivate or manage it.');
      }
      throw error;
    }

    res.status(201).json({
      ok: true,
      manageUrl: `/manage?token=${manageToken}`,
      plan,
      box,
      nextShipDate: nextShipDate(),
    });
  });

  return router;
}

module.exports = createPublicRouter;
