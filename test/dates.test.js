const test = require('node:test');
const assert = require('node:assert/strict');
const { nextShipDate, shipDateInMonths, reconcile } = require('../src/lib/dates');

const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const iso = (d) => d.toISOString().slice(0, 10);

test('ships on the 5th of the next open month', () => {
  assert.equal(iso(nextShipDate(utc(2026, 12, 11))), '2027-01-05');
});

test('orders lock three days before the 5th', () => {
  assert.equal(iso(nextShipDate(utc(2026, 12, 1))), '2026-12-05'); // still open (4 days away)
  assert.equal(iso(nextShipDate(utc(2026, 12, 3))), '2027-01-05'); // locked (2 days away)
});

test('year boundaries roll over correctly', () => {
  assert.equal(iso(shipDateInMonths(utc(2026, 12, 5), 1)), '2027-01-05');
  assert.equal(iso(shipDateInMonths(utc(2026, 11, 5), 3)), '2027-02-05');
});

test('a finished pause turns back into an active subscription', () => {
  const sub = { status: 'paused', pausedUntil: utc(2026, 12, 5), nextShipDate: utc(2026, 12, 5) };
  assert.equal(reconcile(sub, utc(2026, 12, 11)), true);
  assert.equal(sub.status, 'active');
  assert.equal(sub.pausedUntil, null);
  assert.equal(iso(sub.nextShipDate), '2027-01-05');
});

test('a pause still in the future is left alone', () => {
  const sub = { status: 'paused', pausedUntil: utc(2027, 2, 5), nextShipDate: utc(2027, 2, 5) };
  assert.equal(reconcile(sub, utc(2026, 12, 11)), false);
  assert.equal(sub.status, 'paused');
});

test('an overdue active subscription rolls forward', () => {
  const sub = { status: 'active', nextShipDate: utc(2026, 11, 5), skippedFrom: utc(2026, 11, 5) };
  assert.equal(reconcile(sub, utc(2026, 12, 11)), true);
  assert.equal(iso(sub.nextShipDate), '2027-01-05');
  assert.equal(sub.skippedFrom, null);
});

test('cancelled subscriptions are never touched', () => {
  const sub = { status: 'cancelled', nextShipDate: undefined };
  assert.equal(reconcile(sub, utc(2026, 12, 11)), false);
});
