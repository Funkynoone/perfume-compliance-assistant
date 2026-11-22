import { NCS_SOURCE, ncsCandidates, typicalConstituents, type MaterialRecord, type NcsRecord } from '@pc/engine';

/**
 * For a natural material without supplier analysis: the IFRA Annex on contributions from other sources lists typical levels of IFRA-restricted
 * constituents. Offered as a choice, never applied by itself. Supplier analytical data replace it (IFRA Guidance 1.4 and 7.11).
 */
export function NcsPanel({ m, records, set }: { m: MaterialRecord; records: NcsRecord[]; set: (p: Partial<MaterialRecord>) => void }) {
  const cands = ncsCandidates(m.name, records);
  const hasSupplier = m.constituents.some((c) => c.source === 'supplier');
  if (!cands.length && !m.typicalLevelsFrom) return null;
  return (
    <details open={!m.constituents.length}>
      <summary><b>IFRA typical levels for this natural material</b> {m.typicalLevelsFrom ? <span className="tag warn">IN USE: {m.typicalLevelsFrom}</span> : <span className="muted">(not applied)</span>}</summary>
      <p className="muted">{NCS_SOURCE}. Use only when you have no supplier analysis. The annex lists the IFRA-restricted constituents only, so the composition stays incomplete and the allergen list stays a minimum.</p>
      {hasSupplier && <div className="banner warn">This material already has supplier constituents. Applying typical levels would replace them: do not, unless you intend to.</div>}
      {cands.map((c) => (
        <div key={`${c.record.name}|${c.record.category}`} style={{ borderTop: '1px solid var(--line)', padding: '6px 0' }}>
          <b>{c.record.name}</b> <span className="muted">· {c.record.botanical} · CAS {c.record.principalCas.join(', ')} · {c.how}</span>
          <ul>{c.record.constituents.map((k, i) => <li key={i}>{k.name} (CAS {k.cas}): {k.percent} %</li>)}</ul>
          <button className="btn sec" onClick={() => set({ constituents: typicalConstituents(c.record), typicalLevelsFrom: c.record.name })}>Use these typical levels</button>
        </div>
      ))}
      {m.typicalLevelsFrom && <button className="btn sec" onClick={() => set({ constituents: [], typicalLevelsFrom: undefined })}>Remove the typical levels</button>}
    </details>
  );
}
