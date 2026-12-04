import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams, useOutletContext } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, ShieldQuestion, X, RotateCcw, Download, Trash2, Loader2, FileText, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { deletePreview } from '../../lib/previews.js';
import { DocumentViewer } from '../../components/review/DocumentViewer.jsx';
import { FieldsPanel } from '../../components/review/FieldsPanel.jsx';
import { ChecksPanel, focusField } from '../../components/review/ChecksPanel.jsx';
import { AuditTrail } from '../../components/review/AuditTrail.jsx';
import { Stamp } from '../../components/ui/Stamp.jsx';
import { DecisionTag } from '../../components/ui/VerdictTag.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/misc.jsx';
import NotFound from '../NotFound.jsx';
import { REGIONS, REGION_CODES } from '../../../lib/regions.js';
import { money, date, dateTime, VERDICT } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const DECIDE_COPY = {
  approved: {
    ready: { title: 'Approve for payment', desc: 'All checks passed. Add a note if useful.', needNote: false, button: 'Approve' },
    review: { title: 'Approve after review', desc: 'This invoice has items flagged for review. Confirm you have checked each one against the document.', needNote: false, button: 'I’ve checked, approve' },
    blocked: { title: 'Override “Do not pay”', desc: 'This invoice failed a blocking check. Approving it needs a written reason, which is kept on record with your name.', needNote: true, min: 10, button: 'Override and approve' },
  },
  escalated: { title: 'Escalate', desc: 'Send to a senior officer or the supplier for clarification. Say what needs answering.', needNote: true, min: 1, button: 'Escalate' },
  rejected: { title: 'Reject invoice', desc: 'It will not be paid. Say why, e.g. duplicate of an earlier invoice, or wrong amount.', needNote: true, min: 1, button: 'Reject' },
};

