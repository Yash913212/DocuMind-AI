// Whole words preserve combining marks, signs, and case-sensitive unit symbols.
// Limit memory for long table cells, where a single changed span is preferable.
export function changedParts(text, other) {
  const a = text.match(/\s+|\S+/gu) || [];
  const b = other.match(/\s+|\S+/gu) || [];
  let left = 0, right = 0;
  while (left < Math.min(a.length, b.length) && a[left] === b[left]) left++;
  while (right + left < Math.min(a.length, b.length) && a.at(-1-right) === b.at(-1-right)) right++;
  return [a.slice(0, left).join(''), a.slice(left, a.length - right).join(''), a.slice(a.length - right).join('')];
}
