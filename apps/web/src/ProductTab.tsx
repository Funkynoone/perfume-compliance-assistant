import { useState, type ReactNode } from 'react';
import {
  CAUSALITY, ENDPOINTS, ETHANOL_LOW_RISK_ABOVE, MICRO_CATEGORIES, MICRO_LIMITS, MISUSE_KEYS, PACKAGING_SUGGESTIONS, SPEC_SUGGESTIONS, cellOf, cellProblem, compositionCheck, effectProblems, effectsByYear, effectsSince,
  newRecordId,
  type Causality, type CellState, type DurabilityChoice, type FinishedProduct, type MatrixCell, type MaterialRecord, type MicroCategory, type MisuseKey, type PackagingComponent, type PartASection, type ProductIngredient,
  type SpecRow, type StabilityCheckpoint, type UndesirableEffect,
} from '@pc/engine';
import type { Analysis, Project } from './analysis';
import { SECTION_TITLE, STATE_LABEL, justifiedPresences, microFacts, partASections, stabilityState, type SectionInfo } from './productStatus';
import {
  ATTACHMENT_WARNING, CAUSALITY_LABEL, CELL_STATE_LABEL, DURABILITY_LABEL, DURABILITY_SOURCE, GMP_REFERENCE, MICRO_CATEGORY_LABEL, MICRO_SOURCE, MISUSE_LABEL, SECTION_BANNER, STABILITY_MATCH_TEXT, WARNING_OPTIONS, microDraft,
} from './productStrings';
import { currentVersionRecord } from './versionBasics';
import { deleteAttachment, getAttachment, putAttachment } from './store';

const today = () => new Date().toISOString().slice(0, 10);
const num = (v: string) => (v === '' ? undefined : Number(v));

function Txt({ label, value, onChange, grow, type = 'text', placeholder, list }: { label: string; value: string | number | undefined; onChange: (v: string) => void; grow?: boolean; type?: 'text' | 'number' | 'date'; placeholder?: string; list?: string }) {
  return (
    <label className="f" style={grow ? { flex: 1, minWidth: 220 } : undefined}>{label}
      <input type={type} step={type === 'number' ? 'any' : undefined} value={value ?? ''} placeholder={placeholder} list={list} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function Area({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  return <label className="f">{label}<textarea style={{ minHeight: 56 }} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>;
}
function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T | undefined; options: { id: T; label: string }[]; onChange: (v: T | undefined) => void }) {
  return (
    <label className="f">{label}
      <select value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}>
        <option value="">choose…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** A file kept in this browser only, with the warning that it is not in the project file. */
function Attach({ label, refKey, fileName, onSet, onClear }: { label: string; refKey: string; fileName?: string; onSet: (ref: string, name: string) => void; onClear: () => void }) {
  const [msg, setMsg] = useState('');
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!(await putAttachment(refKey, f))) { setMsg('This browser would not store the file. Keep the original and note its name.'); return; }
    setMsg('');
    onSet(refKey, f.name);
  };
  const open = async () => { const a = await getAttachment(refKey); if (a) window.open(URL.createObjectURL(a.blob), '_blank'); };
  return (
    <div className="f">
      <span>{label}</span>
      {fileName
        ? <span className="row"><button className="btn sec" onClick={open}>{fileName}</button><button className="btn sec" onClick={async () => { await deleteAttachment(refKey); onClear(); }}>Remove</button></span>
        : <input type="file" aria-label={label} onChange={(e) => pick(e.target.files?.[0])} />}
      <span className="muted">{ATTACHMENT_WARNING}</span>
      {msg && <span className="banner warn">{msg}</span>}
    </div>
  );
}

function Card({ info, children }: { info: SectionInfo; children: ReactNode }) {
  const tone = info.state === 'provided' ? 'ok' : info.state === 'justified' ? 'warn' : 'fail';
  return (
    <details open={info.state === 'missing' ? undefined : undefined}>
      <summary><span className={`tag ${tone}`}>{STATE_LABEL[info.state]}</span> Part A section {SECTION_TITLE[info.id]}</summary>
      <p className="muted">{info.detail}</p>
      {children}
    </details>
  );
}