function DecideDialog({ open, onOpenChange, decision, verdict, onConfirm, busy }) {
  const [note, setNote] = useState('');
  useEffect(() => { if (open) setNote(''); }, [open]);
  if (!decision) return null;
  const copy = decision === 'approved' ? DECIDE_COPY.approved[verdict] : DECIDE_COPY[decision];
  const tooShort = copy.needNote && note.trim().length < (copy.min || 1);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={copy.title} description={copy.desc}>
      <form onSubmit={(e) => { e.preventDefault(); if (!tooShort) onConfirm(note); }} className="space-y-4">
        <div>
          <label htmlFor="note" className="label block mb-1.5">{copy.needNote ? 'Reason (required)' : 'Note (optional)'}</label>
          <textarea id="note" autoFocus rows={3} className="input h-auto py-2" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000}
            placeholder={decision === 'rejected' ? 'Duplicate of NS-1042 paid on 6 Nov' : decision === 'escalated' ? 'Confirm new bank details with supplier by phone' : verdict === 'blocked' ? 'Supplier confirmed by phone on 01234 567890 that…' : ''} />
          {copy.needNote && copy.min > 1 && <div className="mt-1 text-[11px] text-grape/55 num">{note.trim().length}/{copy.min} characters minimum</div>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>Cancel</button>
          <button type="submit" disabled={tooShort || busy} className={cn('btn', decision === 'approved' ? 'btn-ok' : decision === 'rejected' ? 'btn-stop' : 'btn-primary')}>
            {busy && <Loader2 size={15} className="animate-spin" />}{copy.button}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Review() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshCounts, actionBar } = useOutletContext() || {};
  const [inv, setInv] = useState(null);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deciding, setDeciding] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mobileTab, setMobileTab] = useState('details');
  const [threshold, setThreshold] = useState(0.8);

  useEffect(() => {
    setInv(null); setError(null);
    api.get(id).then((d) => { setInv(d); setDraft(structuredClone(d.fields)); }).catch(setError);
    api.settings().then((s) => setThreshold(s.confidenceThreshold || 0.8)).catch(() => {});
  }, [id]);

  const dirty = useMemo(() => inv && draft && JSON.stringify(draft) !== JSON.stringify(inv.fields), [inv, draft]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return error.status === 404 ? <NotFound inApp /> : <div className="py-20 text-center"><h1 className="text-[44px]">Couldn’t load this invoice</h1><p className="mt-2 text-grape/70">{error.message}</p></div>;
  if (!inv || !draft) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-40" /><Skeleton className="h-14 w-2/3" />
        <div className="grid xl:grid-cols-2 gap-8"><Skeleton className="h-[600px]" /><Skeleton className="h-[600px]" /></div>
      </div>
    );
  }

  const editable = inv.decision === 'pending';
  const region = REGIONS[inv.region] || REGIONS.UK;

  const save = async () => {
    setSaving(true);
    try {
      const next = await api.update(id, draft);
      const before = inv.verdict;
      setInv(next);
      setDraft(structuredClone(next.fields));
      toast.success('Saved and re-checked', { description: before !== next.verdict ? `Verdict is now “${VERDICT[next.verdict].label}”.` : `${next.result.summary.stops + next.result.summary.warns} issue(s) remaining.` });
    } catch (e) {
      toast.error(e.message);
    } finally { setSaving(false); }
  };

  const decide = async (decision, note) => {
    setBusy(true);
    try {
      const next = await api.decide(id, decision, note);
      setInv(next); setDraft(structuredClone(next.fields)); setDeciding(null);
      refreshCounts?.();
      toast.success(decision === 'approved' ? 'Approved' : decision === 'rejected' ? 'Rejected' : decision === 'escalated' ? 'Escalated' : 'Reopened');
    } catch (e) {
      toast.error(e.message);
    } finally { setBusy(false); }
  };

  const changeRegion = async (code) => {
    if (code === inv.region) return;
    if (dirty) { toast.error('Save or discard your edits first.'); return; }
    try {
      const next = await api.setRegion(id, code);
      setInv(next); setDraft(structuredClone(next.fields));
      toast.success(`Re-checked with ${REGIONS[code].name} rules`);
    } catch (e) { toast.error(e.message); }
  };

  const remove = async () => {
    try {
      await api.remove(id);
      await deletePreview(id);
      refreshCounts?.();
      toast.success('Invoice deleted');
      navigate('/app/invoices');
    } catch (e) { toast.error(e.message); }
  };

  const downloadJson = () => {
    const out = { id: inv.id, region: inv.region, verdict: inv.verdict, decision: inv.decision, decidedBy: inv.decidedBy, decidedAt: inv.decidedAt, note: inv.decisionNote, fields: inv.fields, checks: inv.result.checks, extractedBy: inv.model };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    a.download = `vouch-${(inv.vendorName || 'invoice').replace(/\W+/g, '-').toLowerCase()}-${inv.invoiceNumber || inv.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const s = inv.result.summary;
  const showField = (path) => { setMobileTab('details'); setTimeout(() => focusField(path), 50); };

  return (
    <div className="pb-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <Link to="/app/invoices" className="inline-flex items-center gap-1.5 text-[13px] font-semibold link-draw"><ArrowLeft size={15} /> All invoices</Link>
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-ghost btn-sm" onClick={downloadJson}><Download size={15} /><span className="hidden sm:inline">JSON</span></button>
          <button type="button" className="btn btn-ghost btn-sm hover:!bg-stop-bg hover:text-stop" onClick={() => setConfirmDelete(true)} aria-label="Delete invoice"><Trash2 size={15} /></button>
        </div>
      </div>

      <header className="mt-5 pb-6 border-b border-grape grid lg:grid-cols-[1fr_auto] gap-6 items-end">
        <div className="min-w-0">
          <div className="label flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1"><FileText size={12} /> {inv.fileName}</span>
            <span className="inline-flex items-center gap-1"><Clock size={12} /> Added {dateTime(inv.createdAt, inv.region)}</span>
          </div>
          <h1 className="mt-2 text-[40px] sm:text-[56px] leading-[0.95] break-words">{inv.fields.vendor?.name || 'Unknown vendor'}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
            <span className="font-mono text-[14px]">#{inv.fields.invoiceNumber || '—'}</span>
            <span>{date(inv.fields.invoiceDate, inv.region)}</span>
            <span className="num font-semibold text-ink text-[18px]">{money(inv.fields.total, inv.fields.currency, inv.region)}</span>
            <DecisionTag decision={inv.decision} />
          </div>
        </div>
        <div className="flex items-center gap-5 lg:justify-end">
          <div>
            <div className="label mb-1.5">Rules</div>
            <Select size="sm" value={inv.region} onValueChange={changeRegion} ariaLabel="Region rules" className="w-[170px]"
              options={REGION_CODES.map((c) => ({ value: c, label: REGIONS[c].name, hint: REGIONS[c].currency }))} />
          </div>
          <Stamp verdict={inv.verdict} />
        </div>
      </header>

      {/* Decided banner */}
      {inv.decision !== 'pending' && (
        <div className={cn('mt-6 px-5 py-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3',
          inv.decision === 'approved' ? 'border-ok-line bg-ok-bg' : inv.decision === 'rejected' ? 'border-stop-line bg-stop-bg' : 'border-sage bg-mist/60')}>
          <div>
            <div className="font-semibold text-[15px]">
              {inv.decision === 'approved' ? 'Approved' : inv.decision === 'rejected' ? 'Rejected' : 'Escalated'} by {inv.decidedBy} · {dateTime(inv.decidedAt, inv.region)}
            </div>
            {inv.decisionNote && <div className="mt-1 text-[14px] text-ink/80">“{inv.decisionNote}”</div>}
            <div className="mt-1 text-[12px] text-grape/60">Fields are locked. Reopen to make changes.</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => decide('pending')} disabled={busy}><RotateCcw size={14} /> Reopen</button>
        </div>
      )}

      {/* Mobile tabs */}
      <div className="xl:hidden mt-6 grid grid-cols-2 border border-grape" role="tablist">
        {[['details', 'Checks & fields'], ['document', 'Document']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={mobileTab === k} onClick={() => setMobileTab(k)} className={cn('h-10 text-[14px] font-medium', mobileTab === k ? 'bg-grape text-paper' : 'hover:bg-mist')}>{l}</button>
        ))}
      </div>

      <div className="mt-6 xl:mt-8 grid xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] gap-8 xl:gap-10 items-start">
        <div className={cn('xl:sticky xl:top-6', mobileTab !== 'document' && 'hidden xl:block')}>
          <DocumentViewer invoiceId={inv.id} fileName={inv.fileName} className="xl:h-[calc(100dvh-230px)]" />
        </div>

        <div className={cn('min-w-0', mobileTab !== 'details' && 'hidden xl:block')}>
          {/* Checks */}
          <section>
            <div className="flex items-end justify-between border-b border-grape pb-2 mb-4">
              <h2 className="text-[30px] leading-none">Checks</h2>
              <div className="num text-[12px] flex gap-3">
                {s.stops > 0 && <span className="text-stop font-semibold">{s.stops} blocking</span>}
                {s.warns > 0 && <span className="text-warn font-semibold">{s.warns} to review</span>}
                <span className="text-ok font-semibold">{s.passes} passed</span>
              </div>
            </div>
            <ChecksPanel result={inv.result} related={inv.related} onShowField={showField} />
            {editable && (s.stops > 0 || s.warns > 0) && (
              <p className="mt-4 text-[13px] text-grape/70">If a value was misread, correct it below and press <strong>Save &amp; re-check</strong>. Every rule runs again.</p>
            )}
          </section>

          {/* Fields */}
          <section className="mt-12">
            <div className="flex items-end justify-between border-b-2 border-grape pb-2 mb-6">
              <h2 className="text-[30px] leading-none">Extracted fields</h2>
              <span className="text-[12px] text-grape/60">{editable ? 'Click any value to correct it' : 'Locked'}</span>
            </div>
            <FieldsPanel draft={draft} setDraft={setDraft} meta={inv.meta} original={inv.original} checks={inv.result.checks} regionCode={inv.region} editable={editable} threshold={threshold} />
          </section>

          {/* Activity */}
          <section className="mt-12">
            <div className="border-b border-grape pb-2 mb-5"><h2 className="text-[30px] leading-none">Activity</h2></div>
            <AuditTrail events={inv.events} region={inv.region} />
          </section>
        </div>
      </div>

      {/* Action bar, rendered into the slot at the foot of the workspace frame */}
      {actionBar && createPortal(<AnimatePresence>
        {(editable || dirty) && (
          <motion.div initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'tween', duration: 0.2 }}
            className="border-t border-grape bg-paper">
            <div className="mx-auto max-w-page px-4 sm:px-10 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {dirty ? (
                <>
                  <div className="text-[14px]"><span className="inline-block h-2 w-2 bg-warn mr-2" /><strong>Unsaved changes.</strong> <span className="text-grape/70">Checks will re-run when you save.</span></div>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(structuredClone(inv.fields))}>Discard</button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save &amp; re-check</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[14px] hidden sm:block">
                    <strong className={inv.verdict === 'ready' ? 'text-ok' : inv.verdict === 'blocked' ? 'text-stop' : 'text-warn'}>{VERDICT[inv.verdict].label}.</strong>{' '}
                    <span className="text-grape/70">{inv.verdict === 'ready' ? 'Safe to approve.' : inv.verdict === 'blocked' ? 'Approval requires a written reason.' : 'Check the flagged items first.'}</span>
                  </div>
                  <div className="grid grid-cols-3 sm:flex gap-2">
                    <button type="button" className="btn btn-stop btn-sm" onClick={() => setDeciding('rejected')}><X size={15} /> Reject</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDeciding('escalated')}><ShieldQuestion size={15} /> Escalate</button>
                    <button type="button" className={cn('btn btn-sm', inv.verdict === 'blocked' ? 'btn-secondary' : 'btn-ok')} onClick={() => (inv.verdict === 'ready' ? decide('approved', '') : setDeciding('approved'))} disabled={busy}>
                      <Check size={15} /> {inv.verdict === 'blocked' ? 'Override' : 'Approve'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>, actionBar)}

      <DecideDialog open={!!deciding} onOpenChange={(o) => !o && setDeciding(null)} decision={deciding} verdict={inv.verdict} onConfirm={(note) => decide(deciding, note)} busy={busy} />

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete this invoice?" description="Its fields, checks and audit trail are removed permanently, and it will no longer count in duplicate detection. This can’t be undone.">
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button type="button" className="btn btn-stop" onClick={remove}><Trash2 size={15} /> Delete permanently</button>
        </div>
      </Dialog>
    </div>
  );
}
