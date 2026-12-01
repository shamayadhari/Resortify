import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api } from "./api";
import { analyticsApi, itemsApi, pickupsApi, rewardsApi } from "./domain.service";

describe("domain.service 404 fallback for Phase 1 backend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns zeroed summary using /auth/me when /dashboard/summary is 404", async () => {
    vi.spyOn(api, "get").mockImplementation(async (url) => {
      if (url === "/dashboard/summary") {
        throw new ApiError("That endpoint doesn't exist.", 404, "NOT_FOUND");
      }
      if (url === "/auth/me") {
        return { data: { user: { role: "citizen", partnerVerified: false } } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    const summary = await analyticsApi.summary();
    expect(summary.role).toBe("citizen");
    expect(summary.points).toBe(0);
    expect(summary.items).toEqual({});
    expect(summary.pickups).toEqual({});
  });

  it("returns empty paged lists and zero stats when items, pickups, rewards, and analytics return 404", async () => {
    vi.spyOn(api, "get").mockRejectedValue(
      new ApiError("That endpoint doesn't exist.", 404, "NOT_FOUND"),
    );

    const [items, pickups, catalog, rewardsMe, rewardsCatalog, leaders, impact] =
      await Promise.all([
        itemsApi.list({ limit: 4 }),
        pickupsApi.list({ page: 2, limit: 4 }),
        itemsApi.catalog(),
        rewardsApi.me(1),
        rewardsApi.catalog(),
        rewardsApi.leaders(),
        analyticsApi.me(),
      ]);

    expect(items).toEqual({ items: [], page: 1, limit: 4, total: 0, pages: 0 });
    expect(pickups).toEqual({ items: [], page: 2, limit: 4, total: 0, pages: 0 });
    expect(catalog.categories).toEqual([]);
    expect(catalog.conditions.length).toBe(3);
    expect(rewardsMe.points).toBe(0);
    expect(rewardsMe.ledger.items).toEqual([]);
    expect(rewardsCatalog).toEqual([]);
    expect(leaders).toEqual([]);
    expect(impact.totals.items).toBe(0);
  });

  it("propagates non-404 errors like 500 or 401", async () => {
    vi.spyOn(api, "get").mockRejectedValue(
      new ApiError("Something went wrong", 500, "INTERNAL_ERROR"),
    );

    await expect(itemsApi.list()).rejects.toMatchObject({ status: 500, code: "INTERNAL_ERROR" });
    await expect(analyticsApi.summary()).rejects.toMatchObject({
      status: 500,
      code: "INTERNAL_ERROR",
    });
  });
});
