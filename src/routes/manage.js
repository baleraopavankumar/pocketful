const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const Subscriber = require('../models/Subscriber');
const { getPlan } = require('../plans');
const { nextShipDate, shipDateInMonths, reconcile } = require('../lib/dates');
const { HttpError, parse } = require('../lib/http');
const { resetDemo } = require('../seed');
const { DEMO_TOKEN } = require('../seed/subscribers');

const tokenSchema = z.string().regex(/^[\w-]{8,64}$/);

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('skip') }),
  z.object({ action: z.literal('undo-skip') }),
  z.object({ action: z.literal('pause'), months: z.number().int().min(1).max(3) }),
  z.object({ action: z.literal('resume') }),
  z.object({ action: z.literal('cancel'), reason: z.string().trim().max(200).default('') }),
  z.object({ action: z.literal('reactivate') }),
]);

const view = (sub) => ({
  name: sub.name,
  firstName: sub.name.split(' ')[0],
  plan: getPlan(sub.plan),
  status: sub.status,
  snacks: sub.snacks,
  note: sub.note,
  matchScore: sub.matchScore,
  nextShipDate: sub.status === 'cancelled' ? null : sub.nextShipDate,
  pausedUntil: sub.pausedUntil,
  cancelledAt: sub.cancelledAt,
  canUndoSkip: sub.status === 'active' && Boolean(sub.skippedFrom),
  isDemo: sub.manageToken === DEMO_TOKEN,
});

const handlers = {
  skip(sub) {
    if (sub.status !== 'active') throw new HttpError(409, 'Only active subscriptions can skip a box.');
    if (sub.skippedFrom) throw new HttpError(409, 'You have already skipped the next box.');
    sub.skippedFrom = sub.nextShipDate;
    sub.nextShipDate = shipDateInMonths(sub.nextShipDate, 1);
  },
  'undo-skip'(sub) {
    if (!sub.skippedFrom) throw new HttpError(409, 'There is no skip to undo.');
    sub.nextShipDate = sub.skippedFrom;
    sub.skippedFrom = null;
  },
  pause(sub, { months }) {
    if (sub.status !== 'active') throw new HttpError(409, 'Only active subscriptions can be paused.');
    sub.status = 'paused';
    sub.pausedUntil = shipDateInMonths(nextShipDate(), months);
    sub.nextShipDate = sub.pausedUntil;
    sub.skippedFrom = null;
  },
  resume(sub) {
    if (sub.status !== 'paused') throw new HttpError(409, 'This subscription is not paused.');
    sub.status = 'active';
    sub.pausedUntil = null;
    sub.nextShipDate = nextShipDate();
  },
  cancel(sub, { reason }) {
    if (sub.status === 'cancelled') throw new HttpError(409, 'This subscription is already cancelled.');
    sub.status = 'cancelled';
    sub.cancelledAt = new Date();
    sub.cancelReason = reason;
    sub.pausedUntil = null;
    sub.skippedFrom = null;
    sub.nextShipDate = undefined;
  },
  reactivate(sub) {
    if (sub.status !== 'cancelled') throw new HttpError(409, 'This subscription is not cancelled.');
    sub.status = 'active';
    sub.cancelledAt = null;
    sub.cancelReason = '';
    sub.nextShipDate = nextShipDate();
  },
};

function createManageRouter({ SubscriberModel = Subscriber, resetDemoFn = resetDemo } = {}) {
  const router = Router();
  const load = async (token) => {
    const parsed = tokenSchema.safeParse(token);
    const sub = parsed.success ? await SubscriberModel.findOne({ manageToken: parsed.data }) : null;
    if (!sub) throw new HttpError(404, "We couldn't find that subscription. Check your manage link.");
    if (reconcile(sub)) await sub.save();
    return sub;
  };

  router.use(
    rateLimit({
      windowMs: 10 * 60 * 1000,
      limit: 120,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down a little.' },
    })
  );

  router.get('/:token', async (req, res) => {
    res.json(view(await load(req.params.token)));
  });

  router.patch('/:token', async (req, res) => {
    const body = parse(actionSchema, req.body);
    const sub = await load(req.params.token);
    handlers[body.action](sub, body);
    await sub.save();
    res.json(view(sub));
  });

  // Lets reviewers put the demo account back after trying Cancel. Only ever touches the demo.
  router.post('/:token/reset-demo', async (req, res) => {
    if (req.params.token !== DEMO_TOKEN) throw new HttpError(403, 'Only the demo account can be reset.');
    await resetDemoFn();
    res.json(view(await load(DEMO_TOKEN)));
  });

  return router;
}

module.exports = createManageRouter;
