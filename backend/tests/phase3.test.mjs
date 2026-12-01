import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeAdmin, makeUser, newItem, startApi } from "./util.mjs";

const pickupBody = (items, over = {}) => ({
  items,
  address: { line1: "12 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" },
  preferredDate: new Date(Date.now() + 86400000).toISOString(),
  slot: "morning",
  ...over,
});

describe("Phase 3: facilities and pickups", () => {
  let api, citizen, collector, recycler, admin;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    collector = await makeUser(api, { role: "collection_partner" });
    recycler = await makeUser(api, { role: "recycler" });
    admin = await makeAdmin(api);
  });
  after(() => api.stop());

  const facilityBody = (over = {}) => ({
    name: "GreenCycle Pune", type: "recycler", lat: 18.5204, lng: 73.8567,
    address: { line1: "Plot 4, MIDC", city: "Pune", state: "Maharashtra", pincode: "411019" },
    acceptedCategories: ["laptop", "mobile_phone"], hours: "Mon-Sat 9-6", ...over,
  });

  it("lets a recycler list a facility, shown as unverified until an admin verifies it", async () => {
    const r = await api.call("POST", "/api/facilities", { token: recycler.token, body: facilityBody() });
    assert.equal(r.status, 201, r.raw);
    assert.equal(r.json.facility.verified, false);
    const v = await api.call("POST", `/api/admin/facilities/${r.json.facility._id}/verify`, { token: admin.token });
    assert.equal(v.json.facility.verified, true);
    assert.equal((await api.call("POST", `/api/admin/facilities/${r.json.facility._id}/verify`, { token: recycler.token })).status, 403);
  });

  it("a citizen can't create facilities, and a recycler can't register an NGO", async () => {
    assert.equal((await api.call("POST", "/api/facilities", { token: citizen.token, body: facilityBody() })).status, 403);
    const r = await api.call("POST", "/api/facilities", { token: recycler.token, body: facilityBody({ type: "ngo" }) });
    assert.equal(errCode(r), "TYPE_NOT_ALLOWED");
  });

  it("finds facilities near a point, nearest first, with distance, and filters by category", async () => {
    await api.call("POST", "/api/facilities", { token: recycler.token, body: facilityBody({ name: "Far away", lat: 19.076, lng: 72.8777, acceptedCategories: ["television"] }) });
    const near = await api.call("GET", "/api/facilities?lat=18.52&lng=73.85&radiusKm=30");
    assert.equal(near.status, 200);
    assert.deepEqual(near.json.items.map((f) => f.name), ["GreenCycle Pune"]);
    assert.ok(near.json.items[0].distanceKm < 5);
    const wide = await api.call("GET", "/api/facilities?lat=18.52&lng=73.85&radiusKm=200");
    assert.equal(wide.json.items.length, 2);
    assert.equal(wide.json.items[0].name, "GreenCycle Pune");
    const cat = await api.call("GET", "/api/facilities?category=television");
    assert.deepEqual(cat.json.items.map((f) => f.name), ["Far away"]);
  });

  it("rejects out-of-range coordinates", async () => {
    const r = await api.call("POST", "/api/facilities", { token: recycler.token, body: facilityBody({ lat: 120 }) });
    assert.equal(errCode(r), "VALIDATION_ERROR");
  });

  it("runs a full pickup: request, accept, travel, collect with weight, deliver", async () => {
    const item = (await newItem(api, citizen.token)).json.item;
    const created = await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) });
    assert.equal(created.status, 201, created.raw);
    const id = created.json.pickup._id;
    assert.equal(created.json.pickup.estimatedWeightKg, 2.1);

    // item is locked while it's in a pickup
    assert.equal(errCode(await api.call("PATCH", `/api/items/${item._id}`, { token: citizen.token, body: { title: "New title" } })), "ITEM_LOCKED");

    const open = await api.call("GET", "/api/pickups?scope=open", { token: collector.token });
    assert.equal(open.json.total, 1);

    const acc = await api.call("POST", `/api/pickups/${id}/accept`, { token: collector.token });
    assert.equal(acc.json.pickup.status, "accepted");
    const second = await makeUser(api, { role: "collection_partner" });
    assert.equal(errCode(await api.call("POST", `/api/pickups/${id}/accept`, { token: second.token })), "PICKUP_UNAVAILABLE");

    const go = await api.call("POST", `/api/pickups/${id}/status`, { token: collector.token, body: { status: "on_the_way" } });
    assert.equal(go.json.pickup.status, "on_the_way");

    // can't jump to delivered, and collecting needs a measured weight
    assert.equal(errCode(await api.call("POST", `/api/pickups/${id}/status`, { token: collector.token, body: { status: "delivered" } })), "INVALID_TRANSITION");
    assert.equal(errCode(await api.call("POST", `/api/pickups/${id}/status`, { token: collector.token, body: { status: "collected" } })), "VALIDATION_ERROR");

    const col = await api.call("POST", `/api/pickups/${id}/status`, { token: collector.token, body: { status: "collected", verifiedWeightKg: 2.4, payoutInr: 300 } });
    assert.equal(col.json.pickup.verifiedWeightKg, 2.4);

    const fac = (await api.call("GET", "/api/facilities/mine", { token: recycler.token })).json.items[0];
    const del = await api.call("POST", `/api/pickups/${id}/status`, { token: collector.token, body: { status: "delivered", facilityId: fac._id } });
    assert.equal(del.json.pickup.status, "delivered");
    assert.deepEqual(del.json.pickup.history.map((h) => h.status), ["requested", "accepted", "on_the_way", "collected", "delivered"]);

    const detail = await api.call("GET", `/api/items/${item._id}`, { token: citizen.token });
    assert.equal(detail.json.item.status, "delivered");
    assert.equal(detail.json.item.collectedWeightKg, 2.4);
    assert.deepEqual(detail.json.events.map((e) => e.type), ["reported", "pickup_requested", "accepted", "on_the_way", "collected", "delivered"]);

    const pts = await api.call("GET", "/api/rewards/me", { token: citizen.token });
    assert.ok(pts.json.ledger.items.some((l) => l.reason === "Pickup completed"));
  });

  it("only the assigned collector can update, and strangers can't read a pickup", async () => {
    const item = (await newItem(api, citizen.token, { title: "Old router" })).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) })).json.pickup;
    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: collector.token });
    const other = await makeUser(api, { role: "collection_partner" });
    assert.equal((await api.call("POST", `/api/pickups/${p._id}/status`, { token: other.token, body: { status: "on_the_way" } })).status, 404);
    const stranger = await makeUser(api);
    assert.equal((await api.call("GET", `/api/pickups/${p._id}`, { token: stranger.token })).status, 404);
  });

  it("an unverified collector can't see or accept pickups", async () => {
    const pending = await makeUser(api, { role: "collection_partner", verified: false });
    assert.equal((await api.call("GET", "/api/pickups?scope=open", { token: pending.token })).json.total, 0);
    const item = (await newItem(api, citizen.token, { title: "Old keyboard" })).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) })).json.pickup;
    assert.equal(errCode(await api.call("POST", `/api/pickups/${p._id}/accept`, { token: pending.token })), "PARTNER_NOT_VERIFIED");
  });

  it("only shows open pickups in the collector's city", async () => {
    const mumbai = await makeUser(api, { role: "collection_partner", city: "Mumbai" });
    assert.equal((await api.call("GET", "/api/pickups?scope=open", { token: mumbai.token })).json.total, 0);
  });

  it("lets the requester cancel before collection, freeing the items", async () => {
    const item = (await newItem(api, citizen.token, { title: "Old TV remote and cables" })).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([item._id]) })).json.pickup;
    const c = await api.call("POST", `/api/pickups/${p._id}/cancel`, { token: citizen.token });
    assert.equal(c.json.pickup.status, "cancelled");
    assert.equal((await api.call("GET", `/api/items/${item._id}`, { token: citizen.token })).json.item.status, "reported");
  });

  it("won't put someone else's item in a pickup or accept a past date", async () => {
    const mine = (await newItem(api, citizen.token, { title: "Phone charger" })).json.item;
    const stranger = await makeUser(api);
    assert.equal(errCode(await api.call("POST", "/api/pickups", { token: stranger.token, body: pickupBody([mine._id]) })), "INVALID_ITEMS");
    const past = await api.call("POST", "/api/pickups", { token: citizen.token, body: pickupBody([mine._id], { preferredDate: "2020-01-01" }) });
    assert.equal(past.status, 400);
  });

  it("creates the next pickup after a recurring one is delivered", async () => {
    const p = (await api.call("POST", "/api/pickups", {
      token: citizen.token,
      body: pickupBody([], { description: "Weekly bag of cables and chargers", frequency: "weekly", estimatedWeightKg: 1 }),
    })).json.pickup;
    const fac = (await api.call("GET", "/api/facilities/mine", { token: recycler.token })).json.items[0];
    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: collector.token });
    await api.call("POST", `/api/pickups/${p._id}/status`, { token: collector.token, body: { status: "collected", verifiedWeightKg: 1.1 } });
    await api.call("POST", `/api/pickups/${p._id}/status`, { token: collector.token, body: { status: "delivered", facilityId: fac._id } });
    const list = await api.call("GET", "/api/pickups?status=requested", { token: citizen.token });
    const next = list.json.items.find((x) => x.recurringParent === p._id);
    assert.ok(next, "next recurring pickup exists");
    assert.equal(next.frequency, "weekly");
  });
});
