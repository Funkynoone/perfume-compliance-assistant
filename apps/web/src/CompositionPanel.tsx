import { useState } from 'react';
import {
  acceptComposition, checkConstituents, compositionStatus, importToConstituents, isValidCas, parseCompositionImport, resolveImportRows,
  type Constituent, type Dictionary, type MaterialRecord, type ResolvedRow,
} from '@pc/engine';

const pct = (x: number, d = 2) => `${(x * 100).toFixed(d)} %`;
const today = () => new Date().toISOString().slice(0, 10);

interface Row extends ResolvedRow {
  chosen: string;
  via: 'table' | 'candidate' | 'typed';
  confirmed: boolean;
  dropped: boolean;
}

/** Percent cell that commits on leaving the field. */
function Num({ value, onCommit, label }: { value: number | undefined; onCommit: (v: number) => void; label: string }) {
  return (
    <input type="number" step="any" min="0" max="100" aria-label={label} style={{ width: 80 }} defaultValue={value === undefined ? '' : +(value * 100).toPrecision(6)}
      onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v) && v >= 0 && v <= 100) onCommit(v / 100); }} />
  );
}

/**
 * Composition of a natural, mixture or base: import a supplier table (name, CAS, percentage or range), map every row to a CAS with the owner's
 * confirmation, keep minimum, typical and maximum, show how much of the weight is accounted for, and accept the table as the basis of the checks.
 */
