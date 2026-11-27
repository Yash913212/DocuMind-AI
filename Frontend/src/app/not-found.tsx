import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Page not found | DocuMind AI' };
export default function NotFound() {
  return <main className="legal-page"><a className="brand title-2" href="/">DocuMind<span>AI</span></a><p className="eyebrow caption-3">404 / Missing connection</p><h1 className="heading-1">This page isn’t<br />in the index.</h1><p className="body-3">The address may have changed. Let’s get you back to a known source.</p><a className="primary-button button-md" href="/">Back to DocuMind ↗</a></main>;
}
