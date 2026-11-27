'use client';
import { ArrowUpRight } from 'lucide-react';
import { insideLeaves } from './atlasWalkthrough';
const chapters = [
  { title: 'Traditional AI reads words. Engineering demands understanding.', text: 'Flatten a technical manual into plain text and its structure disappears. A value loses its unit. A diagram loses its context. The connection is the knowledge.', tags: ['Disconnected text', 'Lost relationships', 'Missing diagrams'] },
  { title: 'Every layer of information. Understood.', text: 'Bring text, tables, diagrams, and page layout back together. Understand the document as a structured source, with its original context close at hand.', tags: ['Text + tables', 'Diagrams + layout', 'Connected context'] },
  { title: 'Answers grounded in engineering evidence.', text: 'A question finds its way to relevant passages. Retrieved evidence forms the answer, and citations take you back to the source.', tags: ['Ask a question', 'Retrieve evidence', 'Inspect the source'] },
  { title: 'The right information. From the right revision.', text: 'Compare specifications across document versions. Inspect changed limits and instructions with references to both sources.', tags: ['Revision A', 'Changed specification', 'Revision B'] },
  { title: 'Your engineering knowledge. Under your control.', text: 'Private mode routes inference through local Ollama and storage through ChromaDB. Local models must be installed. Network isolation depends on your deployment.', tags: ['Local inference', 'Local storage', 'Your deployment'] },
  { title: 'The future of engineering knowledge begins here.', text: 'Return to the document. See an entire universe of connected understanding. Bring your first source and discover what is inside.', tags: ['Source', 'Context', 'Intelligence'] },
];
export default function KnowledgeStory({ secondHalf = false, format = 0, layer = 0, choose }: { secondHalf?: boolean; format?: number; layer?: number; choose?: (row: number, column: number) => void }) {
  return <section className="knowledge-story" id={secondHalf ? undefined : "architecture"} aria-label="Inside the document">
    <div className="story-chapters">{chapters.map((chapter, i) => (i >= 3) === secondHalf && <article className="story-chapter" data-atlas-step={insideLeaves[i]} key={insideLeaves[i]}>
      <span className="story-eyebrow">Inside the document · 0{i + 1} / 06</span><h2>{chapter.title}</h2><p>{chapter.text}</p>{i < 2 ? <div className="sample-types" role="group" aria-label="Inspect this sample page">{(i === 0 ? ['Table', 'Text', 'Page layout'] : ['Schematic', 'Specification', 'Caption']).map((label, j) => <button key={label} aria-pressed={(i === 0 ? format : layer) === j} onClick={() => choose?.(i, j)}>{label}</button>)}</div> : <ul>{chapter.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
      {i === 5 && <a href="/workspace/documents" className="primary-button">Enter DocuMind AI <ArrowUpRight size={18} /></a>}
    </article>)}</div>
  </section>;
}
