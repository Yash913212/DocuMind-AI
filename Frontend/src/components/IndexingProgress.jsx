const labels = {
  uploading: 'Sending file', upload: 'Receiving file', analyzing: 'Reading document and checking text',
  extracting: 'Extracting passages', vision: 'Inspecting figures', embedding: 'Building search index',
  saving: 'Saving index',
};

export function IndexingProgress({ progress }) {
  const percent = Math.min(99, Math.max(0, Math.round(progress.percent || 0)));
  return <div className="indexing-progress" role="status">
    <div><strong>{labels[progress.phase] || 'Processing document'}</strong><span>{percent}%</span></div>
    <progress aria-label="Document processing" max="100" value={percent} />
    {progress.detail && <small>{progress.detail}</small>}
  </div>;
}
