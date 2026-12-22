"use client";

import {
  IMAGE_RATIO,
  IMAGE_SIZES,
  MENU_IMAGE_BUCKET,
  cropBox,
  imageFile,
  newImagePath,
} from "@/lib/menu/images";
import { createClient } from "@/lib/supabase/client";

/**
 * Makes the two sizes of a dish's picture in the browser and uploads them to
 * Storage with the manager's own session (FR-Q02). Returns the picture's path, which
 * the form saves with the dish.
 */

const QUALITY = 0.86;

async function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  const webp = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/webp", QUALITY),
  );
  // Older Safari makes a PNG when asked for WebP: JPEG is small and sharp enough.
  if (webp?.type === "image/webp") return webp;
  const jpeg = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", QUALITY),
  );
  if (!jpeg) throw new Error("Trình duyệt không xử lý được ảnh này.");
  return jpeg;
}

export async function uploadMenuImage(
  file: File,
  itemId: string,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Chọn một tệp ảnh (JPG, PNG, WebP, HEIC).");
  }
  // Turns the photo upright as the camera held it.
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw new Error(
      "Không mở được ảnh này. Thử chụp lại hoặc chọn ảnh JPG, PNG.",
    );
  });
  const box = cropBox(bitmap.width, bitmap.height);
  if (box.w < 600) {
    bitmap.close();
    throw new Error(
      "Ảnh quá nhỏ để rõ nét. Chọn ảnh rộng ít nhất 600 điểm ảnh.",
    );
  }

  const path = newImagePath(itemId);
  const supabase = createClient();
  try {
    for (const size of IMAGE_SIZES) {
      // Never larger than the photo: a blown-up picture is blurred.
      const width = Math.min(size, box.w);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.round(width / IMAGE_RATIO);
      const context = canvas.getContext("2d")!;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        bitmap,
        box.x,
        box.y,
        box.w,
        box.h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const blob = await encode(canvas);
      const { error } = await supabase.storage
        .from(MENU_IMAGE_BUCKET)
        .upload(imageFile(path, size), blob, {
          contentType: blob.type,
          cacheControl: "31536000",
          upsert: true,
        });
      if (error) throw new Error(`Chưa tải ảnh lên được: ${error.message}`);
    }
  } finally {
    bitmap.close();
  }
  return path;
}

/** Removes an old picture after a new one is saved. A failure only leaves a file behind. */
export async function removeMenuImage(path: string) {
  await createClient()
    .storage.from(MENU_IMAGE_BUCKET)
    .remove(IMAGE_SIZES.map((size) => imageFile(path, size)))
    .catch(() => {});
}
