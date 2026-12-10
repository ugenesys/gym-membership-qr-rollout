// Membership -> access sync. Logic shape follows the real Wix Velo backend
// (purchase/renewal handler + batched backfill); code here is a clean recreation.
const GYM_LIST = 'all-members';

function syncMember(vendor, member, order, log = () => {}) {
  let profile = vendor.findProfileByEmail(member.email);
  if (profile) log('EXISTING_PROFILE_FOUND', member.email);
  else { profile = vendor.createProfile(member); log('PROFILE_CREATED', member.email); }
  const pass = vendor.issuePassport(profile.id, order.endsAt); // fresh pass every purchase/renewal
  vendor.addToList(profile.id, GYM_LIST);
  vendor.addToList(profile.id, `plan:${order.plan}`);
  return { profileId: profile.id, passportId: pass.id };
}

// Phase 1: event-driven. Runs on plan purchase AND renewal, so a legacy member
// gets a working pass the next time they renew. No bulk touch of live data.
function onPlanPurchasedOrRenewed(vendor, member, order, log) {
  return syncMember(vendor, member, order, log);
}

// Phase 2: backfill. Source of truth = billing orders (active, not expired),
// NOT CRM status fields. Deduped by member, batched to fit a 60 s platform timeout.
function activeMembersFromBilling(orders, now) {
  const byMember = new Map();
  for (const o of orders) {
    if (o.status !== 'ACTIVE' || o.endsAt <= now) continue;
    const prev = byMember.get(o.memberId);
    if (!prev || o.endsAt > prev.endsAt) byMember.set(o.memberId, o); // keep latest-ending order
  }
  return [...byMember.values()];
}

function backfill(vendor, { orders, members, now, batchSize = 10, batch = null, dryRun = false, log = () => {} }) {
  const active = activeMembersFromBilling(orders, now);
  const batches = [];
  for (let i = 0; i < active.length; i += batchSize) batches.push(active.slice(i, i + batchSize));
  const toRun = batch === null ? batches : [batches[batch]].filter(Boolean);
  const results = [];
  for (const b of toRun) for (const order of b) {
    const member = members.get(order.memberId);
    if (dryRun) { results.push({ memberId: order.memberId, status: 'would_sync' }); continue; }
    try { syncMember(vendor, member, order, log); results.push({ memberId: order.memberId, status: 'success' }); }
    catch (e) { results.push({ memberId: order.memberId, status: 'failed', error: e.message }); }
  }
  return { activeCount: active.length, batches: batches.length, results };
}

module.exports = { onPlanPurchasedOrRenewed, activeMembersFromBilling, backfill, GYM_LIST };
