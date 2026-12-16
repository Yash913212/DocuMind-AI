// These checks compare text. They do not estimate model confidence.
export function matchingSentence(text, answer) {
  const clean = value => value.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim();
  const response = clean(answer || '');
  const sentences = (text || '').split(/(?<=[.!?।])\s+|\n+/u);
  return sentences.find(sentence => {
    const normalized = clean(sentence);
    return normalized.length >= 12 && response.includes(normalized);
  }) || '';
}

export function evidenceLabel(message) {
  if (!message.sources?.length) return 'No sources returned';
  if (message.content.includes('> Citation check:')) return 'Check citation references';
  const documents = new Set(message.sources.map(source => source.document));
  return documents.size === 1 ? '1 source file or reference' : `${documents.size} distinct sources`;
}

export function comparisonReport(result) {
  const sections = [result.doc_a + ' / ' + result.doc_b, result.summary, result.coverage_note];
  const add = (heading, rows) => {
    if (rows?.length) sections.push(heading, ...rows);
  };
  add('Matching passages', result.similarities?.map(row => row.shared_value || row.value_a));
  add('Differences', result.changes?.map(row => 'A   ' + row.old_value + '\nB   ' + row.new_value));
  for (const key of ['a', 'b']) {
    add('Only in ' + result['doc_' + key], result['only_' + key]?.map(row => row.content));
  }
  return sections.filter(Boolean).join('\n\n');
}

// Use the browser's local print / PDF output, with no markup from the document.
export function printReport(title, text) {
  const frame = document.createElement('iframe');
  frame.title = 'Print preview';
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;pointer-events:none';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.title = title;
  const heading = doc.createElement('h1');
  heading.textContent = title;
  const body = doc.createElement('div');
  body.textContent = text;
  body.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font:11pt/1.55 system-ui';
  doc.body.append(heading, body);
  const view = frame.contentWindow;
  view.onafterprint = () => frame.remove();
  view.focus();
  view.print();
  setTimeout(() => frame.remove(), 60000);
}
