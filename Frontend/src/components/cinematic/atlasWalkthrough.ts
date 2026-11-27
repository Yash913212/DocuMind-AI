import { evidenceExamples } from '../../data/evidenceExamples';

export type AtlasLeaf = { chapter: string; title: string; note: string };
export const atlasLeaves = {
  structure: { chapter: 'Inside the document', title: 'Read the whole table', note: 'A pressure value needs its unit, column heading, and operating conditions. Read them together.' },
  layers: { chapter: 'Inside the document', title: 'Look beyond the text', note: 'A drawing can show where a part sits. Its caption and the table beside it explain what it does.' },
  retrieval: { chapter: 'Inside the document', title: 'Follow the citation', note: 'A question brings matching passages into the answer. Open the citation to read the original page.' },
  versions: { chapter: 'Inside the document', title: 'Check the edition', note: 'Two revisions can give different limits. Keep each value beside the page and version it came from.' },
  local: { chapter: 'Inside the document', title: 'Choose the local path', note: 'With private mode configured, Ollama runs the model locally and ChromaDB holds the search index.' },
  library: { chapter: 'Inside the document', title: 'Start with one source', note: 'Add a manual to your library. Its passages become searchable and keep their source references.' },
  evidence: { chapter: 'Beyond the search bar', title: 'Where did this answer come from?', note: 'Choose a sample question. Follow its answer to the highlighted passage in the pump manual.' },
  example: { chapter: 'Evidence workspace', title: '', note: '' },
  reasoning: { chapter: 'Built for a deeper read', title: 'Read the number with its condition', note: 'The sample table pairs 16 bar with 20°C. That supports a pressure limit at that temperature. Check the derating table for other temperatures.' },
  revision: { chapter: 'Built for a deeper read', title: 'What changed?', note: 'In this example the limit moves from 80°C to 90°C. Switch the highlights on to compare the two editions.' },
  connections: { chapter: 'Built for a deeper read', title: 'What connects these pages?', note: 'Follow the lines from the pump assembly to its pressure limits, maintenance notes, and safety procedures.' },
  private: { chapter: 'Built for a deeper read', title: 'Where does the data go?', note: 'The local setup keeps model inference and retrieval on your machine. Check the configuration before adding sensitive sources.' },
  add: { chapter: 'Start with your sources', title: 'Which files do I have?', note: 'Start in the library. Add the manual or specification you want to ask about.' },
  ask: { chapter: 'Start with your sources', title: 'What does my manual say?', note: 'Try “Summarize this document” or ask for a specific value. Select the source you want the answer to use.' },
  verify: { chapter: 'Start with your sources', title: 'Where can I check that?', note: 'Open a citation. Read the passage in context and check that its units and conditions match your question.' },
  questions: { chapter: 'Before you begin', title: 'Looking for a detail?', note: 'Open a question to read about supported files, citations, comparisons, or the local setup.' },
} satisfies Record<string, AtlasLeaf>;

export type LeafId = keyof typeof atlasLeaves;
export const leafIds = Object.keys(atlasLeaves) as LeafId[];
export const insideLeaves: LeafId[] = ['structure', 'layers', 'retrieval', 'versions', 'local', 'library'];
export function readLeaf(id: LeafId, selected: number): AtlasLeaf {
  if (id !== 'example') return atlasLeaves[id];
  const example = evidenceExamples[selected];
  return { chapter: 'Evidence workspace · ' + example.label, title: example.detail, note: example.value + ' · ' + example.note + '. See “' + example.source + '” on page ' + example.page + ' of the sample manual.' };
}

export const connections = [
  { label: 'Pressure limits', sample: 0 },
  { label: 'Safety procedures', sample: 2 },
  { label: 'Pump assembly', sample: 1 },
  { label: 'Maintenance', sample: 2 },
] as const;
export const missingEvidence = {
  question: 'What is the replacement part number?',
  answer: 'These sample pages give operating limits and maintenance checks. They do not list a replacement part number. Add the parts catalogue to answer this question.',
};
export type ReadingState = { format: number; layer: number; example: number; node: number; highlights: boolean; question: number | null; faq: AtlasLeaf | null; inspecting: boolean };
export function selectedLeaf(step: LeafId, state: ReadingState): AtlasLeaf {
  const base = atlasLeaves[step];
  if (step === 'structure' && state.format === 1) return { ...base, title: 'Read the passage', note: 'The startup checklist keeps each instruction in sequence. Page 38 ties the text back to the pump manual.' };
  if (step === 'structure' && state.format === 2) return { ...base, title: 'Keep the page structure', note: 'A heading locates the section. A table identifies the parameter. The page reference keeps both together.' };
  if (step === 'layers' && state.layer === 1) return { ...base, title: 'Read the operating limit', note: 'The sample manual gives 16 bar at 20°C. Carry the reference temperature along with the number.' };
  if (step === 'layers' && state.layer === 2) return { ...base, title: 'Read the figure caption', note: 'A caption identifies the assembly pictured in a drawing. Keep it with the figure when reading the page.' };
  if (step === 'example' && state.example === evidenceExamples.length)
    return { chapter: 'Evidence workspace', title: 'A gap in the manual', note: missingEvidence.answer };
  if (step === 'example' && state.inspecting) {
    const e = evidenceExamples[state.example];
    return { chapter: 'Source inspector', title: e.source, note: 'Read page ' + e.page + ' beside the answer. ' + e.detail + ' · ' + e.value + '.' };
  }
  if (step === 'connections') {
    const node = connections[state.node], e = evidenceExamples[node.sample];
    return { chapter: base.chapter, title: node.label, note: 'In the sample manual, this connects to “' + e.source + '” on page ' + e.page + '. ' + e.note + '.' };
  }
  if (step === 'revision' && !state.highlights)
    return { chapter: base.chapter, title: 'Read the editions side by side', note: 'Revision A gives 80°C on page 18. Revision B gives 90°C on page 19. Turn on highlights to mark the change.' };
  if (step === 'ask' && state.question !== null) {
    const e = evidenceExamples[state.question];
    return { chapter: 'Questions from the sample manual', title: e.question, note: e.value + ' · ' + e.note + '. Source: ' + e.source + ', p. ' + e.page + '.' };
  }
  if (step === 'questions' && state.faq) return state.faq;
  return readLeaf(step, state.example);
}
