import type { Role } from "@/lib/roles";

import { ApiError, api } from "./api";
import type {
  AssistantAnswer,
  Catalog,
  Classification,
  Comment,
  Donation,
  Drive,
  DriveReport,
  Facility,
  Id,
  Impact,
  LifecycleEvent,
  Listing,
  MarketRate,
  MyRate,
  Need,
  Offer,
  Paged,
  PickupStatus,
  Pickup,
  PlatformAnalytics,
  Post,
  PriceEstimate,
  PublicTrack,
  Reward,
  RewardsMe,
  Summary,
  WasteItem,
} from "./models";
import type { User } from "./types";

type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p?: Params) =>
  Object.fromEntries(
    Object.entries(p ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
const get = async <T>(url: string, params?: Params) =>
  (await api.get<T>(url, { params: clean(params) })).data;
const post = async <T>(url: string, body?: unknown) => (await api.post<T>(url, body ?? {})).data;
const put = async <T>(url: string, body?: unknown) => (await api.put<T>(url, body ?? {})).data;
const patch = async <T>(url: string, body?: unknown) => (await api.patch<T>(url, body ?? {})).data;
const del = async <T>(url: string) => (await api.delete<T>(url)).data;

const emptyPaged = <T>(p?: Params): Paged<T> => ({
  items: [],
  page: Number(p?.["page"]) || 1,
  limit: Number(p?.["limit"]) || 20,
  total: 0,
  pages: 0,
});

/**
 * Phase 1 backend currently mounts /health, /auth/*, /users/me*, and /contact.
 * When a read-only Phase 2-7 endpoint returns 404 NOT_FOUND, resolve cleanly to
 * zero/empty initial state so newly registered users don't see an error banner.
 */
async function getOrEmpty<T>(
  url: string,
  fallback: (params?: Params) => T | Promise<T>,
  params?: Params,
): Promise<T> {
  try {
    return await get<T>(url, params);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fallback(params);
    }
    throw err;
  }
}

// ---- Phase 2 ----
export const itemsApi = {
  catalog: () =>
    getOrEmpty<Catalog>("/catalog", () => ({
      categories: [],
      conditions: [
        { key: "working", label: "Working" },
        { key: "repairable", label: "Needs repair" },
        { key: "not_working", label: "Not working" },
      ],
    })),
  classify: (title: string, description: string) =>
    post<{ classification: Classification }>("/classify", { title, description }).then(
      (r) => r.classification,
    ),
  create: async (fields: Record<string, string | number | undefined>, files: File[]) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields))
      if (v !== undefined && v !== "") form.append(k, String(v));
    files.forEach((f) => form.append("images", f));
    return (await api.post<{ item: WasteItem }>("/items", form)).data.item;
  },
  list: (p?: Params) => getOrEmpty<Paged<WasteItem>>("/items", emptyPaged, p),
  get: (id: Id) => get<{ item: WasteItem; events: LifecycleEvent[] }>(`/items/${id}`),
  update: (
    id: Id,
    body: Partial<
      Pick<WasteItem, "title" | "description" | "category" | "condition" | "weightKg" | "ageYears">
    >,
  ) => patch<{ item: WasteItem }>(`/items/${id}`, body),
  remove: (id: Id) => del(`/items/${id}`),
};

