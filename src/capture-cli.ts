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

export async function runCaptureCommand(command: string, args: string[], vault: Vault): Promise<void> {
  const engine = new CaptureEngine(vault);
  const id = args[0];
  const print = (result: CaptureResult) => { console.log(JSON.stringify(result, null, 2)); if (["rejected", "stale_revision", "expired", "read_only", "busy"].includes(result.status)) process.exitCode = 1; };
  if (command === "capture-review") {
    if (!id || !HASH.test(id)) throw new Error("capture-review requires a proposal id before the flags.");
    const preview = await engine.review(id, true);
    const { diff, ...metadata } = preview;
    console.log(JSON.stringify(metadata, null, 2)); if (typeof diff === "string") console.log("\n" + terminalText(diff));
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
