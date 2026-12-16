/** Proposal-based single-note capture. Claude supplies reasoning; this validates mutations. */
import { promises as fs } from "node:fs";
import path from "node:path";
import { Vault, LoadedPage } from "./vault.js";
import { DEFAULT_CATEGORIES, resolveProject } from "./config.js";
import { captureSchema, CaptureRequest, Operation, canonical, hash, contentKey, alreadyPresent,
  capturePolicy, captureBlock, editExisting, EditSelectionError, isDirectEdit, readableDiff, selectSection, normalizedContent, HASH } from "./capture-model.js";
import { CaptureFailure, CaptureStore } from "./capture-store.js";
import { assertNoSecrets } from "./secrets.js";
import { retrievePages, revision } from "./retrieval.js";
import { parsePage, slugify } from "./frontmatter.js";
import { captureCandidatePages, candidateRelation, candidateMatches, meaningfulContent, convenientReasons, compactCaptureBlock } from "./capture-usability.js";
import { evidence, sections } from "./passages.js";
import { tokens } from "./text.js";
import { rebuildIndex } from "./index-file.js";
import { readGoalRecords } from "./goals.js";
import { readContributionRecords } from "./contributions.js";
import { withBookkeeping } from "./write-context.js";

export interface CaptureResult { status: string; message: string; [key: string]: unknown; }
interface Candidate { path: string; revision: string; snippet: string; evidence: string[]; relation?: "related"|"possible_duplicate"; }
interface SupportingRead { path: string; revision: string; }
export interface Proposal {
  version: 1; id: string; fingerprint: string; signature: string; request: CaptureRequest; path: string;
  expectedRevision: string | null; before: string | null; after: string; afterHash: string;
  captureKey: string; createdAt: string; expiresAt: string; policyHash: string;
  supportingReads: SupportingRead[]; candidates: Candidate[]; reviewReasons: string[]; automaticEligible: boolean;
}
interface Approval { id: string; fingerprint: string; approvedAt: string; expiresAt: string; mechanism: "local-terminal"; signature: string; }
interface Transaction {
  id: string; fingerprint: string; path: string; phase: "prepared" | "saved" | "complete" | "conflict";
  noteWritten: boolean | "unknown"; index: "pending" | "saved" | "failed" | "unused"; audit: "pending" | "saved" | "failed" | "unused";
  outcome?: string;
}
/** Test-only dependency injection; no environment variable or MCP fault controls. */
export interface CaptureHooks { phase?(phase: "prepared" | "temporary" | "before_replace" | "saved" | "catalog" | "audit", proposal: Proposal): Promise<void>; now?(): number; }

export class CaptureEngine {
  readonly store: CaptureStore;
  constructor(readonly vault: Vault, private hooks: CaptureHooks = {}) { this.store = new CaptureStore(vault); }
  get policy() { return capturePolicy(this.vault.options.capture); }
  private get direct(): boolean { return this.vault.options.capture?.mode === "direct"; }
  private now(): number { return this.hooks.now?.() ?? Date.now(); }

  private async guarded(action: () => Promise<CaptureResult>): Promise<CaptureResult> {
    try { return await action(); }
    catch (e) {
      if (e instanceof CaptureFailure) return { status: e.status, message: e.message };
      if (e instanceof EditSelectionError) return { status: "rejected", message: e.message };
      if (e instanceof Error && e.message.startsWith("Recognizable secret detected")) return { status: "rejected", message: e.message };
      return { status: "rejected", message: "Capture could not be safely validated or persisted. No submitted values are returned. Check the target and supplied fields. Use recovery only for a reported interrupted transaction." };
    }
  }

  private policyHash(): string {
    return hash(canonical({ root: this.vault.root, policy: this.policy, folders: this.vault.options.folders,
      projects: this.vault.options.projects, exclusions: this.vault.options.excludeFolders,
      index: this.vault.indexPath, log: this.vault.logPath, fileLimit: this.vault.limits.maxFileBytes }));
  }

  private async current(relative: string): Promise<LoadedPage | null> {
    await this.vault.validateNotePath(relative);
    this.vault.invalidate(relative);
    return this.vault.load(relative);
  }

  private async checkedReference(reference: SupportingRead & { headings?: string[] }): Promise<LoadedPage> {
    const page = await this.current(reference.path);
    if (!page || revision(page) !== reference.revision) throw new CaptureFailure("stale_revision", "A target or supporting source changed or is unavailable. Read it again and prepare a fresh proposal.");
    if (reference.headings) selectSection(page, reference.headings);
    assertNoSecrets(page.rawContent);
    return page;
  }

  private async loadProposal(id: string): Promise<Proposal> {
    if (!HASH.test(id)) throw new CaptureFailure("rejected", "Invalid proposal identifier.");
    const proposal = await this.store.read<Proposal>(`proposals/${id}.json`);
    if (!proposal) throw new CaptureFailure("rejected", "Proposal not found.");
    const { fingerprint, signature, ...body } = proposal;
    if (proposal.id !== id || hash(canonical(proposal.request)) !== id || fingerprint !== hash(canonical(body)) || !await this.store.verify({ ...body, fingerprint }, signature)) {
      throw new CaptureFailure("rejected", "Proposal integrity check failed; approval cannot authorize modified content.");
    }
    const denied=await this.store.read<{id:string;fingerprint:string;signature:string}>(`rejections/${id}.json`);
    if(denied) { const {signature,...payload}=denied; if(!await this.store.verify(payload,signature)||payload.fingerprint!==fingerprint) throw new CaptureFailure("rejected","Rejection receipt integrity failure."); throw new CaptureFailure("rejected","This exact proposal was rejected locally; it cannot be approved or applied."); }
    assertNoSecrets(proposal);
    await this.vault.validateNotePath(proposal.path);
    for (const source of [...proposal.supportingReads, ...proposal.candidates]) await this.vault.validateNotePath(source.path);
    return proposal;
  }

  private assertFresh(proposal: Proposal): void {
    if (Date.parse(proposal.expiresAt) <= this.now()) throw new CaptureFailure("expired", "Proposal expired. Review a fresh proposal using a new requestId.");
    if (proposal.policyHash !== this.policyHash()) throw new CaptureFailure("stale_revision", "Write policy or vault configuration changed; generate and review a fresh proposal.");
  }

  private async pending(except?: string): Promise<void> {
    for (const filename of await this.store.list("transactions")) {
      const tx = await this.store.read<Transaction>(`transactions/${filename}`);
      if (tx && tx.phase !== "complete" && tx.id !== except) throw new CaptureFailure("recovery_required", "An interrupted change needs local recovery before another note can be written.");
    }
  }