// ---- Phase 3 ----
export interface FacilityInput {
  name: string;
  type: string;
  description?: string | undefined;
  lat: number;
  lng: number;
  phone?: string | undefined;
  hours?: string | undefined;
  address: { line1: string; city: string; state?: string | undefined; pincode: string };
  acceptedCategories: string[];
  certifications: string[];
}
export const facilitiesApi = {
  search: (p?: Params) =>
    getOrEmpty<{ items: Facility[] }>("/facilities", () => ({ items: [] }), p).then(
      (r) => r.items,
    ),
  mine: () =>
    getOrEmpty<{ items: Facility[] }>("/facilities/mine", () => ({ items: [] })).then(
      (r) => r.items,
    ),
  create: (b: FacilityInput) => post<{ facility: Facility }>("/facilities", b),
  update: (id: Id, b: FacilityInput) => put<{ facility: Facility }>(`/facilities/${id}`, b),
  remove: (id: Id) => del(`/facilities/${id}`),
  adminList: (p?: Params) => getOrEmpty<Paged<Facility>>("/admin/facilities", emptyPaged, p),
  verify: (id: Id, verified: boolean) =>
    post<{ facility: Facility }>(`/admin/facilities/${id}/verify`, { verified }),
};
export interface PickupInput {
  items: Id[];
  description?: string | undefined;
  address: { line1: string; city: string; state?: string | undefined; pincode: string };
  preferredDate: string;
  slot: string;
  frequency: string;
  estimatedWeightKg?: number | undefined;
  notes?: string | undefined;
}
export const pickupsApi = {
  list: (p?: Params) => getOrEmpty<Paged<Pickup>>("/pickups", emptyPaged, p),
  get: (id: Id) => get<{ pickup: Pickup }>(`/pickups/${id}`).then((r) => r.pickup),
  create: (b: PickupInput) => post<{ pickup: Pickup }>("/pickups", b).then((r) => r.pickup),
  accept: (id: Id) => post<{ pickup: Pickup }>(`/pickups/${id}/accept`).then((r) => r.pickup),
  setStatus: (
    id: Id,
    b: {
      status: PickupStatus;
      note?: string | undefined;
      verifiedWeightKg?: number | undefined;
      payoutInr?: number | undefined;
      facilityId?: Id | undefined;
    },
  ) => post<{ pickup: Pickup }>(`/pickups/${id}/status`, b).then((r) => r.pickup),
  cancel: (id: Id) => post<{ pickup: Pickup }>(`/pickups/${id}/cancel`).then((r) => r.pickup),
};

// ---- Phase 4 ----
export const marketApi = {
  list: (p?: Params) => getOrEmpty<Paged<Listing>>("/marketplace", emptyPaged, p),
  get: (id: Id) => get<{ listing: Listing; myOffer: Offer | null }>(`/marketplace/${id}`),
  create: (b: {
    itemId?: Id | undefined;
    title: string;
    description?: string | undefined;
    category: string;
    condition: string;
    weightKg: number;
    price: number;
  }) => post<{ listing: Listing }>("/marketplace", b),
  withdraw: (id: Id) => del(`/marketplace/${id}`),
  complete: (id: Id) => post<{ listing: Listing }>(`/marketplace/${id}/complete`),
  offer: (id: Id, b: { price: number; message?: string | undefined }) =>
    post<{ offer: Offer }>(`/marketplace/${id}/offers`, b),
  offers: (id: Id) => get<{ offers: Offer[] }>(`/marketplace/${id}/offers`).then((r) => r.offers),
  myOffers: () =>
    getOrEmpty<{ offers: Offer[] }>("/marketplace/offers/mine", () => ({ offers: [] })).then(
      (r) => r.offers,
    ),
  respond: (offerId: Id, accept: boolean) => post(`/offers/${offerId}/respond`, { accept }),
  withdrawOffer: (offerId: Id) => post(`/offers/${offerId}/withdraw`),
};
export const pricesApi = {
  estimate: (p: Params) => get<PriceEstimate>("/prices/estimate", p),
  market: (city?: string) =>
    getOrEmpty<{ city: string; rates: MarketRate[] }>(
      "/prices/market",
      () => ({ city: city ?? "", rates: [] }),
      { city },
    ),
  mine: () =>
    getOrEmpty<{ rates: MyRate[] }>("/prices/rates/mine", () => ({ rates: [] })).then(
      (r) => r.rates,
    ),
  save: (rates: MyRate[]) => put<{ rates: MyRate[] }>("/prices/rates", { rates }),
};
export const recyclerApi = {
  items: (stage: "incoming" | "received" | "processed", p?: Params) =>
    getOrEmpty<Paged<WasteItem & { facility?: { name: string } }>>(
      "/recycler/items",
      emptyPaged,
      { stage, ...p },
    ),
  receive: (id: Id, receivedWeightKg: number) =>
    post<{ item: WasteItem; weightMismatch: boolean }>(`/recycler/items/${id}/receive`, {
      receivedWeightKg,
    }),
  process: (id: Id, recoveredMaterials: { material: string; kg: number }[], note?: string) =>
    post<{ item: WasteItem }>(`/recycler/items/${id}/process`, { recoveredMaterials, note }),
};

