// Builds FAQ entries from the Q&A already written in a post (interview sections).
export function extractFaq(body: string, max = 8): { q: string; a: string }[] {
  const lines = body.split('\n');
  const clean = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim();
  const out: { q: string; a: string }[] = [];
  const push = (q: string, a: string) => {
    q = clean(q); a = clean(a);
    if (q.length > 10 && a.length > 25 && !/^\(?hint/i.test(a)) out.push({ q, a });
  };
  // Paragraph starting at line i (stops at blank line or a new heading/question)
  const para = (i: number) => {
    const p: string[] = [];
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) { if (p.length) break; else continue; }
      if (/^#{1,6}\s/.test(l) || /^\s*\*\*\s*(Q\d*[:.]|\d+[.)])/.test(l) || /^\s*\d+\.\s+\*\*/.test(l)) break;
      if (/^\*(Follow-up|Trap)/i.test(l) || /^\*\*(Follow-up|Trap)/i.test(l)) break;
      p.push(l.replace(/^[-*]\s+/, ''));
    }
    return p.join(' ');
  };
  const styleA = () => {
  const heads = lines.map((l, i) => [l, i]).filter(([l]) => /^###\s+\d+\.\s+/.test(l));
  if (heads.length >= 3) {
    for (const [h, i] of heads) {
      let ans = "", why = "", fix: string[] = [];
      for (let j = i + 1; j < lines.length && !/^#{1,3}\s/.test(lines[j]); j++) {
        const l = lines[j];
        if (/^\*\*Answer:\*\*/.test(l)) ans = l.replace(/^\*\*Answer:\*\*/, '');
        else if (/^\*\*Why it happens:\*\*/.test(l)) why = l.replace(/^\*\*Why it happens:\*\*/, '');
        else if (/^\*\*The fix:\*\*/.test(l)) { for (let k = j + 1; k < lines.length && /^\s*[-*]\s|^\s*$/.test(lines[k]); k++) if (lines[k].trim()) fix.push(lines[k].replace(/^\s*[-*]\s+/, '')); }
      }
      const a = ans || (why ? why + (fix.length ? ' Fix: ' + fix.join(' ') : '') : '');
      push(h.replace(/^###\s+\d+\.\s+/, ''), a);
    }
  }
  };
  const styleB = () => {
  let start = -1;
  for (let i = 0; i < lines.length; i++)
    if (/^#{2,3}\s+.*(interview)/i.test(lines[i]) && !/checklist|how to answer/i.test(lines[i])) { start = i; break; }
  if (start < 0) return;
  const level = lines[start].match(/^#+/)[0].length;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    const hm = l.match(/^(#+)\s/);
    if (hm && hm[1].length <= level) break;
    // "1.  **Question?** answer" (numbered list, inline answer)
    let m = l.match(/^\s*\d+\.\s+\*\*(.+?)\*\*\s*(.*)$/);
    if (m) { push(m[1].replace(/^\d+[.)]\s*/, ''), m[2] || para(i + 1)); continue; }
    // "**Q: Question?**" or "**1. Question?**" on its own line, answer below or inline
    m = l.match(/^\s*\*\*\s*(?:Q\d*[:.]|\d+[.)])?\s*(.+?)\s*\*\*\s*(.*)$/);
    if (m && /[?."”]$/.test(m[1].trim()) && !/^(Answer|Follow-up|Trap|Questions to practise)/i.test(m[1])) {
      push(m[1].replace(/^Q\d*[:.]\s*/, ''), m[2].trim() ? m[2] : para(i + 1));
    }
  }
  };
  styleB();
  if (out.length < 3) { out.length = 0; styleA(); }
  return out.slice(0, max);
}
