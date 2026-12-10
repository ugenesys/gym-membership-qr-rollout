// SIMULATED access-control vendor (stands in for the real check-in platform's REST API).
// In-memory only. Mirrors the behaviours that mattered in the real rollout:
//  - profiles are looked up by email
//  - a passport (QR pass) has an expiry; passes issued before the fix never regenerated
//  - list membership controls which door rules apply
class MockAccessVendor {
  constructor({ passportEndpointAvailable = true } = {}) {
    this.profiles = new Map(); // id -> { id, email, name, lists:Set }
    this.passports = [];       // { id, profileId, validUntil, valid }
    this.passportEndpointAvailable = passportEndpointAvailable;
    this.calls = [];
    this._seq = 0;
  }
  _id(p) { return `${p}_${++this._seq}`; }
  findProfileByEmail(email) {
    this.calls.push(['findProfile', email]);
    const e = email.trim().toLowerCase();
    return [...this.profiles.values()].find(p => p.email === e) || null; // exact match, never fuzzy
  }
  createProfile({ email, name }) {
    this.calls.push(['createProfile', email]);
    const p = { id: this._id('prof'), email: email.trim().toLowerCase(), name, lists: new Set() };
    this.profiles.set(p.id, p);
    return p;
  }
  addToList(profileId, list) { this.calls.push(['addToList', list]); this.profiles.get(profileId).lists.add(list); }
  issuePassport(profileId, validUntil) {
    if (!this.passportEndpointAvailable) throw new Error('PASSPORT_ENDPOINT_UNAVAILABLE');
    this.calls.push(['issuePassport', profileId]);
    const pass = { id: this._id('pass'), profileId, validUntil, valid: true };
    this.passports.push(pass);
    return pass;
  }
  validPassports(profileId, now) {
    return this.passports.filter(p => p.profileId === profileId && p.valid && p.validUntil > now);
  }
}
module.exports = { MockAccessVendor };