export function ProductTab({ project: p, update, analysis: a }: { project: Project; update: (p: Partial<Project>) => void; analysis: Analysis }) {
  const pr = p.product;
  const setProduct = (patch: Partial<FinishedProduct>) => update({ product: { ...pr, ...patch } });
  const infos = new Map(partASections(p, a).map((x) => [x.id, x]));
  const info = (id: PartASection) => infos.get(id)!;
  const setMaterial = (id: string, patch: Partial<MaterialRecord>) => update({ materials: p.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  const setNotRelevant = (id: PartASection, v: string) => setProduct({ notRelevant: { ...pr.notRelevant, [id]: v || undefined } });
  const notRelevant = (id: PartASection) => (
    <label className="f">Mark section {SECTION_TITLE[id]} not relevant: justification (it is carried into Part B for the assessor to validate)
      <textarea style={{ minHeight: 48 }} value={pr.notRelevant[id] ?? ''} onChange={(e) => setNotRelevant(id, e.target.value)} />
    </label>
  );

  // ---- 1. composition
  const cc = compositionCheck(pr.ingredients, p.concentrateShare);
  const setIng = (id: string, patch: Partial<ProductIngredient>) => setProduct({ ingredients: pr.ingredients.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const addIng = (i: Partial<ProductIngredient>) => setProduct({ ingredients: [...pr.ingredients, { id: newRecordId(), name: '', kind: 'other', func: '', ...i }] });

  // ---- 2. specs and stability
  const setSpec = (id: string, patch: Partial<SpecRow>) => setProduct({ specs: pr.specs.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const st = pr.stability;
  const setSt = (patch: Partial<typeof st>) => setProduct({ stability: { ...st, ...patch } });
  const setCp = (id: string, patch: Partial<StabilityCheckpoint>) => setSt({ checkpoints: st.checkpoints.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const sm = stabilityState(p);
  const ver = currentVersionRecord(p);

  // ---- 3. micro
  const mi = pr.micro;
  const setMi = (patch: Partial<typeof mi>) => setProduct({ micro: { ...mi, ...patch } });
  const mf = microFacts(p);
  const susceptible = a.formulaMaterials.filter((m) => m.type !== 'single' || /water|aqua/i.test(m.name)).map((m) => m.name);
  const draft = microDraft(pr.ethanolPercent, susceptible);
  const setResult = (organism: string, patch: { result?: string; date?: string }) => {
    const cur = mi.finishedProductResults.find((r) => r.organism === organism);
    const next = { id: cur?.id ?? newRecordId(), organism, result: '', date: '', ...cur, ...patch };
    setMi({ finishedProductResults: [...mi.finishedProductResults.filter((r) => r.organism !== organism), next] });
  };

  // ---- 4. packaging
  const setPack = (id: string, patch: Partial<PackagingComponent>) => setProduct({ packaging: pr.packaging.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const just = justifiedPresences(a);

  // ---- 5. use
  const u = pr.use;
  const setUse = (patch: Partial<typeof u>) => setProduct({ use: { ...u, ...patch } });
  const setMisuse = (k: MisuseKey, patch: { description?: string; warning?: string }) => setUse({ misuse: { ...u.misuse, [k]: { ...u.misuse[k], ...patch } } });

  // ---- 8. matrix
  const setCell = (cas: string, eid: string, patch: Partial<MatrixCell>) => {
    const cur = cellOf(pr.matrix, cas, eid);
    setProduct({ matrix: { ...pr.matrix, [cas]: { ...pr.matrix[cas], [eid]: { ...cur, ...patch } } } });
  };

  // ---- 9. effects
  const ef = pr.effects;
  const [newEff, setNewEff] = useState<Partial<UndesirableEffect>>({ serious: false });
  const [effErr, setEffErr] = useState<string[]>([]);
  const [sueKey, setSueKey] = useState(newRecordId);
  const addEffect = () => {
    const e = effectProblems(newEff);
    setEffErr(e);
    if (e.length) return;
    setProduct({ effects: { ...ef, entries: [...ef.entries, { ...(newEff as UndesirableEffect), id: newRecordId(), addedOn: today() }] } });
    setNewEff({ serious: false });
    setSueKey(newRecordId());
  };
  const since = effectsSince(ef.entries, p.snapshot?.date);

  const ifraIds = a.ifra.map((r) => ({ id: r.id, title: `${r.id.replace('IFRA_STD_', '')} ${r.title}` }));
  const years = effectsByYear(ef.entries);

  return (
    <>
      <h2>Finished product: records for Part A</h2>
      <p className="muted">{SECTION_BANNER} Decision 2013/674/EU, sections 3.1 to 3.10. Every section is PROVIDED when its records exist, NOT RELEVANT with a justification you write (the assessor repeats and validates it in Part B), or MISSING (it then appears in the unresolved list of every document). Attachments stay in this browser only.</p>
      {since.length > 0 && <div className="banner fail" role="alert">New undesirable effect since the review: {since.length} entr{since.length === 1 ? 'y was' : 'ies were'} added after the review was frozen on {p.snapshot!.date}. The assessor should look at the log.</div>}
      <div className="cards">
        {PART_ORDER.map((id) => <div key={id} className="card">{SECTION_TITLE[id]}<b>{STATE_LABEL[info(id).state].toLowerCase()}</b></div>)}
      </div>

      <Card info={info('A1')}>
        <h3 style={{ fontSize: 15 }}>Other ingredients of the finished product (Decision 3.1)</h3>
        <p className="muted">The concentrate is {(p.concentrateShare * 100).toFixed(2)} % of the finished product. List everything else, with its function and weight percent; ranges are not used unless justified.</p>
        {pr.ingredients.map((i) => (
          <div className="row" key={i.id} style={{ alignItems: 'end' }}>
            <Txt label="Ingredient" value={i.name} onChange={(v) => setIng(i.id, { name: v })} grow />
            <Pick label="Kind" value={i.kind} options={[{ id: 'ethanol', label: 'ethanol' }, { id: 'water', label: 'water' }, { id: 'other', label: 'other' }]} onChange={(v) => setIng(i.id, { kind: v ?? 'other' })} />
            <Txt label="Function" value={i.func} onChange={(v) => setIng(i.id, { func: v })} />
            <Txt label="% w/w" type="number" value={i.percent} onChange={(v) => setIng(i.id, { percent: num(v) })} />
            <Txt label="Supplier" value={i.supplier} onChange={(v) => setIng(i.id, { supplier: v })} />
            <button className="btn sec" onClick={() => setProduct({ ingredients: pr.ingredients.filter((x) => x.id !== i.id) })}>Delete {i.name || 'row'}</button>
          </div>
        ))}
        <div className="row">
          <button className="btn" onClick={() => addIng({})}>Add an ingredient</button>
          <button className="btn sec" onClick={() => addIng({ name: 'Denatured ethanol', kind: 'ethanol', func: 'solvent' })}>Add denatured ethanol</button>
          <button className="btn sec" onClick={() => addIng({ name: 'Water', kind: 'water', func: 'solvent' })}>Add water</button>
        </div>
        {cc.total !== undefined && <p className={cc.ok ? 'muted' : ''}>Concentrate {cc.concentratePercent.toFixed(2)} % + others {cc.othersPercent!.toFixed(2)} % = {cc.total.toFixed(2)} % w/w.</p>}
        {cc.problems.map((m) => <div key={m} className="banner warn">{m}</div>)}
        <div className="row">
          <Txt label="Ethanol content of the finished product (% w/w)" type="number" value={pr.ethanolPercent} onChange={(v) => setProduct({ ethanolPercent: num(v) })} />
          <Txt label="Source of the ethanol value" value={pr.ethanolSource} onChange={(v) => setProduct({ ethanolSource: v })} grow />
        </div>
        <p className="muted">This value is used by the microbiological section and by the CPNP data sheet.</p>
        <h3 style={{ fontSize: 15 }}>Function of each raw material</h3>
        {a.formulaMaterials.map((m) => <Txt key={m.id} label={`Function of ${m.name}`} value={m.func} onChange={(v) => setMaterial(m.id, { func: v })} />)}
        {notRelevant('A1')}
      </Card>

      <Card info={info('A2')}>
        <h3 style={{ fontSize: 15 }}>Raw material specifications (3.2.1, 3.4.1)</h3>
        <p className="muted">As the supplier gives them. The reference method is stated for each description.</p>
        {a.formulaMaterials.map((m) => (
          <div className="row" key={m.id} style={{ alignItems: 'end' }}>
            <b style={{ width: 160 }}>{m.name}</b>
            <Txt label={`Purity of ${m.name}`} value={m.spec?.purityText} onChange={(v) => setMaterial(m.id, { spec: { ...m.spec, purityText: v } })} />
            <Txt label={`Main impurities of ${m.name}`} value={m.spec?.impurities} onChange={(v) => setMaterial(m.id, { spec: { ...m.spec, impurities: v } })} grow />
            <Txt label={`Reference method for ${m.name}`} value={m.spec?.method} onChange={(v) => setMaterial(m.id, { spec: { ...m.spec, method: v } })} />
            <Txt label={`Certificate of ${m.name}`} value={m.spec?.certificate} onChange={(v) => setMaterial(m.id, { spec: { ...m.spec, certificate: v } })} />
          </div>
        ))}
        <h3 style={{ fontSize: 15 }}>Finished product specification (3.2.2)</h3>
        {pr.specs.map((r) => (
          <div className="row" key={r.id} style={{ alignItems: 'end' }}>
            <Txt label="Parameter" value={r.parameter} onChange={(v) => setSpec(r.id, { parameter: v })} list="spec-suggestions" />
            <Txt label="Limit" value={r.limit} onChange={(v) => setSpec(r.id, { limit: v })} />
            <Txt label="Reference method" value={r.method} onChange={(v) => setSpec(r.id, { method: v })} grow />
            <Txt label="Result" value={r.result} onChange={(v) => setSpec(r.id, { result: v })} />
            <Txt label="Date" type="date" value={r.date} onChange={(v) => setSpec(r.id, { date: v })} />
            <button className="btn sec" onClick={() => setProduct({ specs: pr.specs.filter((x) => x.id !== r.id) })}>Delete {r.parameter || 'row'}</button>
          </div>
        ))}
        <datalist id="spec-suggestions">{SPEC_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="row">
          <button className="btn" onClick={() => setProduct({ specs: [...pr.specs, { id: newRecordId(), parameter: '', limit: '', method: '', result: '', date: '' }] })}>Add a parameter</button>
          <button className="btn sec" onClick={() => setProduct({ specs: [...pr.specs, ...SPEC_SUGGESTIONS.filter((s) => !pr.specs.some((r) => r.parameter === s)).map((s) => ({ id: newRecordId(), parameter: s, limit: '', method: '', result: '', date: '' }))] })}>Add the usual parameters</button>
        </div>
        <h3 style={{ fontSize: 15 }}>Stability study (3.2.3)</h3>
        <p className="muted">The assessor sets the protocol; this records what was done. Physical stability is tested in an inert container and in the pack intended for the market.</p>
        <div className="row">
          <Txt label="Conditions" value={st.conditions} onChange={(v) => setSt({ conditions: v })} grow />
          <Txt label="Duration" value={st.duration} onChange={(v) => setSt({ duration: v })} />
          <Txt label="Start date" type="date" value={st.startDate} onChange={(v) => setSt({ startDate: v })} />
        </div>
        <Txt label="Containers: inert container and final pack" value={st.containers} onChange={(v) => setSt({ containers: v })} grow />
        {st.checkpoints.map((c) => (
          <div className="row" key={c.id} style={{ alignItems: 'end' }}>
            <Txt label="Checkpoint" value={c.label} onChange={(v) => setCp(c.id, { label: v })} />
            <Txt label="Date" type="date" value={c.date} onChange={(v) => setCp(c.id, { date: v })} />
            <Txt label="Result" value={c.result} onChange={(v) => setCp(c.id, { result: v })} grow />
            <button className="btn sec" onClick={() => setSt({ checkpoints: st.checkpoints.filter((x) => x.id !== c.id) })}>Delete {c.label || 'checkpoint'}</button>
          </div>
        ))}
        <button className="btn" onClick={() => setSt({ checkpoints: [...st.checkpoints, { id: newRecordId(), label: '', date: '', result: '' }] })}>Add a checkpoint</button>
        <div className="row">
          <span>Formula tested: {st.formulaVersion === undefined ? 'not linked' : `version ${st.formulaVersion}, hash ${st.formulaHash?.slice(0, 12)}`}</span>
          <button className="btn" disabled={!ver} onClick={() => setSt({ formulaVersion: ver!.number, formulaHash: ver!.hash })}>Link to the current saved version{ver ? ` (${ver.number})` : ''}</button>
          {!ver && <span className="muted">Save a formula version first (tab 8).</span>}
        </div>
        {STABILITY_MATCH_TEXT[sm] && <div className="banner fail" role="alert">{STABILITY_MATCH_TEXT[sm]}</div>}
        <Area label="Preservative efficacy study, if one was done" value={st.preservativeEfficacy} onChange={(v) => setSt({ preservativeEfficacy: v })} />
        <h3 style={{ fontSize: 15 }}>Date of minimum durability or period after opening</h3>
        <p className="muted">{DURABILITY_SOURCE}.</p>
        <div className="row">
          <Pick<DurabilityChoice> label="Choice" value={st.durability.choice} options={(Object.keys(DURABILITY_LABEL) as DurabilityChoice[]).map((k) => ({ id: k, label: DURABILITY_LABEL[k] }))} onChange={(v) => setSt({ durability: { ...st.durability, choice: v } })} />
          <Txt label="Value (for example 36 months)" value={st.durability.value} onChange={(v) => setSt({ durability: { ...st.durability, value: v } })} />
        </div>
        <Area label="Justification" value={st.durability.justification} onChange={(v) => setSt({ durability: { ...st.durability, justification: v } })} />
        {notRelevant('A2')}
      </Card>

      <Card info={info('A3')}>
        <p className="muted">{MICRO_SOURCE}.</p>
        <Pick<MicroCategory> label="Product category (Decision 3.3.2)" value={mi.category} options={MICRO_CATEGORIES.map((k) => ({ id: k, label: MICRO_CATEGORY_LABEL[k] }))} onChange={(v) => setMi({ category: v })} />
        <p>Ethanol content: {pr.ethanolPercent === undefined ? 'not recorded (section 1)' : `${pr.ethanolPercent} % w/w${mf.ethanolAbove20 ? `, above ${ETHANOL_LOW_RISK_ABOVE} %` : `, not above ${ETHANOL_LOW_RISK_ABOVE} %`}`}.</p>
        {mf.categoryMismatch && <div className="banner warn">{mf.categoryMismatch}</div>}
        {mi.category === 'low-risk' && mf.ethanolAbove20 && (
          <div className="row">
            <button className="btn" onClick={() => setMi({ justification: draft })} disabled={!draft}>Insert the draft justification</button>
            <span className="muted">The draft cites Decision 3.3.2 (1) and Notes of Guidance Appendix 9 p.148. It quotes no standard. Edit it; the assessor validates it in Part B.</span>
          </div>
        )}
        <Area label="Scientific justification (required in every category)" value={mi.justification} onChange={(v) => setMi({ justification: v })} />
        <Area label="Microbiological quality of the raw materials (3.3.1)" value={mi.rawMaterialNote} onChange={(v) => setMi({ rawMaterialNote: v })} />
        {(mi.category === 'other' || mi.category === 'single-use') && (
          <>
            <div className="banner warn">Challenge test and finished-product tests are needed for this category. Enter the results below against the limits of Table A.9 (NoG p.149).</div>
            {mi.category === 'other' && <Area label="Preservation challenge test: method and result" value={mi.challengeTest} onChange={(v) => setMi({ challengeTest: v })} />}
            {MICRO_LIMITS.map((l) => {
              const cur = mi.finishedProductResults.find((r) => r.organism === l.organism);
              return (
                <div className="row" key={l.organism} style={{ alignItems: 'end' }}>
                  <span style={{ width: 260 }}>{l.organism}<br /><span className="muted">children, eyes, mucous membranes: {l.sensitive}; other: {l.other}</span></span>
                  <Txt label={`Result for ${l.organism}`} value={cur?.result} onChange={(v) => setResult(l.organism, { result: v })} grow />
                  <Txt label={`Date for ${l.organism}`} type="date" value={cur?.date} onChange={(v) => setResult(l.organism, { date: v })} />
                </div>
              );
            })}
          </>
        )}
        <Area label="Good manufacturing practice: how it is followed" value={mi.gmpNote} onChange={(v) => setMi({ gmpNote: v })} />
        <p className="muted">{GMP_REFERENCE}</p>
        {notRelevant('A3')}
      </Card>

      <Card info={info('A4')}>
        <h3 style={{ fontSize: 15 }}>Packaging in contact with the product (3.4.3)</h3>
        {pr.packaging.map((c) => (
          <div key={c.id} style={{ borderBottom: '1px solid var(--line, #ccc)', paddingBottom: 8 }}>
            <div className="row" style={{ alignItems: 'end' }}>
              <Txt label="Component" value={c.component} onChange={(v) => setPack(c.id, { component: v })} list="pack-suggestions" />
              <Txt label="Material" value={c.material} onChange={(v) => setPack(c.id, { material: v })} />
              <Txt label="Supplier" value={c.supplier} onChange={(v) => setPack(c.id, { supplier: v })} />
              <Pick label="Light protection" value={c.lightProtection || undefined} options={[{ id: 'yes', label: 'yes' }, { id: 'no', label: 'no' }, { id: 'not-relevant', label: 'not relevant' }]} onChange={(v) => setPack(c.id, { lightProtection: v ?? '' })} />
              <button className="btn sec" onClick={() => setProduct({ packaging: pr.packaging.filter((x) => x.id !== c.id) })}>Delete {c.component || 'component'}</button>
            </div>
            <Txt label="Declaration: what the supplier states (or attach the file)" value={c.declarationNote} onChange={(v) => setPack(c.id, { declarationNote: v })} grow />
            <Attach label={`Packaging declaration file for ${c.component || 'component'}`} refKey={`prod-pack-${c.id}`} fileName={c.fileName} onSet={(r, n) => setPack(c.id, { fileRef: r, fileName: n })} onClear={() => setPack(c.id, { fileRef: undefined, fileName: undefined })} />
            <Area label="Migration or interaction evidence" value={c.migration} onChange={(v) => setPack(c.id, { migration: v })} />
          </div>
        ))}
        <datalist id="pack-suggestions">{PACKAGING_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="row">
          <button className="btn" onClick={() => setProduct({ packaging: [...pr.packaging, { id: newRecordId(), component: '', material: '', supplier: '', declarationNote: '', migration: '', lightProtection: '' }] })}>Add a component</button>
          <button className="btn sec" onClick={() => setProduct({ packaging: [...pr.packaging, ...PACKAGING_SUGGESTIONS.filter((s) => !pr.packaging.some((c) => c.component === s)).map((s) => ({ id: newRecordId(), component: s, material: '', supplier: '', declarationNote: '', migration: '', lightProtection: '' as const }))] })}>Add bottle, pump, cap and gasket</button>
        </div>
        <p className="muted">Impurities of each raw material are in section 2 (purity and main impurities).</p>
        <h3 style={{ fontSize: 15 }}>Traces of prohibited substances that the assessor justified (3.4.2)</h3>
        {just.length === 0 && <p className="muted">None: no Annex II presence or IFRA prohibition has been justified.</p>}
        {just.map((j) => (
          <div key={j.key}>
            <b>{j.label}</b>
            <Area label={`Evidence that the presence is technically unavoidable: ${j.label}`} value={pr.unavoidable[j.key]?.evidence} onChange={(v) => setProduct({ unavoidable: { ...pr.unavoidable, [j.key]: { evidence: v, alara: pr.unavoidable[j.key]?.alara ?? '' } } })} />
            <Area label={`ALARA statement: kept as low as reasonably achievable under good manufacturing practice: ${j.label}`} value={pr.unavoidable[j.key]?.alara} onChange={(v) => setProduct({ unavoidable: { ...pr.unavoidable, [j.key]: { evidence: pr.unavoidable[j.key]?.evidence ?? '', alara: v } } })} />
          </div>
        ))}
        {notRelevant('A4')}
      </Card>

      <Card info={info('A5')}>
        <Area label="Intended use" value={u.intended} onChange={(v) => setUse({ intended: v })} />
        <Area label="Reasonably foreseeable use" value={u.foreseeable} onChange={(v) => setUse({ foreseeable: v })} />
        {MISUSE_KEYS.map((k) => (
          <div className="row" key={k} style={{ alignItems: 'end' }}>
            <Txt label={`Misuse: ${MISUSE_LABEL[k]}`} value={u.misuse[k].description} onChange={(v) => setMisuse(k, { description: v })} grow />
            <Pick label={`Warning for ${MISUSE_LABEL[k]}`} value={u.misuse[k].warning} options={WARNING_OPTIONS} onChange={(v) => setMisuse(k, { warning: v })} />
          </div>
        ))}
        <h3 style={{ fontSize: 15 }}>Conditions of use (3.6 a to g)</h3>
        {([['productType', 'Product type'], ['area', 'Area of application'], ['amountPerApplication', 'Amount per application'], ['durationFrequency', 'Duration and frequency'], ['routes', 'Foreseeable routes of exposure'], ['targetGroup', 'Target group'], ['particleSize', 'Impact of particle size on exposure']] as const).map(([k, label]) => (
          <Txt key={k} label={label} value={u.conditions[k]} onChange={(v) => setUse({ conditions: { ...u.conditions, [k]: v } })} grow />
        ))}
        <Txt label="Packaging artwork: description or file name" value={u.artworkNote} onChange={(v) => setUse({ artworkNote: v })} grow />
        <Attach label="Packaging artwork or photograph" refKey="prod-artwork" fileName={u.artworkName} onSet={(r, n) => setUse({ artworkRef: r, artworkName: n })} onClear={() => setUse({ artworkRef: undefined, artworkName: undefined })} />
        <p className="muted">The documents refer to the file by name; they do not embed it.</p>
        {notRelevant('A5')}
      </Card>

      <Card info={info('A8')}>
        <p className="muted">One cell per substance and endpoint of section 3.8.2. A cell holds data with its source, or "not relevant" with a justification, or "addressed by an IFRA Standard", which only the assessor chooses and which needs the standard and a link to the certificate. The software ships no toxicity data. A cell that is incomplete counts as missing. Points of departure and margins of safety are in tab 4.</p>
        {a.mos.length === 0 && <p>No identified substances.</p>}
        {a.mos.map((r) => (
          <details key={r.cas}>
            <summary>{r.materials.join(' + ')} <span className="muted">· CAS {r.cas}</span></summary>
            {ENDPOINTS.map((e, i) => {
              const c = cellOf(pr.matrix, r.cas, e.id);
              const prob = cellProblem(c);
              return (
                <div key={e.id} className="row" style={{ alignItems: 'end' }}>
                  <label className="f" style={{ width: 280 }}>({i + 1}) {e.label} for {r.materials.join(' + ')}
                    <select value={c.state} onChange={(ev) => setCell(r.cas, e.id, { state: ev.target.value as CellState })}>
                      {(Object.keys(CELL_STATE_LABEL) as CellState[]).map((s) => <option key={s} value={s}>{CELL_STATE_LABEL[s]}</option>)}
                    </select>
                  </label>
                  {c.state === 'data' && <Txt label={`Source for endpoint ${i + 1}, ${r.cas}`} value={c.source} onChange={(v) => setCell(r.cas, e.id, { source: v })} grow />}
                  {c.state === 'not-relevant' && <Txt label={`Justification for endpoint ${i + 1}, ${r.cas}`} value={c.justification} onChange={(v) => setCell(r.cas, e.id, { justification: v })} grow />}
                  {c.state === 'ifra' && (
                    <>
                      <Txt label={`IFRA Standard for endpoint ${i + 1}, ${r.cas}`} value={c.ifraStandard} list="ifra-ids" onChange={(v) => setCell(r.cas, e.id, { ifraStandard: v })} />
                      <Txt label={`Link to the certificate for endpoint ${i + 1}, ${r.cas}`} value={c.certificateLink} onChange={(v) => setCell(r.cas, e.id, { certificateLink: v })} grow />
                    </>
                  )}
                  {prob && <span className="tag warn">{prob}</span>}
                </div>
              );
            })}
          </details>
        ))}
        <datalist id="ifra-ids">{ifraIds.map((i) => <option key={i.id} value={i.title} />)}</datalist>
        {notRelevant('A8')}
      </Card>

      <Card info={info('A9')}>
        <p className="muted">Decision 3.9. Serious effects are notified to the competent authority of the Member State without delay (Article 23); attach the form. The log does not make issued reports outdated; a banner shows entries made after a review was frozen.</p>
        <div className="row">
          <Txt label="Date of first sale" type="date" value={ef.firstSaleDate} onChange={(v) => setProduct({ effects: { ...ef, firstSaleDate: v || undefined } })} />
          <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={!!ef.noneReportedOn} onChange={(e) => setProduct({ effects: { ...ef, noneReportedOn: e.target.checked ? today() : undefined } })} /> No undesirable effect has been reported so far{ef.noneReportedOn ? ` (stated ${ef.noneReportedOn})` : ''}
          </label>
        </div>
        {years.length > 0 && <table><caption className="muted">Counts per year</caption><thead><tr><th>Year</th><th>Effects</th><th>Serious</th></tr></thead><tbody>{years.map((y) => <tr key={y.year}><td>{y.year}</td><td>{y.total}</td><td>{y.serious}</td></tr>)}</tbody></table>}
        {ef.entries.map((x) => (
          <div key={x.id} className="row" style={{ alignItems: 'center' }}>
            <span>{x.date}: {x.description}{x.batch ? ` (batch ${x.batch})` : ''}; {CAUSALITY_LABEL[x.causality]}; {x.serious ? `SERIOUS, notified ${x.notifiedOn ?? 'NOT NOTIFIED'}${x.notifiedFileName ? `, form ${x.notifiedFileName}` : ''}` : 'not serious'}</span>
            <button className="btn sec" onClick={() => setProduct({ effects: { ...ef, entries: ef.entries.filter((e) => e.id !== x.id) } })}>Delete entry of {x.date}</button>
          </div>
        ))}
        <h3 style={{ fontSize: 15 }}>Add an undesirable effect</h3>
        <div className="row" style={{ alignItems: 'end' }}>
          <Txt label="Date of the effect" type="date" value={newEff.date} onChange={(v) => setNewEff({ ...newEff, date: v })} />
          <Txt label="Description" value={newEff.description} onChange={(v) => setNewEff({ ...newEff, description: v })} grow />
          <Txt label="Batch" value={newEff.batch} onChange={(v) => setNewEff({ ...newEff, batch: v })} />
          <Pick<Causality> label="Causality" value={newEff.causality} options={CAUSALITY.map((c) => ({ id: c, label: CAUSALITY_LABEL[c] }))} onChange={(v) => setNewEff({ ...newEff, causality: v })} />
        </div>
        <div className="row" style={{ alignItems: 'end' }}>
          <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!newEff.serious} onChange={(e) => setNewEff({ ...newEff, serious: e.target.checked })} /> Serious</label>
          {newEff.serious && <Txt label="Date notified to the authority" type="date" value={newEff.notifiedOn} onChange={(v) => setNewEff({ ...newEff, notifiedOn: v })} />}
          {newEff.serious && <Attach label="Notification form" refKey={`prod-sue-${sueKey}`} fileName={newEff.notifiedFileName} onSet={(r, n) => setNewEff({ ...newEff, notifiedFileRef: r, notifiedFileName: n })} onClear={() => setNewEff({ ...newEff, notifiedFileRef: undefined, notifiedFileName: undefined })} />}
        </div>
        {effErr.map((m) => <div key={m} className="banner fail" role="alert">{m}</div>)}
        <button className="btn" onClick={addEffect}>Add to the log</button>
        {notRelevant('A9')}
      </Card>

      <Card info={info('A10')}>
        <Pick<'none-known' | 'performed'> label="Animal testing (Article 11(2)(e))" value={pr.other.animalTesting} options={[{ id: 'none-known', label: 'none known, from supplier declarations' }, { id: 'performed', label: 'performed (give details)' }]} onChange={(v) => setProduct({ other: { ...pr.other, animalTesting: v } })} />
        {pr.other.animalTesting === 'performed' && <Area label="Details of the animal testing, including for third countries" value={pr.other.animalDetails} onChange={(v) => setProduct({ other: { ...pr.other, animalDetails: v } })} />}
        <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={!!pr.other.animalConfirmedOn} onChange={(e) => setProduct({ other: { ...pr.other, animalConfirmedOn: e.target.checked ? today() : undefined } })} /> I checked this against the supplier declarations{pr.other.animalConfirmedOn ? ` (${pr.other.animalConfirmedOn})` : ''}
        </label>
        <Area label="Supplier safety assessments of fragrance compounds used (document, date)" value={pr.other.supplierAssessments} onChange={(v) => setProduct({ other: { ...pr.other, supplierAssessments: v } })} />
        <Area label="Other relevant information" value={pr.other.other} onChange={(v) => setProduct({ other: { ...pr.other, other: v } })} />
        {notRelevant('A10')}
      </Card>

      <Card info={info('A6')}><p>Exposure settings are in tab 4. The conditions of use of 3.6 are above, under section 5.</p>{notRelevant('A6')}</Card>
      <Card info={info('A7')}><p>The SED of each substance is in tab 4.</p>{notRelevant('A7')}</Card>

      <h3 style={{ fontSize: 15 }}>Free notes</h3>
      <Area label="Notes (not part of the input hash; they never make a document outdated)" value={pr.notes} onChange={(v) => setProduct({ notes: v })} />
    </>
  );
}

const PART_ORDER: PartASection[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'];
