import { route } from '../lib/server/http.js';
import { geminiConfigured, modelName } from '../lib/server/gemini.js';
import { storageInfo, db } from '../lib/server/db.js';

export default route({
  GET: async () => {
    let dbOk = true;
    let dbError;
    try { await (await db()).execute('SELECT 1'); } catch (e) { dbOk = false; dbError = String(e.message).slice(0, 160); }
    return { ok: true, gemini: geminiConfigured(), model: modelName(), storage: { ...storageInfo(), ok: dbOk, error: dbError } };
  },
});
