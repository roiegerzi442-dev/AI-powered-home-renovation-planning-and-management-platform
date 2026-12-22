export const PLAN_TYPES = ["image/png", "image/jpeg", "application/pdf"];
export const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_PLAN_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

/** Client-side pre-validation (UX). The server/storage layer MUST re-validate MIME type (by content) and size. */
export function validateUpload(file: { name: string; type: string; size: number }, allowed: string[], maxBytes: number): { ok: true } | { ok: false; error: string } {
  if (!allowed.includes(file.type)) return { ok: false, error: "סוג הקובץ אינו נתמך" };
  if (file.size <= 0) return { ok: false, error: "הקובץ ריק" };
  if (file.size > maxBytes) return { ok: false, error: `הקובץ גדול מדי (מקסימום ${Math.round(maxBytes / 1048576)}MB)` };
  return { ok: true };
}

/** Reads an image and downsizes it so demo persistence (localStorage) stays small. */
export function imageToDataUrl(file: File, maxDim = 1200, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("לא ניתן לקרוא את התמונה")); };
    img.src = url;
  });
}

/** Downsizes an image to a JPEG Blob (for upload to Storage). Strips EXIF (incl. GPS) because the canvas re-encodes only pixels. */
export function compressImage(file: File, maxDim = 1600, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("לא ניתן לעבד את התמונה"))), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("לא ניתן לקרוא את התמונה")); };
    img.src = url;
  });
}
