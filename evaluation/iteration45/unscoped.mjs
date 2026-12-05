// Additional control: raw text only, all documents, no registry or supplied project filters.
// Added after inspecting native project semantics; judgments/production/ranking parameters unchanged.
import { writeFile } from 'node:fs/promises';
import { dataset } from './adapters.mjs';
import { dir } from './dataset.mjs';
import { evaluate } from './run.mjs';
const data=await dataset();
data.questions=data.questions.map(({project,projects,...q})=>q);
const report=await evaluate(data,'raw-text-no-project-registry-control',['pamyat-no-registry','upstream','sqlite-fts5','strata-bm25-component']);
await writeFile(dir+'results-unscoped.json',JSON.stringify(report)+'\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(report.reports).map(([n,r])=>[n,r.bySplit['held-out']])),null,2));
