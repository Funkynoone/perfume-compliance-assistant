import { LIMITATIONS } from './limitations';

export function LimitationsTab() {
  return (
    <>
      <h2>Known limitations</h2>
      <p className="muted">What this app does not check or cannot do. It is a drafting and screening aid for a person who is qualified to conclude. Where a point has detail, the section of docs/rules.md is named.</p>
      {LIMITATIONS.map((g) => (
        <section key={g.title} aria-labelledby={`lim-${g.title.replace(/\W+/g, '-')}`}>
          <h3 id={`lim-${g.title.replace(/\W+/g, '-')}`} style={{ margin: '18px 0 4px' }}>{g.title}</h3>
          <ul>
            {g.items.map((i) => <li key={i.text}>{i.text}{i.ref && <span className="muted"> (docs/rules.md section {i.ref})</span>}</li>)}
          </ul>
        </section>
      ))}
    </>
  );
}
