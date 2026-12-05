// Modified for evidence-grounded lexical passage retrieval; see docs/RETRIEVAL.md.
// Keep the original programmatic search API and result fields available.
import { Project } from "./config.js";
import { LoadedPage, Vault } from "./vault.js";
import { retrieve, retrievePages, RetrievalHit, RetrievalQuery } from "./retrieval.js";

export interface SearchFilters extends RetrievalQuery {}
export interface SearchHit extends RetrievalHit {}

export function searchPages(pages: LoadedPage[], filters: SearchFilters, projects: Project[] = []): SearchHit[] {
  return retrievePages(pages, filters, projects).results;
}

/** MCP uses retrieve() so callers also receive completeness and budget diagnostics. */
export async function search(vault: Vault, filters: SearchFilters): Promise<SearchHit[]> {
  const response = await retrieve(vault, filters);
  if (!response.completeness.complete) throw new Error("Incomplete retrieval; use retrieve() for explicit skipped-document details.");
  return response.results;
}
