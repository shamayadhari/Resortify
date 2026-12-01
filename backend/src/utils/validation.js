import { z } from "zod";

// These mirror src/lib/validation.ts in the interface.
export const passwordSchema = z
  .string({ required_error: "Enter a password" })
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const emailSchema = z
  .string({ required_error: "Enter your email address" })
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

export const nameSchema = z
  .string({ required_error: "Enter your full name" })
  .trim()
  .min(2, "Enter your full name")
  .max(80, "Name must be 80 characters or fewer");

const phoneRaw = z
  .string()
  .trim()
  .regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, "Enter a valid 10-digit mobile number");

/** Optional Indian mobile. Stored as 10 digits, empty string clears it. */
export const phoneSchema = z.union([z.literal(""), phoneRaw]).transform((v) => (v ? v.replace(/^\+91[\s-]?/, "") : ""));

export const pincodeSchema = z.union([
  z.literal(""),
  z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code"),
]);

export const addressSchema = z
  .object({
    line1: z.string().trim().max(160).optional().default(""),
    city: z.string().trim().max(80).optional().default(""),
    state: z.string().trim().max(80).optional().default(""),
    pincode: pincodeSchema.optional().default(""),
  })
  .default({});

export const schemas = {
  register: z.object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    role: z.string().optional(),
  }),
  login: z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") }),
  profile: z.object({ name: nameSchema, phone: phoneSchema.optional().default(""), address: addressSchema }),
  changePassword: z.object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
  }),
  contact: z.object({
    name: z.string().trim().min(2, "Enter your name").max(80),
    email: emailSchema,
    message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(2000),
  }),
};

// ---------- Phases 2-6 ----------
import { CATEGORY_KEYS, CONDITIONS } from "../lib/catalog.js";

const num = (min, max, msg) => z.coerce.number({ invalid_type_error: msg }).min(min, msg).max(max, msg);
const text = (min, max, label) =>
  z.string({ required_error: `Enter ${label}` }).trim().min(min, `Enter ${label}`).max(max, `${label} must be ${max} characters or fewer`);
const optText = (max) => z.string().trim().max(max).optional().default("");
const category = z.enum(CATEGORY_KEYS, { errorMap: () => ({ message: "Choose a category" }) });
const condition = z.enum(CONDITIONS, { errorMap: () => ({ message: "Choose a condition" }) });
const pin = z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code");
const placeAddress = z.object({
  line1: text(3, 160, "an address"),
  city: text(2, 80, "a city"),
  state: optText(80),
  pincode: pin,
});

