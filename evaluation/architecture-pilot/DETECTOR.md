# Experiment 1: independent code-change detection

This read-only prototype operates on an explicitly selected local Git checkout and its project-specific Markdown folder. It is separate from the existing MCP implementation. It does not install hooks or poll real projects, send data to a model, modify notes, write to Git, or advance its baseline automatically.

## Try it on the fictional fixture

From the checkout, create two new disposable roots with pilot.mjs prepare (see README). With paths appropriate for your system, run:

```sh
node evaluation/architecture-pilot/detect.mjs init "/tmp/fictional-work/repos/Birch Relay" "/tmp/fictional-work/vault/Birch Relay" "/tmp/fictional-evidence/baseline.json"
node evaluation/architecture-pilot/pilot.mjs advance "/tmp/fictional-evidence"
node evaluation/architecture-pilot/detect.mjs scan "/tmp/fictional-work/repos/Birch Relay" "/tmp/fictional-work/vault/Birch Relay" "/tmp/fictional-evidence/baseline.json"
```

The detector does not access the hidden fixture answers. It queries repository state directly, compares commit trees and working-tree changes against the saved baseline, and scans only the registered project's note folder for literal source-path references. It returns a candidate note, heading and source line. Paths without supporting references are explicitly unmapped. A branch switch or dirty working tree is labeled; a commit is not proof that the code was deployed.

The explicit init action creates a fresh checkpoint file outside the source and note locations. Scan never updates it. Repeated scans therefore repeat outstanding changes; a future acknowledgment mechanism must advance only verified, reviewed work. Do not replace the checkpoint to suppress an unresolved finding.

## What the trial demonstrates

Run:

```sh
node --test evaluation/architecture-pilot/*.test.mjs
```

The detector checks exercise an actual external Git commit, unchanged repository, working-tree-only changes, repeated edits to an already-dirty file, staged/unstaged transitions, reversion, an unrelated untracked file, a staged rename, a branch switch, fenced note text and lookalike project isolation. Checks inspect actual paths, notes and Git state. They are deterministic component checks, not a live LLM evaluation. The test suite also includes the earlier fixture-driver checks.

## Limits and next decision

- Only literal existing source-file references are mapped; absent paths, function-only references and indirect dependencies are not reliably discovered. No semantic claim is made about whether a note is stale.
- The detector reads bounded changed-file content to hash it, not entire clean repositories. It scans notes on changed-state checks, not on idle checks. Very large changed files and notes cause a manual-review failure, not silent omission. Git history must be locally available; net tree diffs do not preserve intermediate commits whose changes were reverted.
- It assumes a stable checkout during the scan; simultaneous edits may invalidate the snapshot. Integration needs a revision recheck before authorizing edits, and durable unresolved-change tracking.
- No always-on service, timers, agent instruction injection, automatic updates, session capture or model-backed synthesis yet. Real project registration and permissions must be enforced by the existing Pamyat boundary before any integration. Do not use this with sensitive data.
- Next: evaluate path-reference mapping against varied notes (including missing references), compare with retrieval-based mapping, then test a constrained evidence-verification and surgical-note proposal path in live clients. Independently evaluate automatic session capture before choosing the capture backend.

This component is deliberately separate from production code. Its output is REVIEW_REQUIRED, not a successful memory update.
