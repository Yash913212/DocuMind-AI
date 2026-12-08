'use client';

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, background: '#2a2a2a', color: '#eee', fontFamily: 'system-ui, sans-serif' }}>
    <main role="alert" style={{ maxWidth: 560, margin: '12vh auto', padding: 24 }}>
      <p>DocuMind AI</p><h1>Something went wrong.</h1>
      <p>Try opening the page again.</p>
      <button onClick={retry} style={{ padding: '12px 20px', cursor: 'pointer' }}>Try again</button>
      <a href="/" style={{ marginLeft: 20, color: '#eee' }}>Return home</a>
    </main>
  </body></html>;
}
