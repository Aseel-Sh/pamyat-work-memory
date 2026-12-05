/** Isolated local proposal/history storage and cross-process writer exclusion. */
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID, randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { Vault } from "./vault.js";
import { canonical, capturePolicy } from "./capture-model.js";
import { assertNoSecrets } from "./secrets.js";

export class CaptureFailure extends Error {
  constructor(public readonly status: string, message: string) { super(message); }
}
export const ROOT = ".pamyat/capture";

export class CaptureStore {
  constructor(public readonly vault: Vault) {}

  assertEnabled(): void {
    if (!this.vault.workMode) throw new CaptureFailure("rejected", "Capture requires an explicit work-vault configuration.");
    if (this.vault.options.readOnly !== false || capturePolicy(this.vault.options.capture).mode === "read_only") {
      throw new CaptureFailure("read_only", "Capture is read-only; no persistent changes were made.");
    }
  }

  async file(relative: string): Promise<string> { return this.vault.capturePath(`${ROOT}/${relative}`); }

  private async key(create: boolean): Promise<Buffer> {
    let saved = await this.read<{ value: string }>("integrity-key.json");
    if (!saved && create) {
      if ((await this.list("proposals")).length || (await this.list("history")).length) throw new CaptureFailure("rejected", "Integrity key is missing for existing capture history. Restore the original local key; it will not be silently regenerated.");
      saved = { value: randomBytes(32).toString("hex") };
      await this.write("integrity-key.json", saved, true);
    }
    if (!saved || !/^[a-f0-9]{64}$/.test(saved.value)) throw new CaptureFailure("rejected", "Local capture integrity key is unavailable. Do not regenerate it over existing history.");
    return Buffer.from(saved.value, "hex");
  }

  async sign(value: unknown): Promise<string> {
    return createHmac("sha256", await this.key(true)).update(canonical(value)).digest("hex");
  }

  async verify(value: unknown, signature: string): Promise<boolean> {
    if (typeof signature !== "string" || !/^[a-f0-9]{64}$/.test(signature)) return false;
    const expected = createHmac("sha256", await this.key(false)).update(canonical(value)).digest();
    return timingSafeEqual(expected, Buffer.from(signature, "hex"));
  }

  async read<T>(relative: string): Promise<T | undefined> {
    const absolute = await this.file(relative);
    let handle;
    try { handle = await fs.open(absolute, "r"); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw new CaptureFailure("rejected", "Capture record cannot be safely read."); }
    try {
      const stat = await handle.stat();
      const max = this.vault.limits.maxFileBytes * 3 + 200000;
      if (!stat.isFile() || stat.size > max) throw new Error();
      const buffer = Buffer.alloc(stat.size + 1);
      let total = 0;
      while (total < buffer.length) { const r = await handle.read(buffer, total, buffer.length-total, total); if (!r.bytesRead) break; total += r.bytesRead; }
      if (total !== stat.size) throw new Error();
      const text = buffer.subarray(0,total).toString("utf8");
      assertNoSecrets(text);
      return JSON.parse(text) as T;
    } catch { throw new CaptureFailure("rejected", "Capture record is malformed, oversized or contains a recognizable secret; no values returned."); }
    finally { await handle.close(); }
  }

  async write(relative: string, value: unknown, immutable = false): Promise<void> {
    this.assertEnabled();
    const text = canonical(value) + "\n";
    assertNoSecrets(text);
    if (Buffer.byteLength(text) > this.vault.limits.maxFileBytes * 3 + 200000) throw new CaptureFailure("rejected", "Capture record exceeds the local storage limit.");
    const absolute = await this.file(relative);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await this.file(relative); // revalidate newly created components
    const temp = await this.file(`.stage-${randomUUID()}.tmp`);
    const handle = await fs.open(temp, "wx", 0o600);
    try {
      await handle.writeFile(text, "utf8"); await handle.sync(); await handle.close();
      if (immutable) await fs.link(temp, absolute); else await fs.rename(temp, absolute);
    } finally { await handle.close().catch(() => {}); await fs.rm(temp, { force: true }); }
  }

  async list(directory: string): Promise<string[]> {
    const absolute = await this.file(directory);
    try {
      const entries = await fs.readdir(absolute, { withFileTypes: true });
      return entries.filter((e) => e.isFile() && /^[a-f0-9]{64}\.json$/.test(e.name)).map((e) => e.name).sort();
    } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw new CaptureFailure("rejected", "Capture records cannot be safely listed."); }
  }

  async locked<T>(action: () => Promise<T>): Promise<T> {
    this.assertEnabled();
    const root = await this.vault.capturePath(ROOT);
    await fs.mkdir(root, { recursive: true }); await this.vault.capturePath(ROOT);
    const absolute = await this.file("lock.json");
    const nonce = randomUUID();
    let handle;
    try { handle = await fs.open(absolute, "wx", 0o600); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new CaptureFailure("busy", "Another Pamyat writer owns the vault lock. Retry; after a crash use local recovery.");
      throw new CaptureFailure("rejected", "Cannot acquire the safe writer lock.");
    }
    let value: T | undefined;
    let completed = false;
    try {
      await handle.writeFile(canonical({ pid: process.pid, host: os.hostname(), nonce, startedAt: new Date().toISOString() }));
      await handle.sync(); await handle.close();
      value = await action(); completed = true;
    } finally {
      await handle.close().catch(() => {});
      try {
        const owner = await this.read<{ nonce: string }>("lock.json");
        if (owner?.nonce !== nonce) throw new Error("Lock ownership changed");
        await fs.unlink(absolute);
      } catch {
        // A cleanup error must not erase an already-known successful note save.
        if (completed && value && typeof value === "object" && "status" in value) Object.assign(value, {
          status: "partially_completed", lockReleaseFailed: true, recoveryRequired: true,
          message: "The operation finished but the writer lock could not be released. Preserve the reported note outcome; stop the owning server and perform local recovery.",
        });
        else if (completed) throw new CaptureFailure("recovery_required", "Writer lock cleanup failed; stop the owner and recover locally.");
      }
    }
    return value as T;
  }

  /** Local recovery only. Never age-steal a live process's lock. */
  async unlockDeadOwner(): Promise<boolean> {
    this.assertEnabled();
    const owner = await this.read<{ pid: number; host: string; nonce: string }>("lock.json");
    if (!owner) return false;
    if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0 || owner.host !== os.hostname()) throw new CaptureFailure("rejected", "Unknown lock owner; inspect locally. Automatic unlock refused.");
    try { process.kill(owner.pid, 0); throw new CaptureFailure("busy", "The lock owner is still alive; unlock refused."); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== "ESRCH") throw e; }
    const current = await this.read<{ nonce: string }>("lock.json");
    if (current?.nonce !== owner.nonce) throw new CaptureFailure("busy", "Lock ownership changed; retry recovery.");
    await fs.unlink(await this.file("lock.json")); return true;
  }

  async cleanupStages(): Promise<number> {
    const root = await this.vault.capturePath(ROOT);
    const entries = await fs.readdir(root, { withFileTypes: true });
    let removed = 0;
    for (const entry of entries) if (entry.isFile() && /^\.stage-[a-f0-9-]{36}\.tmp$/.test(entry.name)) {
      await fs.unlink(await this.file(entry.name)); removed++;
    }
    return removed;
  }
}
