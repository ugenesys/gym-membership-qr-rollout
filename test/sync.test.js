const test = require('node:test');
const assert = require('node:assert');
const { MockAccessVendor } = require('../src/accessVendor');
const { onPlanPurchasedOrRenewed, activeMembersFromBilling, backfill, GYM_LIST } = require('../src/sync');
const { makeFixtures, DAY } = require('../src/fixtures');

test('purchase creates profile, issues a pass that expires with the plan, adds lists', () => {
  const v = new MockAccessVendor(); const now = 0;
  const r = onPlanPurchasedOrRenewed(v, { email: 'A@Example.test', name: 'A' }, { plan: 'basic', endsAt: 8 * DAY });
  const p = v.profiles.get(r.profileId);
  assert.deepStrictEqual([...p.lists].sort(), [GYM_LIST, 'plan:basic'].sort());
  assert.strictEqual(v.validPassports(p.id, now).length, 1);
  assert.strictEqual(v.validPassports(p.id, 9 * DAY).length, 0);
});

test('renewal reuses the existing profile (no duplicate) and issues a fresh pass', () => {
  const v = new MockAccessVendor(); const m = { email: 'b@example.test', name: 'B' };
  onPlanPurchasedOrRenewed(v, m, { plan: 'basic', endsAt: DAY });
  onPlanPurchasedOrRenewed(v, m, { plan: 'basic', endsAt: 40 * DAY });
  assert.strictEqual(v.profiles.size, 1);
  assert.strictEqual(v.validPassports([...v.profiles.keys()][0], 2 * DAY).length, 1);
});

test('email lookup is exact, never fuzzy (avoids cross-linking profiles)', () => {
  const v = new MockAccessVendor();
  v.createProfile({ email: 'jo@example.test', name: 'Jo' });
  assert.strictEqual(v.findProfileByEmail('john@example.test'), null);
});

test('billing, not CRM, defines active members; renewals are deduped', () => {
  const { now, orders, crm } = makeFixtures();
  assert.strictEqual(activeMembersFromBilling(orders, now).length, 44);
  assert.strictEqual([...crm.values()].filter(c => c.status === 'ACTIVE').length, 3);
});

test('dryRun makes zero vendor calls', () => {
  const { now, orders, members } = makeFixtures(); const v = new MockAccessVendor();
  const r = backfill(v, { orders, members, now, dryRun: true });
  assert.strictEqual(v.calls.length, 0);
  assert.strictEqual(r.results.length, 44);
});

test('batched backfill: 5 batches, all succeed, one valid pass each', () => {
  const { now, orders, members } = makeFixtures(); const v = new MockAccessVendor();
  const first = backfill(v, { orders, members, now, batch: 0 });
  assert.strictEqual(first.batches, 5);
  for (let b = 1; b < 5; b++) backfill(v, { orders, members, now, batch: b });
  assert.strictEqual(v.profiles.size, 44);
  for (const p of v.profiles.values()) assert.strictEqual(v.validPassports(p.id, now).length, 1);
});

test('vendor outage is reported per member, not swallowed', () => {
  const { now, orders, members } = makeFixtures({ activeCount: 3, lapsedCount: 0 });
  const r = backfill(new MockAccessVendor({ passportEndpointAvailable: false }), { orders, members, now });
  assert.ok(r.results.every(x => x.status === 'failed' && x.error === 'PASSPORT_ENDPOINT_UNAVAILABLE'));
});
