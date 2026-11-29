// Which voice file plays for a dialog line. Pure.
// index: npc id -> { line or line start: file }. Exact match first, then the
// longest key the line starts with, so lines with a name or level still match.
export function voiceKey(index, npc, text) {
  const lines = index?.[npc];
  if (!lines || !text) return null;
  if (lines[text]) return lines[text];
  let best = null;
  for (const k of Object.keys(lines)) if (text.startsWith(k) && (!best || k.length > best.length)) best = k;
  return best ? lines[best] : null;
}
