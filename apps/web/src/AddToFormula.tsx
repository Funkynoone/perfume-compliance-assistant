import { useState } from 'react';

/** Small inline form: dilution and weight, then a line is appended to the formula. A line needs a weight, so one is asked for. */
export function AddToFormula({ name, defaultDilution = 100, onAdd, label = 'Add to formula' }: { name: string; defaultDilution?: number; onAdd: (name: string, dilutionPercent: number, weightG: number) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [dil, setDil] = useState(String(defaultDilution));
  const [w, setW] = useState('');
  const d = Number(dil.replace(',', '.'));
  const g = Number(w.replace(',', '.'));
  const ok = d > 0 && d <= 100 && g > 0 && Number.isFinite(g);
  if (!open) return <button className="btn sec" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <span className="row" style={{ display: 'inline-flex', margin: 0 }}>
      <label className="f">Dilution %<input value={dil} onChange={(e) => setDil(e.target.value)} style={{ width: 70 }} /></label>
      <label className="f">Weight g<input value={w} onChange={(e) => setW(e.target.value)} style={{ width: 80 }} aria-label={`Weight in grams of ${name}`} /></label>
      <button className="btn" disabled={!ok} onClick={() => { onAdd(name, d, g); setOpen(false); setW(''); }}>{label}: {name.length > 30 ? `${name.slice(0, 30)}…` : name}</button>
      <button className="btn sec" onClick={() => setOpen(false)}>Cancel</button>
    </span>
  );
}
