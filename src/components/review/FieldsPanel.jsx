import { Quote, Undo2, Plus, Trash2, PenLine, AlertTriangle, OctagonX } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip.jsx';
import { Select } from '../ui/Select.jsx';
import { getRegion } from '../../../lib/regions.js';
import { toNumber, round2, maskAccount } from '../../../lib/normalize.js';
import { get } from '../../../lib/checks.js';
import { money, date } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

export const DOC_TYPE_OPTIONS = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'credit_note', label: 'Credit note' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'statement', label: 'Statement' },
  { value: 'quote', label: 'Quote / estimate' },
  { value: 'purchase_order', label: 'Purchase order' },
  { value: 'remittance', label: 'Remittance advice' },
  { value: 'other', label: 'Other' },
];

const FLAG_LABEL = {
  paid_stamp: 'Marked PAID', multiple_invoices: 'Several invoices in file', copy_marking: 'Marked copy / reminder',
  handwritten_changes: 'Handwritten changes', illegible: 'Hard to read', low_quality_scan: 'Poor scan', non_english: 'Not in English',
};

/** Map each field path to the worst severity of any failing check that mentions it. */
export function fieldSeverities(checks = []) {
  const out = {};
  const rank = { stop: 2, warn: 1 };
  for (const c of checks) {
    if (!rank[c.severity]) continue;
    for (const f of c.fields || []) if (!out[f] || rank[c.severity] > rank[out[f]]) out[f] = c.severity;
  }
  return out;
}

const fmtVal = (v) => (v === null || v === undefined || v === '' ? 'empty' : String(v));

