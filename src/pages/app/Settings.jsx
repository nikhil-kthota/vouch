import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Loader2, Check, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { setActor } from '../../lib/actor.js';
import { useActor } from '../../hooks/useActor.js';
import { clearPreviews } from '../../lib/previews.js';
import { PageHeader, Skeleton } from '../../components/ui/misc.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { REGIONS, REGION_CODES } from '../../../lib/regions.js';
import { CHECK_CATALOG } from '../../lib/catalog.js';
import { cn } from '../../lib/utils.js';

function Row({ title, help, children }) {
  return (
    <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3 md:gap-10 py-6 border-b border-mist">
      <div>
        <div className="font-semibold text-[15px]">{title}</div>
        {help && <p className="mt-1 text-[13px] text-grape/70 leading-relaxed max-w-md">{help}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function Settings() {
  const { health } = useOutletContext() || {};
  const actor = useActor();
  const [name, setName] = useState(actor);
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [wipeText, setWipeText] = useState('');

  useEffect(() => { api.settings().then(setS).catch((e) => toast.error(e.message)); }, []);
  useEffect(() => setName(actor), [actor]);

  const save = async () => {
    setSaving(true);
    try {
      if (name !== actor) setActor(name || 'Clerk');
      const next = await api.saveSettings(s);
      setS(next);
      toast.success('Settings saved', { description: 'New limits apply to invoices checked or re-checked from now on.' });
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };

  const doWipe = async () => {
    try {
      await api.removeAll();
      await clearPreviews();
      setWipe(false); setWipeText('');
      toast.success('All invoices deleted');
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div>
      <PageHeader eyebrow="Configuration" title="Settings" actions={<button type="button" className="btn btn-primary" onClick={save} disabled={!s || saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save changes</button>}>
        How strict the checks are, and who is reviewing.
      </PageHeader>

      {!s ? <div className="mt-8 space-y-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div> : (
        <>
          <section className="mt-4">
            <Row title="Reviewer name" help="Attached to every edit and decision on this device.">
              <input className="input max-w-sm" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Your name" />
            </Row>
            <Row title="Default region" help="Pre-selected on upload. Each invoice can still be switched individually.">
              <Select className="max-w-sm" value={s.defaultRegion} onValueChange={(v) => setS({ ...s, defaultRegion: v })} options={REGION_CODES.map((c) => ({ value: c, label: REGIONS[c].name, hint: REGIONS[c].currency }))} ariaLabel="Default region" />
            </Row>
            <Row title="Confidence threshold" help="Key fields read with less certainty than this are flagged for review. Higher is stricter.">
              <div className="flex items-center gap-4 max-w-sm">
                <input type="range" min={50} max={99} value={Math.round(s.confidenceThreshold * 100)} onChange={(e) => setS({ ...s, confidenceThreshold: +e.target.value / 100 })} className="flex-1 accent-[#5603AD]" aria-label="Confidence threshold" />
                <span className="num w-12 text-right font-semibold">{Math.round(s.confidenceThreshold * 100)}%</span>
              </div>
            </Row>
            <Row title="Duplicate window" help="Invoices from the same vendor for the same amount within this many days are flagged as possible duplicates.">
              <div className="flex items-center gap-3 max-w-sm"><input type="number" min={1} max={365} className="input w-28 num" value={s.duplicateWindowDays} onChange={(e) => setS({ ...s, duplicateWindowDays: e.target.value })} /><span className="text-[14px] text-grape/70">days</span></div>
            </Row>
            <Row title="Stale invoice age" help="Older invoices are flagged; they are often already paid or disputed.">
              <div className="flex items-center gap-3 max-w-sm"><input type="number" min={30} max={3650} className="input w-28 num" value={s.staleAfterDays} onChange={(e) => setS({ ...s, staleAfterDays: e.target.value })} /><span className="text-[14px] text-grape/70">days</span></div>
            </Row>
            <Row title="Single-approver limits" help="Above these totals, a second sign-off is flagged.">
              <div className="grid sm:grid-cols-3 gap-3">
                {REGION_CODES.map((c) => (
                  <label key={c} className="block">
                    <span className="label block mb-1">{REGIONS[c].name.replace('United ', 'U. ')} ({REGIONS[c].currency})</span>
                    <input type="number" min={0} className="input num" value={s.approvalLimits?.[c] ?? ''} onChange={(e) => setS({ ...s, approvalLimits: { ...s.approvalLimits, [c]: e.target.value } })} />
                  </label>
                ))}
              </div>
            </Row>
          </section>

          <section className="mt-14">
            <h2 className="text-[34px] leading-none border-b border-grape pb-3">System</h2>
            <Row title="Reader" help="The model that reads documents. Set with GEMINI_MODEL; the key stays on the server.">
              <div className="flex items-center gap-2 text-[14px]">
                <span className={cn('h-2 w-2', health?.gemini ? 'bg-ok' : 'bg-warn')} />
                {health ? (health.gemini ? <>Configured · <span className="font-mono text-[13px]">{health.model}</span></> : 'Not configured: set GEMINI_API_KEY') : '…'}
              </div>
            </Row>
            <Row title="History storage" help="Needed for duplicate detection. Only extracted fields, file fingerprints and the audit trail are stored, never the files.">
              <div className="flex items-center gap-2 text-[14px]">
                <span className={cn('h-2 w-2', health?.storage?.persistent && health?.storage?.ok ? 'bg-ok' : 'bg-warn')} />
                {health?.storage ? ({ turso: 'Turso (hosted SQLite), persistent', local: 'Local SQLite file (data/vouch.db)', ephemeral: 'Temporary: resets when the server restarts. Set TURSO_DATABASE_URL.' }[health.storage.kind]) : '…'}
              </div>
            </Row>
          </section>

          <section className="mt-14">
            <h2 className="text-[34px] leading-none border-b border-grape pb-3">Rules reference</h2>
            <div className="mt-6 grid md:grid-cols-2 gap-x-10 gap-y-8">
              {CHECK_CATALOG.map((g) => (
                <div key={g.group}>
                  <div className="label mb-2">{g.group}</div>
                  <ul>
                    {g.items.map((c) => (
                      <li key={c.name} className="flex items-baseline gap-3 py-2 border-b border-mist text-[14px]">
                        <span className={cn('h-2 w-2 shrink-0 translate-y-[-1px]', c.severity === 'stop' ? 'bg-stop' : 'bg-warn')} />
                        <span className="flex-1">{c.name}</span>
                        <span className={cn('text-[11px] font-semibold uppercase tracking-[0.06em]', c.severity === 'stop' ? 'text-stop' : 'text-warn')}>{c.severity === 'stop' ? 'Block' : 'Review'}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-14 border border-stop-line bg-stop-bg/40 p-6">
            <h2 className="text-[28px] leading-none text-stop">Danger zone</h2>
            <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[14px] text-ink/80 max-w-xl">Delete every invoice, decision and audit entry. Duplicate detection starts from nothing afterwards. Useful for clearing demo data.</p>
              <button type="button" className="btn btn-stop" onClick={() => setWipe(true)}><Trash2 size={15} /> Delete all invoices</button>
            </div>
          </section>
        </>
      )}

      <Dialog open={wipe} onOpenChange={setWipe} title="Delete everything?" description="This permanently removes all invoices and their audit trails. Type DELETE to confirm.">
        <input className="input font-mono" value={wipeText} onChange={(e) => setWipeText(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setWipe(false)}>Cancel</button>
          <button type="button" className="btn btn-stop" disabled={wipeText !== 'DELETE'} onClick={doWipe}>Delete all</button>
        </div>
      </Dialog>
    </div>
  );
}
