// SYNTHETIC data only. No real members, emails, plans or IDs.
// Deterministic so tests and demo output are reproducible.
const DAY = 86400000;
function makeFixtures({ now = Date.UTC(2026, 5, 29), activeCount = 44, lapsedCount = 30, crmCorrectCount = 3 } = {}) {
  const members = new Map();
  const orders = [];
  const crm = new Map();
  const plans = ['basic', 'standard', 'off-peak', 'prime'];
  for (let i = 1; i <= activeCount + lapsedCount; i++) {
    const id = `m${String(i).padStart(3, '0')}`;
    members.set(id, { id, email: `member${i}@example.test`, name: `Synthetic Member ${i}` });
    const active = i <= activeCount;
    orders.push({ memberId: id, plan: plans[i % 4], status: active ? 'ACTIVE' : 'ENDED',
      endsAt: active ? now + (5 + (i % 30)) * DAY : now - (i % 60 + 1) * DAY });
    if (active && i % 5 === 0) // a renewal: same member, an older order that already ended
      orders.push({ memberId: id, plan: plans[i % 4], status: 'ENDED', endsAt: now - 3 * DAY });
    // CRM "active" flag drifted: only a few records were ever updated
    crm.set(id, { status: active && i <= crmCorrectCount ? 'ACTIVE' : 'UNKNOWN' });
  }
  return { now, members, orders, crm };
}
module.exports = { makeFixtures, DAY };
