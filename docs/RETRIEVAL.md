# Iteration 2: evidence-grounded lexical retrieval

This iteration retrieves documented passages for Claude to synthesize. It does
not answer questions, infer facts, assign truth/confidence probabilities, or
claim semantic understanding. Everything runs locally with the existing Node
runtime and dependencies.

## MCP interfaces

The seven existing tool names remain: `search`, `read`, `write`, `link`, `log`,
`lint`, `projects`. Iteration 3 adds `capture`, `review`, `apply` in configured
mode; legacy mode still exposes seven tools. Existing `search`
inputs (`query`, `project`, `type`, `tier`, `status`, `tag`, `limit`) and
programmatic `search`/`searchPages` result fields remain available.

`search` text content now contains a JSON retrieval response instead of the old
human-readable bullet list. Clients parsing the old text format should parse
the JSON `results` array. Standard MCP `content` text delivery is unchanged.
This intentional output-format change exposes provenance, uncertainty and
budget information without adding a parallel search tool.

Additional search inputs:

| Input | Behavior |
| --- | --- |
| `projects: string[]` | Union of explicitly selected projects; combines with singular `project`. Up to 20. |
| `includeRelated: boolean` | Off by default. Traverse configured outgoing directed relationships only when true. |
| `relatedDepth: number` | Default 1, capped by configured `maxRelatedDepth` (hard ceiling 3). |
| `maxPassagesPerNote` | Lower the configured per-note cap. |
| `maxExcerptChars` | Lower the configured excerpt cap. |
| `maxContextChars` | Lower the total serialized JSON character cap, minimum 2048. |
| `diagnostics: boolean` | Off by default. Include matched terms, lexical score components/reasons per passage. |

Query length is at most 2000 characters. Request sizes are capped by server
configuration; callers cannot raise the configured maxima. `limit` caps notes,
not passages. Old filter-only/empty-query listing remains possible, within the
new budgets. A stop-word-only nonempty question returns insufficient evidence.
Configured `maxResults` now provides a ceiling even if an old client requests
more; raise the server setting if that is appropriate for that client.

Search response:

- `status`: `ok`, `insufficient_evidence`, or `ambiguous_project`; `message`
  explains limitations. No weak-match answer is generated.
- `results`: ranked notes with the original id/title/type/tier/status/tags/path/
  score/snippet fields plus `passages` and `passagesTruncated`.
- Each passage: exact vault-relative `path`, nested `headings`, inclusive
  one-based `startLine`/`endLine` in the original file, `excerpt`, opaque
  `revision`, `truncated`/`partialLine`, documented `dates` and `evidence`,
  `projectMatches`, and optional diagnostics. Scores are lexical relevance.
- `projects`: directly selected/resolved ids, expanded related ids, actual
  `{from,type,target,depth}` edges used and `expansionTruncated`. Expansion is
  bounded by both project count and depth. Selection does not assert that every
  related project is relevant; textual query evidence is still required.
- `completeness`: whether every discovered allowed document could be read,
  skipped count, up to five sanitized path/reason issues and whether that list
  is truncated. A response can contain useful results and still be incomplete.
- `budget`: applied caps, exact serialized **UTF-16 character** count, a clearly
  labeled **estimate** of tokens (`chars / 4`), truncation and conflict omission.
  The cap covers the JSON tool text including diagnostics/metadata, not the MCP
  transport envelope. It is not an exact tokenizer count.

Full note reading remains `read({ids:["Work/Note.md"]})`. It returns text,
disambiguates filenames using paths, includes original body line offset and
filesystem mtime explicitly labeled as filesystem metadata. Iteration 3 also
returns a full-content 64-character revision bound to raw UTF-8 text and source
path, used for mandatory capture updates. Refresh older short revision tokens.
Missing event dates
are not filled with today's date. Full-note output is capped by
`maxContextChars`, with a truncation notice and expansion instructions.

Targeted expansion uses an additive alternative on the same `read` tool:

```json
{
  "passage": {
    "path": "Aurora/Architecture.md",
    "startLine": 12,
    "endLine": 16,
    "revision": "copy the opaque revision from search",
    "contextLines": 3,
    "maxChars": 2400
  }
}
```

Use `ids` or `passage`, not both. Expansion returns one passage as JSON,
requires lines within the current note body and rejects a supplied revision
after the document changes. Without a revision it reads the current file; use
a revision to guard against expanding stale citations. Context is limited to
20 additional lines each side; output remains bounded by the server context
cap. A giant individual line may be cut (`partialLine:true`). Source line
ranges identify the source, not a claim that a partial line was fully returned.

Examples of search arguments:

```json
{"query":"Why does ALN use exponential backoff with jitter?","diagnostics":true}
{"query":"\"dead letter queue\"","project":"CDH"}
{"query":"Where is refresh_access_token explained for Cedar Harbor?"}
{"query":"retry policy","projects":["ALN","CDH"]}
{"query":"message routing","project":"ALN","includeRelated":true}
{"query":"ALN quantum flux capacitor calibration"}
```

The last example should return insufficient evidence in the fictional fixture.
For Claude, ask: “Find the documented retry decision and cite the section,” or
“Retrieve both storage decisions, including superseded evidence; do not resolve
the conflict without sources.” Use search passages before requesting full notes.

## Ranking and project resolution

1. Resolve configured project names/ids/aliases/abbreviations anywhere in the
   question using case-insensitive literal word boundaries. Longer configured
   names take priority over embedded shorter names. Multiple inferred projects
   return an ambiguity result; explicitly supply `projects` for a cross-project
   question. Exact project vocabulary collisions remain configuration errors.
