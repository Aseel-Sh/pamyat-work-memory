/** Human-controlled terminal review. Not callable as an MCP approval action. */
import { createInterface } from "node:readline/promises";
import { CaptureEngine, CaptureResult } from "./capture.js";
import { Vault } from "./vault.js";
import { HASH } from "./capture-model.js";
function terminalText(text: string): string {
  return text.replace(/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, (value) => "\\u" + value.charCodeAt(0).toString(16).padStart(4, "0"));
}

async function confirm(challenge: string): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Approval/recovery confirmation requires an interactive local terminal. Piped input and MCP flags cannot establish human approval.");
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await terminal.question(`Type exactly '${challenge}' to confirm: `)).trim() === challenge; }
  finally { terminal.close(); }
}

/** Testable local session; a choice is never accepted from MCP or a model boolean. */
export async function reviewQueue(engine:CaptureEngine,ids:string[],choose:(preview:CaptureResult)=>Promise<string>) {
  const results:CaptureResult[]=[];
  for(const id of ids){
    const preview=await engine.review(id,true);
    if(preview.status!=="proposed"){results.push(preview);continue;}
    const action=await choose(preview);
    if(action===`approve ${preview.fingerprint}`)results.push(await engine.approveLocally(id,String(preview.fingerprint)));
    else if(action===`reject ${preview.fingerprint}`)results.push(await engine.rejectLocally(id,String(preview.fingerprint)));
    else results.push({status:"skipped",message:"No authorization granted.",id});
  }
  return results;
}

export async function runCaptureCommand(command: string, args: string[], vault: Vault): Promise<void> {
  const engine = new CaptureEngine(vault);
  const id = args[0];
  const print = (result: CaptureResult) => { console.log(JSON.stringify(result, null, 2)); if (["rejected", "stale_revision", "expired", "read_only", "busy"].includes(result.status)) process.exitCode = 1; };
  if(command==="capture-queue") {
    engine.store.assertEnabled();
    if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error("Review queue requires an independently controlled interactive local terminal.");
    const stop=args.findIndex(a=>a.startsWith("--")),ids=args.slice(0,stop<0?args.length:stop);
    if(!ids.length||ids.length>200||ids.some(id=>!HASH.test(id)))throw Error("Provide 1–200 exact proposal ids before flags.");
    const terminal=createInterface({input:process.stdin,output:process.stdout});
    try {
      const results=await reviewQueue(engine,ids,async preview=>{
        console.log(terminalText(JSON.stringify(preview,null,2)));
        return (await terminal.question(`Individually type approve ${preview.fingerprint}, reject ${preview.fingerprint}, or skip: `)).trim();
      });
      console.log(JSON.stringify({results,message:"Only individually reviewed receipts were created. No notes applied; use MCP apply for approved ids."},null,2));
      if(results.some(r=>!["reviewed","skipped","rejected"].includes(r.status)))process.exitCode=1;
    }finally{terminal.close();}
    return;
  }
  if (command === "capture-review") {
    if (!id || !HASH.test(id)) throw new Error("capture-review requires a proposal id before the flags.");
    const preview = await engine.review(id, true);
    const { diff, ...metadata } = preview;
    console.log(terminalText(JSON.stringify(metadata, null, 2))); if (typeof diff === "string") console.log("\n" + terminalText(diff));
    if (args.includes("--approve") && preview.status === "proposed") {
      engine.store.assertEnabled();
      if (!await confirm(`approve ${preview.fingerprint}`)) throw new Error("Approval cancelled; no grant recorded.");
      print(await engine.approveLocally(id, String(preview.fingerprint)));
    }
    return;
  }
  if (command === "capture-history") {
    if (!id || !HASH.test(id)) throw new Error("capture-history requires a proposal id before the flags.");
    const history = await engine.history(id);
    if (args.includes("--before") && history.status === "history") process.stdout.write(typeof history.before === "string" ? history.before : "");
    else print(history);
    return;
  }
  if (command === "capture-recover") {
    engine.store.assertEnabled();
    console.log(`Recovery vault: ${vault.root}\nPrepared note writes are aborted; already-saved notes are not blindly restored.`);
    if (!await confirm(args.includes("--accept-current") ? "recover and accept current external content" : "recover bookkeeping")) throw new Error("Recovery cancelled.");
    print(await engine.recover({ unlockDeadOwner: args.includes("--unlock-dead"), acknowledgeExternal: args.includes("--accept-current") }));
  }
}
