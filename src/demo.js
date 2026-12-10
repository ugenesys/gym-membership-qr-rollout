// Run: node src/demo.js        (all output is SIMULATED; synthetic members, mock vendor)
const { MockAccessVendor } = require('./accessVendor');
const { onPlanPurchasedOrRenewed, activeMembersFromBilling, backfill } = require('./sync');
const { makeFixtures, DAY } = require('./fixtures');

const { now, members, orders, crm } = makeFixtures();
console.log('=== SIMULATED RUN — synthetic data, mock access vendor ===\n');

console.log('Phase 1 — event-driven sync (purchase/renewal)');
const v1 = new MockAccessVendor();
const m = members.get('m001');
const r = onPlanPurchasedOrRenewed(v1, m, { plan: 'standard', endsAt: now + 35 * DAY });
console.log(`  ${m.email}: profile ${r.profileId}, pass ${r.passportId}, valid passes now = ${v1.validPassports(r.profileId, now).length}\n`);

console.log('Source-of-truth check');
const crmActive = [...crm.values()].filter(c => c.status === 'ACTIVE').length;
const billingActive = activeMembersFromBilling(orders, now).length;
console.log(`  CRM says active: ${crmActive}   billing orders say active: ${billingActive}  -> use billing\n`);

console.log('Phase 2 — backfill');
const v2 = new MockAccessVendor();
const dry = backfill(v2, { orders, members, now, dryRun: true });
console.log(`  dryRun: ${dry.activeCount} active, ${dry.batches} batches of <=10, vendor calls made: ${v2.calls.length}`);
let ok = 0, failed = 0;
for (let b = 0; b < dry.batches; b++) {
  const res = backfill(v2, { orders, members, now, batch: b });
  ok += res.results.filter(x => x.status === 'success').length;
  failed += res.results.filter(x => x.status === 'failed').length;
  console.log(`  batch ${b}: ${res.results.length} processed`);
}
const allValid = [...v2.profiles.values()].every(p => v2.validPassports(p.id, now).length === 1);
console.log(`  result: ${ok} success, ${failed} failed, every synced member has exactly one valid pass: ${allValid}`);
