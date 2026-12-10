# Gym membership → QR access rollout (implementation case study)

> **Real vs. recreated.** The real system is a client integration that runs on the client's Wix site. Its code, data and accounts are private and **not in this repo**. Everything runnable here is a **clean recreation**: a mock access vendor and synthetic members. All demo output is **SIMULATED**. The client is not named, pending their approval.

## In one minute

| | |
|---|---|
| **Problem** | A gym (call it "a Kingston gym") sold memberships online on Wix, but door access ran on a separate QR check-in platform. Members paid, then staff set up passes by hand. Existing members had no working QR pass. |
| **What I owned** | Requirements with the owner, the integration design, deciding the source of truth, the rollout plan (event-driven first, backfill second), vendor escalation, testing against the live site, and go-live. |
| **What Claude helped build** | The Wix Velo backend code (sync module, purchase/renewal handler, QR lookup, backfill endpoint), written and revised with AI coding tools under my direction. |
| **What shipped** | Purchase or renewal → find-or-create the member's access profile → issue a fresh QR pass that expires with the plan → add to gym and plan lists → member sees the QR in their Wix member area. Plus a batched backfill. **2026-06-29: 44 of 44 active members synced, 0 failures, every pass valid** (private run log). |
| **What you can run** | `npm test` (7 tests) and `npm run demo`: the same two-phase rollout against synthetic data. |

## Flow

```
Wix Pricing Plans          Wix Velo backend                  Access vendor (REST)
─────────────────          ────────────────                  ────────────────────
plan purchased  ──event──▶ syncMember()
or renewed                   ├─ find profile by email ─────▶ GET profiles
                             ├─ create if missing ─────────▶ POST profile
                             ├─ issue fresh pass ──────────▶ POST passport (expires with plan)
                             └─ add gym + plan lists ──────▶ POST list membership
member area     ◀── getQr: profile by email → only passes that are still valid → QR image
```

## Rollout decisions (in order)

1. **Phase 1: migrate legacy members at renewal (March 2026).** The vendor could not regenerate a pass on an existing profile, and retro-syncing live members was risky. So passes were issued on purchase and renewal only. Legacy members would move over the next time they renewed. The upside: no bulk writes to live member data.
2. **That left a gap.** Members who hadn't renewed yet still had expired legacy passes and couldn't scan in.
3. **Vendor escalation.** I raised the gap with the vendor, and they released a create-passport endpoint (May 2026). That made a safe backfill possible.
4. **Phase 2: backfill (June 2026).** Before writing it, I compared sources: the CRM status fields showed **3** active members, while billing orders showed **44**. I switched the source of truth to billing orders, deduped by member and keeping the latest-ending plan. Batches of 10 fit the platform's 60-second limit, and a `dryRun` mode lists who would be synced with zero vendor calls.
5. **Follow-up risk I documented.** Old passes stayed scannable after renewal, which is a revenue and security leak. Email search on the vendor side was fuzzy and cross-linked a few profiles. I scoped an in-house replacement (Oct 2026). **That replacement was a proposal; it is not claimed as built.**

## What was actually tested (real system, from private logs)

- Profile creation, duplicate detection, list assignment and contact write on the live site (2026-03-04 tech log).
- Backfill: `list` and `dryRun` before writing, then batch-by-batch execution: 44 success, 0 failed, all passes valid (2026-06-29).
- QR display only shows passes that are still valid.
- **Known issue left open:** writing the vendor ID back to the Wix CRM returned 403. It doesn't block anything, because the lookup is by email.

## What the demo reproduces (SIMULATED)

```bash
git clone <this repo> && cd gym-membership-qr-rollout
npm test        # Node 18+, no dependencies
npm run demo
```

```
=== SIMULATED RUN — synthetic data, mock access vendor ===
Source-of-truth check
  CRM says active: 3   billing orders say active: 44  -> use billing
Phase 2 — backfill
  dryRun: 44 active, 5 batches of <=10, vendor calls made: 0
  ...
  result: 44 success, 0 failed, every synced member has exactly one valid pass: true
```

The fixture's 44/3 numbers are set to mirror the real run. The tests check: pass expiry follows the plan; renewal doesn't create a duplicate profile; email matching is exact; billing (not CRM) decides who is active; `dryRun` makes zero vendor calls; there are 5 batches; vendor outages are reported per member.

## Trade-offs

- **Renewal-only migration:** safe, but slow and incomplete. The backfill fixed that once the vendor shipped the endpoint.
- **Billing as truth:** correct, but couples access to the billing API's shape.
- **A fresh pass on every renewal:** simple, but old passes don't expire. That's why I documented the replacement proposal.

## Not in this repo

No client code, member names, emails, site/account/list IDs, endpoints, API keys, vendor documentation or screenshots of the client site.

License: MIT (this recreation only).
