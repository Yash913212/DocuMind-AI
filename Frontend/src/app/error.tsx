'use client';

export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <main className="legal-page" role="alert">
    <p className="eyebrow">DocuMind AI</p>
    <h1 className="heading-3">This page couldn’t load.</h1>
    <p>Please try again. If the problem continues, reload the page.</p>
    <button className="primary-button" onClick={retry}>Try again</button>
    <a className="text-link" href="/">Return home</a>
  </main>;
}
