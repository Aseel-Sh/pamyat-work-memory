/** Opt-in local Claude artifacts. Never edits Claude/global/repository instructions. */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { loadConfig, workSessionInstructions } from "./config.js";

const checkout = fileURLToPath(new URL("..", import.meta.url));
const integration = path.join(checkout, "integrations/claude");
const manifestName = "pamyat-profile.json";
type Manifest = { format: 1; checkout: string; config: string; node: string; files: Record<string, string> };
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const psLiteral = (value: string) => "'" + value.replace(/'/g, "''") + "'";
const inside = (root: string, target: string) => { const rel = path.relative(root, target); return rel === "" || (!rel.startsWith(".." + path.sep) && rel !== ".." && !path.isAbsolute(rel)); };
function safeAbsolute(value: string): string {
  if (!path.isAbsolute(value) || /[\x00-\x1f\x7f]|\$\{/.test(value)) throw new Error("Use an absolute local path without control characters or MCP environment placeholders.");
  return path.resolve(value);
}
async function noLinks(target: string): Promise<void> {
  const parent = path.dirname(target);
  if (parent !== target) await noLinks(parent);
  try { if ((await fs.lstat(target)).isSymbolicLink()) throw new Error("Profile paths must not traverse symbolic links or junctions."); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}
async function filesUnder(root: string, prefix = ""): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await fs.readdir(path.join(root, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error("Profile contains a symbolic link or junction; no files changed.");
    if (entry.isDirectory()) result.push(...await filesUnder(root, rel));
    else if (entry.isFile()) result.push(rel);
    else throw new Error("Profile contains an unsupported filesystem entry.");
  }
  return result.sort();
}
function ownedPath(rel: string): boolean {
  return ["mcp.json", "session.md", "operator.md", "Start-PamyatWork.ps1"].includes(rel) ||
    /^plugin\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(rel) && !rel.split("/").some((part) => part === "." || part === "..");
}
export async function verifyProfile(destination: string): Promise<Manifest> {
  const root = safeAbsolute(destination); await noLinks(root);
  let manifest: Manifest;
  try { manifest = JSON.parse(await fs.readFile(path.join(root, manifestName), "utf8")); }
  catch { throw new Error("Missing or invalid Pamyat profile manifest; no files changed."); }
  if (manifest.format !== 1 || !manifest.files || typeof manifest.files !== "object" || Array.isArray(manifest.files) ||
      ![manifest.checkout, manifest.config, manifest.node].every((s) => typeof s === "string" && path.isAbsolute(s)) ||
      !Object.keys(manifest.files).length || Object.entries(manifest.files).some(([rel, hash]) => !ownedPath(rel) || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash))) {
    throw new Error("Unsupported Pamyat profile manifest; no files changed.");
  }
  const actual = await filesUnder(root);
  const expected = [...Object.keys(manifest.files), manifestName].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Profile has added or missing files; preserve them separately before update/removal.");
  for (const [rel, hash] of Object.entries(manifest.files)) {
    if (digest(await fs.readFile(path.join(root, rel))) !== hash) throw new Error("Profile file was modified; update/removal refused without overwriting local changes.");
  }
  if (inside(root, manifest.config) || inside(root, manifest.checkout)) throw new Error("Profile must not contain the work config or checkout.");
  const currentConfig=await loadConfig(manifest.config),vaultRoot=await fs.realpath(currentConfig.vaultPath);
  if(inside(vaultRoot,root)||inside(vaultRoot,manifest.config))throw Error("Private profile/configuration now overlaps the vault; launch refused.");
  return manifest;
}
async function generated(config: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const rel of await filesUnder(path.join(integration, "plugin"))) result[`plugin/${rel}`] = await fs.readFile(path.join(integration, "plugin", rel), "utf8");
  const entry = path.join(checkout, "dist/index.js");
  const command = `& ${psLiteral(process.execPath)} ${psLiteral(entry)} capture-review '<proposal-id>' --config ${psLiteral(config)} --approve`;
  const queue = `& ${psLiteral(process.execPath)} ${psLiteral(entry)} capture-queue '<id-1>' '<id-2>' --config ${psLiteral(config)}`;
  result["session.md"] = await fs.readFile(path.join(integration, "work-memory.md"), "utf8") + workSessionInstructions(await loadConfig(config));
  result["operator.md"] =
    `\n## Operator commands (never execute through Claude)\nReplace only ids; operator reviews each diff/fingerprint independently.\n\`\`\`powershell\n${command}\n${queue}\n\`\`\`\n`;
  result["mcp.json"] = JSON.stringify({ mcpServers: { "pamyat-work": { type: "stdio", command: process.execPath,
    args: [entry, "serve", "--config", config] } } }, null, 2) + "\n";
  result["Start-PamyatWork.ps1"] = await fs.readFile(path.join(integration, "Start-PamyatWork.ps1"), "utf8");
  return result;
}
export async function installProfile(destination: string, configPath: string, update = false): Promise<void> {
  const root = safeAbsolute(destination), config = safeAbsolute(configPath);
  await noLinks(root); await noLinks(config);
  if (inside(checkout, root) || inside(root, checkout) || inside(root, config)) throw new Error("Choose a private profile outside the checkout and keep the work config outside the profile.");
  const options = await loadConfig(config);
  const vaultRoot = await fs.realpath(options.vaultPath);
  if (inside(vaultRoot, root) || inside(vaultRoot, config)) throw new Error("Keep the private profile and configuration outside the vault so integration instructions cannot be indexed as knowledge.");
  if (!update && !options.readOnly) throw new Error("Initial profile installation requires readOnly:true. Enable reviewed capture deliberately after verification.");
  await fs.access(path.join(checkout, "dist/index.js"));
  let previous: Manifest | undefined;
  if (update) {
    previous = await verifyProfile(root);
    if (path.resolve(previous.config) !== config) throw new Error("Update cannot silently switch vault configuration; install a separate profile instead.");
  } else {
    try { if ((await fs.readdir(root)).length) throw new Error("Destination is not empty; existing configuration will not be overwritten."); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  const output = await generated(config);
  // Preflight all inputs and conflicts before writing. Profiles are not live while updated.
  await fs.mkdir(root, { recursive: true });
  for (const [rel, content] of Object.entries(output)) {
    await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await fs.writeFile(path.join(root, rel), content, { encoding: "utf8", flag: update ? "w" : "wx" });
  }
  if (previous) for (const rel of Object.keys(previous.files)) if (!(rel in output)) await fs.unlink(path.join(root, rel));
  const manifest: Manifest = { format: 1, checkout, config, node: process.execPath,
    files: Object.fromEntries(Object.entries(output).map(([rel, content]) => [rel, digest(content)])) };
  await fs.writeFile(path.join(root, manifestName), JSON.stringify(manifest, null, 2) + "\n", { flag: update ? "w" : "wx" });
}
export async function removeProfile(destination: string): Promise<void> {
  const root = safeAbsolute(destination), manifest = await verifyProfile(root);
  // Remove only validated, unchanged owned files. Never recursively delete a computed root.
  for (const rel of Object.keys(manifest.files)) await fs.unlink(path.join(root, rel));
  await fs.unlink(path.join(root, manifestName));
  const removeEmpty = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) if (entry.isDirectory()) await removeEmpty(path.join(dir, entry.name));
    await fs.rmdir(dir);
  };
  await removeEmpty(root);
}
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!["install", "verify", "update", "remove"].includes(command) || args.length % 2 ||
      args.some((value, i) => i % 2 === 0 && !["--profile", "--config"].includes(value))) throw new Error("Usage: node dist/work-profile.js install|update --profile ABSOLUTE --config ABSOLUTE; verify|remove --profile ABSOLUTE");
  const flags = Object.fromEntries(Array.from({ length: args.length / 2 }, (_, i) => [args[i*2], args[i*2+1]]));
  if (new Set(args.filter((_, i) => i % 2 === 0)).size !== args.length / 2 || !flags["--profile"]) throw new Error("Specify one absolute --profile path.");
  if (command === "install" || command === "update") {
    if (!flags["--config"]) throw new Error("Specify an absolute --config path.");
    await installProfile(flags["--profile"], flags["--config"], command === "update");
  } else {
    if (flags["--config"]) throw new Error("--config is only accepted for install/update.");
    if (command === "verify") await verifyProfile(flags["--profile"]);
    else await removeProfile(flags["--profile"]);
  }
  console.log(`Pamyat profile ${command} completed. No global Claude settings, instructions or vault notes changed.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Profile operation failed."); process.exitCode = 1;
});
