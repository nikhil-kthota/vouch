import { dateTime } from '../../lib/format.js';
import { VERDICT } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const LABELS = {
  'vendor.name': 'Vendor name', 'vendor.taxId': 'Tax ID', 'vendor.address': 'Vendor address', 'vendor.email': 'Vendor email',
  invoiceNumber: 'Invoice number', poNumber: 'PO number', invoiceDate: 'Invoice date', dueDate: 'Due date', currency: 'Currency',
  subtotal: 'Subtotal', taxTotal: 'Tax total', total: 'Total', shipping: 'Shipping', discount: 'Discount', amountPaid: 'Amount paid',
  'bank.accountNumber': 'Account number', 'bank.routingCode': 'Routing code', 'bank.iban': 'IBAN', 'bank.accountName': 'Account name',
  documentType: 'Document type', taxLines: 'Tax lines', flags: 'Reader notes', 'billTo.name': 'Billed to', paymentTerms: 'Terms',
};
const label = (f) => (f.startsWith('lineItems.') ? `Line ${+f.split('.')[1] + 1}` : LABELS[f] || f);
const SENSITIVE = new Set(['bank.accountNumber', 'bank.iban']);
const mask = (v) => (v === null || v === undefined || v === '' ? v : '••••' + String(v).replace(/\s/g, '').slice(-4));
const short = (v) => (v === null || v === undefined || v === '' ? 'empty' : String(v).length > 40 ? String(v).slice(0, 40) + '…' : String(v));

function describe(e) {
  const d = e.detail || {};
  switch (e.action) {
    case 'extracted': return { title: `Read by ${d.model || 'the reader'} in ${((d.ms || 0) / 1000).toFixed(1)}s`, body: `First verdict: ${VERDICT[d.verdict]?.label || d.verdict} (${d.stops || 0} blocking, ${d.warns || 0} to review)` };
    case 'uploaded': return { title: 'Uploaded', body: d.fileName };
    case 'edited': return {
      title: `Edited ${d.changes?.length || 0} field${d.changes?.length === 1 ? '' : 's'}`,
      list: (d.changes || []).map((c) => (c.from !== null || c.to !== null) && !c.field.startsWith('lineItems') && c.field !== 'taxLines' ? `${label(c.field)}: ${short(SENSITIVE.has(c.field) ? mask(c.from) : c.from)} → ${short(SENSITIVE.has(c.field) ? mask(c.to) : c.to)}` : `${label(c.field)} changed`),
      body: d.verdictBefore !== d.verdictAfter ? `Verdict: ${VERDICT[d.verdictBefore]?.label} → ${VERDICT[d.verdictAfter]?.label}` : null,
    };
    case 'approved': return {
      title: d.verdict === 'blocked' ? 'Approved with override of “Do not pay”' : d.verdict === 'review' ? 'Approved after review' : 'Approved',
      body: d.note, tone: 'ok',
    };
    case 'rejected': return { title: 'Rejected', body: d.note, tone: 'stop' };
    case 'escalated': return { title: 'Escalated for review', body: d.note };
    case 'reopened': return { title: 'Reopened' };
    case 'region': return { title: `Region changed ${d.from} → ${d.to}`, body: 'All checks re-run with the new rules.' };
    default: return { title: e.action };
  }
}

export function AuditTrail({ events = [], region }) {
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const d = describe(e);
        return (
          <li key={i} className="relative pl-6 pb-5 last:pb-0">
            {i < events.length - 1 && <span className="absolute left-[4px] top-3 bottom-0 w-px bg-grape/20" />}
            <span className={cn('absolute left-0 top-[6px] h-[9px] w-[9px] border border-grape', d.tone === 'ok' ? 'bg-ok border-ok' : d.tone === 'stop' ? 'bg-stop border-stop' : i === 0 ? 'bg-grape' : 'bg-paper')} />
            <div className="text-[13px] font-semibold text-grape">{d.title}</div>
            <div className="text-[11px] text-grape/55 num">{e.actor} · {dateTime(e.at, region)}</div>
            {d.list?.length > 0 && <ul className="mt-1 space-y-0.5">{d.list.map((l, j) => <li key={j} className="text-[12px] text-ink/75 font-mono break-words">{l}</li>)}</ul>}
            {d.body && <div className="mt-1 text-[12px] text-ink/75 break-words">{d.body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