// ---- Phase 5 ----
export const trackApi = {
  get: (code: string) => get<PublicTrack>(`/track/${encodeURIComponent(code)}`),
};
export const ngoApi = {
  ngos: (city?: string) =>
    getOrEmpty<{ ngos: Pick<User, "_id" | "name" | "address" | "avatarUrl">[] }>(
      "/ngos",
      () => ({ ngos: [] }),
      { city },
    ).then((r) => r.ngos),
  needs: (p?: Params) => getOrEmpty<Paged<Need>>("/needs", emptyPaged, p),
  createNeed: (b: {
    title: string;
    description?: string | undefined;
    categories: string[];
    quantity: number;
  }) => post<{ need: Need }>("/needs", b),
  closeNeed: (id: Id) => post(`/needs/${id}/close`),
  donations: (p?: Params) => getOrEmpty<Paged<Donation>>("/donations", emptyPaged, p),
  donate: (b: { itemId: Id; ngoId: Id; needId?: Id | undefined; message?: string | undefined }) =>
    post<{ donation: Donation }>("/donations", b),
  respond: (id: Id, accept: boolean) => post(`/donations/${id}/respond`, { accept }),
  receive: (id: Id) => post(`/donations/${id}/receive`),
  cancel: (id: Id) => post(`/donations/${id}/cancel`),
};
export const drivesApi = {
  list: (p?: Params) => getOrEmpty<Paged<Drive>>("/drives", emptyPaged, p),
  create: (b: {
    title: string;
    description?: string | undefined;
    date: string;
    address: { line1: string; city: string; state?: string | undefined; pincode: string };
    expectedWeightKg?: number | undefined;
    categories: string[];
  }) => post<{ drive: Drive }>("/drives", b),
  claim: (id: Id) => post(`/drives/${id}/claim`),
  complete: (id: Id, b: { actualWeightKg: number; itemCount?: number | undefined }) =>
    post(`/drives/${id}/complete`, b),
  cancel: (id: Id) => post(`/drives/${id}/cancel`),
  report: (id: Id) => get<{ report: DriveReport }>(`/drives/${id}/report`).then((r) => r.report),
};