2. Remove unquoted project vocabulary from question terms after using it for
   scope. Quoted names remain exact phrase constraints. Explicit project inputs
   override inferred scope. Only explicit `includeRelated` enables outgoing
   breadth-first expansion; visited ids prevent cycles.
3. Normalize Unicode/case and split camelCase, PascalCase, snake_case,
   kebab-case, filenames and acronym boundaries. Remove common English question
   and stop words. No word-substring search, stemming service, embeddings or
   employer-specific terms. Literal double-quoted phrases are required matches
   within a candidate section/title context; unquoted adjacent terms gain a
   phrase bonus.
4. Segment ATX/setext Markdown headings with their nested heading ancestry,
   excluding code-fence headings. Sections do not overlap. Ordinary prose,
   lists and fenced code remain source data. A window keeps adjacent lines and
   lists around matching content rather than the start of a long unrelated note.
5. Require at least half the extracted terms and at least two terms for a
   multi-term question. A single very common corpus term is not enough on its
   own; quotes/listing provide an explicit alternative. Body-only project
   mentions are weaker than metadata/title/section matches.
6. Rank with coverage, local inverse document-frequency weights, title/alias/id,
   tags, headings and phrase bonuses. Require local evidence for multi-term
   questions rather than only repeated title words. Stable path/line tie-breaking
   replaces arbitrary or synthesized-date recency. Select capped per-note
   nonoverlapping passages and collapse mirrored/repeated excerpts. This is a
   heuristic lexical system and can miss paraphrases or return incidental
   matches (the evaluation retains one irrelevant secondary hit).

Project membership can be documented via a `projects` frontmatter string/array,
title/id/aliases/tags, section text or a weaker body mention. No frontmatter is
required. Metadata `projects` values can be canonical ids or configured names.
Relationships never replace query evidence and their labels do not invent
reverse edges or imply truth.

## Evidence and uncertainty

Labels are emitted only from recognized explicit headings, line prefixes or
`evidence` frontmatter (or recognized literal `status`/`type` values): confirmed/facts, decision, hypothesis, assumption,
unresolved/open questions, planned, completed, superseded and outdated.
The response records the label basis and a line for explicit line labels.
Ordinary prose receives no truth classification. Upstream `status:stable` and
file mtime are not confidence or evidence of a decision date.

Iteration 3 adds enclosing structured capture evidence: source-supported,
user-reported, reported verified findings, AI explanations, hypotheses and
unverified suggestions, plus a separate implementation state. Record bounds
carry that declared status through nested sections. Inherited confirmed-fact
headings or a body status line cannot promote an AI explanation to a confirmed
fact. These labels are still declarations/provenance, not independent truth
verification. Existing plain notes retain their explicit source labels.

Documented `date`, `decision_date`, `created`, `updated` values retain their
metadata basis; dates occurring in filenames/passages are labeled as such and
are not asserted to be verified event dates. Parser-generated defaults are
never used as evidence dates. No “newest means correct” rule exists.

For explicit conflict provenance, notes may declare:

```yaml
conflict_key: fictional-storage-selection
conflicts_with: ["Cedar/Meetings/security.md"]
superseded_by: "Cedar/Decisions/current.md"
evidence: superseded
```

`conflict_key` groups documents for **potential** conflict; it does not prove
that their statements contradict. `conflicts_with` uses exact vault-relative
`.md` paths and is treated bidirectionally for retrieval. Both allowed sources
are returned together, even when the counterpart lacks the query wording.
Scope/result/context limits that prevent the group fitting omit the group and
set `conflictSourcesOmitted`, rather than silently selecting one source.
`superseded_by` marks explicit supersession and keeps both sources together
when the target is an exact allowed, discovered `.md` path. It never triggers
an arbitrary file read or bypasses scope/exclusions. No natural-language contradiction detector or
external link/file loader was added. Undeclared contradictions may be missed.

## Configuration defaults

Add optional `retrieval` to local JSON; old configuration files remain valid.

| Setting | Default | Hard allowed range |
| --- | ---: | ---: |
| maxResults | 8 | 1–100 |
| maxPassagesPerNote | 2 | 1–10 |
| maxExcerptChars | 1200 | 160–12000 |
| maxContextChars | 16000 | 2048–100000 |
| maxFileBytes | 1000000 | 1024–10000000 |
| maxCacheBytes | 32000000 | 0–256000000 |
| maxRelatedDepth | 1 | 1–3 |
| maxRelatedProjects | 5 | 1–20 |

Cache accounting bounds retained source bytes plus 1024 bytes per document,
not exact JS heap allocation. Parsed metadata, token sets and runtime overhead
can use more memory; the benchmark reports actual process measurements.
`maxCacheBytes:0` disables document retention. Cache eviction has no disk writes.

## Performance design

The baseline measured about 1.87 seconds warm at 5000 notes. Iteration 2 retains
discovery and metadata checks on every request, but caches unchanged parsed
documents and their derived heading/token data. File signatures use device,
inode, size, mtime and ctime. Newly visible files are loaded; renamed/deleted/
newly excluded members are pruned. Symlink and exclusion checks happen before
cache use. Internal writes/deletes invalidate their entry. Sixteen concurrent
read workers replace unbounded fan-out. Files are size-checked and read through
a bounded buffer; a changed or incomplete read is rejected.

No persistent index, database, watcher, background worker or file migration is
needed for the measured scale. Read-only mode has no filesystem mutations.
Directory and metadata scanning remains O(number of files), so cold performance
and filesystem latency remain real limits. See [BENCHMARKS.md](BENCHMARKS.md)
for measured latency, memory, quality and reproducibility.
