import { useEffect, useState } from 'react';
import { API_BASE } from '../config';
import { useUI } from '../context/UIContext';

export function OcrLanguageSelect({ disabled = false, compact = false }) {
  const { ocrLanguages, setOcrLanguages } = useUI();
  const [capabilities, setCapabilities] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/ocr/languages`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setCapabilities(data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const scripts = (capabilities?.models || []).filter(model => model.startsWith('script/') && !model.endsWith('_vert') && model !== 'script/Telugu');
  return <div className={compact ? 'text-xs' : 'my-3 text-sm'}>
    <label className="flex flex-wrap items-center gap-2">
      <span>Document language</span>
      <select aria-label="Document OCR language" value={ocrLanguages} onChange={event => setOcrLanguages(event.target.value)} disabled={disabled}
        className="rounded-lg border border-fog/30 bg-ink text-parchment px-2 py-1.5 max-w-full">
        <option value="auto">Auto · detect script</option>
        <option value="tel+eng">Telugu + English</option>
        <option value="eng">English</option>
        {scripts.map(script => <option key={script} value={`${script}+eng`}>{script.slice(7).replaceAll('_', ' ')} script + English</option>)}
      </select>
    </label>
    {!compact && <p className="mt-2 text-xs opacity-75">For scanned PDFs and images. Select a language for short or mixed-language text. Extracted content stays in its original language.</p>}
    {capabilities?.available === false && <p role="status" className="mt-2 text-xs">Multilingual OCR needs its local models installed on the document server.</p>}
  </div>;
}
