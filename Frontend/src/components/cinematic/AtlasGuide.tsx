'use client';
import type { ReactNode } from 'react';
import { atlasLeaves, leafIds, selectedLeaf, type LeafId, type ReadingState } from './atlasWalkthrough';

const chapters = {
  anatomy: ['structure', 'layers', 'retrieval'],
  editions: ['versions', 'local', 'library'],
  evidence: ['evidence', 'example'],
  insight: ['revision', 'connections', 'private'],
  workflow: ['add', 'ask', 'verify', 'questions'],
} satisfies Record<string, LeafId[]>;

export function AtlasChapter({ name, step, reading, opening, children, onJump }: {
  onJump: (id: LeafId) => void; name: keyof typeof chapters; step: LeafId; reading: ReadingState; opening?: ReactNode; children: ReactNode;
}) {
  const group: LeafId[] = chapters[name];
  const index = leafIds.indexOf(step);
  const localStep = leafIds[Math.max(leafIds.indexOf(group[0]), Math.min(index, leafIds.indexOf(group[group.length - 1])))];
  const leaf = selectedLeaf(localStep, reading);
  const number = String(leafIds.indexOf(localStep) + 1).padStart(2, '0');
  return <div className="atlas-sequence">
    {opening && <div className="atlas-approach" data-camera-stop="reading-room" data-atlas-step="reasoning" id="capabilities">
      {opening}<div className="atlas-aperture" aria-hidden="true" /><p>{selectedLeaf('reasoning', reading).note}</p>
    </div>}
    <div className="atlas-chapter" data-camera-stop={name} data-choreography={name}>
    <aside className="atlas-guide" aria-label={leaf.chapter + ' reading notes'} data-leaf={localStep}>
      <div className="atlas-aperture" data-book-dock="reader"><i className="atlas-aura" aria-hidden="true" /></div>
      <div className="atlas-annotation" key={leaf.title}>
        <div className="atlas-byline"><span>{leaf.chapter}</span><span>{number} / {leafIds.length}</span></div>
        <h3>{leaf.title}</h3><p>{leaf.note}</p>
      </div>
      <nav aria-label={leaf.chapter + ' pages'} className="folio-tabs">
        <i aria-hidden="true" style={{ transform: 'translateX(' + group.indexOf(localStep) * 100 + '%)', width: (100 / group.length) + '%' }} />
        {group.map(id => {
          const label = atlasLeaves[id].title || 'Inspect the sample answer';
          const pageNumber = String(leafIds.indexOf(id) + 1).padStart(2, '0');
          return <button type="button" key={id} aria-current={localStep === id ? 'step' : undefined}
            title={label} aria-label={'Page ' + pageNumber + ' · ' + label} onClick={() => onJump(id)}>
            <span>{pageNumber}</span>
          </button>;
        })}
      </nav>
    </aside>
    <div className="atlas-sections">{children}</div>
  </div></div>;
}
