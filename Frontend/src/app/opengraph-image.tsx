import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
export const alt = 'DocuMind AI. Complex documents. Clear answers.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export default async function Image() {
  const font = await readFile(join(process.cwd(), 'node_modules/@fontsource/manrope/files/manrope-latin-600-normal.woff'));
  return new ImageResponse(<div style={{ display: 'flex', width: '100%', height: '100%', background: '#181818', color: '#f5f4f0', padding: 80, fontFamily: 'Manrope', flexDirection: 'column', justifyContent: 'space-between' }}><div style={{ display: 'flex', fontSize: 28, gap: 16, alignItems: 'center' }}><svg width="40" height="40" viewBox="0 0 28 28" fill="none"><path d="M4 5h9l11 9-11 9H4V5Zm5 0 11 9-11 9M4 14h20" stroke="#ff584b" strokeWidth="1.5" /></svg>DocuMind AI</div><div style={{ display: 'flex', flexDirection: 'column', fontSize: 82, letterSpacing: -4 }}><span>Complex documents.</span><span>Clear answers.</span></div><div style={{ display: 'flex', color: '#ff584b', fontSize: 20 }}>ENGINEERING INTELLIGENCE / GROUNDED IN EVIDENCE</div></div>, { ...size, fonts: [{ name: 'Manrope', data: font, weight: 600, style: 'normal' }] });
}
