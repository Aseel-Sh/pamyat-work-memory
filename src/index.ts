#!/usr/bin/env node
// Modified for the local work-memory foundation; see docs/AUDIT.md.
import { loadConfig } from "./config.js";
import { Vault, expandHome } from "./vault.js";
import { initVault } from "./init.js";
import { runStdioServer } from "./server.js";
import { runCaptureCommand } from "./capture-cli.js";

const HELP = `pamyat — a second brain any LLM agent can read & maintain (MCP server)

Usage:
  pamyat init <path>           Scaffold a new vault at <path>.
  pamyat serve [--vault <p>]   Run the MCP server (stdio) over a vault.
  pamyat lint  [--vault <p>]   Print a one-off health report and exit.
  pamyat capture-review <id> --config <file> [--approve]
  pamyat capture-queue <id> [<id> ...] --config <file>
  pamyat capture-recover --config <file> [--unlock-dead] [--accept-current]
  pamyat capture-history <id> --config <file> [--before]

Vault path resolution for serve/lint:
  --vault <path>, else PAMYAT_VAULT, else vaultPath in JSON config.
  --config <file>, else PAMYAT_CONFIG selects JSON config (read-only by default).
  No config: upstream write-enabled layout remains supported.

Examples:
  pamyat init ~/brain
  PAMYAT_VAULT=~/brain pamyat serve
`;

function getFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : undefined;
}

function resolveVaultPath(args: string[]): string {
  const fromFlag = getFlag(args, "--vault");
  const raw = fromFlag ?? process.env.PAMYAT_VAULT;
  if (!raw) {
    console.error(
      "No vault specified. Pass --vault <path> or set PAMYAT_VAULT.\n\n" + HELP
    );
    process.exit(2);
  }
  return expandHome(raw);
}

async function openVault(args: string[]): Promise<Vault> {
  for (const flag of ["--config", "--vault"]) {
    if (args.includes(flag) && (!getFlag(args, flag) || getFlag(args, flag)!.startsWith("--"))) {
      throw new Error(`${flag} requires a value`);
    }
  }
  const configPath = getFlag(args, "--config") ?? process.env.PAMYAT_CONFIG;
  const config = configPath ? await loadConfig(configPath) : undefined;
  const root = getFlag(args, "--vault") ?? process.env.PAMYAT_VAULT ?? config?.vaultPath ?? resolveVaultPath(args);
  return Vault.open(expandHome(root), config);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  switch (cmd) {
    case "capture-review":
    case "capture-queue":
    case "capture-recover":
    case "capture-history": {
      const vault = await openVault(rest);
      await runCaptureCommand(cmd, rest, vault);
      break;
    }
    case "init": {
      if (rest.includes("--config") || process.env.PAMYAT_CONFIG) throw new Error("Configured work vaults cannot be initialized or restructured; use the existing vault directly.");
      const target = rest.find((a) => !a.startsWith("-"));
      if (!target) {
        console.error("init requires a target path: pamyat init <path>");
        process.exit(2);
      }
      const res = await initVault(target);
      console.error(
        res.created
          ? `Initialized a new Pamyat vault at ${res.root}.`
          : `Vault at ${res.root} already initialized (left existing files intact).`
      );
      console.error(
        `\nNext: point your agent's MCP config at it, e.g.\n` +
          `  command: pamyat\n  args: ["serve", "--vault", "${res.root}"]\n` +
          `Then edit core/profile.md to tell it who you are.`
      );
      break;
    }

    case "serve": {
      const vault = await openVault(rest);
      await runStdioServer(vault);
      break;
    }

    case "lint": {
      const { lint } = await import("./lint.js");
      const vault = await openVault(rest);
      const report = await lint(vault);
      console.log(`Scanned ${report.pageCount} pages.`);
      for (const f of report.findings) {
        console.log(`- [${f.kind}]${f.page ? ` ${f.page}:` : ""} ${f.detail}`);
      }
      for (const s of report.suggestions) console.log(`* ${s}`);
      break;
    }

    case "-h":
    case "--help":
    case undefined:
      console.log(HELP);
      break;

    default:
      console.error(`Unknown command: ${cmd}\n\n${HELP}`);
      process.exit(2);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
