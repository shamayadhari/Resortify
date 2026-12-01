// Small helpers shared by the phase tests.
import { startApi } from "./helpers.mjs";

export { startApi };
export const errCode = (r) => r.json?.error?.code;

let n = 0;
/** Create a user directly and return { token, user }. Partner roles are verified unless `verified: false`. */
export async function makeUser(api, { role = "citizen", verified = true, city = "Pune", pincode = "411001", name } = {}) {
  n += 1;
  const email = `${role}${n}@example.com`;
  const password = "Passw0rd1";
  const reg = await api.call("POST", "/api/auth/register", { body: { name: name ?? `${role} User ${n}`, email, password, role } });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.raw}`);
  const login = await api.call("POST", "/api/auth/login", { body: { email, password } });
  await api.models.User.updateOne({ email }, { partnerVerified: verified, "address.city": city, "address.pincode": pincode, "address.line1": "1 Test Road" });
  return { token: login.json.token, user: login.json.user, email };
}

export async function makeAdmin(api) {
  n += 1;
  const email = `admin${n}@example.com`;
  const bcrypt = (await import("bcryptjs")).default;
  await api.models.User.create({ name: "Admin", email, role: "admin", passwordHash: await bcrypt.hash("Passw0rd1", 10) });
  const login = await api.call("POST", "/api/auth/login", { body: { email, password: "Passw0rd1" } });
  return { token: login.json.token, user: login.json.user };
}

/** Multipart form for an item, optionally with a tiny real PNG photo. */
export async function itemForm(fields, withPhoto = false) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  if (withPhoto) {
    const sharp = (await import("sharp")).default;
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#2a7" } }).png().toBuffer();
    form.append("images", new Blob([png], { type: "image/png" }), "old-laptop.png");
  }
  return form;
}

export const newItem = (api, token, over = {}) =>
  itemForm({ title: "Old Dell laptop", condition: "not_working", weightKg: 2.1, ageYears: 6, ...over }).then((form) =>
    api.call("POST", "/api/items", { token, form }),
  );
