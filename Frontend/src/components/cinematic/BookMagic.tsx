import { memo } from 'react';

// Fixed artwork keeps the same constellation when the reading step changes.
const sparks = Array.from({ length: 38 }, (_, index) => {
  const angle = index * 2.399963; // Golden angle spaces each layer around the spread.
  const radius = .87 + (index * 17 % 29) / 120;
  const x = 300 + Math.cos(angle) * 238 * radius;
  const y = 193 + Math.sin(angle) * 136 * radius;
  return index % 4 < 2
    ? <path key={index} transform={`translate(${x} ${y}) scale(${.46 + index % 5 * .16})`}
        d="M0 -12Q1 -1 9 0Q1 1 0 12Q-1 1 -9 0Q-1 -1 0 -12" />
    : <circle key={index} cx={x} cy={y} r={1 + index % 3 * .65} />;
});

export const BookMagic = memo(function BookMagic() {
  return <svg className="book-magic" aria-hidden="true" viewBox="0 0 600 380" preserveAspectRatio="none">
    <defs>
      <linearGradient id="atlas-light" x1="0" y1="1" x2="0" y2="0">
        <stop stopColor="#e10600" stopOpacity="0" />
        <stop offset=".28" stopColor="#f24d19" />
        <stop offset=".62" stopColor="#ffb473" />
        <stop offset="1" stopColor="#fffbe2" stopOpacity="0" />
      </linearGradient>
      <path id="atlas-orbit" pathLength="1" d="M295 316C138 349 -12 245 90 162S279 125 315 18" />
    </defs>
    {[0, 1].map(side => <g key={side} transform={side ? 'translate(600 0) scale(-1 1)' : undefined}>
      <g stroke="url(#atlas-light)" fill="none">
        <use href="#atlas-orbit" strokeWidth="8" opacity=".14" />
        <use href="#atlas-orbit" strokeWidth="1.8" />
        <use href="#atlas-orbit" strokeWidth="1" transform="rotate(8 300 290)" />
        <use href="#atlas-orbit" className="magic-trace" stroke="#fff8d7" strokeWidth="3" strokeLinecap="round" strokeDasharray=".003 .025 .075 .397" />
      </g>
    </g>)}
    <g className="magic-embers" fill="#fb632a">{sparks.slice(0, 18)}</g>
    <g className="magic-stars" fill="#fffbd1">{sparks.slice(18)}</g>
  </svg>;
});
