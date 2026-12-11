/**
 * Shipping calendar. Boxes ship on the 5th of every month; orders lock 3 days before.
 * All maths is done in UTC so a subscriber's date never shifts with the server's timezone.
 */
const SHIP_DAY = 5;
const LOCK_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The 5th of the month, `months` months after the month of `date`. */
function shipDateInMonths(date, months) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, SHIP_DAY));
}

/** The next ship date that is still open for changes. */
function nextShipDate(from = new Date()) {
  const lockedUntil = new Date(from.getTime() + LOCK_DAYS * DAY_MS);
  const candidate = shipDateInMonths(lockedUntil, 0);
  return candidate > lockedUntil ? candidate : shipDateInMonths(lockedUntil, 1);
}

/**
 * Bring a subscriber's dates up to date without needing a cron job:
 * - a pause that has ended turns back into an active subscription
 * - an active subscription whose ship date has passed rolls forward
 * Returns true when something changed (so the caller knows to save).
 */
function reconcile(sub, now = new Date()) {
  let changed = false;
  if (sub.status === 'paused' && sub.pausedUntil && sub.pausedUntil <= now) {
    sub.status = 'active';
    sub.pausedUntil = null;
    sub.nextShipDate = nextShipDate(now);
    changed = true;
  } else if (sub.status === 'active' && sub.nextShipDate && sub.nextShipDate <= now) {
    sub.nextShipDate = nextShipDate(now);
    sub.skippedFrom = null;
    changed = true;
  }
  return changed;
}

module.exports = { SHIP_DAY, LOCK_DAYS, shipDateInMonths, nextShipDate, reconcile };
