import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeAdmin, makeUser, newItem, startApi } from "./util.mjs";

describe("Phase 4: marketplace, fair price, recycler tools", () => {
  let api, seller, buyer, dealer, dealer2;
  before(async () => {
    api = await startApi();
    seller = await makeUser(api);
    buyer = await makeUser(api);
    dealer = await makeUser(api, { role: "scrap_dealer" });
    dealer2 = await makeUser(api, { role: "scrap_dealer" });
  });
  after(() => api.stop());

  const list = async (over = {}) => {
    const item = (await newItem(api, seller.token, { title: "Working Dell laptop", condition: "working", weightKg: 2, ageYears: 2, ...over.item })).json.item;
    const r = await api.call("POST", "/api/marketplace", { token: seller.token, body: { itemId: item._id, title: item.title, category: "laptop", condition: "working", weightKg: 2, price: 9000, ...over.listing } });
    return { item, r };
  };

  it("lists an item, marks it listed, and stores a fair reference range", async () => {
    const { item, r } = await list();
    assert.equal(r.status, 201, r.raw);
    assert.ok(r.json.listing.reference.max > r.json.listing.reference.min);
    assert.equal((await api.call("GET", `/api/items/${item._id}`, { token: seller.token })).json.item.status, "listed");
  });

  it("browses with filters and hides the listing's owner-only data", async () => {
    const all = await api.call("GET", "/api/marketplace?category=laptop&city=pune", { token: buyer.token });
    assert.ok(all.json.total >= 1);
    assert.equal((await api.call("GET", "/api/marketplace?q=zzzzzz", { token: buyer.token })).json.total, 0);
    assert.equal(all.json.items[0].seller.email, undefined);
  });

  it("offers are flagged against the fair range and the seller picks one", async () => {
    const { r } = await list({ item: { title: "Second laptop" } });
    const id = r.json.listing._id;
    assert.equal(errCode(await api.call("POST", `/api/marketplace/${id}/offers`, { token: seller.token, body: { price: 5000 } })), "OWN_LISTING");
    const low = await api.call("POST", `/api/marketplace/${id}/offers`, { token: buyer.token, body: { price: 500, message: "Cash today" } });
    assert.equal(low.json.offer.fairness, "below");
    // a second offer from the same person replaces the pending one
    const again = await api.call("POST", `/api/marketplace/${id}/offers`, { token: buyer.token, body: { price: 7000 } });
    assert.equal(again.json.offer._id, low.json.offer._id);
    const dealerOffer = await api.call("POST", `/api/marketplace/${id}/offers`, { token: dealer.token, body: { price: 8000 } });
    assert.equal(dealerOffer.json.offer.fairness, "fair");

    const offers = await api.call("GET", `/api/marketplace/${id}/offers`, { token: seller.token });
    assert.equal(offers.json.offers.length, 2);
    assert.equal((await api.call("GET", `/api/marketplace/${id}/offers`, { token: buyer.token })).status, 404);

    const acc = await api.call("POST", `/api/offers/${dealerOffer.json.offer._id}/respond`, { token: seller.token, body: { accept: true } });
    assert.equal(acc.json.listing.status, "reserved");
    const after = await api.call("GET", `/api/marketplace/${id}/offers`, { token: seller.token });
    assert.deepEqual(after.json.offers.map((o) => o.status).sort(), ["accepted", "rejected"]);
    assert.equal(errCode(await api.call("POST", `/api/marketplace/${id}/offers`, { token: dealer2.token, body: { price: 8500 } })), "NOT_FOUND");

    const done = await api.call("POST", `/api/marketplace/${id}/complete`, { token: seller.token });
    assert.equal(done.json.listing.status, "sold");
    const detail = await api.call("GET", `/api/items/${r.json.listing.item}`, { token: seller.token });
    assert.equal(detail.json.item.status, "sold");
  });

  it("an unverified dealer can't make offers", async () => {
    const { r } = await list({ item: { title: "Third laptop" } });
    const pending = await makeUser(api, { role: "scrap_dealer", verified: false });
    assert.equal(errCode(await api.call("POST", `/api/marketplace/${r.json.listing._id}/offers`, { token: pending.token, body: { price: 5000 } })), "PARTNER_NOT_VERIFIED");
  });

  it("withdrawing a listing frees the item and rejects pending offers", async () => {
    const { item, r } = await list({ item: { title: "Fourth laptop" } });
    await api.call("POST", `/api/marketplace/${r.json.listing._id}/offers`, { token: buyer.token, body: { price: 6000 } });
    assert.equal((await api.call("DELETE", `/api/marketplace/${r.json.listing._id}`, { token: buyer.token })).status, 404);
    assert.equal((await api.call("DELETE", `/api/marketplace/${r.json.listing._id}`, { token: seller.token })).status, 200);
    assert.equal((await api.call("GET", `/api/items/${item._id}`, { token: seller.token })).json.item.status, "reported");
    const mine = await api.call("GET", "/api/marketplace/offers/mine", { token: buyer.token });
    assert.ok(mine.json.offers.some((o) => o.status === "rejected"));
  });

  it("uses the local dealer average once two dealers publish a rate", async () => {
    const before = await api.call("GET", "/api/prices/estimate?category=battery&weightKg=10", { token: seller.token });
    assert.equal(before.json.scrap.ratePerKg, 90);
    await api.call("PUT", "/api/prices/rates", { token: dealer.token, body: { rates: [{ category: "battery", ratePerKg: 100 }] } });
    assert.equal((await api.call("GET", "/api/prices/estimate?category=battery&weightKg=10", { token: seller.token })).json.scrap.ratePerKg, 90, "one dealer isn't enough");
    await api.call("PUT", "/api/prices/rates", { token: dealer2.token, body: { rates: [{ category: "battery", ratePerKg: 140 }] } });
    const after = await api.call("GET", "/api/prices/estimate?category=battery&weightKg=10", { token: seller.token });
    assert.equal(after.json.scrap.ratePerKg, 120);
    assert.equal(after.json.basis.rateSource, "local dealer average");
    const market = await api.call("GET", "/api/prices/market", { token: seller.token });
    assert.equal(market.json.rates.find((r) => r.category === "battery").dealers, 2);
    assert.equal((await api.call("PUT", "/api/prices/rates", { token: seller.token, body: { rates: [{ category: "battery", ratePerKg: 1 }] } })).status, 403);
  });
});

