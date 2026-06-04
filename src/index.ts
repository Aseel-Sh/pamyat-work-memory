#!/usr/bin/env node
import { Vault, expandHome } from "./vault.js";
import { initVault } from "./init.js";
import { runStdioServer } from "./server.js";

const HELP = `pamyat — a second brain any LLM agent can read & maintain (MCP server)

Usage:
  pamyat init <path>           Scaffold a new vault at <path>.
  pamyat serve [--vault <p>]   Run the MCP server (stdio) over a vault.
  pamyat lint  [--vault <p>]   Print a one-off health report and exit.

Vault path resolution for serve/lint:
  --vault <path>  flag, else $PAMYAT_VAULT environment variable.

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

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  switch (cmd) {
    case "init": {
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
      const vault = await Vault.open(resolveVaultPath(rest));
      await runStdioServer(vault);
      break;
    }

    case "lint": {
      const { lint } = await import("./lint.js");
      const vault = await Vault.open(resolveVaultPath(rest));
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
