import { CATEGORIES } from "../lib/catalog.js";
import { HttpError } from "../middleware/errors.js";
import { LifecycleEvent } from "../models/LifecycleEvent.js";
import { WasteItem } from "../models/WasteItem.js";

/**
 * Public lifecycle page behind a QR code. Only what a stranger holding the label needs:
 * no owner name, address, phone or email, and only the first photo.
 */
export async function publicTrack(req, res) {
  const code = String(req.params.code ?? "").toUpperCase();
  if (!/^RSF-[A-F0-9]{10}$/.test(code)) throw new HttpError(404, "NOT_FOUND", "We couldn't find an item with that code.");
  const item = await WasteItem.findOne({ trackingCode: code }).populate("facility", "name address.city").populate("certificate.recycler", "name").lean();
  if (!item) throw new HttpError(404, "NOT_FOUND", "We couldn't find an item with that code.");
  const events = await LifecycleEvent.find({ item: item._id }).sort({ at: 1 }).select("type label at actorRole -_id").lean();
  res.set("Cache-Control", "no-store");
  res.json({
    item: {
      trackingCode: item.trackingCode,
      title: item.title,
      category: item.category,
      categoryLabel: CATEGORIES[item.category]?.label,
      condition: item.condition,
      status: item.status,
      image: item.images?.[0]?.url ?? null,
      facility: item.facility ? { name: item.facility.name, city: item.facility.address?.city } : null,
      weights: { ownerKg: item.weightKg, collectedKg: item.collectedWeightKg ?? null, receivedKg: item.receivedWeightKg ?? null },
      certificate: item.certificate?.id
        ? { id: item.certificate.id, issuedAt: item.certificate.issuedAt, recycler: item.certificate.recycler?.name ?? null, recoveredMaterials: item.certificate.recoveredMaterials }
        : null,
      reportedAt: item.createdAt,
    },
    events,
  });
}
