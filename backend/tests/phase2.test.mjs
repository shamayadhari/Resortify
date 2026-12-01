import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, itemForm, makeUser, newItem, startApi } from "./util.mjs";

describe("Phase 2: reporting, classification, recommendations", () => {
  let api, citizen, other;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    other = await makeUser(api);
  });
  after(() => api.stop());

  it("serves the category catalogue", async () => {
    const r = await api.call("GET", "/api/catalog");
    assert.equal(r.status, 200);
    assert.ok(r.json.categories.find((c) => c.key === "laptop"));
    assert.equal(r.json.conditions.length, 3);
  });

  it("classifies by the words typed and says it is keyword-based", async () => {
    const r = await api.call("POST", "/api/classify", { token: citizen.token, body: { title: "Samsung phone with cracked screen" } });
    assert.equal(r.json.classification.category, "mobile_phone");
    assert.equal(r.json.classification.source, "keyword-rules");
    const none = await api.call("POST", "/api/classify", { token: citizen.token, body: { title: "mystery box" } });
    assert.equal(none.json.classification.confidence, 0);
  });

  it("requires sign-in and a role that can report items", async () => {
    assert.equal((await api.call("GET", "/api/items")).status, 401);
    const dealer = await makeUser(api, { role: "scrap_dealer" });
    assert.equal((await api.call("GET", "/api/items", { token: dealer.token })).status, 403);
  });

  it("creates an item with a photo, auto-classifies it and returns recommendations", async () => {
    const form = await itemForm({ title: "Old Dell laptop", condition: "not_working", weightKg: 2.1, ageYears: 6 }, true);
    const r = await api.call("POST", "/api/items", { token: citizen.token, form });
    assert.equal(r.status, 201, r.raw);
    const item = r.json.item;
    assert.equal(item.category, "laptop");
    assert.match(item.trackingCode, /^RSF-[A-F0-9]{10}$/);
    assert.equal(item.images.length, 1);
    assert.match(item.images[0].url, /^\/uploads\/items\/.+\.webp$/);
    assert.equal(item.recommendations.options[0].action, "recycle");
    assert.ok(item.recommendations.warnings.length >= 1);
    const img = await fetch(api.base + item.images[0].url);
    assert.equal(img.status, 200);
  });

  it("rewards the first item once", async () => {
    const u = await makeUser(api);
    await newItem(api, u.token);
    await newItem(api, u.token, { title: "Spare charger cable" });
    const me = await api.call("GET", "/api/rewards/me", { token: u.token });
    assert.equal(me.json.points, 5 + 25 + 5);
  });

  it("validates input with readable messages", async () => {
    const r = await newItem(api, citizen.token, { weightKg: 0 });
    assert.equal(r.status, 400);
    assert.equal(errCode(r), "VALIDATION_ERROR");
    const bad = await itemForm({ title: "x", condition: "shiny", weightKg: 1 });
    assert.equal((await api.call("POST", "/api/items", { token: citizen.token, form: bad })).status, 400);
  });

  it("rejects non-image uploads", async () => {
    const form = await itemForm({ title: "Old laptop", condition: "working", weightKg: 2 });
    form.append("images", new Blob(["not an image"], { type: "image/png" }), "x.png");
    const r = await api.call("POST", "/api/items", { token: citizen.token, form });
    assert.equal(r.status, 400);
    assert.equal(errCode(r), "INVALID_FILE");
  });

  it("lists only my items, with paging and filters", async () => {
    await newItem(api, other.token, { title: "Samsung phone", weightKg: 0.2 });
    const mine = await api.call("GET", "/api/items?limit=1", { token: citizen.token });
    assert.equal(mine.json.limit, 1);
    assert.ok(mine.json.total >= 1);
    assert.ok(mine.json.items.every((i) => i.owner === citizen.user._id));
    const q = await api.call("GET", "/api/items?q=laptop", { token: citizen.token });
    assert.ok(q.json.items.every((i) => /laptop/i.test(i.title)));
  });

  it("hides other people's items and lets owners edit and delete before pickup", async () => {
    const created = await newItem(api, citizen.token, { title: "Wired mouse and keyboard" });
    const id = created.json.item._id;
    assert.equal((await api.call("GET", `/api/items/${id}`, { token: other.token })).status, 404);
    const edit = await api.call("PATCH", `/api/items/${id}`, { token: citizen.token, body: { condition: "repairable" } });
    assert.equal(edit.json.item.condition, "repairable");
    assert.equal(edit.json.item.recommendations.options[0].action, "repair");
    const detail = await api.call("GET", `/api/items/${id}`, { token: citizen.token });
    assert.equal(detail.json.events[0].type, "reported");
    assert.equal((await api.call("DELETE", `/api/items/${id}`, { token: citizen.token })).status, 200);
    assert.equal((await api.call("GET", `/api/items/${id}`, { token: citizen.token })).status, 404);
  });

  it("estimates a fair price range", async () => {
    const r = await api.call("GET", "/api/prices/estimate?category=laptop&condition=working&weightKg=2&ageYears=2", { token: citizen.token });
    assert.equal(r.status, 200);
    assert.ok(r.json.resale.max > r.json.resale.min);
    assert.equal(r.json.basis.rateSource, "Resortify default table");
  });
});
