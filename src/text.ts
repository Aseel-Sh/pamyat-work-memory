/** Deterministic local lexical normalization; no semantic model or vocabulary service. */
const STOP = new Set(("a an and are as at be been being but by can could did do does doing for from had has have how i if in into is it its me my of on or our should that the their them then there these they this those to us was we were what when where which who why will with would you your please tell explain about decided resolved use uses work information previous tell" ).split(/\s+/));

export function normalize(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

export function tokens(text: string, stop = true): string[] {
  const split = text.normalize("NFKC")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([\p{Ll}\d])([\p{Lu}])/gu, "$1 $2");
  const words = split.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  // Include components of identifiers, never substring matching inside arbitrary words.
  return [...new Set(words.filter((w) => (!stop || !STOP.has(w)) && w.length > 1))];
}

export function escapeRegex(text: string): string { return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export function literalMatches(text: string, phrase: string): { start: number; end: number }[] {
  const expression = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(phrase)}(?![\\p{L}\\p{N}_])`, "giu");
  return [...text.matchAll(expression)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
}

export interface QueryPlan { terms: string[]; phrases: string[]; adjacent: string[]; }
export function planQuery(text: string): QueryPlan {
  const phrases = [...text.matchAll(/"([^"\n]+)"/g)].map((m) => normalize(m[1]));
  if ((text.match(/"/g)?.length ?? 0) % 2) throw new Error("Unclosed exact phrase quote.");
  const terms = tokens(text);
  return { terms, phrases, adjacent: terms.slice(0, -1).map((w, i) => `${w} ${terms[i + 1]}`) };
}
