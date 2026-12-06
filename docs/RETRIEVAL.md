# Iteration 2: evidence-grounded lexical retrieval

This iteration retrieves documented passages for Claude to synthesize. It does
not answer questions, infer facts, assign truth/confidence probabilities, or
claim semantic understanding. Everything runs locally with the existing Node
runtime and dependencies.

## MCP interfaces

Legacy unconfigured mode retains seven tools: `search`, `read`, `write`, `link`, `log`,
`lint`, `projects`. Iteration 3 adds `capture`, `review`, `apply` in configured
mode. Iteration 4.6 removes configured `write`/`log` and rename exposure and adds
read-only `contributions`, resulting in nine configured tools. Iteration 5 adds
read-only `professional`, bringing the current configured total to ten. Existing `search`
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

- `status`: `ok`, `weak_candidates`, `insufficient_evidence`, or `ambiguous_project`; `message`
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
   within a candidate section/title context. Stemming and conservative local
   synonym equivalences are transparent rules, not a model service.
4. Segment ATX/setext Markdown headings with their nested heading ancestry,
   excluding code-fence headings. Sections do not overlap. Ordinary prose,
   lists and fenced code remain source data. A window keeps adjacent lines and
   lists around matching content rather than the start of a long unrelated note.
5. Generate candidates with one local anchor, preserving literal quoted constraints.
   Rank using in-memory BM25 with heading/title boosts, then separately classify
   evidence sufficiency using multiple anchors, constrained identifiers/phrases,
   or a rare single-term query. Small auditable stemming/synonym groups live in
   `src/lexical.ts`; they do not establish semantic truth.
6. Return strong candidates in `results`. When none exist, expose at most two
   bounded `weakCandidates` separately for inspection/clarification, never as
   factual answers. Preserve path/line ordering, conflict groups, limits,
   revisions and mirrored-passage collapse.

Project membership precedence: managed-record Projects, explicit page projects,
configured `projects[].folders`, then title/section/body inference. Explicit arrays
support several projects; unknown explicit values do not fall back to mentions.
Longest names beat embedded shorter names. Overlapping folder mappings union.
Related traversal remains opt-in and labeled. Legacy inference can still mistake
an incidental unique body mention for membership. This is relevance, not an access
boundary; use explicit metadata when reliable scope matters.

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

## Iteration 4.6 source fidelity

Managed records split retrieval windows to retain their own project/evidence
associations. Evidence labels give actual record line spans; mixed overlaps are
explicit. Blank lines, indentation, fences and long truncated lines retain exact
source spans, with partial-line truncation flagged. Exact lines do not prove query
sufficiency. See [measurements and limitations](ITERATION-4.6.md).
