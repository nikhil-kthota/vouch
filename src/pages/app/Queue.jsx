import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Search, Download, Upload, Files, ChevronRight } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAsync } from '../../hooks/useAsync.js';
import { PageHeader, Skeleton, Empty } from '../../components/ui/misc.jsx';
import { VerdictTag, DecisionTag } from '../../components/ui/VerdictTag.jsx';
import { money, date, relative } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'pending', label: 'Awaiting decision', match: (i) => i.decision === 'pending', param: { decision: 'pending' } },
  { key: 'blocked', label: 'Do not pay', match: (i) => i.verdict === 'blocked', param: { verdict: 'blocked' } },
  { key: 'review', label: 'Needs review', match: (i) => i.verdict === 'review', param: { verdict: 'review' } },
  { key: 'ready', label: 'Ready', match: (i) => i.verdict === 'ready', param: { verdict: 'ready' } },
  { key: 'approved', label: 'Approved', match: (i) => i.decision === 'approved', param: { decision: 'approved' } },
  { key: 'escalated', label: 'Escalated', match: (i) => i.decision === 'escalated', param: { decision: 'escalated' } },
  { key: 'rejected', label: 'Rejected', match: (i) => i.decision === 'rejected', param: { decision: 'rejected' } },
];

function filterFromParams(params) {
  const v = params.get('verdict');
  const d = params.get('decision');
  return FILTERS.find((f) => (v && f.param?.verdict === v) || (d && f.param?.decision === d))?.key || 'all';
}

function toCsv(rows) {
  const cols = [
    ['Vendor', (r) => r.vendorName], ['Invoice number', (r) => r.invoiceNumber], ['Invoice date', (r) => r.invoiceDate],
    ['Total', (r) => r.total], ['Currency', (r) => r.currency], ['Region', (r) => r.region], ['Verdict', (r) => r.verdict],
    ['Decision', (r) => r.decision], ['Decided by', (r) => r.decidedBy], ['Decided at', (r) => r.decidedAt], ['Note', (r) => r.decisionNote],
    ['Blocking issues', (r) => r.stops], ['Review issues', (r) => r.warns], ['File', (r) => r.fileName], ['Vouch ID', (r) => r.id],
  ];
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    // Guard against spreadsheet formula injection from document text.
    const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.map((c) => c[0]).join(','), ...rows.map((r) => cols.map(([, f]) => esc(f(r))).join(','))].join('\n');
}

