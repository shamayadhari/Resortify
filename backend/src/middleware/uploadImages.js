import fs from "node:fs/promises";
import path from "node:path";

import multer from "multer";
import sharp from "sharp";

import { ITEM_DIR } from "../config/paths.js";
import { HttpError } from "./errors.js";

export const ITEM_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Up to 4 photos in the `images` field. Text fields are allowed because the form is multipart. */
export const itemImagesUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: ITEM_IMAGE_MAX_BYTES, files: 4, fields: 20, fieldSize: 4000 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.includes(file.mimetype)) return cb(new HttpError(400, "INVALID_FILE", "Use JPG, PNG or WebP photos."));
    cb(null, true);
  },
}).array("images", 4);

/** Re-encode every photo (drops metadata, proves it is an image) and return their /uploads URLs. */
export async function saveItemImages(files = [], prefix = "item") {
  if (!files.length) return [];
  await fs.mkdir(ITEM_DIR, { recursive: true });
  const urls = [];
  for (const [i, f] of files.entries()) {
    let webp;
    try {
      webp = await sharp(f.buffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
    } catch {
      throw new HttpError(400, "INVALID_FILE", "One of the files isn't a readable image.");
    }
    const name = `${prefix}-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}.webp`;
    await fs.writeFile(path.join(ITEM_DIR, name), webp);
    urls.push(`/uploads/items/${name}`);
  }
  return urls;
}

export async function removeItemImages(urls = []) {
  await Promise.all(
    urls.filter((u) => u?.startsWith("/uploads/items/")).map((u) => fs.rm(path.join(ITEM_DIR, path.basename(u)), { force: true }).catch(() => {})),
  );
}
