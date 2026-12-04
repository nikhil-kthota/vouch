import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronDown, Building2, AlertTriangle, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../../lib/api.js';
import { useAsync } from '../../hooks/useAsync.js';
import { PageHeader, Skeleton, Empty } from '../../components/ui/misc.jsx';
import { money, date, relative } from '../../lib/format.js';
import { maskAccount } from '../../../lib/normalize.js';
import { cn } from '../../lib/utils.js';

function VendorRow({ v }) {
  const [open, setOpen] = useState(false);
  const bankChanged = v.banks.length > 1;
  const totals = Object.entries(v.totals);
  return (
    <li className="border-b border-mist">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full text-left grid grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_90px_minmax(0,1.3fr)_110px_24px] items-center gap-x-6 gap-y-1 py-4 px-2 -mx-2 hover:bg-mist/40 transition-colors">
        <div className="min-w-0">
          <div className="font-semibold text-[15px] truncate flex items-center gap-2">
            {v.name}
            {bankChanged && <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-stop bg-stop-bg border border-stop-line px-1.5 py-0.5 shrink-0"><AlertTriangle size={10} /> Bank changed</span>}
          </div>
          {v.names.length > 1 && <div className="text-[12px] text-grape/55 truncate">Also seen as: {v.names.filter((n) => n !== v.name).join(', ')}</div>}
        </div>
        <div className="hidden md:block font-mono text-[12px] text-ink/75 truncate">{v.taxId || '—'}</div>
        <div className="num text-[14px] md:text-right text-ink/85">{v.invoices}<span className="md:hidden text-grape/60"> invoices</span></div>
        <div className="hidden md:block num text-[14px] text-right font-medium text-ink truncate">{totals.map(([c, t]) => money(t, c === '—' ? undefined : c)).join(' · ') || '—'}</div>
        <div className="hidden md:block text-[12px] text-grape/60 text-right">{relative(v.lastSeen)}</div>
        <ChevronDown size={16} className={cn('hidden md:block text-lilac transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid md:grid-cols-3 gap-6 pb-6 pt-2 px-2">
              <div>
                <div className="label mb-2">Details</div>
                <dl className="text-[13px] space-y-1">
                  <div><dt className="inline text-grape/60">Tax ID: </dt><dd className="inline font-mono">{v.taxId || '—'}</dd></div>
                  <div><dt className="inline text-grape/60">Address: </dt><dd className="inline">{v.address || '—'}</dd></div>
                  <div><dt className="inline text-grape/60">Email: </dt><dd className="inline">{v.email || '—'}</dd></div>
                  <div><dt className="inline text-grape/60">First seen: </dt><dd className="inline">{date(v.firstSeen)}</dd></div>
                  <div><dt className="inline text-grape/60">Approved: </dt><dd className="inline num">{v.approved} of {v.invoices}</dd></div>
                </dl>
              </div>
              <div className="md:col-span-2">
                <div className="label mb-2">Bank accounts on invoices</div>
                {v.banks.length === 0 ? <p className="text-[13px] text-grape/60">No bank details read yet.</p> : (
                  <ol className="space-y-2">
                    {v.banks.map((b, i) => (
                      <li key={b.fingerprint} className={cn('flex flex-wrap items-center justify-between gap-2 px-3 py-2 border text-[13px]', i > 0 ? 'border-stop-line bg-stop-bg/50' : 'border-grape/15 bg-white/60')}>
                        <span className="font-mono">{[b.routingCode, maskAccount(b.accountNumber), b.iban && maskAccount(b.iban)].filter(Boolean).join('  ·  ')}</span>
                        <span className="text-[12px] text-grape/65">{i === 0 ? 'First used' : 'Changed'} {date(b.firstSeen)} · <Link className="underline underline-offset-2" to={`/app/invoices/${b.invoiceId}`}>invoice</Link></span>
                      </li>
                    ))}
                  </ol>
                )}
                <Link to={`/app/invoices?q=${encodeURIComponent(v.name)}`} className="mt-4 inline-flex items-center gap-1 text-[13px] font-semibold link-draw">All invoices from this vendor <ArrowRight size={14} /></Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export default function Vendors() {
  const { data, loading, error } = useAsync(() => api.vendors(), []);
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data || []).filter((v) => !q || v.names.some((n) => n.toLowerCase().includes(q.toLowerCase())) || (v.taxId || '').toLowerCase().includes(q.toLowerCase())), [data, q]);
  const changed = (data || []).filter((v) => v.banks.length > 1).length;

  return (
    <div>
      <PageHeader eyebrow="Directory" title="Vendors">
        Built automatically from the invoices you check. Name variants like “Ltd” and “Limited” are grouped, and every bank account each vendor has used is listed.
      </PageHeader>

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-[14px] text-grape/75 num">
          {data ? <>{data.length} vendors{changed > 0 && <> · <span className="text-stop font-semibold">{changed} with changed bank details</span></>}</> : ' '}
        </div>
        <label className="relative w-full sm:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-lilac" />
          <input className="input pl-9" placeholder="Search vendors or tax IDs" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search vendors" />
        </label>
      </div>

      <div className="mt-5">
        {loading && !data ? <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
          : error ? <Empty title="Couldn’t load vendors">{error.message}</Empty>
          : !data.length ? <Empty icon={Building2} title="No vendors yet" action={<Link to="/app/upload" className="btn btn-primary">Upload an invoice</Link>}>Vendors appear here once their invoices have been checked.</Empty>
          : (
            <div className="border-t border-grape">
              <div className="hidden md:grid grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_90px_minmax(0,1.3fr)_110px_24px] gap-x-6 py-3 border-b border-grape/30">
                {['Vendor', 'Tax ID', 'Invoices', 'Total invoiced', 'Last seen', ''].map((h, i) => <div key={i} className={cn('label', (i === 2 || i === 3 || i === 4) && 'text-right')}>{h}</div>)}
              </div>
              <ul>{rows.map((v) => <VendorRow key={v.key} v={v} />)}</ul>
            </div>
          )}
      </div>
    </div>
  );
}
