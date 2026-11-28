import type { Metadata, Viewport } from 'next';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '../styles/brand.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'DocuMind AI | Engineering answers, grounded in evidence',
  description: 'Turn engineering manuals, tables, and drawings into source-linked answers. Inspect citations, compare document revisions, and explore connected knowledge with DocuMind AI.',
  icons: { icon: { url: '/assets/brand/documind-connected-page.png', type: 'image/png' }, apple: '/assets/brand/documind-connected-page.png' },
  openGraph: {
    title: 'Complex documents. Clear answers. | DocuMind AI',
    description: 'Engineering intelligence. Grounded in your documents.',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'DocuMind AI. Complex documents. Clear answers.' }],
  },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#2A2A2A' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body>{children}</body></html>;
}
