/** Small auditable lexical equivalences, not semantic inference. No learned/employer vocabulary. */
import { tokens } from "./text.js";
const groups = [
 ["send","sends","sent","deliver","delivers","delivery"],
 ["communicate","communicates","communication","traffic","transport"],
 ["fix","fixed","fixes","remedy","remedied","resolve","resolved","resolution","solution"],
 ["runtime","environment","requirements"], ["development","developer","develop","setup"],
 ["test","tests","testing","validate","validation","verification","verify"],
 ["prevent","prevents","avoid","avoids"], ["synchronized","synchronised","simultaneous"],
];
export function stem(word: string): string {
 if (/\d/.test(word) || word.length < 5) return word;
 if (word.endsWith("ies")) return word.slice(0,-3)+"y";
 if (word.endsWith("ing") && word.length>6) return word.slice(0,-3);
 if (word.endsWith("ed") && word.length>5) return word.slice(0,-2);
 if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0,-1);
 return word;
}
const equivalents = new Map(groups.flatMap(group => group.map(term => [stem(term),stem(group[0])] as const)));
const QUERY_FILLER = new Set(["required","recorded","documented","previously","useful","known","knowledge","locally","please","might"]);
export function lexicalTerms(text: string, query = false): string[] {
 return [...new Set(tokens(text).filter(t=>!query||!QUERY_FILLER.has(t)).map(t=>equivalents.get(stem(t))??stem(t)))];
}
export function termCounts(text: string): Map<string,number> {
 const counts=new Map<string,number>();
 for(const word of text.split(/\s+/))for(const token of lexicalTerms(word))counts.set(token,(counts.get(token)??0)+1);
 return counts;
}
