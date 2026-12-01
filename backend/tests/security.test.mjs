import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeUser, newItem, startApi } from "./util.mjs";

describe("Phase 7: security hardening", () => {
  let api, user;
  before(async () => {
    api = await startApi();
    user = await makeUser(api);
  });
  after(() => api.stop());

  it("blocks MongoDB operator injection in body and query", async () => {
    const login = await api.call("POST", "/api/auth/login", { body: { email: { $gt: "" }, password: { $gt: "" } } });
    assert.equal(login.status, 400);
    assert.equal(errCode(login), "INVALID_INPUT");
    // Express 5 parses query strings flat, so bracket syntax can't build an operator object. It stays inert.
    const q = await api.call("GET", "/api/items?status[$ne]=x", { token: user.token });
    assert.equal(q.status, 200);
    assert.equal(q.json.total, 0);
    const nested = await api.call("POST", "/api/classify", { token: user.token, body: { title: { $where: "1" } } });
    assert.equal(errCode(nested), "INVALID_INPUT");
  });

  it("sends security headers and a request id, and hides the framework", async () => {
    const r = await api.call("GET", "/api/health/live");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.ok(r.headers.get("x-request-id"));
    assert.equal(r.headers.get("x-powered-by"), null);
    assert.match(r.headers.get("content-security-policy"), /default-src 'none'/);
  });

  it("liveness answers without the database; readiness reports it", async () => {
    assert.equal((await api.call("GET", "/api/health/live")).json.ok, true);
    assert.equal((await api.call("GET", "/api/health")).json.db, "connected");
  });

  it("only self-serve roles can register; admin never", async () => {
    for (const role of ["admin", "superuser"]) {
      const r = await api.call("POST", "/api/auth/register", { body: { name: "Mallory", email: `m-${role}@example.com`, password: "Passw0rd1", role } });
      assert.equal(errCode(r), "ROLE_NOT_ALLOWED");
    }
  });

  it("a partner can't self-verify by editing their profile", async () => {
    const dealer = await makeUser(api, { role: "scrap_dealer", verified: false });
    await api.call("PATCH", "/api/users/me", { token: dealer.token, body: { name: "Dealer", partnerVerified: true, role: "admin", points: 99999 } });
    const me = await api.call("GET", "/api/auth/me", { token: dealer.token });
    assert.equal(me.json.user.partnerVerified, false);
    assert.equal(me.json.user.role, "scrap_dealer");
    assert.equal(me.json.user.points, 0);
  });

  it("rejects malformed ids with 404, not a server error", async () => {
    for (const path of ["/api/items/123", "/api/pickups/abc", "/api/marketplace/zzz"]) {
      assert.equal((await api.call("GET", path, { token: user.token })).status, 404, path);
    }
  });

  it("caps page size", async () => {
    await newItem(api, user.token);
    const r = await api.call("GET", "/api/items?limit=100000", { token: user.token });
    assert.equal(r.json.limit, 50);
  });

  it("compresses large JSON responses", async () => {
    const res = await fetch(api.base + "/api/catalog", { headers: { "Accept-Encoding": "gzip" } });
    assert.equal(res.headers.get("content-encoding"), "gzip");
    assert.match(res.headers.get("cache-control"), /max-age=3600/);
  });
});
