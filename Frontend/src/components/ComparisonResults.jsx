import { changedParts } from '../utils/passageDiff';
import { useRef, useState } from 'react';
import './comparison-results.css';

const PAGE_SIZE = 8;
const list = value => Array.isArray(value) ? value : [];

function PagedList({ items, label, render, empty }) {
  const [page, setPage] = useState(0);
  const start = useRef(null);
  function showPage(next) {
    setPage(next);
    const list = start.current;
    if (!list) return;
    const reduce = list.closest('.workspace-motion-paused') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.focus({ preventScroll: true });
    list.scrollIntoView({ block: 'start', behavior: reduce ? 'instant' : 'smooth' });
  }
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  return <div ref={start} tabIndex={-1} className="comparison-list" role="group" aria-label={label}>
    {items.length ? items.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map(render) : <p className="comparison-empty">{empty}</p>}
    {pages > 1 && <nav className="comparison-pagination" aria-label={`${label} pages`}>
      <button className="studio-button" disabled={current === 0} onClick={() => showPage(current - 1)}>Previous</button>
      <span aria-live="polite">{current * PAGE_SIZE + 1}–{Math.min((current + 1) * PAGE_SIZE, items.length)} of {items.length}</span>
      <button className="studio-button" disabled={current === pages - 1} onClick={() => showPage(current + 1)}>Next</button>
    </nav>}
  </div>;
}

function Passage({ file, content, page, title, kind, matched, onInspect, counterpart }) {
  const [before, change, after] = counterpart && content ? changedParts(content, counterpart) : [content];
  const location = page ? 'Page ' + page : 'Inspect excerpt';
  return <article className={`comparison-passage${matched ? ' comparison-passage-match' : ''}`}>
    <header><strong title={file}>{file}</strong><button type="button" className="text-link" onClick={() => onInspect({ source: { document: file, page_number: page, text: content, section: title } })} aria-label={location + ' · ' + file}>{location}</button></header>
    {title && <p className="comparison-passage-title">{title}{kind && kind !== 'text' ? ` · ${kind}` : ''}</p>}
    <p key={content} className="comparison-excerpt">{matched ? <mark>{content}</mark> : <>{before}{change && <mark>{change}</mark>}{after}</>}{!content && 'No excerpt available.'}</p>
  </article>;
}

