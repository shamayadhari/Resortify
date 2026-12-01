import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeUser, newItem, startApi } from "./util.mjs";

describe("Phase 5: QR tracking, NGO donations, organisation drives", () => {
  let api, citizen, ngo, ngoPending, org, collector, recycler;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    ngo = await makeUser(api, { role: "ngo", name: "Learn Together" });
    ngoPending = await makeUser(api, { role: "ngo", verified: false });
    org = await makeUser(api, { role: "organization", name: "Pune Engineering College" });
    collector = await makeUser(api, { role: "collection_partner" });
    recycler = await makeUser(api, { role: "recycler" });
  });
  after(() => api.stop());

  it("public tracking page shows the journey without personal data", async () => {
    const item = (await newItem(api, citizen.token)).json.item;
    const r = await api.call("GET", `/api/track/${item.trackingCode}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.item.title, "Old Dell laptop");
    assert.equal(r.json.events[0].type, "reported");
    const text = JSON.stringify(r.json);
    for (const secret of [citizen.email, citizen.user._id, "1 Test Road", '"owner"', "phone"]) assert.ok(!text.includes(secret), `leaked ${secret}`);
    assert.equal((await api.call("GET", "/api/track/RSF-0000000000")).status, 404);
    assert.equal((await api.call("GET", "/api/track/not-a-code")).status, 404);
  });

  it("an NGO posts needs; only verified NGOs' needs are public", async () => {
    const need = await api.call("POST", "/api/needs", { token: ngo.token, body: { title: "Laptops for a computer lab", categories: ["laptop"], quantity: 10 } });
    assert.equal(need.status, 201);
    assert.equal(errCode(await api.call("POST", "/api/needs", { token: ngoPending.token, body: { title: "Anything at all" } })), "PARTNER_NOT_VERIFIED");
    const seen = await api.call("GET", "/api/needs?category=laptop", { token: citizen.token });
    assert.equal(seen.json.items.length, 1);
    assert.equal(seen.json.items[0].ngo.name, "Learn Together");
    const ngos = await api.call("GET", "/api/ngos", { token: citizen.token });
    assert.equal(ngos.json.ngos.length, 1);
  });

  it("donation flow: pledge, accept, receive, points", async () => {
    const working = (await newItem(api, citizen.token, { title: "Working HP laptop", condition: "working" })).json.item;
    const d = await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: working._id, ngoId: ngo.user._id, message: "For students" } });
    assert.equal(d.status, 201, d.raw);
    assert.equal((await api.call("GET", `/api/items/${working._id}`, { token: citizen.token })).json.item.status, "donation_pending");
    assert.equal(errCode(await api.call("POST", `/api/donations/${d.json.donation._id}/receive`, { token: ngo.token })), "INVALID_TRANSITION");

    const inbox = await api.call("GET", "/api/donations", { token: ngo.token });
    assert.equal(inbox.json.total, 1);
    assert.equal(inbox.json.items[0].item.title, "Working HP laptop");

    await api.call("POST", `/api/donations/${d.json.donation._id}/respond`, { token: ngo.token, body: { accept: true } });
    const rec = await api.call("POST", `/api/donations/${d.json.donation._id}/receive`, { token: ngo.token });
    assert.equal(rec.json.donation.status, "received");
    assert.equal((await api.call("GET", `/api/items/${working._id}`, { token: citizen.token })).json.item.status, "donated");
    const pts = await api.call("GET", "/api/rewards/me", { token: citizen.token });
    assert.ok(pts.json.ledger.items.some((l) => l.reason === "Donated an item"));
    assert.ok(pts.json.badges.find((b) => b.key === "donor").earned);
  });

  it("non-working items can't be donated, and a declined donation frees the item", async () => {
    const dead = (await newItem(api, citizen.token, { title: "Dead monitor", condition: "not_working" })).json.item;
    assert.equal(errCode(await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: dead._id, ngoId: ngo.user._id } })), "NOT_DONATABLE");
    const ok = (await newItem(api, citizen.token, { title: "Working tablet", condition: "working" })).json.item;
    const d = (await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: ok._id, ngoId: ngo.user._id } })).json.donation;
    await api.call("POST", `/api/donations/${d._id}/respond`, { token: ngo.token, body: { accept: false } });
    assert.equal((await api.call("GET", `/api/items/${ok._id}`, { token: citizen.token })).json.item.status, "reported");
  });

  it("an unverified NGO can't be donated to", async () => {
    const it2 = (await newItem(api, citizen.token, { title: "Working phone", condition: "working" })).json.item;
    assert.equal((await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: it2._id, ngoId: ngoPending.user._id } })).status, 404);
  });

  it("drive: create, claim by a collector, complete, report", async () => {
    const body = { title: "Campus e-waste week", date: new Date(Date.now() + 5 * 86400000).toISOString(), address: { line1: "College Road", city: "Pune", pincode: "411005" }, expectedWeightKg: 300 };
    assert.equal((await api.call("POST", "/api/drives", { token: citizen.token, body })).status, 403);
    const drive = (await api.call("POST", "/api/drives", { token: org.token, body })).json.drive;

    const open = await api.call("GET", "/api/drives", { token: collector.token });
    assert.equal(open.json.total, 1);
    assert.equal(errCode(await api.call("GET", `/api/drives/${drive._id}/report`, { token: org.token })), "DRIVE_NOT_COMPLETE");

    assert.equal((await api.call("POST", `/api/drives/${drive._id}/claim`, { token: collector.token })).json.drive.status, "claimed");
    assert.equal(errCode(await api.call("POST", `/api/drives/${drive._id}/claim`, { token: recycler.token })), "DRIVE_UNAVAILABLE");
    assert.equal((await api.call("POST", `/api/drives/${drive._id}/complete`, { token: recycler.token, body: { actualWeightKg: 5 } })).status, 404);

    const done = await api.call("POST", `/api/drives/${drive._id}/complete`, { token: collector.token, body: { actualWeightKg: 280.5, itemCount: 120 } });
    assert.match(done.json.drive.certificateId, /^RSF-DRV-/);
    const rep = await api.call("GET", `/api/drives/${drive._id}/report`, { token: org.token });
    assert.equal(rep.json.report.actualWeightKg, 280.5);
    assert.ok(rep.json.report.co2KgAvoidedEstimate > 0);
    assert.ok(rep.json.report.co2Note);
    assert.equal((await api.call("GET", `/api/drives/${drive._id}/report`, { token: citizen.token })).status, 404);
  });
});
