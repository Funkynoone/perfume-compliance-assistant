import { useState } from 'react';
import { applyCandidate, confirmIdentity, identityVerified, isProvisional, setManualCas, type Dictionary, type MaterialRecord } from '@pc/engine';

const STATUS: Record<string, { text: string; cls: 'ok' | 'warn' | 'fail' }> = {
  'auto-matched': { text: 'AUTO-MATCHED, NOT CONFIRMED', cls: 'warn' },
  'needs-pick': { text: 'CHOOSE A CANDIDATE', cls: 'warn' },
  confirmed: { text: 'CONFIRMED', cls: 'ok' },
  manual: { text: 'ENTERED MANUALLY', cls: 'warn' },
  'no-match': { text: 'NO MATCH', cls: 'fail' },
};

/** The CAS with its evidence: green only when read from a supplier document, amber otherwise. */
export function CasTag({ m }: { m?: MaterialRecord }) {
  if (!m) return <>–</>;
  const v = identityVerified(m);
  if (m.type === 'single') {
    if (!m.cas) return <>–</>;
    return <>{m.cas} {v ? <span className="tag ok" title={`${m.verification!.document}, ${m.verification!.date}`}>VERIFIED {m.verification!.date}</span> : <span className="tag warn" title="Not read from a supplier document">UNVERIFIED</span>}</>;
  }
  if (v) return <span className="tag ok" title={`${m.verification!.document}, ${m.verification!.date}`}>COMPOSITION VERIFIED {m.verification!.date}</span>;
  return m.constituents.length ? <span className="tag warn">COMPOSITION UNVERIFIED</span> : <>–</>;
}

export function IdentityTag({ m }: { m?: MaterialRecord }) {
  if (!m) return <span className="tag warn">NO ENTRY</span>;
  const s = STATUS[m.identity?.status ?? 'manual'];
  const conf = m.identity?.status === 'auto-matched' && m.identity.confidence !== undefined ? ` ${Math.round(m.identity.confidence * 100)} %` : '';
  const natural = m.type !== 'single' && !m.constituents.length;
  return (
    <>
      <span className={`tag ${s.cls}`}>{s.text}{conf}</span>
      {natural && <span className="tag warn" style={{ marginLeft: 4 }}>CONSTITUENTS UNKNOWN</span>}
    </>
  );
}

/** Identity block inside a material: status, source, candidates to pick from, confirm, typed CAS with checksum. */
export function IdentityPanel({ m, dict, replace }: { m: MaterialRecord; dict: Dictionary | null; replace: (next: MaterialRecord) => void }) {
  const [casText, setCasText] = useState(m.cas ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const id = m.identity;
  const commitCas = () => {
    if ((m.cas ?? '') === casText.trim()) { setErr(null); return; }
    const r = setManualCas(m, casText);
    if (r.error) setErr(r.error);
    else { setErr(null); replace(r.material); }
  };
  const cands = (id?.candidates ?? []).filter((c) => c.cas || true);
  return (
    <div style={{ margin: '8px 0' }}>
      <div><CasTag m={m} /></div>
      {m.verification && <div className="muted">Verified from: {m.verification.document}, dated {m.verification.date}, recorded {m.verification.capturedOn}.{m.verification.previousCas ? ` The library had CAS ${m.verification.previousCas} before.` : ''}</div>}
      <div><IdentityTag m={m} /> {isProvisional(m) && <span className="muted">Results that use this material are labelled provisional until you confirm it.</span>}</div>
      {id?.reason && <div className="muted">Why: {id.reason}</div>}
      {id?.source && <div className="muted">Source: {id.source}{id.via ? ` · matched by ${id.via}` : ''}</div>}
      {m.relatedCas?.length ? <div className="muted">Related CAS of this product: {m.relatedCas.join(', ')}</div> : null}
      {m.limitsNote && <div className="muted">Limits: {m.limitsNote}</div>}
      {m.notes && <div className="muted">Note: {m.notes}</div>}
      <div className="row">
        <label className="f">CAS (single materials, checksum checked on leaving the field)
          <input value={casText} onChange={(e) => setCasText(e.target.value)} onBlur={commitCas} onKeyDown={(e) => e.key === 'Enter' && commitCas()} aria-invalid={!!err} />
        </label>
        {id?.status === 'auto-matched' && <button className="btn" onClick={() => replace(confirmIdentity(m))}>Confirm this identity</button>}
        {dict && cands.length > 0 && (id?.status === 'needs-pick' || id?.status === 'no-match' || id?.status === 'auto-matched') && (
          <>
            <label className="f">Candidates
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">choose…</option>
                {cands.map((c) => <option key={c.entryId} value={c.entryId}>{c.cas ?? 'no CAS'} · {c.canonical.slice(0, 50)} · {Math.round(c.confidence * 100)} % · {c.status}</option>)}
              </select>
            </label>
            <button className="btn sec" disabled={!pick} onClick={() => { const c = cands.find((x) => x.entryId === pick)!; replace(applyCandidate(m, c, dict)); setCasText(c.cas ?? ''); }}>Use this candidate</button>
          </>
        )}
      </div>
      {err && <div className="banner fail" role="alert">{err}</div>}
    </div>
  );
}
