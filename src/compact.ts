/** Lossless, page-local defaults. Explicit item values override defaults; no identifier shortening. */
export function compactProfessionalPage(page: Record<string, any>, continuation: boolean) {
  const items = page.items as Record<string, unknown>[];
  const defaults: Record<string, unknown> = {};
  if (items.length > 1) for (const key of Object.keys(items[0])) {
    if (!items.every(item => Object.hasOwn(item, key) && item[key]!==undefined)) continue;
    const counts = new Map<string, number>();
    for (const item of items) { const text = JSON.stringify(item[key]); counts.set(text, (counts.get(text) ?? 0) + 1); }
    const [value, count] = [...counts].sort((a,b)=>b[1]-a[1])[0];
    if (count > 1 && (key.length + value.length + 4) * (count - 1) > 30) defaults[key] = JSON.parse(value);
  }
  const rows = items.map(item => Object.fromEntries(Object.entries(item).filter(([key,value]) => !Object.hasOwn(defaults,key) || JSON.stringify(value)!==JSON.stringify(defaults[key]))));
  const header = continuation ? {status:page.status,snapshot:page.snapshot,metadataRef:page.snapshot,pageComplete:page.pageComplete,nextCursor:page.nextCursor} : {...page};
  return {...header,format:"compact-v1",itemDefaults:defaults,items:rows};
}
export function expandProfessionalPage(page: Record<string, any>, first?: Record<string, any>) {
  if(page.format!=="compact-v1")return page;
  if(page.metadataRef && (!first || first.snapshot!==page.metadataRef))throw Error("Matching first-page metadata required; restart pagination.");
  const {format,itemDefaults,metadataRef,...rest}=page;
  const original=metadataRef?{...first,...rest}:rest;
  return {...original,items:page.items.map((item:Record<string,unknown>)=>({...itemDefaults,...item}))};
}
/** Submitted content/diff already exists locally. Authorization follows the configured review policy. */
export function compactProposal(value: {status:string;[key:string]:unknown}) {
  if(value.status!=="proposed")return value;
  const {diff,source,capturedAt,candidates,...rest}=value;
  return {...rest,candidates,diffAvailable:true,sourceAvailable:source!==undefined,
    inspection:"review({id}) for detailed MCP preview; follow confirmationMechanism; strict operator review displays full source and diff."};
}
