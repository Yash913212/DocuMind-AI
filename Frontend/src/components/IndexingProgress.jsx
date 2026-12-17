const labels = {
  uploading: 'Sending file', upload: 'Receiving file', analyzing: 'Reading document and checking text',
  extracting: 'Extracting passages', vision: 'Inspecting figures', embedding: 'Building search index',
  saving: 'Saving index',
};

export function IndexingProgress({ progress }) {
  const percent = Math.min(99, Math.max(0, Math.round(progress.percent || 0)));
  const step = [['uploading', 'upload'], ['analyzing', 'extracting', 'vision'], ['embedding', 'saving']].findIndex(group => group.includes(progress.phase));
  return <div className="indexing-progress" role="status">
    <div><strong><i className="index-book" aria-hidden="true" />{labels[progress.phase] || 'Processing document'}</strong><span>{percent}%</span></div>
    <progress aria-label="Document processing" max="100" value={percent} />
    {step >= 0 && <ol className="index-steps">{['Upload', 'Read', 'Index'].map((label, i) =>
      <li key={label} aria-current={i === step ? 'step' : undefined}>{i < step ? '✓ ' : ''}{label}</li>)}</ol>}
    {progress.detail && <small>{progress.detail}</small>}
  </div>;
}
