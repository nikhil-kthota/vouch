import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FileUp, FileText, Image as ImageIcon, Check, X, Loader2, ArrowRight, RotateCcw, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { prepareFile, ACCEPT } from '../../lib/files.js';
import { savePreview } from '../../lib/previews.js';
import { REGIONS, REGION_CODES } from '../../../lib/regions.js';
import { PageHeader, BarLoader } from '../../components/ui/misc.jsx';
import { VerdictTag } from '../../components/ui/VerdictTag.jsx';
import { money } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const STEPS = [
  'Fingerprinting the file',
  'Reading the document',
  'Re-adding every line and total',
  'Checking tax rates and tax ID',
  'Searching earlier invoices for duplicates',
  'Reaching a verdict',
];

function RegionPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Region" className="inline-grid grid-cols-3 border border-grape">
      {REGION_CODES.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={value === code}
          onClick={() => onChange(code)}
          title={REGIONS[code].name}
          className={cn('relative h-10 px-4 sm:px-5 text-[14px] font-medium whitespace-nowrap transition-colors border-r border-grape last:border-r-0', value === code ? 'bg-grape text-paper' : 'hover:bg-mist')}
        >
          {{ UK: 'UK', US: 'US', IN: 'India' }[code]}
          <span className={cn('ml-2 num text-[11px]', value === code ? 'text-mist' : 'text-lilac')}>{REGIONS[code].currency}</span>
        </button>
      ))}
    </div>
  );
}

function Progress({ step, elapsed }) {
  return (
    <ol className="mt-6 space-y-2.5">
      {STEPS.map((label, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <li key={label} className={cn('flex items-center gap-3 text-[14px] transition-colors', done ? 'text-grape' : active ? 'text-grape font-semibold' : 'text-grape/40')}>
            <span className={cn('grid place-items-center h-5 w-5 border shrink-0', done ? 'bg-grape border-grape text-paper' : active ? 'border-grape' : 'border-grape/25')}>
              {done ? <Check size={12} strokeWidth={3} /> : active ? <Loader2 size={12} className="animate-spin" /> : null}
            </span>
            {label}
            {active && i === 1 && <span className="ml-auto num text-[12px] font-normal text-lilac">{elapsed}s</span>}
          </li>
        );
      })}
    </ol>
  );
}

