import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Upload, ShieldAlert, Inbox, CheckCheck, CopyX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useActor } from '../../hooks/useActor.js';
import { PageHeader, Counter, Skeleton, Empty, Reveal } from '../../components/ui/misc.jsx';
import { VerdictTag } from '../../components/ui/VerdictTag.jsx';
import { money, date, relative } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

// Chart colors (validated for colour-blind separation; amber is low-contrast so the legend
// and tooltip always carry the labels and numbers).
const SERIES = [
  { key: 'ready', label: 'Ready', color: '#3E9A6A' },
  { key: 'review', label: 'Needs review', color: '#D9A21B' },
  { key: 'blocked', label: 'Do not pay', color: '#C2412F' },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const sumMoney = (obj) => {
  const entries = Object.entries(obj || {});
  if (!entries.length) return '—';
  return entries.map(([cur, v]) => money(v, cur === '—' ? undefined : cur)).join(' · ');
};

function Kpi({ icon: Icon, label, value, sub, tone, to }) {
  const body = (
    <div className={cn('h-full p-5 sm:p-6 border-grape/15 transition-colors', to && 'hover:bg-mist/40')}>
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        <Icon size={17} strokeWidth={1.6} className={tone === 'stop' ? 'text-stop' : tone === 'warn' ? 'text-warn' : 'text-lilac'} />
      </div>
      <div className={cn('mt-4 font-display text-[52px] leading-none', tone === 'stop' && value > 0 ? 'text-stop' : 'text-grape')}>
        <Counter value={value} />
      </div>
      <div className="mt-2 text-[13px] text-grape/70 truncate">{sub}</div>
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

function WeekChart({ days }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...days.map((d) => d.ready + d.review + d.blocked));
  const H = 160;
  return (
    <div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mb-5" aria-hidden="true">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-2 text-[12px] text-grape/80"><span className="h-2.5 w-2.5" style={{ background: s.color }} />{s.label}</span>
        ))}
      </div>
      <div className="relative" role="img" aria-label={`Invoices checked per day over the last 7 days: ${days.map((d) => `${date(d.day, undefined, { weekday: 'short' })} ${d.ready + d.review + d.blocked}`).join(', ')}`}>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-grape/15" />
        <div className="absolute inset-x-0" style={{ top: H / 2 }}><div className="border-t border-dashed border-grape/15" /></div>
        <div className="flex items-end gap-2 sm:gap-4 border-b border-grape" style={{ height: H }}>
          {days.map((d, i) => {
            const total = d.ready + d.review + d.blocked;
            return (
              <div key={d.day} className="relative flex-1 h-full flex flex-col justify-end items-stretch cursor-default" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <div className="mx-auto w-full max-w-[36px] flex flex-col-reverse gap-[2px]">
                  {SERIES.map((s) => d[s.key] > 0 && (
                    <div key={s.key} style={{ height: Math.max(3, (d[s.key] / max) * (H - 8)), background: s.color, opacity: hover === null || hover === i ? 1 : 0.45 }} className="transition-opacity" />
                  ))}
                </div>
                {hover === i && (
                  <div className="absolute z-10 bottom-full mb-2 left-1/2 -translate-x-1/2 bg-grape-ink text-paper px-3 py-2 text-[12px] whitespace-nowrap pointer-events-none">
                    <div className="font-semibold mb-1">{date(d.day, undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                    {SERIES.map((s) => <div key={s.key} className="flex items-center gap-2 num"><span className="h-2 w-2" style={{ background: s.color }} />{s.label}<span className="ml-auto pl-4">{d[s.key]}</span></div>)}
                    <div className="border-t border-paper/20 mt-1 pt-1 flex num"><span>Total</span><span className="ml-auto">{total}</span></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex gap-2 sm:gap-4 mt-2">
          {days.map((d) => <div key={d.day} className="flex-1 text-center text-[11px] text-grape/60">{date(d.day, undefined, { weekday: 'short' })}</div>)}
        </div>
      </div>
    </div>
  );
}

export default function Overview() {
  const actor = useActor();
  const stats = useAsync(() => api.stats(), []);
  const pending = useAsync(() => api.list({ decision: 'pending' }), []);
  const recent = useAsync(() => api.list({}), []);

  const s = stats.data;
  const order = { blocked: 0, review: 1, ready: 2 };
  const queue = (pending.data || []).slice().sort((a, b) => order[a.verdict] - order[b.verdict] || b.createdAt.localeCompare(a.createdAt)).slice(0, 7);
  const decided = (recent.data || []).filter((i) => i.decision !== 'pending').slice(0, 6);
  const blockedPending = (pending.data || []).filter((i) => i.verdict === 'blocked').length;

  return (
    <div>
      <PageHeader
        eyebrow={date(new Date().toISOString(), undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        title={<>{greeting()}{actor ? <>, <em>{actor.split(' ')[0]}</em></> : ''}.</>}
        actions={<Link to="/app/upload" className="btn btn-primary"><Upload size={16} /> Upload invoice</Link>}
      >
        {s ? (s.byDecision?.pending ? `${s.byDecision.pending} invoice${s.byDecision.pending > 1 ? 's' : ''} waiting for a decision${blockedPending ? `, ${blockedPending} of them flagged do not pay` : ''}.` : 'Nothing waiting. Upload an invoice to get started.') : ' '}
      </PageHeader>

      {/* KPIs */}
      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border border-grape/15 bg-white/50 [&>*]:border-grape/15 [&>*:nth-child(odd)]:border-r lg:[&>*]:border-r lg:[&>*:last-child]:border-r-0 [&>*:nth-child(-n+2)]:border-b lg:[&>*]:border-b-0">
        {stats.loading && !s ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="p-6"><Skeleton className="h-4 w-24" /><Skeleton className="h-12 w-16 mt-4" /></div>) : (
          <>
            <Kpi icon={Inbox} label="Awaiting decision" value={s?.byDecision?.pending || 0} sub={`${s?.total || 0} invoices checked in total`} to="/app/invoices?decision=pending" />
            <Kpi icon={ShieldAlert} label="Do not pay" value={s?.byVerdict?.blocked || 0} sub="Failed a blocking check" tone="stop" to="/app/invoices?verdict=blocked" />
            <Kpi icon={CopyX} label="Duplicates & fraud caught" value={s?.duplicatesCaught || 0} sub={sumMoney(s?.duplicateValue)} tone="warn" />
            <Kpi icon={CheckCheck} label="Approved" value={s?.byDecision?.approved || 0} sub={sumMoney(s?.approvedValue)} to="/app/invoices?decision=approved" />
          </>
        )}
      </div>

      <div className="mt-10 grid xl:grid-cols-[1.4fr_1fr] gap-10">
        {/* Attention queue */}
        <section>
          <div className="flex items-end justify-between border-b border-grape pb-3">
            <h2 className="text-[30px] leading-none">Needs your attention</h2>
            <Link to="/app/invoices?decision=pending" className="text-[13px] font-semibold link-draw inline-flex items-center gap-1">View all <ArrowRight size={14} /></Link>
          </div>
          {pending.loading && !pending.data ? (
            <div className="space-y-3 mt-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : queue.length === 0 ? (
            <div className="mt-6"><Empty title="All clear" action={<Link to="/app/upload" className="btn btn-primary">Upload an invoice</Link>}>No invoices are waiting for a decision.</Empty></div>
          ) : (
            <ul>
              {queue.map((inv, i) => (
                <Reveal as="li" key={inv.id} delay={i * 0.03} y={6}>
                  <Link to={`/app/invoices/${inv.id}`} className="group grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-1 py-4 border-b border-mist hover:bg-mist/40 px-2 -mx-2 transition-colors">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] truncate">{inv.vendorName || inv.fileName || 'Unknown vendor'}</div>
                      <div className="text-[13px] text-grape/65 truncate">{inv.topIssue || `#${inv.invoiceNumber || '?'}`}</div>
                    </div>
                    <div className="num text-[15px] text-right font-medium text-ink">{money(inv.total, inv.currency, inv.region)}</div>
                    <div className="col-span-2 sm:col-span-1 flex sm:justify-end"><VerdictTag verdict={inv.verdict} short /></div>
                  </Link>
                </Reveal>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-10">
          <section>
            <div className="border-b border-grape pb-3 mb-5"><h2 className="text-[30px] leading-none">Last 7 days</h2></div>
            {s ? <WeekChart days={s.last7} /> : <Skeleton className="h-48" />}
          </section>

          <section>
            <div className="border-b border-grape pb-3"><h2 className="text-[30px] leading-none">Recent decisions</h2></div>
            {decided.length === 0 ? (
              <p className="mt-4 text-[14px] text-grape/65">No decisions yet.</p>
            ) : (
              <ul>
                {decided.map((inv) => (
                  <li key={inv.id}>
                    <Link to={`/app/invoices/${inv.id}`} className="flex items-center justify-between gap-4 py-3 border-b border-mist hover:bg-mist/40 px-2 -mx-2 transition-colors">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium truncate">{inv.vendorName || 'Unknown vendor'}</div>
                        <div className="text-[12px] text-grape/60">{inv.decidedBy || 'Clerk'} · {relative(inv.decidedAt || inv.updatedAt)}</div>
                      </div>
                      <span className={cn('text-[12px] font-semibold uppercase tracking-[0.08em]', inv.decision === 'approved' ? 'text-ok' : inv.decision === 'rejected' ? 'text-stop' : 'text-lilac')}>{inv.decision}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
