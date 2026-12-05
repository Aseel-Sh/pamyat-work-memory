/** Fixed fictional corpus and relevance judgments; no work data. */
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Project } from "../config.js";

export const projects: Project[] = [
  { id: "aurora", name: "Aurora Lantern", aliases: ["Lantern Renewal"], abbreviations: ["ALN"], relationships: [{ type: "depends_on", target: "cedar" }] },
  { id: "cedar", name: "Cedar Harbor", aliases: ["Harbor Foundation"], abbreviations: ["CDH"], relationships: [{ type: "uses", target: "quartz" }] },
  { id: "quartz", name: "Quartz Orchard", aliases: ["Orchard"], abbreviations: ["QZO"], relationships: [] },
];
const fm = (project: string, extra = "") => `---\nprojects: [${project}]\n${extra}---\n`;
export const notes: Record<string, string> = {
  "Aurora/Architecture.md": fm("aurora", "date: 2026-09-03\n") + "# Aurora Lantern architecture\n\n## Request routing\nConfirmed: The gateway routes signed requests to the ledger worker.\n\n## Retry policy\nDecision: Use exponential backoff with jitter for transient gateway errors.\n- Retry only idempotent requests.\n- The maximum retry count is four.\n",
  "Aurora/Meetings/2026-09-10.md": fm("aurora", "date: 2026-09-10\n") + "# Weekly design review\n## Decisions\nDecision: Retain the audit ledger for ninety days. Approved by the fictional platform team.\n## Open questions\nUnresolved: Who owns the disaster recovery drill?\n## Planned work\nPlanned: Run the failover rehearsal in November.\n",
  "Aurora/Troubleshooting.md": fm("aurora") + "# Gateway incident\n## Symptom\nThe ledger worker returned HTTP 503 during token rotation.\n## Resolution\nCompleted: Clear the stale credential cache, then restart the gateway worker. This resolved the token rotation outage.\n## Hypotheses\nHypothesis: A lock convoy caused the initial latency spike; this remains unverified.\n",
  "Cedar/Architecture.md": fm("cedar") + "# Cedar Harbor architecture\n## Message routing\nThe queue router dispatches messages to durable consumers.\n## Retry policy\nDecision: Retry transient message errors with bounded exponential backoff.\n",
  "Cedar/Technical.md": fm("cedar") + "# Queue client implementation\n## refreshAccessToken\nThe refreshAccessToken function renews credentials before the session expires.\n## ConnectionPool.ts\nConnectionPool.ts implements lease_timeout and releaseConnection.\n## Dead letter queue\nConfirmed: Failed messages enter the dead letter queue after retries are exhausted.\n",
  "Cedar/Decisions/old.md": fm("cedar", "date: 2026-08-01\nevidence: superseded\nconflict_key: cedar-storage\nsuperseded_by: 'Cedar/Decisions/current.md'\n") + "# Storage selection\n## Decision\nSuperseded: Use SQLite for durable queue storage. This decision was replaced in October.\n",
  "Cedar/Decisions/current.md": fm("cedar", "date: 2026-10-01\nevidence: decision\nconflict_key: cedar-storage\n") + "# Storage selection\n## Decision\nDecision: Use PostgreSQL for durable queue storage. This supersedes [[Cedar/Decisions/old]].\n",
  "Cedar/Meetings/retention.md": fm("cedar", "date: 2026-10-02\nconflicts_with: ['Cedar/Meetings/security.md']\n") + "# Retention review\n## Decision\nDecision: Retain queue audit events for thirty days.\n",
  "Cedar/Meetings/security.md": fm("cedar", "date: 2026-10-03\nconflicts_with: ['Cedar/Meetings/retention.md']\n") + "# Security review\n## Decision\nDecision: Retain queue audit events for sixty days. Conflict with the retention review is unresolved.\n",
  "Quartz/Overview.md": fm("quartz") + "# Quartz Orchard\n## Architecture\nThe metrics collector aggregates histogram buckets using a fixed window.\n## Assumptions\nAssumption: Clock skew stays below one second.\n",
  "Aurora/Worklog.md": fm("aurora", "date: 2026-11-07\n") + "# Work log\n## Completed work\nCompleted: Deployed the ledger worker health checks.\n## Planned work\nPlanned: Add gateway circuit breaker telemetry counters.\n",
  "Knowledge/mTLS.md": "# Mutual TLS\n## Client certificates\nMutual TLS authenticates both peers using client certificates and server certificates.\n## Rotation\nRotate the leaf certificate before expiration.\n",
  "Knowledge/Identifiers.md": "# Identifier glossary\n## Request pipeline\nparseHTTPResponse validates the response envelope. The response_parser.ts file calls parse_http_response.\n",
  "Research/Speculation.md": fm("aurora") + "# Speculative design\n## Hypotheses\nHypothesis: A Bloom filter might reduce cache lookups. No experiment has confirmed the proposal.\n",
  "Aurora/Long.md": fm("aurora") + "# Platform handbook\n## Catering\n" + "The fictional team discusses lunch menus and seating plans.\n".repeat(350) + "\n## Circuit breaker\n### Recovery threshold\nDecision: The circuit breaker closes after three successful probes.\n- Wait ten seconds between probes.\n- Reopen on any failed probe.\n\n## Furniture\n" + "Desk layouts and office plants are unrelated.\n".repeat(350),
  "Other/Status.md": "# Independent status\nCompleted: Fictional garden inventory. No gateway work.\n",
  "Aurora/Status.md": fm("aurora") + "# Delivery status\nPlanned: Gateway canary rollout is scheduled after the rehearsal.\n",
  "Other/Incidental.md": "# Social calendar\nThe lunch invite mentions ALN and CDH. The team will discuss the menu and the event.\n",
  "Other/Common.md": "# What did we do\nThe team did the work in the room and asked how the thing was done.\n",
  "Personal/Excluded.md": "# ALN credential rotation\nFictional excluded sentinel EXCLUDED_FICTIONAL_ONLY.\n",
};