Object.assign(schemas, {
  classify: z.object({ title: optText(100), description: optText(1000) }),
  item: z.object({
    title: text(2, 100, "a title"),
    description: optText(1000),
    category: category.optional(),
    condition,
    weightKg: num(0.01, 500, "Weight must be between 0.01 and 500 kg"),
    ageYears: num(0, 40, "Age must be between 0 and 40 years").optional().default(0),
  }),
  itemUpdate: z.object({
    title: text(2, 100, "a title").optional(),
    description: z.string().trim().max(1000).optional(),
    category: category.optional(),
    condition: condition.optional(),
    weightKg: num(0.01, 500, "Weight must be between 0.01 and 500 kg").optional(),
    ageYears: num(0, 40, "Age must be between 0 and 40 years").optional(),
  }),
  facility: z.object({
    name: text(2, 100, "a name"),
    type: z.enum(["recycler", "scrap_dealer", "ngo", "collection_point"]),
    description: optText(500),
    address: placeAddress,
    lat: num(-90, 90, "Latitude must be between -90 and 90"),
    lng: num(-180, 180, "Longitude must be between -180 and 180"),
    phone: phoneSchema.optional().default(""),
    hours: optText(120),
    acceptedCategories: z.array(category).max(20).optional().default([]),
    certifications: z.array(z.string().trim().min(1).max(80)).max(10).optional().default([]),
    active: z.boolean().optional().default(true),
  }),
  pickup: z.object({
    items: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(30).optional().default([]),
    description: optText(500),
    address: placeAddress,
    preferredDate: z.coerce.date({ invalid_type_error: "Choose a pickup date" }),
    slot: z.enum(["morning", "afternoon", "evening"]).optional().default("morning"),
    frequency: z.enum(["once", "daily", "weekly", "monthly"]).optional().default("once"),
    estimatedWeightKg: num(0, 5000, "Weight must be 0 or more").optional().default(0),
    notes: optText(500),
  }),
  pickupStatus: z.object({
    status: z.enum(["accepted", "on_the_way", "collected", "delivered", "cancelled"]),
    note: optText(300),
    verifiedWeightKg: num(0.01, 5000, "Weight must be more than 0").optional(),
    payoutInr: num(0, 10_000_000, "Payout must be 0 or more").optional(),
    facilityId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  }),
  listing: z.object({
    itemId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
    title: text(2, 100, "a title"),
    description: optText(1000),
    category,
    condition,
    weightKg: num(0.01, 5000, "Weight must be more than 0"),
    price: num(0, 10_000_000, "Price must be 0 or more"),
  }),
  offer: z.object({ price: num(0, 10_000_000, "Price must be 0 or more"), message: optText(300) }),
  rates: z.object({
    rates: z.array(z.object({ category, ratePerKg: num(0, 100000, "Rate must be 0 or more") })).min(1).max(30),
  }),
  recyclerReceive: z.object({ receivedWeightKg: num(0.01, 5000, "Weight must be more than 0"), facilityId: z.string().regex(/^[a-f0-9]{24}$/i).optional() }),
  recyclerProcess: z.object({
    recoveredMaterials: z.array(z.object({ material: text(2, 60, "a material"), kg: num(0, 5000, "Weight must be 0 or more") })).min(1, "Add at least one recovered material").max(15),
    note: optText(300),
  }),
  need: z.object({
    title: text(3, 100, "a title"),
    description: optText(600),
    categories: z.array(category).max(20).optional().default([]),
    quantity: num(1, 10000, "Quantity must be at least 1").optional().default(1),
  }),
  donation: z.object({ itemId: z.string().regex(/^[a-f0-9]{24}$/i), ngoId: z.string().regex(/^[a-f0-9]{24}$/i), needId: z.string().regex(/^[a-f0-9]{24}$/i).optional(), message: optText(300) }),
  respond: z.object({ accept: z.boolean() }),
  drive: z.object({
    title: text(3, 100, "a title"),
    description: optText(600),
    date: z.coerce.date({ invalid_type_error: "Choose a date" }),
    address: placeAddress,
    expectedWeightKg: num(0, 100000, "Weight must be 0 or more").optional().default(0),
    categories: z.array(category).max(20).optional().default([]),
    notes: optText(500),
  }),
  driveComplete: z.object({ actualWeightKg: num(0.01, 100000, "Weight must be more than 0"), itemCount: num(0, 100000, "Count must be 0 or more").optional().default(0), notes: optText(500) }),
  reward: z.object({ title: text(3, 80, "a title"), description: optText(300), cost: num(1, 1_000_000, "Cost must be at least 1"), stock: num(0, 1_000_000, "Stock must be 0 or more").optional(), active: z.boolean().optional().default(true) }),
  redeem: z.object({ rewardId: z.string().regex(/^[a-f0-9]{24}$/i) }),
  post: z.object({ kind: z.enum(["tip", "question", "event"]).optional().default("tip"), title: text(3, 120, "a title"), body: text(3, 2000, "some text") }),
  comment: z.object({ body: text(1, 800, "a comment") }),
  ask: z.object({ message: text(2, 400, "a question") }),
  adminUser: z.object({ status: z.enum(["active", "suspended"]).optional(), partnerVerified: z.boolean().optional() }),
});

Object.assign(schemas, {
  report: z.object({
    kind: z.enum(["problem", "complaint", "request", "other"]).optional().default("problem"),
    subject: text(3, 120, "a subject"),
    message: text(5, 2000, "a message"),
    target: z.object({ kind: z.enum(["pickup", "item", "listing", "donation", "user"]), id: z.string().regex(/^[a-f0-9]{24}$/i) }).optional(),
  }),
  reportUpdate: z.object({ status: z.enum(["open", "in_review", "resolved", "dismissed"]), adminNote: optText(1000) }),
});

Object.assign(schemas, {
  dropoff: z.object({ items: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1, "Choose at least one item").max(30) }),
});
