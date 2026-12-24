import "server-only";
import sharp from "sharp";
import { ApiError } from "./http";

const FORMATS = new Set(["jpeg", "png", "webp"]);

/**
 * Vérifie le type RÉEL de l'image puis la ré-encode : les métadonnées (GPS, appareil) et tout contenu
 * caché dans le fichier d'origine disparaissent.
 */
export async function reencodeImage(input: Buffer): Promise<Buffer> {
  try {
    const image = sharp(input, { limitInputPixels: 30_000_000, failOn: "warning" });
    const { format } = await image.metadata();
    if (!format || !FORMATS.has(format)) throw new ApiError(415, "unsupported_image");
    return await image
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(415, "unsupported_image");
  }
}
