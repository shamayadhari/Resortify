import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeAdmin, makeUser, newItem, startApi } from "./util.mjs";

const pickupBody = (items) => ({ items, address: { line1: "1 Road", city: "Pune", pincode: "411001" }, preferredDate: new Date(Date.now() + 86400000).toISOString() });
const unread = async (api, u) => (await api.call("GET", "/api/notifications", { token: u.token })).json;

describe("Closing the loops: notifications, release, drop-off, contacts, vouchers, password reset", () => {
  let api, citizen, c1, c2, recycler, dealer, ngo, admin, facility;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    c1 = await makeUser(api, { role: "collection_partner" });
    c2 = await makeUser(api, { role: "collection_partner" });
    recycler = await makeUser(api, { role: "recycler" });
    dealer = await makeUser(api, { role: "scrap_dealer" });
    ngo = await makeUser(api, { role: "ngo" });
    admin = await makeAdmin(api);
    facility = (await api.call("POST", "/api/facilities", { token: recycler.token, body: { name: "GreenCycle", type: "recycler", lat: 18.5, lng: 73.8, address: { line1: "MIDC", city: "Pune", pincode: "411019" } } })).json.facility;
  });
  after(() => api.stop());

  it("collectors hear about a new pickup; the citizen hears about each step; the bell can be cleared", async () => {
    const item = (await newItem(api, citizen.token)).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) })).json.pickup;
    const heard = await unread(api, c1);
    assert.equal(heard.unread, 1);
    assert.match(heard.items[0].title, /New pickup request in Pune/);
    assert.equal(heard.items[0].link, `/pickups/${p._id}`);

    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: c1.token });
    await api.call("POST", `/api/pickups/${p._id}/status`, { token: c1.token, body: { status: "on_the_way" } });
    const mine = await unread(api, citizen);
    assert.deepEqual(mine.items.map((n) => n.title).reverse().slice(0, 2), [`${c1.user.name} accepted your pickup`, "Your collector is on the way"]);

    assert.equal((await api.call("GET", "/api/notifications/unread-count", { token: citizen.token })).json.unread, 2);
    await api.call("POST", `/api/notifications/${mine.items[0]._id}/read`, { token: citizen.token });
    assert.equal((await api.call("GET", "/api/notifications/unread-count", { token: citizen.token })).json.unread, 1);
    assert.equal((await api.call("POST", `/api/notifications/${mine.items[0]._id}/read`, { token: c1.token })).status, 404, "can't touch someone else's");
    await api.call("POST", "/api/notifications/read-all", { token: citizen.token });
    assert.equal((await api.call("GET", "/api/notifications/unread-count", { token: citizen.token })).json.unread, 0);
  });

  it("a collector who can't make it releases the pickup and another collector can take it", async () => {
    const item = (await newItem(api, citizen.token, { title: "Old router" })).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) })).json.pickup;
    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: c1.token });
    assert.equal(errCode(await api.call("POST", `/api/pickups/${p._id}/release`, { token: c2.token })), "INVALID_TRANSITION", "only the assigned collector");
    const rel = await api.call("POST", `/api/pickups/${p._id}/release`, { token: c1.token });
    assert.equal(rel.json.pickup.status, "requested");
    assert.equal(rel.json.pickup.partner, undefined);
    const again = await api.call("POST", `/api/pickups/${p._id}/accept`, { token: c2.token });
    assert.equal(again.json.pickup.status, "accepted");
    assert.equal(again.json.pickup.partner._id, c2.user._id);
    assert.ok((await unread(api, citizen)).items.some((n) => n.title === "Your collector can't make it"));
  });

  it("walk-in drop-off lands the item on the recycler's desk", async () => {
    const item = (await newItem(api, citizen.token, { title: "Spare laptop charger" })).json.item;
    const other = await makeUser(api);
    assert.equal(errCode(await api.call("POST", `/api/facilities/${facility._id}/dropoff`, { token: other.token, body: { items: [item._id] } })), "INVALID_ITEMS");
    assert.equal((await api.call("POST", `/api/facilities/${facility._id}/dropoff`, { token: dealer.token, body: { items: [item._id] } })).status, 403);
    const ok = await api.call("POST", `/api/facilities/${facility._id}/dropoff`, { token: citizen.token, body: { items: [item._id] } });
    assert.equal(ok.status, 201, ok.raw);
    const desk = await api.call("GET", "/api/recycler/items?stage=incoming", { token: recycler.token });
    assert.ok(desk.json.items.some((i) => i._id === item._id));
    const detail = await api.call("GET", `/api/items/${item._id}`, { token: citizen.token });
    assert.equal(detail.json.item.status, "delivered");
    assert.match(detail.json.events.at(-1).label, /Dropped off at GreenCycle/);
    assert.ok((await unread(api, recycler)).items.some((n) => /dropped off/.test(n.title)));
    assert.equal(errCode(await api.call("POST", `/api/facilities/${facility._id}/dropoff`, { token: citizen.token, body: { items: [item._id] } })), "ITEM_LOCKED");
    const nf = await api.call("POST", "/api/facilities", { token: ngo.token, body: { name: "NGO hub", type: "ngo", lat: 18.5, lng: 73.8, address: { line1: "Xyz Road", city: "Pune", pincode: "411001" } } });
    assert.equal(nf.status, 201, nf.raw);
    const ngoFac = nf.json.facility;
    const i2 = (await newItem(api, citizen.token, { title: "Another phone" })).json.item;
    assert.equal(errCode(await api.call("POST", `/api/facilities/${ngoFac._id}/dropoff`, { token: citizen.token, body: { items: [i2._id] } })), "NOT_A_RECYCLER");
  });

  it("an accepted offer reveals both sides' contact, and nobody else's", async () => {
    await api.call("PATCH", "/api/users/me", { token: citizen.token, body: { name: "Asha", phone: "9000000001", address: { line1: "1 Road", city: "Pune", state: "MH", pincode: "411001" } } });
    await api.call("PATCH", "/api/users/me", { token: dealer.token, body: { name: "Sharma Scrap", phone: "9000000005", address: { line1: "Shop", city: "Pune", state: "MH", pincode: "411001" } } });
    const item = (await newItem(api, citizen.token, { title: "Working laptop", condition: "working", weightKg: 2 })).json.item;
    const l = (await api.call("POST", "/api/marketplace", { token: citizen.token, body: { itemId: item._id, title: "Working laptop", category: "laptop", condition: "working", weightKg: 2, price: 9000 } })).json.listing;
    const offer = (await api.call("POST", `/api/marketplace/${l._id}/offers`, { token: dealer.token, body: { price: 8000 } })).json.offer;
    assert.ok((await unread(api, citizen)).items.some((n) => /New offer: ₹8000/.test(n.title)));
    assert.equal((await api.call("GET", `/api/marketplace/${l._id}`, { token: dealer.token })).json.contact, null, "no contact before acceptance");

    await api.call("POST", `/api/offers/${offer._id}/respond`, { token: citizen.token, body: { accept: true } });
    assert.ok((await unread(api, dealer)).items.some((n) => /was accepted/.test(n.title)));
    const forBuyer = (await api.call("GET", `/api/marketplace/${l._id}`, { token: dealer.token })).json.contact;
    const forSeller = (await api.call("GET", `/api/marketplace/${l._id}`, { token: citizen.token })).json.contact;
    assert.equal(forBuyer.phone, "9000000001");
    assert.equal(forSeller.phone, "9000000005");
    const stranger = await makeUser(api);
    assert.equal((await api.call("GET", `/api/marketplace/${l._id}`, { token: stranger.token })).json.contact, null);
    const myOffers = (await api.call("GET", "/api/marketplace/offers/mine", { token: dealer.token })).json.offers;
    assert.equal(myOffers[0].contact.phone, "9000000001");
  });

  it("donation contacts appear only after the NGO accepts", async () => {
    await api.call("PATCH", "/api/users/me", { token: ngo.token, body: { name: "Shiksha NGO", phone: "9000000009", address: { line1: "Model Colony", city: "Pune", state: "MH", pincode: "411016" } } });
    const item = (await newItem(api, citizen.token, { title: "Working tablet", condition: "working" })).json.item;
    const d = (await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: item._id, ngoId: ngo.user._id } })).json.donation;
    assert.ok((await unread(api, ngo)).items.some((n) => /offered you/.test(n.title)));
    const before = (await api.call("GET", "/api/donations", { token: citizen.token })).json.items[0];
    assert.equal(before.ngo.phone, undefined);
    assert.equal(before.ngo.address.line1, undefined);
    const ngoView = (await api.call("GET", "/api/donations", { token: ngo.token })).json.items[0];
    assert.equal(ngoView.donor.phone, undefined, "donor phone hidden until accepted");

    await api.call("POST", `/api/donations/${d._id}/respond`, { token: ngo.token, body: { accept: true } });
    const after = (await api.call("GET", "/api/donations", { token: citizen.token })).json.items[0];
    assert.equal(after.ngo.phone, "9000000009");
    assert.equal(after.ngo.address.line1, "Model Colony");
    assert.equal((await api.call("GET", "/api/donations", { token: ngo.token })).json.items[0].donor.phone, "9000000001");
    assert.ok((await unread(api, citizen)).items.some((n) => /accepted your donation/.test(n.title)));
  });

  it("two donations to the same NGO don't leak contact details into each other", async () => {
    const a = (await newItem(api, citizen.token, { title: "Working phone A", condition: "working" })).json.item;
    const b = (await newItem(api, citizen.token, { title: "Working phone B", condition: "working" })).json.item;
    const d1 = (await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: a._id, ngoId: ngo.user._id } })).json.donation;
    await api.call("POST", "/api/donations", { token: citizen.token, body: { itemId: b._id, ngoId: ngo.user._id } });
    await api.call("POST", `/api/donations/${d1._id}/respond`, { token: ngo.token, body: { accept: true } });
    const rows = (await api.call("GET", "/api/donations", { token: citizen.token })).json.items;
    const accepted = rows.find((r) => r._id === d1._id);
    const pledged = rows.find((r) => r.status === "pledged" && r.item.title === "Working phone B");
    assert.equal(accepted.ngo.phone, "9000000009", "accepted donation keeps the contact");
    assert.equal(pledged.ngo.phone, undefined, "pledged donation hides it");
    assert.equal(pledged.ngo.address.line1, undefined);
  });

  it("verification, reports and replies all reach the right person", async () => {
    const pending = await makeUser(api, { role: "scrap_dealer", verified: false });
    await api.call("PATCH", `/api/admin/users/${pending.user._id}`, { token: admin.token, body: { partnerVerified: true } });
    assert.ok((await unread(api, pending)).items.some((n) => n.title === "Your account is verified"));
    await api.call("POST", "/api/reports", { token: citizen.token, body: { subject: "Collector late", message: "Waited all morning." } });
    assert.ok((await unread(api, admin)).items.some((n) => /New problem: Collector late/.test(n.title)));
    const rep = (await api.call("GET", "/api/admin/reports", { token: admin.token })).json.items[0];
    await api.call("PATCH", `/api/admin/reports/${rep._id}`, { token: admin.token, body: { status: "resolved", adminNote: "Sorted." } });
    assert.ok((await unread(api, citizen)).items.some((n) => /resolved/.test(n.title) && n.body === "Sorted."));
  });

  it("vouchers: the admin sees them, fulfils them once, and the person is told", async () => {
    const u = await makeUser(api);
    await newItem(api, u.token); // 30 points
    const rw = (await api.call("POST", "/api/rewards", { token: admin.token, body: { title: "Cloth bag", cost: 20 } })).json.reward;
    await api.call("POST", "/api/rewards/redeem", { token: u.token, body: { rewardId: rw._id } });
    assert.ok((await unread(api, admin)).items.some((n) => /redeemed Cloth bag/.test(n.title)));
    const list = await api.call("GET", "/api/admin/redemptions?status=issued", { token: admin.token });
    assert.equal(list.json.total, 1);
    assert.equal(list.json.items[0].user.email, u.email);
    assert.equal((await api.call("GET", "/api/admin/redemptions", { token: u.token })).status, 403);
    const id = list.json.items[0]._id;
    assert.equal((await api.call("POST", `/api/admin/redemptions/${id}/fulfil`, { token: admin.token })).json.redemption.status, "fulfilled");
    assert.equal(errCode(await api.call("POST", `/api/admin/redemptions/${id}/fulfil`, { token: admin.token })), "ALREADY_HANDLED");
    assert.ok((await unread(api, u)).items.some((n) => /on its way/.test(n.title)));
    assert.equal((await api.call("GET", "/api/rewards/me", { token: u.token })).json.redemptions[0].status, "fulfilled");
    assert.equal((await api.call("GET", "/api/dashboard/summary", { token: admin.token })).json.pendingRedemptions, 0);
  });

  it("an admin can reset a forgotten password; the old password and old sessions stop working", async () => {
    const u = await makeUser(api);
    await new Promise((r) => setTimeout(r, 1100)); // tokens carry whole-second timestamps
    const r = await api.call("POST", `/api/admin/users/${u.user._id}/reset-password`, { token: admin.token });
    assert.equal(r.status, 200, r.raw);
    assert.match(r.json.tempPassword, /^Rs\d{4}-[a-f0-9]{8}$/);
    assert.equal((await api.call("GET", "/api/auth/me", { token: u.token })).status, 401, "old session ends");
    assert.equal((await api.call("POST", "/api/auth/login", { body: { email: u.email, password: "Passw0rd1" } })).status, 401);
    const login = await api.call("POST", "/api/auth/login", { body: { email: u.email, password: r.json.tempPassword } });
    assert.equal(login.status, 200, login.raw);
    const fresh = login.json.token;
    assert.equal((await api.call("POST", `/api/admin/users/${u.user._id}/reset-password`, { token: fresh })).status, 403, "only admins");
    assert.equal(errCode(await api.call("POST", `/api/admin/users/${admin.user._id}/reset-password`, { token: admin.token })), "VALIDATION_ERROR");
    const log = await api.call("GET", "/api/admin/audit", { token: admin.token });
    assert.ok(log.json.items.some((a) => a.action === "user.reset_password"));
    assert.ok(!JSON.stringify(log.json).includes(r.json.tempPassword), "temp password is never logged");
  });
});