export interface EvaluationCase {
  query: string; project?: string; projects?: string[]; includeRelated?: boolean;
  expected: string[];
}
export const evaluation: EvaluationCase[] = [
  { query: "Why does ALN use exponential backoff with jitter?", expected: ["Aurora/Architecture.md"] },
  { query: '"dead letter queue"', expected: ["Cedar/Technical.md"] },
  { query: "How does Lantern Renewal route signed requests?", expected: ["Aurora/Architecture.md"] },
  { query: "What was decided about ALN audit ledger retention?", expected: ["Aurora/Meetings/2026-09-10.md"] },
  { query: "How was the ALN token rotation outage resolved?", expected: ["Aurora/Troubleshooting.md"] },
  { query: "Where is refresh_access_token explained for CDH?", expected: ["Cedar/Technical.md"] },
  { query: "What does ConnectionPool.ts do?", expected: ["Cedar/Technical.md"] },
  { query: "parse_http_response", expected: ["Knowledge/Identifiers.md"] },
  { query: "What is the Cedar Harbor storage decision?", expected: ["Cedar/Decisions/old.md", "Cedar/Decisions/current.md"] },
  { query: "CDH queue audit retention", expected: ["Cedar/Meetings/retention.md", "Cedar/Meetings/security.md"] },
  { query: "What is the ALN circuit breaker recovery threshold?", expected: ["Aurora/Long.md"] },
  { query: "What ALN work was completed on health checks?", expected: ["Aurora/Worklog.md"] },
  { query: "How do client certificates authenticate mutual TLS peers?", expected: ["Knowledge/mTLS.md"] },
  { query: "Which ALN hypotheses mention a Bloom filter?", expected: ["Research/Speculation.md"] },
  { query: "retry policy", projects: ["ALN", "CDH"], expected: ["Aurora/Architecture.md", "Cedar/Architecture.md"] },
  { query: "message routing", project: "ALN", includeRelated: true, expected: ["Cedar/Architecture.md"] },
  { query: "How does QZO aggregate histogram buckets?", expected: ["Quartz/Overview.md"] },
  { query: "ALN quantum flux capacitor calibration", expected: [] },
  { query: "What is the aardvark zebrafish protocol?", expected: [] },
  { query: "What did we do and how?", expected: [] },
  { query: "ALN CDH", expected: [] },
];

export async function createFixture(root: string, count = Object.keys(notes).length): Promise<void> {
  for (const [relative, content] of Object.entries(notes)) {
    await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true });
    await fs.writeFile(path.join(root, relative), content);
  }
  // Equal deterministic filler for each engine, ~1 KB/note, ordinary workplace prose.
  await fs.mkdir(path.join(root, "Archive"), { recursive: true });
  for (let i = Object.keys(notes).length; i < count; i++) {
    await fs.writeFile(path.join(root, "Archive", `note-${String(i).padStart(5, "0")}.md`),
      `# Fictional office record ${i}\n## Supplies\n` + "The team reviewed the stationery inventory and the room booking schedule.\n".repeat(14));
  }
}

export function quality(results: string[][]) {
  let recall = 0, precision = 0, returnedPrecision = 0, mrr = 0, negativeCorrect = 0;
  const positive = evaluation.filter((q) => q.expected.length).length;
  evaluation.forEach((q, i) => {
    const hits = results[i].slice(0, 5);
    if (!q.expected.length) { if (!hits.length) negativeCorrect++; return; }
    const correct = hits.filter((p) => q.expected.includes(p)).length;
    recall += correct / q.expected.length;
    precision += correct / 5; // fixed denominator, even when fewer than five returned
    returnedPrecision += hits.length ? correct / hits.length : 0;
    const rank = hits.findIndex((p) => q.expected.includes(p));
    if (rank >= 0) mrr += 1 / (rank + 1);
  });
  return { questions: evaluation.length, positiveQuestions: positive, recallAt5: recall / positive,
    precisionAt5: precision / positive, precisionOfReturnedAt5: returnedPrecision / positive, mrrAt5: mrr / positive,
    insufficientEvidenceAccuracy: negativeCorrect / (evaluation.length - positive) };
}
