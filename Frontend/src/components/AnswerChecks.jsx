export function AnswerChecks({ evidence }) {
  if (!evidence || ['references', 'unavailable'].includes(evidence.status)) return null;
  const { conflicts, unsupported, matched } = evidence;
  return <details className="answer-checks" open={evidence.status !== 'matched'}>
    <summary>{conflicts.length ? 'Conflicting values' : unsupported.length ? 'Check the measurements' : 'Measurements found in cited text'} · {matched.length} matched</summary>
    {conflicts.map(({ source, value }, i) => <p key={i}>Source [{source}] gives {value}</p>)}
    {unsupported.length > 0 && <p>Unconfirmed in the cited excerpt · {unsupported.join(', ')}</p>}
    {matched.map(({ sources, value }, i) => <p key={i}>{value} · {sources.map(id => '[' + id + ']').join(' ')}</p>)}
    <small>Checks compare values and units with the cited text. Review the source for meaning and conditions.</small>
  </details>;
}
