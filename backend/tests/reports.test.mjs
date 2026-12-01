import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeAdmin, makeUser, newItem, startApi } from "./util.mjs";

describe("Support: reports to the admin", () => {
  let api, citizen, stranger, collector, admin;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api);
    stranger = await makeUser(api);
    collector = await makeUser(api, { role: "collection_partner" });
    admin = await makeAdmin(api);
  });
  after(() => api.stop());

  it("anyone signed in can send a report; it reaches the admin inbox", async () => {
    assert.equal((await api.call("POST", "/api/reports", { body: { subject: "Hello", message: "Hi there" } })).status, 401);
    const r = await api.call("POST", "/api/reports", { token: citizen.token, body: { kind: "request", subject: "Need a collector", message: "No collector in my area yet." } });
    assert.equal(r.status, 201, r.raw);
    const inbox = await api.call("GET", "/api/admin/reports?status=open", { token: admin.token });
    assert.equal(inbox.json.total, 1);
    assert.equal(inbox.json.items[0].reporter.email, citizen.email);
    assert.equal((await api.call("GET", "/api/admin/reports", { token: citizen.token })).status, 403);
  });

  it("a report about a pickup is checked against who is involved", async () => {
    const item = (await newItem(api, citizen.token)).json.item;
    const p = (await api.call("POST", "/api/pickups", { token: citizen.token, body: { items: [item._id], address: { line1: "1 Road", city: "Pune", pincode: "411001" }, preferredDate: new Date(Date.now() + 86400000).toISOString() } })).json.pickup;
    await api.call("POST", `/api/pickups/${p._id}/accept`, { token: collector.token });
    const ok = await api.call("POST", "/api/reports", { token: citizen.token, body: { kind: "complaint", subject: "Collector didn't come", message: "Waited all morning.", target: { kind: "pickup", id: p._id } } });
    assert.equal(ok.status, 201);
    assert.match(ok.json.report.target.label, /Pickup on/);
    assert.equal((await api.call("POST", "/api/reports", { token: collector.token, body: { subject: "Customer unreachable", message: "Phone is off.", target: { kind: "pickup", id: p._id } } })).status, 201);
    const bad = await api.call("POST", "/api/reports", { token: stranger.token, body: { subject: "Not mine", message: "Trying anyway", target: { kind: "pickup", id: p._id } } });
    assert.equal(bad.status, 404);
  });

  it("admin responds and the reporter sees the answer", async () => {
    const mine = await api.call("GET", "/api/reports/mine", { token: citizen.token });
    const id = mine.json.items[0]._id;
    const u = await api.call("PATCH", `/api/admin/reports/${id}`, { token: admin.token, body: { status: "resolved", adminNote: "We verified a collector in Pune." } });
    assert.equal(u.json.report.status, "resolved");
    const again = await api.call("GET", "/api/reports/mine", { token: citizen.token });
    assert.ok(again.json.items.some((r) => r.adminNote === "We verified a collector in Pune."));
    assert.equal((await api.call("GET", "/api/reports/mine", { token: stranger.token })).json.total, 0);
    assert.equal(errCode(await api.call("PATCH", `/api/admin/reports/${id}`, { token: admin.token, body: { status: "nope" } })), "VALIDATION_ERROR");
    const log = await api.call("GET", "/api/admin/audit", { token: admin.token });
    assert.ok(log.json.items.some((l) => l.action === "report.resolved"));
  });

  it("validates the form and limits open reports", async () => {
    assert.equal((await api.call("POST", "/api/reports", { token: stranger.token, body: { subject: "x", message: "y" } })).status, 400);
    for (let i = 0; i < 10; i++) await api.call("POST", "/api/reports", { token: stranger.token, body: { subject: `Issue ${i}`, message: "Something is wrong here" } });
    assert.equal(errCode(await api.call("POST", "/api/reports", { token: stranger.token, body: { subject: "One more", message: "Something else wrong" } })), "RATE_LIMITED");
  });
});
