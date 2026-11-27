import type { LeafId, AtlasLeaf } from './atlasWalkthrough';

// Printed left-hand plates use the same coordinate system as the facing notes.
export function drawAtlasPlate(leaf: AtlasLeaf, step: LeafId): HTMLCanvasElement {
  const paper = document.createElement('canvas');
  paper.width = 640; paper.height = 880;
  const ink = paper.getContext('2d');
  if (!ink) return paper;
  const dark = '#2a2a2a', red = '#e10600';
  ink.fillStyle = '#dbd8d2'; ink.fillRect(0, 0, 640, 880);
  function text(label: string, x: number, y: number, font: string, color = dark) {
    ink!.fillStyle = color; ink!.font = font; ink!.fillText(label, x, y, 550);
  }
  function rule(x: number, y: number, endX: number, endY: number, color = dark) {
    ink!.strokeStyle = color; ink!.lineWidth = 3; ink!.beginPath();
    ink!.moveTo(x, y); ink!.lineTo(endX, endY); ink!.stroke();
  }
  text('DOCUMIND   /   SOURCE PLATE', 46, 72, '20px monospace'); rule(46, 99, 594, 99);
  if (step === 'revision' || step === 'versions') {
    text('Revision comparison', 46, 215, 'bold 50px Georgia');
    text('REVISION A   /   P.18', 46, 328, '23px monospace');
    text('80°C', 46, 454, 'bold 110px Georgia'); rule(48, 415, 280, 415, red);
    text('REVISION B   /   P.19', 46, 565, '23px monospace');
    text('90°C', 46, 698, 'bold 110px Georgia'); rule(48, 715, 280, 715, red);
  } else if (step === 'connections') {
    text('Connected passages', 46, 215, 'bold 50px Georgia');
    const nodes = [[150,375], [493,339], [506,628], [134,655]];
    for (const [x, y] of nodes) {
      rule(321, 482, x, y);
      ink.fillStyle = dark; ink.fillRect(x - 8, y - 8, 16, 16);
    }
    ink.fillStyle = red; ink.fillRect(298, 459, 46, 46);
    text('Pressure', 64, 340, '24px monospace'); text('Assembly', 429, 304, '24px monospace');
    text('Safety', 445, 685, '24px monospace'); text('Maintenance', 48, 712, '24px monospace');
  } else {
    const evidence = leaf.chapter.startsWith('Evidence') || leaf.chapter === 'Beyond the search bar';
    const workflow = leaf.chapter === 'Start with your sources';
    const title = evidence ? 'Trace the answer' : workflow ? 'Read with a source' : 'Inside the index';
    const labels = evidence ? ['Question', 'Matching passage', 'Cited answer'] :
      workflow ? ['Add a document', 'Ask a question', 'Inspect the citation'] : ['Source document', 'Indexed passages', 'Retrieved context'];
    text(title, 46, 215, 'bold 52px Georgia');
    labels.forEach((label, i) => {
      const y = 325 + i * 163;
      ink.lineWidth = 2; ink.strokeStyle = dark; ink.strokeRect(54, y, 532, 82);
      text('0' + (i + 1), 80, y + 53, 'bold 26px monospace', red);
      text(label, 148, y + 54, '36px Georgia');
      if (i < 2) { rule(320, y + 82, 320, y + 146, red); rule(310, y + 134, 320, y + 146, red); rule(330, y + 134, 320, y + 146, red); }
    });
  }
  rule(46, 789, 594, 789); text('RAG ATLAS   /   ILLUSTRATED EXAMPLE', 46, 830, '17px monospace');
  return paper;
}
