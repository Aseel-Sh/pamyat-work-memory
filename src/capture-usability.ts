import { CaptureRequest, captureBlock } from './capture-model.js';
import { tokens } from './text.js';
import { LoadedPage } from './vault.js';

const CONTEXT_WORDS = new Set(['user','reports','reported','personally','observing','observed','observation','date','provided','unknown','not','all','records','practice','knowledge','information','fictional','evidence','status','procedure']);
function contentTerms(text:string, vocabulary:string[]) {
  const excluded = new Set([...vocabulary.flatMap(value => tokens(value)),...CONTEXT_WORDS]);
  return tokens(meaningfulContent(text)).filter(term => !excluded.has(term));
}

/** Candidate display/admission only. Raw notes remain authoritative for evidence. */
export function meaningfulContent(text: string): string {
  return text.replace(/^```pamyat-(?:goal|contribution)\s*\r?\n[\s\S]*?^```\s*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^(?:Evidence status|Implementation status|Captured at|Projects|Source type|Source reference \(submitted\)|Source revision|Change rationale \(submitted\)):.*$/gm, '')
    .replace(/^\*Evidence [^\n]*\*\s*$/gm, '')
    .replace(/^%%\s*$/gm, '').trim();
}

export function candidateMatches(text: string, query: string, vocabulary: string[]): boolean {
  const terms = contentTerms(query,vocabulary);
  const words = new Set(contentTerms(text,vocabulary));
  return terms.filter(term => words.has(term)).length >= 2;
}

export function candidateRelation(text:string, content:string, vocabulary:string[]): 'related'|'possible_duplicate' {
  const terms = contentTerms(content,vocabulary), words = new Set(contentTerms(text,vocabulary));
  const matched = terms.filter(term => words.has(term)).length;
  return matched >= 2 && matched / Math.max(1,terms.length) >= 0.65 ? 'possible_duplicate' : 'related';
}

/** Complete, deterministic convenient-policy baseline, independent of search ranking/caps. */
export function captureCandidatePages(pages: LoadedPage[], request: CaptureRequest, vocabulary: string[]): LoadedPage[] {
  const query = request.title + ' ' + request.content;
  return pages.filter(page => (page.relPath !== request.source?.note?.path || page.relPath === request.target?.path) &&
    candidateMatches(page.body, query, vocabulary)).sort((a,b) => a.relPath.localeCompare(b.relPath));
}

export function convenientReasons(request: CaptureRequest, ambiguous: boolean, large: boolean): string[] {
  const reasons: string[] = [];
  if (!['create', 'append_section', 'add_link', 'add_source', 'add_question'].includes(request.operation!)) reasons.push('existing knowledge change requires chat confirmation');
  if (request.goal || ['professional', 'report'].includes(request.category)) reasons.push('professional goals or saved reports require confirmation');
  if (request.conflict || request.suggestedRelationships.length) reasons.push('conflict or relationship change requires confirmation');
  if (ambiguous) reasons.push('possible duplicate or ambiguous target requires confirmation');
  if (large) reasons.push('large change requires confirmation');
  if (/\b(decision|replace[sd]?|supersed\w*|contradict\w*|instead|no longer|deprecated|attribution|reassign\w*|override|delete|remove|cancel\w*)\b/i.test(request.title + ' ' + request.content)) reasons.push('potentially consequential wording requires confirmation');
  return reasons;
}

/** Markers and their immediately following evidence lines stay byte-compatible. */
export function compactCaptureBlock(request: CaptureRequest, key: string, time: string, nativeBody?:string): string {
  if (nativeBody === undefined && JSON.stringify(request).includes('%%')) return captureBlock(request, key, time);
  if (nativeBody !== undefined && JSON.stringify({...request,content:undefined}).includes('%%')) throw new Error('Native provenance fields cannot contain Obsidian comment delimiters.');
  const full = captureBlock(request, key, time);
  const contentStart = full.indexOf('\n\n' + request.content + '\n', full.indexOf('<!-- pamyat:capture:'));
  const head = full.slice(full.indexOf('<!-- pamyat:capture:'), contentStart);
  const tail = full.slice(contentStart + request.content.length + 3).replace(`<!-- pamyat:end:${key} -->`, '');
  const links = tail.split('\n').filter(line => /^(?:Source note|Related note): \[\[/.test(line));
  return [nativeBody === undefined ? `## ${request.title}` : '', '', '%%', head, '%%', '', nativeBody ?? request.content,
    '', ...links, ...request.unresolvedQuestions.map(question => '- Unresolved: ' + question), '', '%%', tail.trim(), '%%', `<!-- pamyat:end:${key} -->`].join('\n');
}