describe("Phase 4: recycler intake and processing", () => {
  let api, citizen, collector, recycler, facility;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    collector = await makeUser(api, { role: "collection_partner" });
    recycler = await makeUser(api, { role: "recycler" });
    facility = (await api.call("POST", "/api/facilities", {
      token: recycler.token,
      body: { name: "GreenCycle", type: "recycler", lat: 18.52, lng: 73.85, address: { line1: "MIDC", city: "Pune", pincode: "411019" } },
    })).json.facility;
  });
  after(() => api.stop());

  async function deliver(title = "Old Dell laptop") {
    const item = (await newItem(api, citizen.token, { title })).json.item;
    const p = (await api.call("POST", "/api/pickups", {
      token: citizen.token,
      body: { items: [item._id], address: { line1: "1 Road", city: "Pune", pincode: "411001" }, preferredDate: new Date(Date.now() + 86400000).toISOString() },
    })).json.pickup;
    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: collector.token });
    await api.call("POST", `/api/pickups/${p._id}/status`, { token: collector.token, body: { status: "collected", verifiedWeightKg: 2 } });
    await api.call("POST", `/api/pickups/${p._id}/status`, { token: collector.token, body: { status: "delivered", facilityId: facility._id } });
    return item;
  }

  it("weighs, flags a weight mismatch, processes and issues a certificate", async () => {
    const item = await deliver();
    const incoming = await api.call("GET", "/api/recycler/items?stage=incoming", { token: recycler.token });
    assert.equal(incoming.json.total, 1);

    assert.equal(errCode(await api.call("POST", `/api/recycler/items/${item._id}/process`, { token: recycler.token, body: { recoveredMaterials: [{ material: "Copper", kg: 0.2 }] } })), "INVALID_TRANSITION");

    const rec = await api.call("POST", `/api/recycler/items/${item._id}/receive`, { token: recycler.token, body: { receivedWeightKg: 1.2 } });
    assert.equal(rec.json.weightMismatch, true);

    assert.equal(errCode(await api.call("POST", `/api/recycler/items/${item._id}/process`, { token: recycler.token, body: { recoveredMaterials: [{ material: "Copper", kg: 5 }] } })), "VALIDATION_ERROR");
    const done = await api.call("POST", `/api/recycler/items/${item._id}/process`, {
      token: recycler.token,
      body: { recoveredMaterials: [{ material: "Aluminium", kg: 0.6 }, { material: "Copper", kg: 0.2 }] },
    });
    assert.equal(done.status, 200, done.raw);
    assert.match(done.json.item.certificate.id, /^RSF-CERT-[A-F0-9]{8}$/);

    const pts = await api.call("GET", "/api/rewards/me", { token: citizen.token });
    assert.ok(pts.json.ledger.items.some((l) => l.reason === "Item recycled responsibly"));
    assert.equal((await api.call("GET", "/api/recycler/items?stage=processed", { token: recycler.token })).json.total, 1);
  });

  it("another recycler can't touch the item", async () => {
    const item = await deliver("Old Samsung phone");
    const rival = await makeUser(api, { role: "recycler" });
    assert.equal((await api.call("POST", `/api/recycler/items/${item._id}/receive`, { token: rival.token, body: { receivedWeightKg: 1 } })).status, 404);
  });

  it("the dashboard summary reflects the queue", async () => {
    const s = await api.call("GET", "/api/dashboard/summary", { token: recycler.token });
    assert.equal(s.json.role, "recycler");
    assert.ok(s.json.incoming >= 1);
    assert.equal(s.json.processed, 1);
  });
});