  async capture(input: unknown): Promise<CaptureResult> {
    return this.guarded(async () => {
      this.store.assertEnabled(); // read-only overrides even proposal/bookkeeping writes
      if (Buffer.byteLength(JSON.stringify(input) ?? "") > 100000) throw new CaptureFailure("rejected", "Structured capture input is too large.");
      assertNoSecrets(input);
      const parsed = captureSchema.safeParse(input);
      if (!parsed.success) throw new CaptureFailure("rejected", "Invalid structured capture fields. No submitted values returned or persisted.");
      const request = parsed.data;
      if (this.direct && (request.format !== "vault_native" || !request.target ||
        (request.operation !== "create" && request.operation !== "append_section" && !isDirectEdit(request.operation)) || request.contribution ||
        request.goal || request.suggestedRelationships.length || ["work_log", "professional", "report"].includes(request.category))) {
        throw new CaptureFailure("rejected", "Direct engineering capture requires a vault-native operation at an exact path. Professional records and registry changes are unavailable in this mode.");
      }
      if (!this.direct && request.operation === "replace_text") throw new CaptureFailure("rejected", "Exact text replacement is available in direct engineering mode.");
      if(/```pamyat-(?:contribution|goal)/i.test(JSON.stringify(request))) throw new CaptureFailure("rejected","Use structured professional fields, not embedded record fences in submitted text.");
      if(request.contribution && request.category!=="work_log") throw new CaptureFailure("rejected","Structured contributions require category work_log.");
      if(request.goal && (request.category!=="professional"||request.contribution)) throw new CaptureFailure("rejected","Goals require category professional and cannot mix contribution events.");
      if(request.goal && request.eventDate) {
        if(request.goal.date&&request.goal.date!==request.eventDate)throw new CaptureFailure("rejected","Goal event dates disagree.");
        request.goal.date=request.eventDate;
      }
      if(request.category==="meeting") parsePage(request.content,"submitted-source");
      if(request.contribution && request.eventDate) {
        if(request.contribution.dateRange || request.contribution.date&&request.contribution.date!==request.eventDate) throw new CaptureFailure("rejected","Contribution and submitted event dates disagree.");
        request.contribution.date=request.eventDate;
      }
      if (request.content.length > this.policy.maxContentChars || /<!--\s*pamyat:/i.test(JSON.stringify(request))) throw new CaptureFailure("rejected", "Capture content is oversized or contains reserved bookkeeping markers.");
      const categories = { ...DEFAULT_CATEGORIES, ...this.policy.categories };
      if (!Object.hasOwn(categories, request.category)) throw new CaptureFailure("rejected", "Unknown capture category; configure its mapping first.");
      request.projects = [...new Set(request.projects.map((name) => {
        const project = resolveProject(this.vault.options.projects ?? [], name);
        if (!project) throw new CaptureFailure("rejected", "Unknown project. Use projects to check registered names, or omit projects for an unregistered note.");
        return project.id;
      }))].sort();
      for (const relation of request.suggestedRelationships) {
        const project = resolveProject(this.vault.options.projects ?? [], relation.project);
        if (!project) throw new CaptureFailure("rejected", "Suggested relationship names an unconfigured project.");
        relation.project = project.id;
      }
      if (request.evidence === "source_supported" && !request.source?.reference && !request.source?.note) throw new CaptureFailure("rejected", "Source-supported capture requires a submitted reference or source-note revision. Use an unverified evidence status when information is missing.");
      if ((request.evidence === "verified_finding" || request.state === "verified") &&
        (!request.verification || !request.source || !(request.source.reference || request.source.note) || request.evidence !== "verified_finding")) {
        throw new CaptureFailure("rejected", "Verified findings require explicit reported verification and source provenance. AI explanations and assumptions cannot be promoted to verified facts.");
      }
      if (request.operation === "supersede" && request.state !== "implemented" && request.state !== "verified") throw new CaptureFailure("rejected", "A planned or unknown future change cannot supersede implemented knowledge. Append a planned decision update instead.");
      const implicitOperation = !request.operation;
      request.operation ??= "create";
      return this.store.locked(() => this.prepare(request, categories, implicitOperation));
    });
  }

  private async prepare(request: CaptureRequest, categories: Record<string, { type: string; folder?: string }>, implicitOperation = false): Promise<CaptureResult> {
    const id = hash(canonical(request));
    let requestAlreadyBound = false;
    if (request.requestId) {
      const previous = await this.store.read<{ id: string }>(`requests/${hash(request.requestId)}.json`);
      if (previous && previous.id !== id) throw new CaptureFailure("rejected", "requestId was already used for different content. Use a fresh requestId for a meaningful update.");
      requestAlreadyBound = !!previous;
    }
    const existing = await this.store.read<Proposal>(`proposals/${id}.json`);
    if (existing) {
      const proposal = await this.loadProposal(id);
      const transaction = await this.store.read<Transaction>(`transactions/${id}.json`);
      if (transaction?.phase === "complete") {
        if (this.direct && transaction.noteWritten) {
          const current = await this.current(proposal.path);
          if (!current || hash(current.rawContent!) !== proposal.afterHash) {
            return {status: "stale_revision", message: "This is a historical receipt. The saved path or content has changed. Inspect the current note before submitting a new request."};
          }
        }
        return this.receipt(transaction, true);
      }
      this.assertFresh(proposal);
      if (this.direct) return this.applyLocked(proposal);
      return this.preview(proposal, false);
    }
    await this.pending();
    const supportingReads: SupportingRead[] = [];
    let sourcePage: LoadedPage | undefined;
    for (const reference of [...request.relevantNotes, ...(request.source?.note ? [request.source.note] : [])]) {
      const page = await this.checkedReference(reference);
      supportingReads.push({ path: page.relPath, revision: revision(page) });
      if (reference === request.source?.note) sourcePage = page;
    }
    if (request.source?.excerpt && sourcePage) {
      const sourceText = request.source.note?.headings ? selectSection(sourcePage, request.source.note.headings).text : sourcePage.body;
      if (!normalizedContent(sourceText).includes(normalizedContent(request.source.excerpt))) throw new CaptureFailure("rejected", "Submitted source excerpt is not present in the claimed source section.");
    }
    const editing = this.direct && isDirectEdit(request.operation);
    const scan = editing ? {pages: [], issues: []} : await this.vault.scanPages();
    if (scan.issues.length) throw new CaptureFailure("rejected", "Retrieve-before-write scan is incomplete. Repair or explicitly exclude unreadable documents before capturing knowledge.");
    if(request.goal) {
      const g=request.goal,parsed=scan.pages.map(readGoalRecords);
      if(parsed.some(p=>p.issues.length))throw new CaptureFailure("rejected","Malformed goal records prevent reliable identity matching.");
      const all=parsed.flatMap(p=>p.entries),same=all.filter(e=>e.record.goal.id===g.id),exact=same.filter(e=>e.record.goal.eventId===g.eventId);
      if(exact.length){const matches=exact.every(e=>canonical(e.record.goal)===canonical(g)&&canonical(e.record.projects)===canonical(request.projects)&&e.record.evidenceStatus===request.evidence&&e.record.verification===request.verification&&canonical(e.record.source)===canonical(request.source)&&e.record.contentHash===hash(normalizedContent(request.content)));
        return {status:matches?"duplicate":"review_required",message:"Goal event already exists; compare it and use a new eventId for a revision.",path:exact[0].path};}
      if(same.length&&(!g.updateOf||!same.some(e=>e.record.goal.eventId===g.updateOf)))throw new CaptureFailure("rejected","Goal revisions require updateOf referencing an existing event of this goal.");
      if(!same.length&&g.updateOf)throw new CaptureFailure("rejected","Unknown previous goal event.");
      if(g.replaces===g.id||g.replaces&&!all.some(e=>e.record.goal.id===g.replaces))throw new CaptureFailure("rejected","Replacement must reference a different existing goal; review each goal separately.");
      if(g.replaces)for(const entry of all.filter(e=>e.record.goal.id===g.replaces))if(!supportingReads.some(r=>r.path===entry.path))supportingReads.push({path:entry.path,revision:entry.revision});
      if(same.length&&(!request.target||request.operation!=="append_section"||same.some(e=>e.path!==request.target!.path)))return {status:"review_required",message:"Append the goal revision to its existing exact note/revision.",candidates:same.map(e=>({path:e.path,revision:e.revision}))};
    }
    if(request.contribution) {
      const c=request.contribution, parsed=scan.pages.map(readContributionRecords);
      if(parsed.some(p=>p.issues.length)) throw new CaptureFailure("rejected","Malformed professional records prevent reliable identity matching; repair or exclude them first.");
      const records=parsed.flatMap(p=>p.entries),same=records.filter(e=>e.record.contribution.id===c.id);
      const exact=same.find(e=>e.record.contribution.eventId===c.eventId);
      if(exact) {
        const samePayload=canonical(exact.record.contribution)===canonical(c)&&canonical(exact.record.projects)===canonical(request.projects)&&exact.record.evidenceStatus===request.evidence&&exact.record.verification===request.verification&&exact.record.contentHash===hash(normalizedContent(request.content))&&canonical(exact.record.source)===canonical(request.source);
        return {status:samePayload?"duplicate":"review_required",message:samePayload?"This stable contribution event is already recorded.":"Event identity already exists with different fields; use a new eventId and updateOf to preserve history.",path:exact.path};
      }
      if(c.updateOf&&!same.some(e=>e.record.contribution.eventId===c.updateOf)) throw new CaptureFailure("rejected","updateOf must identify an existing event of this contribution.");
      if(same.length&&(!request.target||request.operation==="create"||same.some(e=>e.path!==request.target!.path))) return {status:"review_required",message:"Read the existing stable contribution note and submit an incremental target/revision.",candidates:same.map(e=>({path:e.path,revision:e.revision}))};
      const related=records.filter(e=>c.taskReference&&e.record.contribution.taskReference===c.taskReference&&e.record.contribution.id!==c.id);
      if(related.length&&!request.decisionReason)return {status:"review_required",message:"The task reference already appears under another identity. Compare before deciding this is separate work.",candidates:related.map(e=>({path:e.path,revision:e.revision}))};
    }
    const key = contentKey(request);
    const duplicate = !editing && scan.pages.find((page) => (page.relPath !== request.source?.note?.path || page.relPath === request.target?.path) && alreadyPresent(page, request, key));
    if (duplicate) return { status: "duplicate", message: "Exact knowledge is already present; no note or section was created.", path: duplicate.relPath };
    const query = request.title + " " + tokens(request.content).slice(0, 8).join(" ");
    const vocabulary = (this.vault.options.projects ?? []).flatMap(p => [p.id, p.name, ...p.aliases, ...p.abbreviations]);
    let candidates: Candidate[];
    const fullBaseline = this.direct || this.policy.mode === "convenient";
    if (editing) {
      candidates = [];
    } else if (fullBaseline) {
      // Bind all matching narrative evidence, not just a ranked/truncated search page.
      candidates = captureCandidatePages(scan.pages, request, vocabulary).map(page => ({
        path:page.relPath, revision:revision(page), snippet:meaningfulContent(page.body).replace(/^#+ .*$/gm, "").trim().slice(0,320),
        evidence:[...new Set(sections(page).flatMap(section => evidence(page,section).map(label => label.kind)))],
        relation:candidateRelation(page.body,request.content,vocabulary)
      }));
    } else {
      const retrieval = retrievePages(scan.pages, { query, projects: request.projects, limit: 5 }, this.vault.options.projects, this.vault.limits);
      candidates = [...retrieval.results, ...(retrieval.weakCandidates ?? [])].flatMap(hit => {
        const page = scan.pages.find(p => p.relPath === hit.relPath)!;
        if ((hit.relPath === request.source?.note?.path && hit.relPath !== request.target?.path) ||
          !candidateMatches(page.body, query, vocabulary)) return [];
        return [{ path: hit.relPath, revision: revision(page),
          snippet: meaningfulContent(page.body).replace(/^#+ .*$/gm, "").trim().slice(0, 320),
          evidence: [...new Set(hit.passages.flatMap(p => p.evidence.map(e => e.kind)))] }];
      });
    }
    // Search intentionally collapses mirrored excerpts for context efficiency;
    // mutation target selection must still expose their distinct source paths.
    const bodyKey = (page: LoadedPage) => normalizedContent(page.body.replace(/^\s*#{1,6}\s+.*$/gm, ""));
    const knownBodies = new Set(scan.pages.filter((page) => candidates.some((c) => c.path === page.relPath)).map(bodyKey));
    for (const page of scan.pages) if (candidates.length < 5 && page.relPath !== request.source?.note?.path &&
      !candidates.some((c) => c.path === page.relPath) && knownBodies.has(bodyKey(page))) {
      candidates.push({ path: page.relPath, revision: revision(page), snippet: meaningfulContent(page.body).slice(0,160), evidence: [] });
    }
    assertNoSecrets(candidates);
    for (const candidate of candidates) if (!supportingReads.some((read) => read.path === candidate.path)) supportingReads.push({ path: candidate.path, revision: candidate.revision });
    if (request.operation === "none") return { status: "no_change", message: "No mutation requested. Semantic comparison remains the submitter's responsibility.", candidates };
    const ambiguousCandidates = fullBaseline ? candidates.filter(c => c.relation === "possible_duplicate" || c.evidence.includes("potential_conflict")) : candidates;
    if ((implicitOperation && ambiguousCandidates.length) || (request.operation === "create" && ambiguousCandidates.length && !request.decisionReason)) {
      return { status: this.direct ? "needs_target" : "review_required", message: "Relevant notes are plausible targets. Read the candidates, compare semantically, and submit an exact target/revision or a reason for a separate note.", candidates };
    }
    const operation: Operation = request.operation!;
    const mapping = categories[request.category];
    const relative = request.target?.path ?? (mapping.folder !== undefined ? `${mapping.folder ? mapping.folder + "/" : ""}${slugify(request.title)}.md` : this.vault.defaultRelPath(mapping.type as Parameters<Vault["defaultRelPath"]>[0], slugify(request.title)));
    await this.vault.validateNotePath(relative);
    const target = await this.current(relative);
    if (operation === "create" && target) return { status: this.direct ? "needs_target" : "review_required", message: "The exact create target already exists. Read it before submitting a revision-validated addition.", candidates: [{ path: relative, revision: revision(target) }] };
    if (operation !== "create" && (!request.target?.revision || !target)) throw new CaptureFailure("stale_revision", "Existing-note changes require an exact target path and current full-content revision.");
    if (target && request.target?.revision !== revision(target)) throw new CaptureFailure("stale_revision", "Target changed; prepare and review a fresh proposal.");
    if (target) assertNoSecrets(target.rawContent);
    if (isDirectEdit(operation) && (request.category === "meeting" || target?.frontmatter.type === "source")) throw new CaptureFailure("rejected", "Original source/meeting notes are append-only in capture. Put derived corrections in a separate knowledge note or append a clarification.");
    if (editing && target && /^ {0,3}`{3,}[ \t]*pamyat-(?:contribution|goal)\b/m.test(target.body)) {
      throw new CaptureFailure("rejected", "Direct edits cannot change notes containing structured professional history.");
    }
    if (operation === "add_link" && !request.relevantNotes.length) throw new CaptureFailure("rejected", "add_link requires a revision-validated relevant note.");
    if (operation === "add_source" && !request.source?.reference && !request.source?.note) throw new CaptureFailure("rejected", "add_source requires an explicit source reference or current source note.");
    if (operation === "add_question" && !request.unresolvedQuestions.length) throw new CaptureFailure("rejected", "add_question requires explicit unresolvedQuestions.");
    const createdAt = new Date(this.now()).toISOString();
    const native = request.format === "vault_native";
    const cleanMarkdown = native && !request.contribution && !request.goal;
    const renderRequest = {...request, relevantNotes:[...request.relevantNotes]};
    // Add only unambiguous existing overview notes; keep revisions bound to the proposal.
    for (const projectId of this.policy.mode === "convenient" && !cleanMarkdown ? request.projects : []) {
      const project = resolveProject(this.vault.options.projects ?? [], projectId)!;
      const names = [project.id, project.name, ...project.aliases, ...project.abbreviations].map(n => n.toLowerCase());
      const overviews = scan.pages.filter(page => {
        const heading = page.body.match(/^#\s+(.+)$/m)?.[1].trim().toLowerCase();
        return (names.includes(String(page.frontmatter.title).toLowerCase()) || !!heading && names.includes(heading)) &&
          page.relPath !== relative && !/[\[\]#|]/.test(page.relPath);
      });
      if (overviews.length === 1 && !request.relevantNotes.some(n => n.path === overviews[0].relPath)) {
        const page = overviews[0];
        renderRequest.relevantNotes.push({path:page.relPath, revision:revision(page)});
        supportingReads.push({path:page.relPath, revision:revision(page)});
      }
    }
    const compact = this.policy.mode === "convenient";
    const parsedNative = native && !cleanMarkdown && !target ? parsePage(request.content, slugify(request.title)) : undefined;
    const nativeBody = native ? parsedNative?.body ?? request.content : undefined;
    const block = cleanMarkdown ? request.content : compact || native
      ? compactCaptureBlock(renderRequest, key, createdAt, nativeBody) : captureBlock(request, key, createdAt);
    const displayedBlock = native && !cleanMarkdown ? block.replace(/\[\[([^\]|]+)\]\]/g, (match, link:string) => {
      const page = scan.pages.find(p => p.relPath.replace(/\.md$/, "") === link.split("#")[0]);
      const label = page?.rawMetadata?.title ?? page?.body.match(/^#\s+(.+)$/m)?.[1];
      return typeof label === "string" && !/[\[\]|\r\n]/.test(label) ? `[[${link}|${label}]]` : match;
    }) : block;
    const before = target?.rawContent ?? null;
    let after: string;
    if (target) after = editExisting(target, request, displayedBlock, this.policy.maxSectionChars);
    else {
      const header = `---\nid: ${slugify(request.title)}\ntitle: ${JSON.stringify(request.title)}\ntype: ${mapping.type}\ntier: ${mapping.type === "journal" || mapping.type === "source" ? "episodic" : "semantic"}\nprojects: ${JSON.stringify(request.projects)}\n---\n\n`;
      if (cleanMarkdown) after = request.content;
      else if (request.category === "meeting") {
        const provenance = captureBlock({ ...request, content: "Original organized meeting notes are preserved above." }, key, createdAt);
        after = (/^\uFEFF?---/.test(request.content) ? "" : header) + request.content + (request.content.endsWith("\n") ? "\n" : "\n\n") + provenance + "\n";
      } else if (native) {
        const prefix = request.content.slice(0, request.content.length - parsedNative!.body.length);
        after = prefix + displayedBlock + "\n";
      } else after = header + `# ${request.title}\n\n` + (compact ? block.replace(/^## [^\n]+\n\n/, "") : block) + "\n";
    }
    if (before === after) return { status: "no_change", message: "Proposed content is unchanged." };
    if (Buffer.byteLength(after) > this.vault.limits.maxFileBytes) throw new CaptureFailure("rejected", "Proposed note exceeds the configured file-size limit.");
    assertNoSecrets(after);
    try {
      const parsed = parsePage(after, path.posix.basename(relative, ".md"));
      if (editing && target && before!.slice(0, before!.length - target.body.length) !== after.slice(0, after.length - parsed.body.length)) {
        throw new EditSelectionError("Targeted edits must preserve the note's frontmatter.");
      }
    } catch (error) {
      if (error instanceof EditSelectionError) throw error;
      throw new CaptureFailure("rejected", "Proposed Markdown frontmatter is invalid or executable; nothing was persisted.");
    }
    let reasons: string[] = [];
    if (this.policy.mode === "convenient") {
      const existingContribution = request.contribution && scan.pages.some(page => readContributionRecords(page).entries.some(e => e.record.contribution.id === request.contribution!.id));
      reasons = convenientReasons(request, candidates.some(c => c.relation === "possible_duplicate" && c.path !== relative && !request.relevantNotes.some(note => note.path === c.path)), request.content.length > this.policy.maxAutoChars);
      if (existingContribution) reasons.push("existing contribution history requires confirmation");
      if (target && candidates.some(c => c.path === target.relPath && c.relation === "possible_duplicate") && /\b(?:Confirmed|Decision):|Evidence status: (?:source_supported|verified_finding)/i.test(target.rawContent!)) reasons.push("overlap with established knowledge requires confirmation");
      if (candidates.some(c => c.evidence.includes("potential_conflict") || c.evidence.includes("superseded"))) reasons.push("conflicting or superseded evidence requires confirmation");
    } else if (!this.direct) {
      if (request.goal || request.category === "report") reasons.push("professional goals and saved reports require local review");
      if (request.contribution) reasons.push("professional event identities and attribution require local review");
      if (!["create", "append_section"].includes(operation)) reasons.push("operation requires human review");
      if (candidates.length > (target ? 1 : 0)) reasons.push("possible duplicate or ambiguous/related targets");
      if (request.conflict || candidates.some(c => c.evidence.includes("potential_conflict") || c.evidence.includes("superseded"))) reasons.push("explicit potential conflict or historical decision");
      if (request.suggestedRelationships.length) reasons.push("project relationship suggestions require review; registry remains unchanged");
      if (request.content.length > this.policy.maxAutoChars) reasons.push("content exceeds automatic-operation size limit");
      if (request.evidence !== "source_supported" || !sourcePage || !normalizedContent(sourcePage.body).includes(normalizedContent(request.content))) reasons.push("automatic capture requires a literal supported excerpt from a current allowed source note");
      if (target && /\bConfirmed:|Evidence status: verified_finding|^evidence:\s*confirmed\b/im.test(target.rawContent!)) reasons.push("existing confirmed or verified information requires review");
    }
    const automaticEligible = !reasons.length && (fullBaseline || this.policy.automaticOperations.includes(operation as "create" | "append_section"));
    const body = { version: 1 as const, id, request, path: relative, expectedRevision: target ? revision(target) : null,
      before, after, afterHash: hash(after), captureKey: key, createdAt,
      expiresAt: new Date(this.now() + this.policy.proposalTtlMinutes*60000).toISOString(), policyHash: this.policyHash(),
      supportingReads, candidates, reviewReasons: reasons, automaticEligible };
    const signed = { ...body, fingerprint: hash(canonical(body)) };
    const proposal: Proposal = { ...signed, signature: await this.store.sign(signed) };
    let pendingCount = 0;
    for (const name of await this.store.list("proposals")) {
      const transaction = await this.store.read<Transaction>(`transactions/${name}`);
      if (transaction?.phase === "complete") continue;
      const pending = await this.store.read<Proposal>(`proposals/${name}`);
      if (pending && Date.parse(pending.expiresAt) > this.now() && !await this.store.read(`rejections/${pending.id}.json`)) pendingCount++;
    }
    if (pendingCount >= this.policy.maxPendingProposals) throw new CaptureFailure("rejected", "Proposal storage limit reached. Inspect/archive local capture history before adding more.");
    if (request.requestId && !requestAlreadyBound) await this.store.write(`requests/${hash(request.requestId)}.json`, { id }, true);
    await this.store.write(`proposals/${id}.json`, proposal, true);
    if ((this.direct || ["automatic", "convenient"].includes(this.policy.mode)) && automaticEligible) return this.applyLocked(proposal);
    return this.preview(proposal, false);
  }

  private async preview(proposal: Proposal, full: boolean): Promise<CaptureResult> {
    const receipt = await this.store.read<Transaction>(`transactions/${proposal.id}.json`);
    if (receipt?.phase === "complete") return this.receipt(receipt, true);
    const diff = readableDiff(proposal.before, proposal.after, proposal.path);
    const result: CaptureResult = { status: Date.parse(proposal.expiresAt) <= this.now() ? "expired" : "proposed",
      message: this.policy.mode === "convenient" ? "Show the exact proposed differences before asking for chat confirmation. This is not independently authenticated approval." : "Review the exact diff and provenance. MCP input cannot grant human approval.", id: proposal.id,
      fingerprint: proposal.fingerprint, path: proposal.path, expectedRevision: proposal.expectedRevision,
      expiresAt: proposal.expiresAt, evidence: proposal.request.evidence, state: proposal.request.state,
      source: proposal.request.source, eventDate: proposal.request.eventDate, capturedAt: proposal.createdAt,
      projects: proposal.request.projects, operation: proposal.request.operation, reviewReasons: proposal.reviewReasons,
      requiresReview: !["automatic", "convenient"].includes(this.policy.mode) || !proposal.automaticEligible,
      changeSummary: {title:proposal.request.title, operation:proposal.request.operation, path:proposal.path, evidence:proposal.request.evidence, reviewReasons:proposal.reviewReasons},
      confirmationMechanism: this.policy.mode === "convenient" ? "model-submitted-chat-confirmation; not independent human authentication" : "independent-local-terminal",
      candidates: proposal.candidates, diff, previewTruncated: false };
    if (!full && JSON.stringify(result).length > this.vault.limits.maxContextChars) {
      result.candidates = proposal.candidates.map(({ path, revision }) => ({ path, revision }));
      result.diff = diff.slice(0, Math.max(0, this.vault.limits.maxContextChars - JSON.stringify({ ...result, diff: "" }).length - 100));
      result.previewTruncated = true; result.message = "Preview truncated. The local terminal review prints the complete diff before approval.";
    }
    return result;
  }

  async review(id: string, full = false): Promise<CaptureResult> {
    return this.guarded(async () => this.preview(await this.loadProposal(id), full));
  }

  /** Trusted local terminal boundary only; deliberately not an MCP operation. */
  async approveLocally(id: string, fingerprint: string): Promise<CaptureResult> {
    return this.guarded(async () => this.store.locked(async () => {
      const proposal = await this.loadProposal(id); this.assertFresh(proposal);
      if (fingerprint !== proposal.fingerprint) throw new CaptureFailure("rejected", "Approval does not match the exact proposal content.");
      const tx = await this.store.read<Transaction>(`transactions/${id}.json`);
      if (tx?.phase === "complete") return this.receipt(tx, true);
      await this.validateRevisions(proposal);
      const body = { id, fingerprint, approvedAt: new Date(this.now()).toISOString(), expiresAt: proposal.expiresAt, mechanism: "local-terminal" as const };
      const approval: Approval = { ...body, signature: await this.store.sign(body) };
      const old = await this.store.read<Approval>(`approvals/${id}.json`);
      if (!old) await this.store.write(`approvals/${id}.json`, approval, true);
      else if (old.fingerprint !== fingerprint) throw new CaptureFailure("rejected", "Existing approval is bound to different proposal bytes.");
      else {
        const { signature, ...oldBody } = old;
        if (!await this.store.verify(oldBody, signature)) throw new CaptureFailure("rejected", "Stored approval failed local integrity validation; inspect local records before retrying.");
      }
      return { status: "reviewed", message: "Local approval recorded for this exact proposal only. Use apply to execute it.", id, fingerprint };
    }));
  }

  private async validateRevisions(proposal: Proposal): Promise<LoadedPage | null> {
    for (const reference of proposal.supportingReads) await this.checkedReference(reference);
    const target = await this.current(proposal.path);
    if (proposal.expectedRevision === null ? target !== null : !target || revision(target) !== proposal.expectedRevision) {
      throw new CaptureFailure("stale_revision", "Target revision changed or create target appeared. Approval is stale; read and review a new proposal.");
    }
    if (target) assertNoSecrets(target.rawContent);
    return target;
  }

  async apply(id: string, fingerprint?: string, confirmation?: {fingerprint:string; decision:"confirm"}): Promise<CaptureResult> {
    return this.guarded(async () => this.store.locked(async () => {
      const proposal = await this.loadProposal(id);
      if (fingerprint && fingerprint !== proposal.fingerprint) throw new CaptureFailure("rejected", "Submitted fingerprint does not match the stored proposal.");
      if (confirmation) {
        if (this.policy.mode !== "convenient" || confirmation.fingerprint !== proposal.fingerprint || confirmation.decision !== "confirm") throw new CaptureFailure("rejected", "Chat confirmation is unavailable or does not match the exact proposal.");
        this.assertFresh(proposal);
        await this.validateRevisions(proposal);
        const body = {id, fingerprint:proposal.fingerprint, mechanism:"model-submitted-chat-confirmation", confirmedAt:new Date(this.now()).toISOString()};
        await this.store.write(`chat-confirmations/${id}.json`, {...body, signature:await this.store.sign(body)});
      }
      return this.applyLocked(proposal, !!confirmation);
    }));
  }

  /** Local operator action only; deliberately absent from MCP. */
  async rejectLocally(id:string,fingerprint:string):Promise<CaptureResult> {
    return this.guarded(async()=>{this.store.assertEnabled();return this.store.locked(async()=>{
      const p=await this.loadProposal(id);this.assertFresh(p);
      if(p.fingerprint!==fingerprint)throw new CaptureFailure("rejected","Proposal fingerprint differs.");
      const tx=await this.store.read<Transaction>(`transactions/${id}.json`);
      if(tx?.phase==="complete")return this.receipt(tx,true);
      const payload={id,fingerprint,rejectedAt:new Date(this.now()).toISOString()};
      await this.store.write(`rejections/${id}.json`,{...payload,signature:await this.store.sign(payload)},true);
      return {status:"rejected",message:"Exact proposal rejected; no note changed.",id};
    });});
  }

  private receipt(tx: Transaction, replayed = false): CaptureResult {
    return { status: tx.phase === "complete" ? replayed ? "duplicate" : tx.noteWritten ? "applied" : "no_change" : "partially_completed",
      message: tx.phase === "complete" ? replayed ? "This proposal is consumed; no second mutation was performed." : tx.noteWritten ? "Note saved; transaction completed." : "Proposal consumed without changing the note." : "A change needs local recovery. Note and maintenance outcomes are reported separately.",
      id: tx.id, path: tx.path, noteWritten: tx.noteWritten, maintenance: { catalog: tx.index, audit: tx.audit },
      outcome: tx.outcome, recoveryRequired: tx.phase !== "complete" };
  }

  private async applyLocked(proposal: Proposal, chatConfirmed = false): Promise<CaptureResult> {
    const prior = await this.store.read<Transaction>(`transactions/${proposal.id}.json`);
    if (prior) {
      if (prior.fingerprint !== proposal.fingerprint) throw new CaptureFailure("rejected", "Transaction does not match this proposal.");
      if (prior.phase === "complete") return this.receipt(prior, true);
      return this.recoverOne(proposal, prior, false);
    }
    this.assertFresh(proposal);
    await this.pending();
    const approved = this.direct ? undefined : await this.store.read<Approval>(`approvals/${proposal.id}.json`);
    const approvalBody = approved ? (({ signature: ignored, ...body }) => body)(approved) : undefined;
    const validApproval = approved && approvalBody && await this.store.verify(approvalBody, approved.signature);
    const automatic = this.policy.mode === "automatic" && proposal.automaticEligible &&
      this.policy.automaticOperations.includes(proposal.request.operation as "create" | "append_section");
    const convenienceAllowed = this.policy.mode === "convenient" && (proposal.automaticEligible || chatConfirmed);
    const directAllowed = this.direct && proposal.automaticEligible;
    if (!directAllowed && !automatic && !convenienceAllowed && (!validApproval || !approved || approved.fingerprint !== proposal.fingerprint || approved.mechanism !== "local-terminal" ||
      approved.id !== proposal.id || Date.parse(approved.expiresAt) <= this.now())) {
      return { status: "review_required", message: this.policy.mode === "convenient" ? "Show the diff and obtain explicit chat confirmation, then submit confirmation with this exact fingerprint. This is not independent operator approval." : "Human approval is not established by MCP. Review and approve this exact proposal in a separate local terminal.", id: proposal.id, fingerprint: proposal.fingerprint };
    }
    await this.validateRevisions(proposal);
    const editing = this.direct && isDirectEdit(proposal.request.operation);
    const scan = editing ? {pages: [], issues: []} : await this.vault.scanPages();
    if (scan.issues.length) throw new CaptureFailure("rejected", "Pre-commit retrieval scan is incomplete; no note was written.");
    if(proposal.request.goal) {
      const g=proposal.request.goal,parsed=scan.pages.map(readGoalRecords);
      if(parsed.some(p=>p.issues.length))throw new CaptureFailure("rejected","Goal identity scan is incomplete.");
      const same=parsed.flatMap(p=>p.entries).filter(e=>e.record.goal.id===g.id);
      if(same.some(e=>e.record.goal.eventId===g.eventId||e.path!==proposal.path)||proposal.request.operation==="create"&&same.length)throw new CaptureFailure("stale_revision","Goal identity changed after proposal; refresh and review.");
    }
    if(proposal.request.contribution) {
      const c=proposal.request.contribution,parsed=scan.pages.map(readContributionRecords);
      if(parsed.some(p=>p.issues.length))throw new CaptureFailure("rejected","Professional identity scan is incomplete.");
      const same=parsed.flatMap(p=>p.entries).filter(e=>e.record.contribution.id===c.id);
      if(same.some(e=>e.record.contribution.eventId===c.eventId)||same.some(e=>e.path!==proposal.path)||proposal.request.operation==="create"&&same.length)
        throw new CaptureFailure("stale_revision","Contribution identity appeared or changed after proposal; refresh and review a new update.");
    }
    const duplicate = !editing && scan.pages.find((page) => (page.relPath !== proposal.request.source?.note?.path || page.relPath === proposal.path) && alreadyPresent(page, proposal.request, proposal.captureKey));
    let tx: Transaction = { id: proposal.id, fingerprint: proposal.fingerprint, path: proposal.path,
      phase: "prepared", noteWritten: false, index: "pending", audit: "pending" };
    if (duplicate) {
      tx = { ...tx, phase: "complete", outcome: "exact knowledge appeared before apply", index: "saved", audit: "saved" };
      await this.store.write(`transactions/${tx.id}.json`, tx, true);
      return { ...this.receipt(tx), status: "no_change", existingPath: duplicate.relPath };
    }
    if (!editing && (this.direct || this.policy.mode === "convenient")) {
      const vocabulary = (this.vault.options.projects ?? []).flatMap(p => [p.id,p.name,...p.aliases,...p.abbreviations]);
      const newRelated = captureCandidatePages(scan.pages, proposal.request, vocabulary).some(page => page.relPath !== proposal.path &&
        !proposal.supportingReads.some(read => read.path === page.relPath));
      if (newRelated) throw new CaptureFailure("stale_revision", "New related evidence appeared; prepare and confirm a fresh proposal.");
    }
    if (automatic) {
      const fresh = retrievePages(scan.pages, { query: proposal.request.title + " " + tokens(proposal.request.content).slice(0,8).join(" "), projects: proposal.request.projects }, this.vault.options.projects, this.vault.limits);
      if ([...fresh.results,...(fresh.weakCandidates??[])].some((hit) => hit.relPath !== proposal.path && hit.relPath !== proposal.request.source?.note?.path)) {
        return { status: "review_required", message: "New possible related/duplicate evidence appeared after preparation. Automatic application refused; use local review.", id: proposal.id };
      }
    }
    const absolute = await this.vault.validateNotePath(proposal.path);
    const temp = path.join(path.dirname(absolute), `.pamyat-capture-${proposal.id}.tmp`);
    let noteSaved = false;
    const history = await this.store.read<{ fingerprint: string }>(`history/${proposal.id}.json`);
    if (history && history.fingerprint !== proposal.fingerprint) throw new CaptureFailure("rejected", "History fingerprint mismatch.");
    if (!history) await this.store.write(`history/${proposal.id}.json`, { id: proposal.id, fingerprint: proposal.fingerprint,
      path: proposal.path, beforeRevision: proposal.expectedRevision, afterHash: proposal.afterHash,
      proposal: `proposals/${proposal.id}.json`, preparedAt: new Date().toISOString() }, true);
    await this.store.write(`transactions/${tx.id}.json`, tx, true);
    try {
      await this.hooks.phase?.("prepared", proposal);
      await fs.mkdir(path.dirname(absolute), { recursive: true });
      await this.vault.validateNotePath(proposal.path);
      const handle = await fs.open(temp, "wx", 0o600);
      try { await handle.writeFile(proposal.after, "utf8"); await handle.sync(); } finally { await handle.close(); }
      await this.hooks.phase?.("temporary", proposal);
      await this.hooks.phase?.("before_replace", proposal);
      await this.validateRevisions(proposal); // final external-edit check after staging
      await this.vault.validateNotePath(proposal.path);
      if (proposal.expectedRevision === null) {
        // Exclusive atomic publication: an external create can never be overwritten.
        await fs.link(temp, absolute); noteSaved = true; this.vault.invalidate(proposal.path);
        await fs.unlink(temp);
      } else await fs.rename(temp, absolute);
      noteSaved = true; this.vault.invalidate(proposal.path);
      tx.phase = "saved"; tx.noteWritten = true;
      await this.store.write(`transactions/${tx.id}.json`, tx);
      await this.hooks.phase?.("saved", proposal);
      return await this.finish(proposal, tx);
    } catch (e) {
      if (!noteSaved && e instanceof CaptureFailure && e.status === "stale_revision") {
        tx.phase = "complete"; tx.outcome = "stale revision rejected before note publication";
        await this.store.write(`transactions/${tx.id}.json`, tx);
        return { ...this.receipt(tx), status: "stale_revision", message: "External edit detected after staging; note was not replaced. Prepare and review a new proposal." };
      }
      return { status: "partially_completed", message: noteSaved ? "Note was saved, but bookkeeping was interrupted. Do not resubmit the knowledge; recover or retry the same proposal." : "Note publication was interrupted or refused. Inspect/recover the prepared transaction; no success is claimed.",
        id: proposal.id, path: proposal.path, noteWritten: noteSaved, recoveryRequired: true,
        maintenance: { catalog: tx.index, audit: tx.audit } };
    } finally {
      // Crash leftovers are separately removed by recovery; never delete an unrelated file.
      try { const stat = await fs.lstat(temp); if (stat.isFile() && !stat.isSymbolicLink()) await fs.unlink(temp); }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") { /* keep for explicit local recovery */ } }
    }
  }

  private async finish(proposal: Proposal, tx: Transaction): Promise<CaptureResult> {
    const current = await this.current(proposal.path);
    if (!current || hash(current.rawContent!) !== proposal.afterHash) {
      tx.phase = "conflict"; tx.noteWritten = tx.noteWritten || "unknown";
      await this.store.write(`transactions/${tx.id}.json`, tx);
      return { ...this.receipt(tx), message: "The current note differs from the committed proposal. No content was overwritten during recovery; inspect history and acknowledge locally." };
    }
    if (this.direct) {
      // Search reads Markdown directly. The signed proposal, history and
      // transaction already record this write without a Markdown log or catalog.
      tx.index = "unused"; tx.audit = "unused"; tx.phase = "complete"; tx.noteWritten = true;
      await this.store.write(`transactions/${tx.id}.json`, tx);
      return this.receipt(tx);
    }
    try {
      await this.hooks.phase?.("catalog", proposal);
      await withBookkeeping(this.vault, () => rebuildIndex(this.vault)); tx.index = "saved";
    } catch { tx.index = "failed"; }
    try {
      await this.hooks.phase?.("audit", proposal);
      const logPath = this.vault.abs(this.vault.logPath);
      // appendLog performs the path/junction check before mutation. Read is bounded.
      await this.vault.validateBookkeepingPath("log");
      let existing = "";
      let handle;
      try {
        handle = await fs.open(logPath, "r");
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > this.vault.limits.maxFileBytes) throw new Error();
        const buffer = Buffer.alloc(stat.size + 1);
        const read = await handle.read(buffer, 0, buffer.length, 0);
        if (read.bytesRead !== stat.size) throw new Error();
        existing = buffer.subarray(0,read.bytesRead).toString("utf8");
      } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
      finally { await handle?.close(); }
      assertNoSecrets(existing);
      const marker = `<!-- pamyat:change:${proposal.id} -->`;
      if (!existing.includes(marker)) await withBookkeeping(this.vault, () => this.vault.appendLog(
        `## [${new Date().toISOString()}] capture | ${proposal.request.operation} | ${proposal.path}\n${marker}`));
      tx.audit = "saved";
    } catch { tx.audit = "failed"; }
    tx.phase = tx.index === "saved" && tx.audit === "saved" ? "complete" : "saved";
    tx.noteWritten = true;
    await this.store.write(`transactions/${tx.id}.json`, tx);
    return this.receipt(tx);
  }

  private async recoverOne(proposal: Proposal, tx: Transaction, acknowledge: boolean): Promise<CaptureResult> {
    const absolute = await this.vault.validateNotePath(proposal.path);
    const temp = path.join(path.dirname(absolute), `.pamyat-capture-${proposal.id}.tmp`);
    const current = await this.current(proposal.path);
    const raw = current?.rawContent ?? null;
    if (raw !== null && hash(raw) === proposal.afterHash) {
      tx.noteWritten = true; tx.phase = "saved";
      const result = await this.finish(proposal, tx);
      await this.removeKnownTemp(temp); return result;
    }
    if (raw === proposal.before) {
      // Never resume an uncommitted note mutation from an interrupted/expired approval.
      tx.phase = "complete"; tx.noteWritten = false; tx.outcome = "prepared write aborted; original note retained";
      await this.store.write(`transactions/${tx.id}.json`, tx); await this.removeKnownTemp(temp);
      return this.receipt(tx);
    }
    if (acknowledge) {
      tx.phase = "complete"; tx.outcome = "external current content acknowledged locally; no restoration performed";
      await this.store.write(`transactions/${tx.id}.json`, tx); await this.removeKnownTemp(temp);
      return this.receipt(tx);
    }
    tx.phase = "conflict"; tx.noteWritten = tx.noteWritten || "unknown";
    await this.store.write(`transactions/${tx.id}.json`, tx);
    return { ...this.receipt(tx), message: "External content differs from both known revisions. It was left intact; inspect local history before acknowledging recovery." };
  }

  private async removeKnownTemp(absolute: string): Promise<void> {
    try { const stat = await fs.lstat(absolute); if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(); await fs.unlink(absolute); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  }

  /** Local recovery only. It repairs bookkeeping or aborts prepared writes, never restores notes. */
  async recover(options: { unlockDeadOwner?: boolean; acknowledgeExternal?: boolean } = {}): Promise<CaptureResult> {
    return this.guarded(async () => {
      this.store.assertEnabled();
      if (options.unlockDeadOwner) await this.store.unlockDeadOwner();
      return this.store.locked(async () => {
        const results: CaptureResult[] = [];
        for (const filename of await this.store.list("transactions")) {
          const tx = await this.store.read<Transaction>(`transactions/${filename}`);
          if (!tx) continue;
          const proposal = await this.loadProposal(tx.id);
          if (proposal.fingerprint !== tx.fingerprint) throw new CaptureFailure("rejected", "Recovery fingerprint mismatch.");
          if (tx.phase === "complete") {
            const absolute = await this.vault.validateNotePath(proposal.path);
            try { await this.removeKnownTemp(path.join(path.dirname(absolute), `.pamyat-capture-${proposal.id}.tmp`)); }
            catch { results.push({ status: "partially_completed", id: tx.id, path: tx.path, noteWritten: tx.noteWritten, recoveryRequired: true, message: "Known temporary file needs local cleanup; note content was not modified." }); }
            continue;
          }
          results.push(await this.recoverOne(proposal, tx, !!options.acknowledgeExternal));
        }
        const cleanedStages = await this.store.cleanupStages();
        return { status: results.some((r) => r.recoveryRequired) ? "partially_completed" : "recovered",
          message: "Local recovery completed without blind note restoration.", results, cleanedStages };
      });
    });
  }

  async history(id: string): Promise<CaptureResult> {
    return this.guarded(async () => {
      const proposal = await this.loadProposal(id);
      const transaction = await this.store.read<Transaction>(`transactions/${id}.json`);
      return { status: "history", message: "Previous bytes and proposed replacement are available for local inspection/manual recovery.",
        id, path: proposal.path, before: proposal.before, after: proposal.after, afterHash: proposal.afterHash,
        source: proposal.request.source, evidence: proposal.request.evidence, verification: proposal.request.verification,
        eventDate: proposal.request.eventDate, capturedAt: proposal.createdAt, transaction };
    });
  }
}