// ---- Phase 6 ----
export const rewardsApi = {
  me: (page = 1) =>
    getOrEmpty<RewardsMe>(
      "/rewards/me",
      (p) => ({
        points: 0,
        level: { name: "Seedling", next: { name: "Sprout", at: 100 } },
        badges: [],
        rules: {
          item_reported: 5,
          first_item_bonus: 25,
          pickup_completed: 20,
          per_kg_recycled: 4,
          item_donated: 30,
          item_sold: 15,
          post_created: 2,
        },
        ledger: emptyPaged(p),
        redemptions: [],
      }),
      { page },
    ),
  catalog: (all?: boolean) =>
    getOrEmpty<{ rewards: Reward[] }>("/rewards/catalog", () => ({ rewards: [] }), { all }).then(
      (r) => r.rewards,
    ),
  redeem: (rewardId: Id) =>
    post<{ redemption: { code: string; title: string }; points: number }>("/rewards/redeem", {
      rewardId,
    }),
  leaders: () =>
    getOrEmpty<{ leaders: { name: string; points: number }[] }>(
      "/rewards/leaderboard",
      () => ({ leaders: [] }),
    ).then((r) => r.leaders),
  create: (b: {
    title: string;
    description?: string | undefined;
    cost: number;
    stock?: number | undefined;
    active?: boolean | undefined;
  }) => post("/rewards", b),
  update: (
    id: Id,
    b: {
      title: string;
      description?: string | undefined;
      cost: number;
      stock?: number | undefined;
      active?: boolean | undefined;
    },
  ) => put(`/rewards/${id}`, b),
};
export const communityApi = {
  posts: (p?: Params) => getOrEmpty<Paged<Post>>("/community/posts", emptyPaged, p),
  create: (b: { kind: string; title: string; body: string }) =>
    post<{ post: Post }>("/community/posts", b),
  like: (id: Id) => post<{ liked: boolean; likeCount: number }>(`/community/posts/${id}/like`),
  remove: (id: Id) => del(`/community/posts/${id}`),
  report: (id: Id) => post(`/community/posts/${id}/report`),
  comments: (id: Id) =>
    get<{ comments: Comment[] }>(`/community/posts/${id}/comments`).then((r) => r.comments),
  comment: (id: Id, body: string) => post(`/community/posts/${id}/comments`, { body }),
  removeComment: (id: Id) => del(`/community/comments/${id}`),
};
export const assistantApi = {
  ask: (message: string) => post<AssistantAnswer>("/assistant/ask", { message }),
  topics: () =>
    getOrEmpty<{ topics: { id: string; title: string }[] }>(
      "/assistant/topics",
      () => ({ topics: [] }),
    ).then((r) => (Array.isArray(r?.topics) ? r.topics : [])),
};
export const analyticsApi = {
  me: () =>
    getOrEmpty<Impact>("/analytics/me", () => ({
      totals: {
        items: 0,
        weightKg: 0,
        recoveredItems: 0,
        recoveredKg: 0,
        co2KgAvoidedEstimate: 0,
      },
      byStatus: [],
      byCategory: [],
      monthly: [],
      note: "CO2 figures are estimates based on recovered weight.",
    })),
  platform: () =>
    getOrEmpty<PlatformAnalytics>("/analytics/platform", () => ({
      users: [],
      totals: {
        users: 0,
        items: 0,
        weightKg: 0,
        recoveredKg: 0,
        co2KgAvoidedEstimate: 0,
        verifiedFacilities: 0,
        unverifiedFacilities: 0,
        activeListings: 0,
        donationsReceived: 0,
        drivesCompleted: 0,
      },
      itemsByStatus: [],
      byCategory: [],
      monthlyItems: [],
      monthlyPickups: [],
      pickupFunnel: [],
      topRecyclers: [],
      note: "CO2 figures are estimates based on recovered weight.",
    })),
  summary: () =>
    getOrEmpty<Summary>("/dashboard/summary", async () => {
      const { data } = await api.get<{ user: User }>("/auth/me");
      return {
        role: data.user.role,
        partnerVerified: data.user.partnerVerified,
        points: 0,
        items: {},
        pickups: {},
        donations: {},
        drives: {},
        offers: {},
        activeListings: 0,
        openPickups: 0,
        facilities: 0,
        incoming: 0,
        received: 0,
        processed: 0,
        processedKg: 0,
        rates: 0,
        listingsInCity: 0,
        openNeeds: 0,
        pendingPartners: 0,
        unverifiedFacilities: 0,
        reportedPosts: 0,
        users: 0,
      };
    }),
};
export const adminApi = {
  users: (p?: Params) => get<Paged<User>>("/admin/users", p),
  updateUser: (
    id: Id,
    b: { status?: "active" | "suspended"; partnerVerified?: boolean | undefined },
  ) => patch<{ user: User }>(`/admin/users/${id}`, b),
  contact: (p?: Params) =>
    get<
      Paged<{
        _id: Id;
        name: string;
        email: string;
        message: string;
        handled: boolean;
        createdAt: string;
      }>
    >("/admin/contact", p),
  handleContact: (id: Id, handled: boolean) => post(`/admin/contact/${id}/handled`, { handled }),
  reportedPosts: () =>
    get<{ posts: (Post & { reportCount: number })[] }>("/admin/posts/reported").then(
      (r) => r.posts,
    ),
  setPostStatus: (id: Id, status: "hidden" | "visible") =>
    post(`/admin/posts/${id}/status`, { status }),
  audit: (p?: Params) =>
    get<
      Paged<{
        _id: Id;
        action: string;
        at: string;
        actor?: { name: string };
        target?: { kind: string; id: string };
      }>
    >("/admin/audit", p),
};
export type { Role };
