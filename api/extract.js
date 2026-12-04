import { route, actorOf, bodyOf } from '../lib/server/http.js';
import { extractInvoice } from '../lib/server/service.js';
import { REGION_CODES } from '../lib/regions.js';

const ALLOWED = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
// Vercel caps request bodies at 4.5 MB; base64 adds ~33%.
const MAX_BASE64 = 4_300_000;

export default route({
  POST: async (req) => {
    const { file, mimeType, fileName, fileHash, region } = bodyOf(req);
    const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
    if (!file || typeof file !== 'string') throw fail('No file received.');
    if (!ALLOWED.has(mimeType)) throw fail('Only PDF, JPG, PNG or WebP files can be read.', 415);
    if (file.length > MAX_BASE64) throw fail('File is too large. Keep it under about 3 MB (compress the scan or split the PDF).', 413);
    if (!REGION_CODES.includes(region)) throw fail('Choose a region (US, UK or India).');
    if (fileHash && !/^[a-f0-9]{64}$/.test(fileHash)) throw fail('Bad file fingerprint.');
    return extractInvoice({ base64: file, mimeType, fileName: String(fileName || 'invoice').slice(0, 200), fileHash, region, actor: actorOf(req) });
  },
});