export function CompositionPanel({ m, dict, set, threshold, assessor }: { m: MaterialRecord; dict: Dictionary | null; set: (p: Partial<MaterialRecord>) => void; threshold: number; assessor: string }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState<string[]>([]);
  const st = compositionStatus(m, threshold);

  const read = () => {
    const parsed = parseCompositionImport(text);
    const resolved = dict ? resolveImportRows(parsed, dict) : parsed.map((r): ResolvedRow => ({ ...r, state: r.errors.length ? 'invalid' : r.cas ? 'cas' : 'unmatched', candidates: [] }));
    setRows(resolved.map((r) => ({
      ...r, dropped: r.state === 'invalid', confirmed: false,
      chosen: r.cas ?? (r.state === 'matched' ? r.candidates[0].cas : ''),
      via: r.cas ? 'table' : r.state === 'matched' ? 'candidate' : 'typed',
    })));
    setMsg(parsed.length ? [] : ['No rows found. A row needs a name or CAS and a percentage.']);
  };
  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs!.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const active = (rows ?? []).filter((r) => !r.dropped);
  const problems = active.map((r) => !isValidCas(r.chosen) ? `${r.name ?? r.raw}: needs a valid CAS number` : r.via === 'candidate' && !r.confirmed ? `${r.name ?? r.raw}: confirm the suggested CAS` : '').filter(Boolean);
  const apply = () => {
    const cons = importToConstituents(active.map((r) => ({ cas: r.chosen, name: r.name, min: r.min, typical: r.typical, max: r.max })));
    const { merged, issues } = checkConstituents(cons);
    set({ constituents: merged, compositionAccepted: undefined, typicalLevelsFrom: undefined });
    setMsg(issues.map((i) => `${i.level.toUpperCase()}: ${i.message}`));
    setRows(null); setText('');
  };
  const setCons = (cas: string, p: Partial<Constituent>) => set({ constituents: m.constituents.map((c) => (c.cas === cas ? { ...c, ...p } : c)) });
  const accept = () => {
    const r = acceptComposition(m, today(), assessor.trim() || undefined, threshold);
    if (r.errors.length) setMsg(r.errors.map((e) => `Cannot accept: ${e}`)); else { set({ compositionAccepted: r.material.compositionAccepted }); setMsg([]); }
  };

  return (
    <div style={{ margin: '8px 0' }}>
      <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>Composition</h3>
      <p className="muted">Paste or load a table from the supplier certificate: name, CAS, percentage or range (for example 60 - 75, &lt; 1, or three columns min, typical, max). Limit checks use the maximum; the label list uses the typical value; both are shown in the results. A range gets the midpoint as its typical value, "&lt; x" gets half of x (see docs/rules.md section 14).</p>
      <label className="f">Composition table
        <textarea style={{ minHeight: 90 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Citral\t5392-40-5\t60 - 75 %\nGeraniol\t106-24-1\t1 - 2'} />
      </label>
      <div className="row">
        <label className="f">…or load a CSV, TSV or text file (save a spreadsheet as CSV first)
          <input type="file" accept=".csv,.tsv,.txt,text/plain,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); e.target.value = ''; }} />
        </label>
        <button className="btn" disabled={!text.trim()} onClick={read}>Read the table</button>
      </div>
      {rows && (
        <>
          <table>
            <thead><tr><th>Row</th><th>CAS</th><th className="num">Min %</th><th className="num">Typical %</th><th className="num">Max %</th><th>Check</th><th>Drop</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={r.dropped ? { opacity: 0.5 } : undefined}>
                  <td>{r.name ?? r.raw}{r.errors.length > 0 && <div className="muted" role="alert">⚠ {r.errors.join('; ')}</div>}</td>
                  <td>
                    <input aria-label={`CAS for ${r.name ?? r.raw}`} value={r.chosen} disabled={r.dropped} onChange={(e) => patch(i, { chosen: e.target.value.trim(), via: 'typed' })} aria-invalid={!!r.chosen && !isValidCas(r.chosen)} />
                    {r.candidates.length > 0 && !r.dropped && (
                      <select aria-label={`Candidates for ${r.name ?? r.raw}`} value="" onChange={(e) => e.target.value && patch(i, { chosen: e.target.value, via: 'candidate', confirmed: false })}>
                        <option value="">candidates…</option>
                        {r.candidates.map((c) => <option key={c.cas} value={c.cas}>{c.cas} · {c.canonical.slice(0, 40)} · {Math.round(c.confidence * 100)} %</option>)}
                      </select>
                    )}
                  </td>
                  <td className="num">{r.min ?? ''}</td><td className="num">{r.typical ?? ''}</td><td className="num">{r.max ?? ''}</td>
                  <td>
                    {r.dropped ? <span className="muted">dropped</span>
                      : r.via === 'candidate' ? <label><input type="checkbox" checked={r.confirmed} onChange={(e) => patch(i, { confirmed: e.target.checked })} /> <span className="tag warn">CONFIRM CAS</span></label>
                      : isValidCas(r.chosen) ? <span className="tag ok">{r.via === 'table' ? 'CAS FROM TABLE' : 'CAS TYPED'}</span> : <span className="tag fail">NEEDS CAS</span>}
                    {r.state === 'unmatched' && !r.chosen && !r.dropped && <div className="muted">No dictionary match: type the CAS or drop the row.</div>}
                  </td>
                  <td><input type="checkbox" aria-label={`Drop ${r.name ?? r.raw}`} checked={r.dropped} onChange={(e) => patch(i, { dropped: e.target.checked })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {problems.map((x, i) => <div key={i} className="banner warn">{x}</div>)}
          <div className="row">
            <button className="btn" disabled={!active.length || problems.length > 0} onClick={apply}>Replace the composition with these {active.length} rows</button>
            <button className="btn sec" onClick={() => setRows(null)}>Cancel</button>
          </div>
        </>
      )}
      {msg.map((x, i) => <div key={i} className="banner warn" role="alert">{x}</div>)}

      {m.constituents.length > 0 && (
        <>
          <div className="row" style={{ alignItems: 'center' }}>
            <span className={`tag ${st.state === 'accepted' ? 'ok' : 'warn'}`}>{st.state === 'accepted' ? `COMPOSITION ACCEPTED ${m.compositionAccepted!.date}` : st.state === 'incomplete' ? 'INCOMPLETE' : 'NOT YET ACCEPTED'}</span>
            <span>Listed constituents account for <b>{pct(st.coverage.typical, 1)}</b> of the weight at typical values and <b>{pct(st.coverage.max, 1)}</b> at maximum (threshold {pct(threshold, 0)}).</span>
            {st.state === 'accepted'
              ? <button className="btn sec" onClick={() => set({ compositionAccepted: undefined })}>Withdraw acceptance</button>
              : <button className="btn" disabled={st.state === 'incomplete'} onClick={accept}>Accept this composition</button>}
          </div>
          {st.state !== 'accepted' && st.reasons.length > 0 && <div className="muted">Not accepted yet: {st.reasons.join('; ')}.</div>}
          <table>
            <thead><tr><th>CAS</th><th>Name</th><th className="num">Min %</th><th className="num">Typical %</th><th className="num">Max %</th><th>Source</th><th><span className="sr">Action</span></th></tr></thead>
            <tbody>
              {m.constituents.map((c) => (
                <tr key={`${c.cas}:${c.source}`}>
                  <td>{c.cas}</td><td>{c.name}</td>
                  <td className="num"><Num value={c.min ?? c.fraction} label={`Minimum % of ${c.cas}`} onCommit={(v) => v <= c.fraction && setCons(c.cas, { min: v })} /></td>
                  <td className="num"><Num value={c.fraction} label={`Typical % of ${c.cas}`} onCommit={(v) => v >= (c.min ?? 0) && v <= (c.max ?? 1) && setCons(c.cas, { fraction: v })} /></td>
                  <td className="num"><Num value={c.max ?? c.fraction} label={`Maximum % of ${c.cas}`} onCommit={(v) => v >= c.fraction && setCons(c.cas, { max: v })} /></td>
                  <td>{c.source}</td>
                  <td><button className="btn sec" aria-label={`Remove ${c.cas}`} onClick={() => set({ constituents: m.constituents.filter((x) => x !== c) })}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
