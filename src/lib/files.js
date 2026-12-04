// Prepare a file for upload: fingerprint the original, shrink large photos, base64-encode.

export const ACCEPT = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};
const MAX_UPLOAD_BYTES = 3_200_000; // keeps the request under Vercel's 4.5 MB body limit
const MAX_INPUT_BYTES = 25_000_000;

export async function sha256(blob) {
  const buf = await blob.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 2400;
  let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  let quality = 0.88;
  for (let i = 0; i < 5; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
    if (blob.size <= MAX_UPLOAD_BYTES) return blob;
    scale *= 0.8;
    quality = Math.max(0.7, quality - 0.05);
  }
  throw new Error('This image is too large even after compressing. Try a lower-resolution scan.');
}

/** Returns { base64, mimeType, fileHash, uploadBlob } or throws a clerk-readable Error. */
export async function prepareFile(file) {
  const type = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  if (!ACCEPT[type]) throw new Error('Vouch reads PDF, JPG, PNG and WebP files.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('That file is over 25 MB. Split it or scan at a lower resolution.');
  if (file.size === 0) throw new Error('That file is empty.');
  const fileHash = await sha256(file);

  let uploadBlob = file;
  let mimeType = type;
  if (type.startsWith('image/') && (file.size > MAX_UPLOAD_BYTES || type === 'image/webp')) {
    uploadBlob = await shrinkImage(file);
    mimeType = 'image/jpeg';
  }
  if (uploadBlob.size > MAX_UPLOAD_BYTES) {
    throw new Error(`This PDF is ${(file.size / 1e6).toFixed(1)} MB; the limit is 3 MB. Split it, or re-save it at a lower quality.`);
  }
  return { base64: await toBase64(uploadBlob), mimeType, fileHash, uploadBlob };
}
