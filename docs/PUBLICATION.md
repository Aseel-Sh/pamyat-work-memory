# Public publication audit

This publication preserves upstream commit
`21b5b43bf6a5b72d3d1cc159086094dde257177b` and adds one consolidated customized
implementation commit. It represents the completed Iteration 4.5 implementation
from local development commit `aeb9a28bbc277da173c7247c9171f31d7eea4c4c`.
Development commit references elsewhere in the historical iteration reports are
provenance labels; those private development commits are not reachable here.

## Sanitization and review

- Prepared in a separate checkout without rewriting the development branch.
- Replaced personal filesystem paths with generic `C:/Tools/Pamyat` and
  `C:/Work/Obsidian Vault` examples. No private username, email, organization or
  workspace name is required in the published content. Runtime paths remain
  configurable. The publication commit uses the publisher's GitHub noreply address.
- Reviewed all tracked files and every blob/commit reachable from the publication
  branch, including upstream. No actual credentials, private configs, signing
  keys, capture receipts/history, real vault contents, private environments,
  competitor checkouts or downloaded datasets are included.
- Secret-rejection tests intentionally contain clearly fictional credential values
  and an incomplete private-key header followed by fictional text. They are test
  vectors, not usable credentials or key material.
- Example project and work data are fictional: Aurora Lantern, Cedar Harbor,
  Quartz Orchard, Lyra Bridge, Aurora Loom and Nimbus Forge, with fictional people,
  contribution IDs, events and outcomes. Generated engineering data matches its
  frozen fictional generator; no employer notes or actual accomplishments were used.
- Public research results are explicitly separate from fictional work records.
  LongMemEval artifacts contain source/session IDs, supplied dates, rankings and
  numerical measurements, not conversations, questions, answers or copied dialogue.
  The source is MIT-licensed, with attribution and the full notice retained in
  `evaluation/iteration45/licenses/LongMemEval-MIT.txt`.
- No LoCoMo dataset material is redistributed. Its recorded license is metadata
  only. No Basic Memory AGPL source or competitor binaries are redistributed;
  benchmark adapters refer to separately acquired, pinned components.
- Upstream Apache-2.0 LICENSE, authorship and NOTICE attribution are preserved.
  Dependency licenses are not replaced by the project license.

## Verification in the sanitized checkout

- Production regression: 87 passed, zero failures/skips.
- Benchmark harness: six passed, zero failures/skips.
- Source/dependency/configuration/integration files match the completed development
  implementation. Changes are limited to publication documentation, generic paths
  and attribution notices. No new functionality or reporting iteration is added.
- Production package inspection excludes caches, private state, development
  benchmark infrastructure, third-party checkouts and downloaded datasets.

For the original publication, only `main` was intended for publication. The upstream `origin` remote is retained;
`publication` identifies the separate public repository. No force push, private
branch, tag, mirror push or original development-history push is used.

This review found no remaining publication blocker. Automated pattern scans are
not a proof that all possible confidential information can be recognized. Product
limitations and unverified real-Claude behavior remain in SECURITY.md and the
iteration reports; publication does not change those boundaries.

## Engineering memory MVP branch

The `codex/pamyat-mvp` release uses the previously published `main` as its parent. Its production source matches the audited MVP implementation. The release adds the Claude rule, fictional Markdown fixtures, and the MVP setup and audit. Local operator trial material and the private development history stay outside the published branch.

The release review checked the staged tree and the four commits in the existing public ancestry for common credential patterns, private paths and config files, tracked vault data, and non-noreply commit identities. The matches were a placeholder Windows profile path and synthetic test credentials. The Markdown fixtures represent fictional scenarios. Pattern checks complement inspection of the changed files.

On a clean Windows checkout, lockfile installation succeeded and all 156 tests passed. `npm audit --omit=dev` reported zero vulnerabilities. Native Claude Code 2.1.347 accepted the documented local registration and connected over stdio using an isolated configuration and fictional existing vault. The existing Markdown was byte-identical after the read-only check. The client check did not use a live model session or workplace data. See the [Windows MVP guide](MVP-SETUP.md).
