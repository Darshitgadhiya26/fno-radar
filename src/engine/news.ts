/** Marks headlines as good or bad with fixed words. No AI: the same headline always gets the same mark, and anyone can read why. */
export type Tone = 'very bad' | 'bad' | 'good' | 'neutral';
export interface News {
  title: string;
  text: string;
  link: string;
  /** Indian time in ms. */
  at: number;
  tone: Tone;
  word: string;
}

const VERY =
  /\b(frauds?|scams?|forger(y|ies)|defaults? on|defaulted on|insolvency|bankrupt\w*|money laundering|embezzl\w*|arrest(s|ed)?|raid(s|ed)?|sebi (bars?|bans?|penal\w*|fines?|probe|order|notice|action)|auditor (resigns?|quits?|steps down)|accounting (lapses?|irregularit\w+))\b/i;
const BAD =
  /\b(downgrad\w*|loss widens|net loss|(profit|revenue|sales|margins?|shares?|stock) (falls?|drops?|declines?|slips?|slumps?|tumbles?|plunges?|shrinks?|sinks?|cracks?)|misses|missed estimates|below estimates|cuts? (target|guidance|outlook)|lowers? (target|guidance|outlook)|weak (results?|demand|guidance|quarter)|lawsuit|recalls?|strike|shutdown|tax demand|show[- ]cause|penalt(y|ies)|fined|pledges? shares|stake sale|block deal|lower circuit|52-week low)\b/i;
const GOOD =
  /\b(upgrad\w*|(profit|revenue|sales|margins?|shares?|stock) (rises?|jumps?|surges?|soars?|gains?|grows?|climbs?|doubles?|rall(y|ies)|zooms?)|beats?|above estimates|raises? (target|guidance|outlook)|(wins?|bags?|secures?|receives?) [\w\s,.₹-]{0,40}\b(orders?|contracts?|projects?|approval)|strong (results?|demand|guidance|quarter)|record (profit|revenue|sales|high|orders?)|buyback|bonus issue|dividend|usfda (approval|nod)|expansion|52-week high)\b/i;

export function tone(title: string): { tone: Tone; word: string } {
  const hit = (r: RegExp) => title.match(r)?.[0] ?? '';
  const v = hit(VERY);
  if (v) return { tone: 'very bad', word: v };
  const b = hit(BAD);
  const g = hit(GOOD);
  // A headline with both sides says nothing clear
  if (b && g) return { tone: 'neutral', word: '' };
  return b ? { tone: 'bad', word: b } : g ? { tone: 'good', word: g } : { tone: 'neutral', word: '' };
}

/** Upstox's answer: headlines for each instrument key. Links that are not normal web addresses are dropped. */
export function readNews(d: unknown): Map<string, News[]> {
  const out = new Map<string, News[]>();
  for (const [key, list] of Object.entries((d ?? {}) as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const seen = new Set<string>();
    const a: News[] = [];
    for (const x of list as Record<string, unknown>[]) {
      const title = String(x?.heading ?? '').trim();
      const at = Number(x?.published_time);
      if (!title || !(at > 0) || seen.has(title)) continue;
      seen.add(title);
      const link = String(x?.article_link ?? '');
      a.push({
        title,
        text: String(x?.summary ?? '')
          .trim()
          .slice(0, 300),
        link: /^https:\/\//.test(link) ? link : '',
        at: at + 330 * 60000,
        ...tone(title),
      });
    }
    out.set(
      key,
      a.sort((p, q) => q.at - p.at),
    );
  }
  return out;
}