export default function Queue() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(params.get('q') || '');
  const filter = filterFromParams(params);
  const { data, loading, error, reload } = useAsync(() => api.list({}), []);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (q) next.set('q', q); else next.delete('q');
      setParams(next, { replace: true });
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, (data || []).filter(f.match).length])), [data]);
  const rows = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter);
    const needle = q.trim().toLowerCase();
    return (data || []).filter(f.match).filter((r) => !needle || [r.vendorName, r.invoiceNumber, r.fileName].some((v) => String(v || '').toLowerCase().includes(needle)));
  }, [data, filter, q]);

  const setFilter = (key) => {
    const f = FILTERS.find((x) => x.key === key);
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    Object.entries(f.param || {}).forEach(([k, v]) => next.set(k, v));
    setParams(next);
  };

  const exportCsv = () => {
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vouch-${filter}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Register"
        title="Invoices"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!rows.length}><Download size={16} /> Export CSV</button>
            <Link to="/app/upload" className="btn btn-primary"><Upload size={16} /> Upload</Link>
          </>
        }
      >
        Every invoice checked, with its verdict and decision. Export the approved list for entry into the payment system.
      </PageHeader>

      <div className="mt-6 flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
        <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0 xl:flex-wrap" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key} type="button" role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
              className={cn('shrink-0 h-9 px-3 text-[13px] font-medium border transition-colors', filter === f.key ? 'bg-grape text-paper border-grape' : 'border-transparent hover:border-grape/30 text-grape/80')}
            >
              {f.label} <span className={cn('num ml-1 text-[11px]', filter === f.key ? 'text-mist' : 'text-lilac')}>{counts[f.key] ?? ''}</span>
            </button>
          ))}
        </div>
        <label className="relative w-full lg:w-72 shrink-0">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-lilac" />
          <input className="input pl-9" placeholder="Search vendor, number, file…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search invoices" />
        </label>
      </div>

      <div className="mt-5">
        {loading && !data ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : error ? (
          <Empty title="Couldn’t load invoices" action={<button className="btn btn-primary" onClick={() => reload()}>Try again</button>}>{error.message}</Empty>
        ) : !data?.length ? (
          <Empty icon={Files} title="No invoices yet" action={<Link to="/app/upload" className="btn btn-primary">Upload the first one</Link>}>Uploaded invoices, their checks and decisions will be listed here.</Empty>
        ) : !rows.length ? (
          <Empty title="Nothing matches">Try a different filter or search.</Empty>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block border-t border-grape">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left border-b border-grape/30">
                    {['Vendor', 'Number', 'Dated', 'Total', 'Checks', 'Verdict', 'Decision', 'Added'].map((h, i) => (
                      <th key={h} className={cn('label py-3 pr-4 font-semibold', i === 3 && 'text-right', i === 0 && 'pl-2')}>{h}</th>
                    ))}
                    <th className="w-6" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} onClick={() => navigate(`/app/invoices/${r.id}`)} className="group border-b border-mist hover:bg-mist/40 cursor-pointer transition-colors">
                      <td className="py-3.5 pl-2 pr-4 max-w-[260px]">
                        <Link to={`/app/invoices/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold block truncate focus:underline">{r.vendorName || <span className="text-grape/50 italic">Unknown vendor</span>}</Link>
                        <div className="text-[12px] text-grape/55 truncate">{r.topIssue || r.fileName}</div>
                      </td>
                      <td className="pr-4 num text-ink/85">{r.invoiceNumber || '—'}</td>
                      <td className="pr-4 num text-ink/85 whitespace-nowrap">{date(r.invoiceDate, r.region)}</td>
                      <td className="pr-4 num text-right font-medium text-ink whitespace-nowrap">{money(r.total, r.currency, r.region)}</td>
                      <td className="pr-4 num text-[12px] whitespace-nowrap">
                        {r.stops > 0 && <span className="text-stop font-semibold mr-2">{r.stops} stop</span>}
                        {r.warns > 0 && <span className="text-warn font-semibold">{r.warns} review</span>}
                        {!r.stops && !r.warns && <span className="text-ok font-semibold">All passed</span>}
                      </td>
                      <td className="pr-4"><VerdictTag verdict={r.verdict} short /></td>
                      <td className="pr-4"><DecisionTag decision={r.decision} /></td>
                      <td className="pr-2 text-[12px] text-grape/60 whitespace-nowrap">{relative(r.createdAt)}</td>
                      <td><ChevronRight size={16} className="text-lilac opacity-0 group-hover:opacity-100 transition-opacity" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="md:hidden border-t border-grape">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link to={`/app/invoices/${r.id}`} className="block py-4 border-b border-mist active:bg-mist/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{r.vendorName || 'Unknown vendor'}</div>
                        <div className="text-[12px] text-grape/60 num">#{r.invoiceNumber || '?'} · {date(r.invoiceDate, r.region)}</div>
                      </div>
                      <div className="num font-semibold text-ink whitespace-nowrap">{money(r.total, r.currency, r.region)}</div>
                    </div>
                    {r.topIssue && <div className="mt-1.5 text-[13px] text-grape/75 line-clamp-1">{r.topIssue}</div>}
                    <div className="mt-2.5 flex flex-wrap gap-2"><VerdictTag verdict={r.verdict} short /><DecisionTag decision={r.decision} /></div>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 text-[12px] text-grape/60 num">{rows.length} of {data.length} invoices</div>
          </>
        )}
      </div>
    </div>
  );
}
