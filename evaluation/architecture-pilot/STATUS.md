# Architecture investigation — checkpoint 2

## Observed results

The branch now has the fixture driver, independent read-only Git drift detector, and a separate lexical section-mapping experiment. Node 24.24.0 / Git 2.56.1 on the cloud Linux environment: eight component checks passed. The mapping experiment uses Node's bundled SQLite FTS5. In a real synthetic Git commit, removing a source reference made literal mapping miss the note; changed identifier terms located the relevant section. A separate case returned both historical and current notes rather than classifying either as correct. No semantic answer or edit was tested.

The candidate mapper accepts bounded changed-line text supplied by its caller. It creates an in-memory index for the explicitly selected project folder, uses identifier splitting and lexical ranking, and requires two literal overlapping terms before returning a candidate. Ranking still misses synonyms, indirect dependencies, ambiguous headings and undocumented features; this is not a robust semantic verifier. It is not wired to the detector or MCP in production. A real integration should reuse the existing retrieval implementation or a measured indexed alternative instead of building duplicate indexes unnecessarily.

Two real Codex CLI smoke launch attempts (read-only and workspace-write sandbox, ephemeral, low reasoning, fictional fixture) failed before a model response: in-process app-server initialization returned read-only file system (os error 30). No live agent behavior or token usage observed. The Windows Claude Code and Codex end-to-end trial remains UNVERIFIED. Do not bypass sandboxing or replay private logs to work around this.

## Automatic capture evaluation: narrow the next trial

Source/documentation review only, not installed:
- [AgentsView pinned configuration](https://github.com/kenn-io/agentsview/blob/d915c89f98403caa9e2fec3c7084bd121fd303ff/docs/configuration.md): explicitly configurable Claude/Codex scan roots, disable providers, optional model extraction and full-text search. Important limitation: even its transcripts-only archive mode can retain thinking text and embedded tool content. It is not a privacy guarantee. Do not enable default broad home-directory scanning; trial only with synthetic isolated homes. A versioned binary/source and privacy configuration need verification.
- [Agent LCM pinned README](https://github.com/Team-Volt/agent-lcm/blob/404ce3e6568d3ea80964695f57cc6f5131b64031/README.md): event archive and derived search index, documented Claude/Codex support and Claude import filtering; default global recall and setup scope would need explicit testing and restriction.
- Claude-Mem: automatic event capture plus model compression remains a reference for the producer/consumer architecture. Model-backed processing may consume plan usage and requires approval for workplace sources; a no-model archive is the first comparison arm.

Prefer evaluating existing importers against actual authorized fictional-session artifacts instead of writing a new fragile session parser. Compare coverage, exact provenance, project isolation, import deduplication/deletion, failed/aborted turns, compaction/restart and resource use. Test whether a project-scoped raw archive is enough for recall before adding a synthesis worker. Never collect private reasoning or unrelated sessions for the trial.

## Gate for next work

1. Reconcile the latest local MVP commits with the remote baseline before changing src or integrations.
2. Try the real client on an authorized separate fictional profile (Windows or another capable environment), not the actual workplace vault. Record client traces and evaluate with the pilot rubric.
3. Compare capture implementations and direct history baseline; exercise capture independent of explicit model save decisions.
4. If the evidence supports them, integrate only the selected detector + note candidate evidence flow and capture approach. Preserve the existing write/revision and permission boundaries.
5. Hold production readiness until actual note maintenance and fresh-session recall pass repeated, independent trials.

No production code, vault, account settings, or existing development branch was changed. This is a checkpoint, not a product acceptance result.
