import { AuditLog } from "../models/AuditLog.js";

export async function audit(req, action, target, meta) {
  try {
    await AuditLog.create({ actor: req.user?._id, action, target, meta, ip: req.ip });
  } catch (err) {
    console.error("[audit] failed:", err.message);
  }
}
