import { useEffect, useState } from 'react';
import './evaluation-panel.css';

const percent = value => Number.isFinite(value) ? (value * 100).toFixed(1) + '%' : 'Unmeasured';

export function EvaluationPanel() {
  const [run, setRun] = useState(null);
  const [probes, setProbes] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/review-metrics.json', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.case_count && !controller.signal.aborted) setRun(data); })
      .catch(() => {});
    fetch('/review-probes.json', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.ocr && data?.comparison && !controller.signal.aborted) setProbes(data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const metrics = run ? [
    ['Retrieval recall', run.mean_retrieval_recall, 'Expected passage returned'],
    ['Citation target', run.citation_hit_rate, 'Expected passage cited'],
    ['Exact answer', run.exact_match_rate, 'Normalized answer and units'],
    ['Numeric match', run.numeric_exact_match_rate, run.numeric_case_count + ' numeric questions'],
    ['Measurement support', run.measurement_support_rate, run.measurement_claims + ' unit-bearing claims'],
    ['Token F1', run.mean_token_f1, 'Word overlap with reference'],
  ] : [];
  return <section className="evaluation-panel" aria-labelledby="evaluation-heading">
    <span className="instrument-label">LOCAL EVALUATION · SYNTHETIC DOCUMENTS</span>
    <h2 id="evaluation-heading">How well did answers hold up?</h2>
    {run ? <>
      <p>{run.case_count} questions · {run.library_cases} across the entire library · {run.mean_seconds.toFixed(2)} s per question on average</p>
      <div className="evaluation-scores">
        {metrics.map(([label, value, note]) => <div key={label}>
          <div>{label} <strong>{percent(value)}</strong></div>
          <div className="evaluation-track" aria-hidden="true"><i style={{ width: Number.isFinite(value) ? percent(value) : 0 }} /></div>
          <small>{note}</small>
        </div>)}
      </div>
      {probes && <p><strong>Separate checks · {new Date(probes.run_utc).toLocaleDateString()}</strong><br />
        {probes.comparison} comparison tests passed. {probes.ocr} bilingual OCR test passed on a synthetic JPEG and scanned PDF, checking selected words and numbers.</p>}
      <details>
        <summary>Languages and test method · {new Date(run.run_utc).toLocaleDateString()}</summary>
        {Object.entries(run.by_language).map(([lang, group]) => <p key={lang}>{lang === 'te' ? 'Telugu' : lang === 'en' ? 'English' : lang} · {group.cases} questions · {percent(group.mean_token_f1)} token F1</p>)}
        <p>Mean retrieval precision {percent(run.mean_retrieval_precision)} · Citation checks passed on {percent(run.citation_valid_rate)} of answers.</p>
        <p>This saved run covers technical questions on plain text. It includes direct field extraction and model answers. The scores measure this test set only. Image OCR, open-ended reasoning and comparison quality need separate checks.</p>
        <a href="/review-metrics.json" download>Download aggregate results</a>
      </details>
    </> : <p>No results loaded. Run <code>npm run review:benchmark</code> locally and reload to see scores.</p>}
  </section>;
}