function Section({ title, children, aside }) {
  return (
    <section className="pt-7 first:pt-0">
      <div className="flex items-baseline justify-between border-b border-grape pb-2 mb-4">
        <h3 className="font-display text-[24px] leading-none">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ ctx, path, label, type = 'text', placeholder, full = false, mono = false, sensitive = false }) {
  const { draft, setField, meta, original, severities, editable, threshold, region } = ctx;
  const value = get(draft, path);
  const m = meta[path] || {};
  const orig = get(original, path);
  const sev = severities[path];
  const lowConf = typeof m.confidence === 'number' && m.confidence < threshold && !m.edited && value !== null && value !== undefined && value !== '';
  const changed = type === 'money'
    ? toNumber(orig) !== toNumber(value)
    : fmtVal(orig) !== fmtVal(value) && !(orig == null && (value === '' || value == null));
  const id = `field-${path}`;

  return (
    <div className={cn('min-w-0', full && 'sm:col-span-2')} id={id} data-field={path}>
      <div className="flex items-center justify-between gap-2 mb-1.5 min-h-[18px]">
        <label htmlFor={`in-${path}`} className="label truncate flex items-center gap-1.5">
          {sev === 'stop' && <OctagonX size={12} className="text-stop" />}
          {sev === 'warn' && <AlertTriangle size={12} className="text-warn" />}
          {label}
        </label>
        <div className="flex items-center gap-1.5 shrink-0">
          {m.edited && <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-grape bg-mist px-1.5 py-0.5"><PenLine size={10} />Edited</span>}
          {lowConf && <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-warn bg-warn-bg px-1.5 py-0.5 num">{Math.round(m.confidence * 100)}% sure</span>}
          {(m.source || m.raw) && (
            <Tooltip content={<>Read from: “{m.raw || m.source}”{m.raw && m.source && m.source !== m.raw ? <><br />Context: “{m.source}”</> : null}</>}>
              <button type="button" className="text-lilac hover:text-grape" aria-label={`Show where ${label} was read from`}><Quote size={12} /></button>
            </Tooltip>
          )}
        </div>
      </div>
      {type === 'textarea' ? (
        <textarea
          id={`in-${path}`}
          className={cn('input h-auto py-2 min-h-[64px] resize-y', sev === 'warn' && 'input-flagged', sev === 'stop' && 'input-stop')}
          value={value ?? ''}
          disabled={!editable}
          placeholder={placeholder || 'Not on document'}
          onChange={(e) => setField(path, e.target.value)}
        />
      ) : (
        <input
          id={`in-${path}`}
          type={type === 'money' || type === 'number' ? 'text' : type}
          inputMode={type === 'money' || type === 'number' ? 'decimal' : undefined}
          className={cn('input', (type === 'money' || type === 'number') && 'num text-right', mono && 'font-mono text-[13px]', sev === 'warn' && 'input-flagged', sev === 'stop' && 'input-stop', !editable && 'disabled:opacity-100 disabled:bg-transparent disabled:border-grape/10')}
          value={!editable && sensitive && value ? maskAccount(value) : value ?? ''}
          disabled={!editable}
          placeholder={placeholder || (type === 'money' || type === 'number' ? '—' : 'Not on document')}
          onChange={(e) => setField(path, e.target.value === '' ? null : e.target.value)}
        />
      )}
      {type === 'date' && m.ambiguous && !m.edited && (
        <div className="mt-1.5 text-[12px] text-warn leading-snug">
          Printed “{m.raw}”. Could also be {date(m.alternative, region.code)}.{' '}
          {editable && <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setField(path, m.alternative)}>Use that</button>}
        </div>
      )}
      {changed && (
        <div className="mt-1 text-[11px] text-grape/60 flex items-center gap-1.5 truncate">
          Read as <span className="font-mono text-grape/80 truncate">{type === 'date' && orig ? date(orig, region.code) : sensitive ? maskAccount(orig) : fmtVal(orig)}</span>
          {editable && <button type="button" onClick={() => setField(path, orig ?? null)} className="text-lilac hover:text-grape" aria-label="Undo change"><Undo2 size={11} /></button>}
        </div>
      )}
    </div>
  );
}

function LineItems({ ctx }) {
  const { draft, setDraft, severities, editable, threshold, region, meta } = ctx;
  const lines = draft.lineItems || [];
  const cur = draft.currency || region.currency;
  const wholeSev = severities.lineItems;

  const setLine = (i, key, value) => setDraft((d) => ({ ...d, lineItems: d.lineItems.map((l, j) => (j === i ? { ...l, [key]: value } : l)) }));
  const addLine = () => setDraft((d) => ({ ...d, lineItems: [...(d.lineItems || []), { description: '', quantity: null, unitPrice: null, amount: null, taxRate: null, confidence: 1 }] }));
  const removeLine = (i) => setDraft((d) => ({ ...d, lineItems: d.lineItems.filter((_, j) => j !== i) }));

  const sum = lines.every((l) => toNumber(l.amount) !== null) && lines.length ? round2(lines.reduce((s, l) => s + toNumber(l.amount), 0)) : null;
  const sub = toNumber(draft.subtotal);
  const sumOk = sum !== null && sub !== null && Math.abs(sum - sub) <= 0.01 + 0.005 * lines.length;

  const cell = 'h-9 w-full bg-transparent px-2 border border-transparent hover:border-grape/25 focus:border-grape focus:bg-white focus:outline-none disabled:hover:border-transparent';
  return (
    <div id="field-lineItems" className={cn(wholeSev === 'stop' && 'outline outline-1 outline-stop outline-offset-4', wholeSev === 'warn' && 'outline outline-1 outline-warn outline-offset-4')}>
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead>
            <tr className="text-left">
              <th className="label font-semibold pb-2 pl-2">Description</th>
              <th className="label font-semibold pb-2 text-right w-[64px]">Qty</th>
              <th className="label font-semibold pb-2 text-right w-[100px]">Unit price</th>
              <th className="label font-semibold pb-2 text-right w-[64px]">{region.taxName.split(' ')[0]} %</th>
              <th className="label font-semibold pb-2 text-right w-[110px] pr-2">Amount</th>
              {editable && <th className="w-8" />}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const q = toNumber(l.quantity);
              const p = toNumber(l.unitPrice);
              const a = toNumber(l.amount);
              const mismatch = q !== null && p !== null && a !== null && Math.abs(round2(q * p) - a) > 0.011;
              const sev = severities[`lineItems.${i}`];
              const low = typeof l.confidence === 'number' && l.confidence < threshold && !meta[`lineItems.${i}`]?.edited;
              return (
                <tr key={i} id={`field-lineItems.${i}`} className={cn('border-t border-mist group', (sev === 'warn' || mismatch || low) && 'bg-warn-bg/60', sev === 'stop' && 'bg-stop-bg/60')}>
                  <td className="py-0.5">
                    <div className="flex items-center gap-1">
                      {low && <Tooltip content={`Read with ${Math.round(l.confidence * 100)}% confidence${l.source ? `: “${l.source}”` : ''}`}><span className="h-1.5 w-1.5 bg-warn shrink-0 ml-1" /></Tooltip>}
                      <input className={cell} value={l.description ?? ''} disabled={!editable} onChange={(e) => setLine(i, 'description', e.target.value)} aria-label={`Line ${i + 1} description`} />
                    </div>
                  </td>
                  <td><input className={cn(cell, 'text-right num')} inputMode="decimal" value={l.quantity ?? ''} disabled={!editable} onChange={(e) => setLine(i, 'quantity', e.target.value || null)} aria-label={`Line ${i + 1} quantity`} /></td>
                  <td><input className={cn(cell, 'text-right num')} inputMode="decimal" value={l.unitPrice ?? ''} disabled={!editable} onChange={(e) => setLine(i, 'unitPrice', e.target.value || null)} aria-label={`Line ${i + 1} unit price`} /></td>
                  <td><input className={cn(cell, 'text-right num')} inputMode="decimal" value={l.taxRate ?? ''} disabled={!editable} onChange={(e) => setLine(i, 'taxRate', e.target.value || null)} aria-label={`Line ${i + 1} tax rate`} /></td>
                  <td className="pr-0">
                    <Tooltip content={mismatch ? `${q} × ${money(p, cur, region.code)} = ${money(round2(q * p), cur, region.code)}` : null}>
                      <input className={cn(cell, 'text-right num font-medium', mismatch && 'text-warn')} inputMode="decimal" value={l.amount ?? ''} disabled={!editable} onChange={(e) => setLine(i, 'amount', e.target.value || null)} aria-label={`Line ${i + 1} amount`} />
                    </Tooltip>
                  </td>
                  {editable && (
                    <td className="text-center">
                      <button type="button" onClick={() => removeLine(i)} className="opacity-40 group-hover:opacity-100 hover:text-stop p-1" aria-label={`Remove line ${i + 1}`}><Trash2 size={14} /></button>
                    </td>
                  )}
                </tr>
              );
            })}
            {!lines.length && <tr><td colSpan={6} className="py-4 text-center text-grape/55 border-t border-mist">No line items were read.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="border-t border-grape">
              <td className="pt-2 pl-2" colSpan={2}>
                {editable && <button type="button" onClick={addLine} className="btn btn-ghost btn-xs -ml-2"><Plus size={13} /> Add line</button>}
              </td>
              <td className="pt-2 text-right text-[12px] text-grape/65" colSpan={2}>Lines add up to</td>
              <td className={cn('pt-2 pr-2 text-right num font-semibold', sum !== null && sub !== null && (sumOk ? 'text-ok' : 'text-stop'))}>{money(sum, cur, region.code)}</td>
              {editable && <td />}
            </tr>
            {sum !== null && sub !== null && !sumOk && (
              <tr><td colSpan={6} className="pt-1 pr-2 text-right text-[12px] text-stop">Subtotal on invoice is {money(sub, cur, region.code)}, a difference of {money(round2(sub - sum), cur, region.code)}</td></tr>
            )}
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function TaxLines({ ctx }) {
  const { draft, setDraft, editable, severities, region } = ctx;
  const rows = draft.taxLines || [];
  const set = (i, k, v) => setDraft((d) => ({ ...d, taxLines: d.taxLines.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }));
  const add = () => setDraft((d) => ({ ...d, taxLines: [...(d.taxLines || []), { label: region.taxName, rate: null, amount: null, confidence: 1 }] }));
  const remove = (i) => setDraft((d) => ({ ...d, taxLines: d.taxLines.filter((_, j) => j !== i) }));
  const cell = 'h-9 w-full bg-transparent px-2 border border-grape/15 hover:border-grape/30 focus:border-grape focus:bg-white focus:outline-none';
  return (
    <div id="field-taxLines" className={cn('space-y-2', severities.taxLines === 'warn' && 'outline outline-1 outline-warn outline-offset-4', severities.taxLines === 'stop' && 'outline outline-1 outline-stop outline-offset-4')}>
      <div className="label">{region.taxName} lines</div>
      {rows.map((t, i) => (
        <div key={i} className="grid grid-cols-[1fr_72px_110px_auto] gap-2 items-center">
          <input className={cell} value={t.label ?? ''} disabled={!editable} onChange={(e) => set(i, 'label', e.target.value)} aria-label="Tax label" />
          <div className="relative"><input className={cn(cell, 'text-right num pr-6')} inputMode="decimal" value={t.rate ?? ''} disabled={!editable} onChange={(e) => set(i, 'rate', e.target.value || null)} aria-label="Tax rate" /><span className="absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-lilac">%</span></div>
          <input className={cn(cell, 'text-right num')} inputMode="decimal" value={t.amount ?? ''} disabled={!editable} onChange={(e) => set(i, 'amount', e.target.value || null)} aria-label="Tax amount" />
          {editable ? <button type="button" onClick={() => remove(i)} className="p-1 text-grape/50 hover:text-stop" aria-label="Remove tax line"><Trash2 size={14} /></button> : <span />}
        </div>
      ))}
      {!rows.length && <div className="text-[13px] text-grape/55">No separate tax lines.</div>}
      {editable && <button type="button" onClick={add} className="btn btn-ghost btn-xs -ml-2"><Plus size={13} /> Add tax line</button>}
    </div>
  );
}

export function FieldsPanel({ draft, setDraft, meta, original, checks, regionCode, editable, threshold = 0.8 }) {
  const region = getRegion(regionCode);
  const severities = fieldSeverities(checks);
  const setField = (path, value) =>
    setDraft((d) => {
      const next = structuredClone(d);
      const keys = path.split('.');
      let o = next;
      for (const k of keys.slice(0, -1)) o = o[k] = o[k] || {};
      o[keys.at(-1)] = value;
      return next;
    });
  const ctx = { draft, setDraft, setField, meta, original, severities, editable, threshold, region };
  const grid = 'grid sm:grid-cols-2 gap-x-5 gap-y-4';

  return (
    <div>
      <Section title="Document">
        <div className={grid}>
          <div id="field-documentType">
            <div className="label mb-1.5">Document type</div>
            {editable ? (
              <Select value={draft.documentType || 'invoice'} onValueChange={(v) => setField('documentType', v)} options={DOC_TYPE_OPTIONS} ariaLabel="Document type" className={severities['documentType'] && 'input-stop'} />
            ) : (
              <div className="h-10 flex items-center text-[14px]">{DOC_TYPE_OPTIONS.find((o) => o.value === draft.documentType)?.label}</div>
            )}
          </div>
          <div>
            <div className="label mb-1.5">Reader notes</div>
            <div className="flex flex-wrap gap-1.5 min-h-10 items-center">
              {(draft.flags || []).length === 0 && <span className="text-[13px] text-grape/55">Nothing unusual noted</span>}
              {(draft.flags || []).map((f, i) => (
                <span key={f.type + i} className="inline-flex items-center gap-1.5 border border-warn-line bg-warn-bg text-warn text-[12px] font-medium px-2 py-1">
                  {FLAG_LABEL[f.type] || f.type}
                  {editable && (
                    <Tooltip content="Dismiss this note (logged in the audit trail)">
                      <button type="button" className="hover:text-stop" onClick={() => setDraft((d) => ({ ...d, flags: d.flags.filter((_, j) => j !== i) }))} aria-label={`Dismiss ${FLAG_LABEL[f.type]}`}>×</button>
                    </Tooltip>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section title="Supplier">
        <div className={grid}>
          <Field ctx={ctx} path="vendor.name" label="Vendor name" full />
          <Field ctx={ctx} path="vendor.taxId" label={region.taxIdName} placeholder={region.taxIdExample} mono />
          <Field ctx={ctx} path="vendor.email" label="Email" />
          <Field ctx={ctx} path="vendor.address" label="Address" full />
        </div>
      </Section>

      <Section title="Invoice">
        <div className={grid}>
          <Field ctx={ctx} path="invoiceNumber" label="Invoice number" mono />
          <Field ctx={ctx} path="poNumber" label="PO number" mono />
          <Field ctx={ctx} path="invoiceDate" label="Invoice date" type="date" />
          <Field ctx={ctx} path="dueDate" label="Due date" type="date" />
          <Field ctx={ctx} path="billTo.name" label="Billed to" />
          <Field ctx={ctx} path="paymentTerms" label="Terms" />
          {region.code === 'IN' && <Field ctx={ctx} path="billTo.taxId" label="Buyer GSTIN" mono />}
        </div>
      </Section>

      <Section title="Line items" aside={<span className="text-[12px] text-grape/60 num">{(draft.lineItems || []).length} lines</span>}>
        <LineItems ctx={ctx} />
      </Section>

      <Section title="Amounts">
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-4">
            <Field ctx={ctx} path="subtotal" label="Subtotal" type="money" />
            <Field ctx={ctx} path="taxTotal" label={`${region.taxName} total`} type="money" />
            <Field ctx={ctx} path="currency" label="Currency" placeholder={region.currency} mono />
            <Field ctx={ctx} path="shipping" label="Shipping" type="money" />
            <Field ctx={ctx} path="discount" label="Discount" type="money" />
            <Field ctx={ctx} path="amountPaid" label="Already paid" type="money" />
          </div>
          <TaxLines ctx={ctx} />
          <div className="border-t-2 border-grape pt-4 sm:w-1/2 sm:ml-auto">
            <Field ctx={ctx} path="total" label="Total due" type="money" />
          </div>
        </div>
      </Section>

      <Section title="Payment details">
        <div className={grid}>
          <Field ctx={ctx} path="bank.accountName" label="Account name" />
          <Field ctx={ctx} path="bank.accountNumber" label={region.bankFields.account} mono sensitive />
          <Field ctx={ctx} path="bank.routingCode" label={region.bankFields.routing} mono />
          <Field ctx={ctx} path="bank.iban" label="IBAN" mono sensitive />
        </div>
      </Section>
    </div>
  );
}
