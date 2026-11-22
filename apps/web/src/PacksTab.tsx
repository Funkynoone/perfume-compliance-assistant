import { useMemo, useState } from 'react';
import { diffIfraPacks, dryRunIfra, type IfraStandard } from '@pc/engine';
import type { Analysis, Packs } from './analysis';

interface Candidate { id: string; version: string; sourceSha256: string; retrieved?: string; records: IfraStandard[] }
const pct = (x: number | undefined) => (x === undefined ? 'none' : `${+(x * 100).toPrecision(5)} %`);

const KIND_LABEL: Record<string, { text: string; cls: 'fail' | 'warn' | 'ok' }> = {
  'newly-failing': { text: 'WOULD FAIL', cls: 'fail' },
  'newly-applies': { text: 'NEW STANDARD APPLIES', cls: 'warn' },
  'status-changed': { text: 'STATUS CHANGES', cls: 'warn' },
  'limit-changed': { text: 'LIMIT CHANGES', cls: 'warn' },
  'no-longer-applies': { text: 'NO LONGER APPLIES', cls: 'ok' },
  'newly-passing': { text: 'WOULD PASS', cls: 'ok' },
};

export function PacksTab({ packs, analysis }: { packs: Packs; analysis: Analysis | null }) {
  const [cand, setCand] = useState<Candidate | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j?.id !== 'ifra' || !Array.isArray(j.records) || !j.records.every((r: IfraStandard) => r.id && Array.isArray(r.cas) && Array.isArray(r.kinds))) throw new Error('Not an IFRA data pack. Build one with: node src/build-ifra.ts <overview.xlsx> <version> <out.json> in packages/datapacks.');
      setCand(j); setErr(null);
    } catch (e) { setCand(null); setErr((e as Error).message); }
  };

  const diff = useMemo(() => (cand ? diffIfraPacks(packs.ifra.records, cand.records) : null), [cand, packs]);
  const dry = useMemo(() => (cand && analysis ? dryRunIfra(analysis.rollMax, packs.ifra.records, cand.records) : null), [cand, analysis, packs]);

  return (
    <>
      <h2>Loaded data packs</h2>
      <table>
        <thead><tr><th>Pack</th><th>Version</th><th className="num">Records</th><th>Source SHA-256</th></tr></thead>
        <tbody>
          <tr><td>IFRA Standards (Category 4 used)</td><td>{packs.ifra.version}</td><td className="num">{packs.ifra.records.length}</td><td>{packs.ifra.sourceSha256.slice(0, 16)}</td></tr>
          <tr><td>Fragrance allergens (Annex III entries)</td><td>{packs.allergens.version}</td><td className="num">{packs.allergens.records.length}</td><td>{packs.allergens.sourceSha256.slice(0, 16)}</td></tr>
          <tr><td>EU Annexes II to VI of Regulation 1223/2009 ({packs.annexes.consolidationDate})</td><td>{packs.annexes.version}</td><td className="num">{packs.annexes.records.length}</td><td>{packs.annexes.sourceSha256.slice(0, 16)}</td></tr>
        </tbody>
      </table>

      <h2>Dry run: a new IFRA amendment</h2>
      <p className="muted">Load a candidate IFRA pack file (for example the 52nd Amendment once its Standards Overview is published) to see what would change. Nothing is replaced: the loaded pack stays in use. To adopt a candidate, build it into the packs folder with the importer and rerun the data build; reports record which pack they used, and a frozen review turns "outdated" once inputs change. The 52nd Amendment is not yet formally notified (expected January 2027), so its limits are not final.</p>
      <label className="f">Candidate IFRA pack (.json)
        <input type="file" accept=".json" onChange={(e) => load(e.target.files?.[0])} />
      </label>
      {err && <div className="banner fail" role="alert">{err}</div>}
      {cand && diff && (
        <>
          <div className="cards" style={{ marginTop: 12 }}>
            <div className="card">Candidate<b>IFRA {cand.version}</b></div>
            <div className="card">Added<b>{diff.added.length}</b></div>
            <div className="card">Removed<b>{diff.removed.length}</b></div>
            <div className="card">Changed<b>{diff.changed.length}</b></div>
            <div className="card">Unchanged<b>{diff.unchanged}</b></div>
          </div>
          {cand.sourceSha256 === packs.ifra.sourceSha256 && <div className="banner warn">This candidate was built from the same source file as the loaded pack.</div>}

          <h3 style={{ margin: '18px 0 4px' }}>Effect on this formula</h3>
          {!dry || dry.length === 0 ? (
            <p>No change for the substances in this formula{analysis && analysis.notChecked.length ? ` (identified part only; ${analysis.notChecked.length} material(s) are not checked)` : ''}.</p>
          ) : (
            <table>
              <thead><tr><th>Standard</th><th>Effect</th><th className="num">Level in product</th><th className="num">Limit before</th><th className="num">Limit after</th></tr></thead>
              <tbody>{dry.map((r) => (
                <tr key={r.id}><td>{r.id.replace('IFRA_STD_', '')} {r.title}</td>
                  <td><span className={`tag ${KIND_LABEL[r.kind].cls}`}>{KIND_LABEL[r.kind].text}</span></td>
                  <td className="num">{pct((r.after ?? r.before)!.level)}</td>
                  <td className="num">{r.before ? pct(r.before.limit) : '–'}</td><td className="num">{r.after ? pct(r.after.limit) : '–'}</td></tr>))}
              </tbody>
            </table>
          )}

          <h3 style={{ margin: '18px 0 4px' }}>Pack differences</h3>
          {diff.changed.length > 0 && (
            <table><thead><tr><th>Changed standard</th><th>What changed</th></tr></thead>
              <tbody>{diff.changed.map((c) => <tr key={c.id}><td>{c.id.replace('IFRA_STD_', '')} {c.title}</td><td>{c.changes.join('; ')}</td></tr>)}</tbody></table>
          )}
          {diff.added.length > 0 && (
            <details><summary>Added standards ({diff.added.length})</summary>
              <table><thead><tr><th>Standard</th><th>Type</th><th>Category 4</th><th>CAS</th></tr></thead>
                <tbody>{diff.added.map((s) => <tr key={s.id}><td>{s.id.replace('IFRA_STD_', '')} {s.title}</td><td>{s.kinds.join(' + ')}</td><td>{pct(s.cat4Limit)}</td><td>{s.cas.join(', ')}</td></tr>)}</tbody></table>
            </details>
          )}
          {diff.removed.length > 0 && (
            <details><summary>Removed standards ({diff.removed.length})</summary>
              <ul>{diff.removed.map((s) => <li key={s.id}>{s.id.replace('IFRA_STD_', '')} {s.title}</li>)}</ul>
            </details>
          )}
        </>
      )}
    </>
  );
}
