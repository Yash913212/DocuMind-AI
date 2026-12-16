import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { evidenceExamples } from '../../data/evidenceExamples';
import { connections, type LeafId, type ReadingState } from './atlasWalkthrough';

function Specimen({ step, reading }: { step: LeafId; reading: ReadingState }) {
  const node = connections[reading.node];
  const sample = evidenceExamples[step === 'connections' ? node.sample : step === 'ask' ? reading.question ?? 0 : reading.example] ?? evidenceExamples[0];
  if (step === 'reasoning') return <div className="ex-reason"><small>Evidence → conclusion</small><b>16 bar <em>at</em> 20°C</b><span>Operating conditions · p. 24</span></div>;
  if (step === 'structure' && reading.format === 1) return <div className="ex-text"><small>Startup checklist · p. 38</small><b>Open the inlet valve.</b><span>Prime the pump casing.</span></div>;
  if (step === 'structure' && reading.format === 2) return <div className="ex-outline"><small>Page structure · p. 24</small><b>Operating conditions</b><span>↳ Pressure limits table</span></div>;
  if (step === 'layers' && reading.layer === 1) return <div className="ex-citation inspecting"><small>Specification · p. 24</small><b>16 bar</b><span>Reference temperature · 20°C</span></div>;
  if (step === 'layers' && reading.layer === 2) return <div className="ex-text"><small>Figure caption</small><b>Centrifugal pump</b><span>Series CP · assembly drawing</span></div>;
  if (step === 'structure') return <div className="ex-table"><small>Operating conditions · p. 24</small><dl><dt>Limit</dt><dd>16 bar</dd><dt>Reference</dt><dd>20°C</dd></dl></div>;
  if (step === 'layers') return <div className="ex-drawing"><small>Drawing + caption</small><svg viewBox="0 0 180 60" fill="none" aria-hidden="true"><g stroke="currentColor"><path d="M9 31h29l12-12h27a21 21 0 1 1-1 24H49L38 34H9ZM81 14V6h31v11M102 33h44v-7h20v14h-20v-4h-44"/><circle cx="81" cy="32" r="13"/><path d="M15 53h141M32 48v9m103-9v9" strokeDasharray="3 3"/></g></svg><b>Pump assembly</b></div>;
  if (step === 'versions' || step === 'revision') return <div className={'ex-pair ' + (step === 'versions' || reading.highlights ? 'marked' : '')}><div><small>Rev A · p. 18</small><b>80°C</b></div><div><small>Rev B · p. 19</small><b>90°C</b></div></div>;
  if (step === 'local' || step === 'private') return <div className="ex-enclosure"><small>Local configuration</small><b>Ollama ↔ ChromaDB</b><span>Model and index on this machine</span></div>;
  if (step === 'library' || step === 'add') return <div className="ex-stack"><small>Library · indexed passages</small><b>Sample pump manual</b><span>Pages 12 · 24 · 38</span></div>;
  if (step === 'example' && reading.example === evidenceExamples.length) return <div className="ex-gap"><small>Evidence check</small><b>Part number missing</b><span>No supporting passage</span></div>;
  if (step === 'connections') return <div className="ex-network"><small>Assembly → {node.label}</small><b>{sample.source}</b><span>Sample manual · p. {sample.page}</span></div>;
  if (step === 'ask' && reading.question === null) return <div className="ex-question"><small>From the source</small><b>{evidenceExamples[0].question}</b></div>;
  if (step === 'questions') return <div className="ex-question"><small>Reader’s question</small><b>{reading.faq?.title ?? 'What can I upload?'}</b></div>;
  return <div className={'ex-citation ' + (step === 'example' && reading.inspecting ? 'inspecting' : '')}><small>{sample.source} · p. {sample.page}</small><b>{sample.value}</b><span>{sample.note}</span></div>;
}

export function BookExhibit({ step, reading, paused }: { step: LeafId; reading: ReadingState; paused: boolean }) {
  const reduced = useReducedMotion();
  const key = [step, step === 'structure' && reading.format, step === 'layers' && reading.layer, step === 'connections' && reading.node, step === 'example' && reading.example,
    step === 'example' && reading.inspecting, step === 'revision' && reading.highlights,
    step === 'ask' && reading.question, step === 'questions' && reading.faq?.title].join('/');
  const animated = !paused && !reduced;
  return <div className="book-extract" aria-hidden="true">
    <div className="extract-stem" />
    <AnimatePresence initial={false} mode="sync">
      <motion.div key={key} className="extract-slip"
        initial={animated ? { opacity: 0, x: -18, y: 8, rotateX: -12, rotateZ: -3, scale: .98 } : false}
        animate={{ opacity: 1, x: 0, y: 0, rotateX: 0, rotateZ: 0, scale: 1 }}
        exit={{ opacity: 0, x: animated ? 24 : 0, y: 0, rotateZ: animated ? 2 : 0 }}
        transition={{ duration: animated ? .44 : 0, ease: [.22, 1, .36, 1] }}>
        <Specimen step={step} reading={reading} />
      </motion.div>
    </AnimatePresence>
  </div>;
}
