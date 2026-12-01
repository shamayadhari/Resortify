import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { errCode, makeAdmin, makeUser, newItem, startApi } from "./util.mjs";

describe("Phase 6: rewards, community, assistant, analytics, admin", () => {
  let api, citizen, other, admin;
  before(async () => {
    api = await startApi();
    citizen = await makeUser(api, { name: "Asha Verma" });
    other = await makeUser(api);
    admin = await makeAdmin(api);
  });
  after(() => api.stop());

  it("redeems rewards safely: enough points, stock, and no double spend", async () => {
    await newItem(api, citizen.token); // 5 + 25 first-item bonus = 30
    const r = await api.call("POST", "/api/rewards", { token: admin.token, body: { title: "Tree sapling", cost: 20, stock: 1 } });
    assert.equal(r.status, 201);
    const costly = (await api.call("POST", "/api/rewards", { token: admin.token, body: { title: "Cinema voucher", cost: 500 } })).json.reward;
    assert.equal((await api.call("POST", "/api/rewards", { token: citizen.token, body: { title: "Free stuff", cost: 1 } })).status, 403);

    assert.equal(errCode(await api.call("POST", "/api/rewards/redeem", { token: citizen.token, body: { rewardId: costly._id } })), "NOT_ENOUGH_POINTS");
    const ok = await api.call("POST", "/api/rewards/redeem", { token: citizen.token, body: { rewardId: r.json.reward._id } });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.points, 10);
    assert.match(ok.json.redemption.code, /^RWD-/);
    // out of stock now
    assert.equal(errCode(await api.call("POST", "/api/rewards/redeem", { token: other.token, body: { rewardId: r.json.reward._id } })), "OUT_OF_STOCK");

    const me = await api.call("GET", "/api/rewards/me", { token: citizen.token });
    assert.equal(me.json.points, 10);
    assert.equal(me.json.level.name, "Seedling");
    assert.ok(me.json.ledger.items.some((l) => l.points === -20));
  });

  it("concurrent redemptions can't overspend", async () => {
    const u = await makeUser(api);
    await newItem(api, u.token); // 30 points
    const rw = (await api.call("POST", "/api/rewards", { token: admin.token, body: { title: "Notebook", cost: 25 } })).json.reward;
    const results = await Promise.all([1, 2, 3, 4].map(() => api.call("POST", "/api/rewards/redeem", { token: u.token, body: { rewardId: rw._id } })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal((await api.call("GET", "/api/rewards/me", { token: u.token })).json.points, 5);
  });

  it("leaderboard shows first name and initial only", async () => {
    const r = await api.call("GET", "/api/rewards/leaderboard", { token: other.token });
    assert.ok(r.json.leaders.length >= 1);
    assert.ok(r.json.leaders.every((l) => !l.name.includes("@") && l.name.length < 30));
    assert.ok(r.json.leaders.some((l) => l.name === "Asha V."));
  });

  it("community: posts, likes toggle, comments, reports and moderation", async () => {
    const p = await api.call("POST", "/api/community/posts", { token: citizen.token, body: { kind: "tip", title: "Wipe your phone first", body: "Always factory reset before recycling." } });
    assert.equal(p.status, 201);
    const id = p.json.post._id;
    assert.equal((await api.call("POST", `/api/community/posts/${id}/like`, { token: other.token })).json.liked, true);
    const un = await api.call("POST", `/api/community/posts/${id}/like`, { token: other.token });
    assert.equal(un.json.liked, false);
    assert.equal(un.json.likeCount, 0);
    await api.call("POST", `/api/community/posts/${id}/comments`, { token: other.token, body: { body: "Great tip!" } });
    const list = await api.call("GET", "/api/community/posts", { token: other.token });
    assert.equal(list.json.items[0].commentCount, 1);
    assert.equal(list.json.items[0].author.email, undefined);
    assert.equal((await api.call("GET", `/api/community/posts/${id}/comments`, { token: other.token })).json.comments.length, 1);

    assert.equal((await api.call("DELETE", `/api/community/posts/${id}`, { token: other.token })).status, 404);
    await api.call("POST", `/api/community/posts/${id}/report`, { token: other.token });
    assert.equal((await api.call("GET", "/api/admin/posts/reported", { token: admin.token })).json.posts.length, 1);
    await api.call("POST", `/api/admin/posts/${id}/status`, { token: admin.token, body: { status: "hidden" } });
    assert.equal((await api.call("GET", "/api/community/posts", { token: other.token })).json.total, 0);
  });

  it("only the first three posts of a day earn points", async () => {
    const u = await makeUser(api);
    for (let i = 0; i < 5; i++) await api.call("POST", "/api/community/posts", { token: u.token, body: { title: `Post number ${i}`, body: "Some useful text" } });
    assert.equal((await api.call("GET", "/api/rewards/me", { token: u.token })).json.points, 6);
  });

  it("assistant answers from the built-in guide and admits when it doesn't know", async () => {
    const a = await api.call("POST", "/api/assistant/ask", { token: citizen.token, body: { message: "My power bank is swollen, what do I do?" } });
    assert.equal(a.json.found, true);
    assert.equal(a.json.sources[0].id, "batteries");
    assert.match(a.json.answer, /certified recycler/);
    const none = await api.call("POST", "/api/assistant/ask", { token: citizen.token, body: { message: "Who won the cricket match yesterday?" } });
    assert.equal(none.json.found, false);
    assert.equal((await api.call("POST", "/api/assistant/ask", { token: citizen.token, body: { message: "" } })).status, 400);
  });

  it("impact analytics for a person, platform analytics for admins only", async () => {
    const me = await api.call("GET", "/api/analytics/me", { token: citizen.token });
    assert.equal(me.json.totals.items, 1);
    assert.equal(me.json.monthly.length, 6);
    assert.ok(me.json.note);
    assert.equal((await api.call("GET", "/api/analytics/platform", { token: citizen.token })).status, 403);
    const pl = await api.call("GET", "/api/analytics/platform", { token: admin.token });
    assert.equal(pl.status, 200);
    assert.ok(pl.json.totals.users >= 3);
    assert.equal(pl.json.monthlyItems.length, 6);
  });

  it("admin verifies partners and suspends accounts; all of it is audited", async () => {
    const dealer = await makeUser(api, { role: "scrap_dealer", verified: false });
    const pending = await api.call("GET", "/api/admin/users?pending=true", { token: admin.token });
    assert.ok(pending.json.items.some((u) => u._id === dealer.user._id));
    assert.equal(pending.json.items[0].passwordHash, undefined);
    assert.equal((await api.call("GET", "/api/admin/users", { token: citizen.token })).status, 403);

    const v = await api.call("PATCH", `/api/admin/users/${dealer.user._id}`, { token: admin.token, body: { partnerVerified: true } });
    assert.equal(v.json.user.partnerVerified, true);
    await api.call("PATCH", `/api/admin/users/${other.user._id}`, { token: admin.token, body: { status: "suspended" } });
    assert.equal(errCode(await api.call("GET", "/api/auth/me", { token: other.token })), "ACCOUNT_SUSPENDED");
    assert.equal(errCode(await api.call("PATCH", `/api/admin/users/${admin.user._id}`, { token: admin.token, body: { status: "suspended" } })), "VALIDATION_ERROR");

    const log = await api.call("GET", "/api/admin/audit", { token: admin.token });
    assert.ok(log.json.items.some((l) => l.action === "user.update"));
  });
});
