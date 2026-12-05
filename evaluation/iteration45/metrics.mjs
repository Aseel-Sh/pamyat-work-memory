export const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
export const quantile=(a,p)=>[...a].sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)]??null;
export function score(question, paths, evidence=[]) {
  const relevant=new Set(question.relevant.map(r=>r.path)); const unique=[...new Set(paths)];
  if(!relevant.size)return {negativeCorrect:unique.length===0?1:0};
  const result={};
  for(const k of [1,5,10,20])result[`recall${k}`]=unique.slice(0,k).filter(p=>relevant.has(p)).length/relevant.size;
  result.precision5=unique.slice(0,5).filter(p=>relevant.has(p)).length/5;
  const first=unique.findIndex(p=>relevant.has(p));result.mrr=first<0?0:1/(first+1);
  const dcg=unique.slice(0,20).reduce((sum,p,i)=>sum+(relevant.has(p)?1/Math.log2(i+2):0),0);
  const ideal=[...relevant].slice(0,20).reduce((sum,_,i)=>sum+1/Math.log2(i+2),0); result.ndcg20=dcg/ideal;
  result.budgetSourceRecall=evidence.filter(e=>relevant.has(e.path)).map(e=>e.path).filter((p,i,a)=>a.indexOf(p)===i).length/relevant.size;
  result.evidenceCoverage=question.relevant.filter(r=>evidence.some(e=>e.path===r.path && r.needles.every(n=>e.text.toLowerCase().includes(n.toLowerCase())))).length/relevant.size;
  result.allSources=result.budgetSourceRecall===1?1:0;
  result.attributedEvidencePrecision=evidence.length?evidence.filter(e=>relevant.has(e.path)).length/evidence.length:0;
  return result;
}
export function aggregate(rows){const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];return Object.fromEntries(keys.map(k=>[k,mean(rows.map(r=>r[k]).filter(n=>n!==undefined))]));}