export function ComparisonResults({ result, onInspect }) {
  const [linked, setLinked] = useState(true);
  const columns = useRef([]);
  const updating = useRef(null);
  function syncScroll(event, side) {
    const from = event.currentTarget;
    const to = columns.current[1 - side];
    if (!linked || !to || from.scrollHeight <= from.clientHeight) return;
    if (updating.current === from) { updating.current = null; return; }
    const top = (to.scrollHeight - to.clientHeight) * from.scrollTop / (from.scrollHeight - from.clientHeight);
    if (Math.abs(top - to.scrollTop) > 1) {
      updating.current = to;
      to.scrollTop = top;
    }
  }
  const [view, setView] = useState('findings');
  const similarities = list(result.similarities), changes = list(result.changes);
  const onlyA = list(result.only_a), onlyB = list(result.only_b);
  const legacy = result.comparison_version !== 2;
  const unavailable = !legacy && result.relationship === 'unavailable';
  const unrelated = result.relationship === 'different';
  const passage = (file, item, index) => <Passage key={index} file={file} {...item} onInspect={onInspect} />;
  return <div className="comparison-results">
    <section className="comparison-summary" aria-label="Comparison summary">
      <span className="instrument-label">{unavailable ? 'CONTENT NEEDED' : unrelated ? 'NO MATCHING PASSAGES FOUND' : result.relationship === 'matching' ? 'MATCHING CONTENT' : 'COMPARISON RESULTS'}</span>
      <h2>{result.summary}</h2>
      {!legacy && <p>{result.passages_a} unique passages in A · {result.passages_b} unique passages in B</p>}
      {result.coverage_note && <p className="comparison-note">{result.coverage_note}</p>}
      {legacy && <p className="comparison-note">This saved comparison uses the older analysis. Compare these files again to check all indexed passages and view both files’ contents.</p>}
    </section>

    <div className="comparison-views" aria-label="Comparison view">
      <button className="studio-button" aria-pressed={view === 'findings'} onClick={() => setView('findings')}>Matches & differences</button>
      <button className="studio-button" aria-pressed={view === 'contents'} onClick={() => setView('contents')}>Contents side by side</button>
    </div>

    {view === 'findings' && !unavailable && !unrelated && <>
      <section aria-label="Matching portions" className="comparison-section">
        <h2>Matching portions <span>{similarities.length}</span></h2>
        <p>The following portions appear in both files.</p>
        <PagedList items={similarities} label="Matching portions" empty="No matching text was found. This does not prove the files have no related meaning." render={(item, i) => <div key={i} className="comparison-pair">
          <Passage file={result.doc_a} content={item.value_a || item.shared_value} page={item.page_a} title={item.item} matched onInspect={onInspect} />
          <Passage file={result.doc_b} content={item.value_b || item.shared_value} page={item.page_b} title={item.item} matched onInspect={onInspect} />
        </div>} />
      </section>
      <section aria-label="Different portions" className="comparison-section">
        <h2>Different portions <span>{changes.length}</span></h2>
        <p>Related passages with different wording or values. Compare the actual text in each file.</p>
        <PagedList items={changes} label="Different portions" empty={onlyA.length || onlyB.length ? 'No related passages were paired. Unmatched content is shown below.' : 'No paired textual differences were found.'} render={(item, i) => <div key={i} className="comparison-pair">
          <Passage file={result.doc_a} content={item.old_value || 'No corresponding passage in this file.'} counterpart={item.new_value} page={item.page_old} title={item.item} onInspect={onInspect} />
          <Passage file={result.doc_b} content={item.new_value || 'No corresponding passage in this file.'} counterpart={item.old_value} page={item.page_new} title={item.item} onInspect={onInspect} />
        </div>} />
      </section>
      {!legacy && (onlyA.length > 0 || onlyB.length > 0) && <section className="comparison-section" aria-label="Content without a match">
        <h2>Content without a match</h2>
        <p>These passages have no exact or closely worded counterpart in the other file.</p>
        <div className="comparison-pair comparison-columns">
          <div><h3>Only in A <span>{onlyA.length}</span></h3><PagedList items={onlyA} label="Only in A" empty="No unmatched passages in A." render={(p, i) => passage(result.doc_a, p, i)} /></div>
          <div><h3>Only in B <span>{onlyB.length}</span></h3><PagedList items={onlyB} label="Only in B" empty="No unmatched passages in B." render={(p, i) => passage(result.doc_b, p, i)} /></div>
        </div>
      </section>}
    </>}

    {(view === 'contents' || unrelated || unavailable) && <section className="comparison-section" aria-label="File contents side by side">
      <h2>Contents side by side</h2>
      <p>Columns show each file in source order. Scroll together by relative position within each visible page of excerpts.</p>
      <label className="comparison-sync"><input type="checkbox" checked={linked} onChange={event => setLinked(event.target.checked)} /> Link scrolling</label>
      <div className="comparison-pair comparison-columns">
        {[['A', result.doc_a, list(result.content_a)], ['B', result.doc_b, list(result.content_b)]].map(([side, file, items], index) => <div key={side}>
          <h3>File {side} · {file}</h3>
          <div className="comparison-reader" role="region" aria-label={'File ' + side + ' excerpts'} tabIndex={0}
            ref={element => { columns.current[index] = element; }} onScroll={event => syncScroll(event, index)}>
          <PagedList items={items} label={`File ${side} contents`} empty={legacy ? 'Run the comparison again to load this file’s contents.' : 'No readable indexed content. Upload or re-index this file.'} render={(p, i) => passage(file, p, i)} />
          </div>
        </div>)}
      </div>
    </section>}
  </div>;
}
