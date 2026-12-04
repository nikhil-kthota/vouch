// GET    /api/invoices                 list (filters: verdict, decision, q)
// GET    /api/invoices?id=…            one invoice with checks, audit trail and related invoices
// PATCH  /api/invoices?id=…            { fields } clerk edits → checks re-run
// POST   /api/invoices?id=…&action=decide  { decision, note }
// POST   /api/invoices?id=…&action=region  { region }
// DELETE /api/invoices?id=…  |  ?all=1
import { route, actorOf, bodyOf, notFound } from '../lib/server/http.js';
import { listInvoices, getInvoice, updateFields, decide, changeRegion, deleteInvoice, deleteAll } from '../lib/server/service.js';

export default route({
  GET: async (req) => {
    const { id, verdict, decision, q } = req.query || {};
    if (id) {
      const inv = await getInvoice(id);
      if (!inv) throw notFound();
      return inv;
    }
    return listInvoices({ verdict, decision, q });
  },
  PATCH: async (req) => {
    const inv = await updateFields(req.query.id, bodyOf(req).fields, actorOf(req));
    if (!inv) throw notFound();
    return inv;
  },
  POST: async (req) => {
    const { id, action } = req.query || {};
    const body = bodyOf(req);
    let inv;
    if (action === 'decide') inv = await decide(id, { decision: body.decision, note: body.note, actor: actorOf(req) });
    else if (action === 'region') inv = await changeRegion(id, body.region, actorOf(req));
    else throw Object.assign(new Error('Unknown action'), { status: 400 });
    if (!inv) throw notFound();
    return inv;
  },
  DELETE: async (req) => {
    if (req.query.all === '1') await deleteAll();
    else if (req.query.id) await deleteInvoice(req.query.id);
    return { ok: true };
  },
});
