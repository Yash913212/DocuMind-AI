import { evidenceExamples } from '../data/evidenceExamples';
import './citation-trace.css';

const rows = [43, 74, 105];

export function CitationTrace({
  selected,
  onSelect,
  onReceiptHover,
}: {
  selected: number;
  onSelect?: (index: number) => void;
  onReceiptHover?: (hovered: boolean) => void;
}) {
  const passage = evidenceExamples[selected] ?? evidenceExamples[0];
  const route = (row: number) => `M114 ${row} H139 C162 ${row} 165 74 188 74 H209`;
  const interactivePages = Boolean(onSelect);
  const interactiveReceipt = Boolean(onReceiptHover);

  const handleKey = (event: React.KeyboardEvent, action?: () => void) => {
    if (!action) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  return (
    <figure className="citation-trace">
      <svg
        key={passage.page}
        viewBox="0 0 334 134"
        role="img"
        aria-label={`Sample retrieval. Page ${passage.page}, ${passage.source}, supports the answer ${passage.value}.`}
      >
        <g className="trace-pages">
          <path d="M8 18 95 8l11 105-87 9z" fill="#878787" />
          <path d="m13 10 84-5 8 110-86 5z" fill="#a3a3a3" />
          <path d="M20 8h84l10 10v103H20z" fill="#c0c0c0" />
          <path d="M104 8v11h10" fill="#8a8a8a" />
          {rows.map((row, i) => (
            <g
              key={row}
              className={interactivePages ? 'trace-page-hit' : undefined}
              role={interactivePages ? 'button' : undefined}
              tabIndex={interactivePages ? 0 : undefined}
              aria-label={interactivePages ? `Select ${evidenceExamples[i].label}, page ${evidenceExamples[i].page}` : undefined}
              onClick={interactivePages ? () => onSelect?.(i) : undefined}
              onKeyDown={interactivePages ? (e) => handleKey(e, () => onSelect?.(i)) : undefined}
            >
              {i === selected ? (
                <rect className="trace-selection" x="24" y={row - 11} width="85" height="22" rx="2" fill="#2a2a2a" />
              ) : (
                interactivePages && <rect x="24" y={row - 11} width="85" height="22" rx="2" fill="transparent" />
              )}
              <text x="30" y={row + 3} fill={i === selected ? '#fff' : '#323232'}>
                p. {evidenceExamples[i].page}
              </text>
              <path d={`M71 ${row - 3}h28m-28 5h19`} stroke={i === selected ? '#c0c0c0' : '#777'} />
            </g>
          ))}
        </g>
        {rows.map(row => (
          <path key={row} d={route(row)} fill="none" stroke="#666" strokeDasharray="2 4" />
        ))}
        <path
          className="trace-ink"
          d={route(rows[selected])}
          pathLength="1"
          fill="none"
          stroke="#e10600"
          strokeWidth="3"
        />
        <g
          className={`trace-receipt ${interactiveReceipt ? 'is-hoverable' : ''}`}
          tabIndex={interactiveReceipt ? 0 : undefined}
          onMouseEnter={interactiveReceipt ? () => onReceiptHover?.(true) : undefined}
          onMouseLeave={interactiveReceipt ? () => onReceiptHover?.(false) : undefined}
          onFocus={interactiveReceipt ? () => onReceiptHover?.(true) : undefined}
          onBlur={interactiveReceipt ? () => onReceiptHover?.(false) : undefined}
        >
          <rect className="trace-receipt-card" x="209" y="37" width="117" height="74" rx="4" fill="#c0c0c0" />
          <path d="M220 61h94" stroke="#989898" />
          <text x="220" y="54" fill="#444">
            ANSWER [1]
          </text>
          <text
            className="trace-value"
            x="219"
            y={passage.value.length > 8 ? '83' : '85'}
            style={passage.value.length > 8 ? { fontSize: '18px' } : undefined}
            fill="#2a2a2a"
          >
            {passage.value}
          </text>
          <text x="220" y="101" fill="#444">
            PAGE {passage.page}
          </text>
        </g>
      </svg>
    </figure>
  );
}