export default function Upload() {
  const navigate = useNavigate();
  const { refreshCounts, health } = useOutletContext() || {};
  const [region, setRegion] = useState('UK');
  const [drag, setDrag] = useState(false);
  const [jobs, setJobs] = useState([]); // { key, file, status: queued|working|done|error, step, result, error }
  const [elapsed, setElapsed] = useState(0);
  const [samples, setSamples] = useState([]);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const busy = jobs.some((j) => j.status === 'working' || j.status === 'queued');

  useEffect(() => {
    api.settings().then((s) => s.defaultRegion && setRegion(s.defaultRegion)).catch(() => {});
    fetch('/samples/manifest.json').then((r) => (r.ok ? r.json() : [])).then(setSamples).catch(() => {});
  }, []);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const patch = (key, p) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  async function runOne(job, regionCode) {
    patch(job.key, { status: 'working', step: 0 });
    setElapsed(0);
    try {
      const prepared = await prepareFile(job.file);
      patch(job.key, { step: 1 });
      abortRef.current = new AbortController();
      const result = await api.extract({ file: prepared.base64, mimeType: prepared.mimeType, fileName: job.file.name, fileHash: prepared.fileHash, region: regionCode }, abortRef.current.signal);
      // Play the remaining (server-side, near-instant) steps so the clerk sees what was checked.
      for (let s = 2; s <= STEPS.length; s++) {
        patch(job.key, { step: s });
        await new Promise((r) => setTimeout(r, 160));
      }
      await savePreview(result.id, job.file, job.file.name);
      patch(job.key, { status: 'done', result });
      return result;
    } catch (err) {
      if (err.name === 'AbortError') {
        patch(job.key, { status: 'error', error: { message: 'Cancelled.' } });
      } else {
        patch(job.key, { status: 'error', error: { message: err.message, hint: err.hint } });
      }
      return null;
    }
  }

  async function start(files) {
    const list = [...files].filter(Boolean);
    if (!list.length) return;
    if (list.length > 10) toast.error('Up to 10 files at a time.');
    const newJobs = list.slice(0, 10).map((file, i) => ({ key: `${Date.now()}-${i}`, file, status: 'queued', step: 0 }));
    setJobs(newJobs);
    const results = [];
    for (const job of newJobs) {
      const r = await runOne(job, region);
      if (r) results.push(r);
    }
    refreshCounts?.();
    if (newJobs.length === 1 && results.length === 1) {
      navigate(`/app/invoices/${results[0].id}`);
    }
  }

  async function trySample(s) {
    try {
      const res = await fetch(`/samples/${s.file}`);
      if (!res.ok) throw new Error('Sample not found');
      const blob = await res.blob();
      const file = new File([blob], s.file, { type: blob.type || (s.file.endsWith('.pdf') ? 'application/pdf' : 'image/png') });
      if (s.region) setRegion(s.region);
      setJobs([]);
      // region state updates async; pass explicitly
      const job = { key: `${Date.now()}`, file, status: 'queued', step: 0 };
      setJobs([job]);
      const r = await runOne(job, s.region || region);
      refreshCounts?.();
      if (r) navigate(`/app/invoices/${r.id}`);
    } catch (e) {
      toast.error(e.message);
    }
  }

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    if (!busy) start(e.dataTransfer.files);
  };

  const showDrop = jobs.length === 0;

  return (
    <div>
      <PageHeader eyebrow="New invoice" title="Upload an invoice">
        PDF, JPG or PNG, up to about 3 MB. Phone photos and skewed scans are fine; large photos are compressed in your browser first.
      </PageHeader>

      <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
        <span className="label">Region</span>
        <RegionPicker value={region} onChange={setRegion} />
        <span className="text-[13px] text-grape/65">{REGIONS[region].taxName}, {REGIONS[region].taxIdName}, dates {REGIONS[region].dateOrder === 'MDY' ? 'month-first' : 'day-first'}</span>
      </div>

      {health && !health.gemini && (
        <div className="mt-6 border border-warn-line bg-warn-bg text-warn px-4 py-3 text-[14px]">
          The reader isn’t configured on this server, so uploads will fail. Add <code className="font-mono text-[13px]">GEMINI_API_KEY</code> to the environment.
        </div>
      )}

      <AnimatePresence mode="wait">
        {showDrop ? (
          <motion.div key="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <label
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              className={cn(
                'relative mt-6 flex flex-col items-center justify-center text-center cursor-pointer min-h-[320px] sm:min-h-[380px] px-6 py-12 border transition-colors ledger-lines',
                drag ? 'border-grape bg-mist/60' : 'border-dashed border-grape/40 bg-white/50 hover:border-grape hover:bg-white/80',
              )}
            >
              {/* Corner brackets */}
              {['top-3 left-3 border-t-2 border-l-2', 'top-3 right-3 border-t-2 border-r-2', 'bottom-3 left-3 border-b-2 border-l-2', 'bottom-3 right-3 border-b-2 border-r-2'].map((c) => (
                <span key={c} className={cn('absolute h-5 w-5 border-grape transition-transform duration-200', c, drag && 'scale-125')} />
              ))}
              <motion.div animate={drag ? { y: -6 } : { y: 0 }} className="grid place-items-center h-16 w-16 bg-grape text-paper">
                <FileUp size={28} strokeWidth={1.6} />
              </motion.div>
              <div className="mt-6 font-display text-[34px] sm:text-[40px] leading-tight">{drag ? 'Drop to check it' : 'Drop an invoice here'}</div>
              <div className="mt-2 text-[14px] text-grape/70">or <span className="font-semibold underline underline-offset-4 decoration-mist decoration-[3px]">choose files</span> from your computer · up to 10 at once</div>
              <input ref={inputRef} type="file" className="sr-only" multiple accept={Object.entries(ACCEPT).flatMap(([m, e]) => [m, ...e]).join(',')} onChange={(e) => { start(e.target.files); e.target.value = ''; }} />
            </label>

            {samples.length > 0 && (
              <section className="mt-10">
                <div className="flex items-center gap-2 mb-3"><FlaskConical size={15} className="text-lilac" /><span className="label">No invoice to hand? Try a test document</span></div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px bg-grape/15 border border-grape/15">
                  {samples.map((s) => (
                    <button key={s.file} type="button" onClick={() => trySample(s)} className="group text-left bg-paper hover:bg-mist/50 px-4 py-3.5 transition-colors">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[14px] font-semibold">{s.title}</span>
                        <span className="num text-[11px] text-lilac">{s.region}</span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-grape/65">{s.description}</div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </motion.div>
        ) : (
          <motion.div key="jobs" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 space-y-4">
            {jobs.map((job) => (
              <div key={job.key} className="border border-grape bg-white/60">
                <div className="flex items-center gap-4 px-5 py-4 border-b border-grape/15">
                  <span className="grid place-items-center h-10 w-10 bg-mist text-grape shrink-0">
                    {job.file.type === 'application/pdf' ? <FileText size={18} /> : <ImageIcon size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[15px] truncate">{job.file.name}</div>
                    <div className="text-[12px] text-grape/60 num">{(job.file.size / 1024).toFixed(0)} KB · {REGIONS[region].name}</div>
                  </div>
                  {job.status === 'working' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => abortRef.current?.abort()}>Cancel</button>}
                  {job.status === 'done' && <VerdictTag verdict={job.result.verdict} />}
                  {job.status === 'error' && <span className="text-[13px] font-semibold text-stop flex items-center gap-1"><X size={14} /> Failed</span>}
                  {job.status === 'queued' && <span className="text-[12px] text-lilac">Queued</span>}
                </div>
                {job.status === 'working' && (
                  <div className="px-5 pb-5">
                    <BarLoader className="mt-0" />
                    <Progress step={job.step} elapsed={elapsed} />
                  </div>
                )}
                {job.status === 'done' && (
                  <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[14px]">
                      <strong>{job.result.vendorName || 'Unknown vendor'}</strong> · #{job.result.invoiceNumber || '?'} · <span className="num">{money(job.result.total, job.result.currency, job.result.region)}</span>
                    </div>
                    <Link to={`/app/invoices/${job.result.id}`} className="btn btn-primary btn-sm">Review <ArrowRight size={14} /></Link>
                  </div>
                )}
                {job.status === 'error' && (
                  <div className="px-5 py-4 bg-stop-bg/50">
                    <div className="text-[14px] font-semibold text-stop">{job.error.message}</div>
                    {job.error.hint && <div className="mt-1 text-[13px] text-stop/80 break-words">{job.error.hint}</div>}
                    <div className="mt-3 text-[12px] text-grape/70">Nothing was saved. The invoice has not been checked, so treat it as unchecked.</div>
                  </div>
                )}
              </div>
            ))}
            {!busy && (
              <div className="flex flex-wrap gap-3 pt-2">
                <button type="button" className="btn btn-secondary" onClick={() => setJobs([])}><RotateCcw size={15} /> Upload more</button>
                <Link to="/app/invoices" className="btn btn-ghost">Go to invoices</Link>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
