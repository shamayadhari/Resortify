import { LifecycleEvent } from "../models/LifecycleEvent.js";
import { WasteItem } from "../models/WasteItem.js";

/** Append one entry to an item's public lifecycle. Optionally move the item to a new status in the same step. */
export async function addEvent(itemId, { type, label, note = "", actor, status }) {
  await LifecycleEvent.create({ item: itemId, type, label, note, actor: actor?._id, actorRole: actor?.role });
  if (status) await WasteItem.updateOne({ _id: itemId }, { $set: { status } });
}
