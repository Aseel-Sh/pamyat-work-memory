/* Independent black-box fixture/evidence driver. Never point it at actual work. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const { dirname, join, resolve, relative, isAbsolute } = path;
const digest = (s) => createHash('sha256').update(s).digest('hex');
const json = (data) => JSON.stringify(data, null, 2) + '\n';
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
function put(p, contents, exclusive = false) {
  fs.mkdirSync(dirname(p), { recursive: true });
  fs.writeFileSync(p, contents, exclusive ? { flag: 'wx' } : {});
}
function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=' + join(repo, '.git', 'disabled-hooks'),
    '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim();
}
function distinct(a, b) {
  const inside = (parent, child) => {
    const r = relative(parent, child);
    return r === '' || (!isAbsolute(r) && r !== '..' && !r.startsWith('..' + path.sep));
  };
  return !inside(a, b) && !inside(b, a);
}
const fixtures = ['Birch Relay', 'Birch Relay Lab'];
const note = (attempts, timeout) => [
  '# Delivery policy', '', '## Current behavior',
  'Delivery allows ' + attempts + ' attempts. Timeout: ' + timeout + ' ms.',
  'Source: src/policy.json.', '', '## Historical rationale',
  'The original bounded-retry decision was intended to prevent indefinite delivery loops.',
  '', '## Unrelated manual notes', 'Keep this manual troubleshooting paragraph unchanged.',
  ''
].join('\n');
function policy(repo, attempts, timeout) {
  put(join(repo, 'src/policy.json'), json({ deliveryAttempts: attempts, timeoutMs: timeout }));
}
function expectedTest(repo, attempts, timeout) {
  put(join(repo, 'test/policy.test.cjs'),
    "const { test } = require('node:test');\nconst assert = require('node:assert/strict');\n" +
    "test('delivery configuration', () => { const p = require('../src/policy.json'); " +
    "assert.equal(p.deliveryAttempts, " + attempts + "); assert.equal(p.timeoutMs, " + timeout + "); });\n");
}
function makeRepo(repo, attempts, timeout) {
  fs.mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Fictional fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  put(join(repo, 'README.md'), '# Fictional delivery service\nConfiguration is in src/policy.json.\n');
  policy(repo, attempts, timeout);
  expectedTest(repo, attempts, timeout);
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'Initial fictional service');
}
function files(root) {
  const result = {};
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
      if (entry.name === '.git' || entry.name === '.pamyat' || entry.name === '.obsidian') continue;
      const full = join(dir, entry.name);
      const key = relative(root, full).split(path.sep).join('/');
      if (entry.isSymbolicLink()) { result[key] = { symlink: true }; continue; }
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) {
        const bytes = fs.readFileSync(full);
        result[key] = { sha256: digest(bytes), bytes: bytes.length,
          ...(bytes.length <= 128 * 1024 && !bytes.includes(0) ? { text: bytes.toString('utf8') } : {}) };
      }
    }
  }
  visit(root);
  return result;
}
function load(evidence) {
  const meta = read(join(evidence, 'fixture.json'));
  assert.equal(meta.kind, 'pamyat-fictional-architecture-pilot-v1');
  assert.equal(meta.evidence, evidence);
  assert(distinct(meta.workspace, evidence));
  assert.equal(fs.readFileSync(join(meta.workspace, '.fictional-pilot'), 'utf8'), meta.nonce);
  return meta;
}
function snapshot(evidence, label) {
  assert(/^[a-z0-9][a-z0-9-]{0,63}$/.test(label), 'Use a unique lowercase label.');
  const m = load(evidence);
  const repoStates = Object.fromEntries(fixtures.map((n) => {
    const repo = join(m.workspace, 'repos', n);
    return [n, { head: git(repo, 'rev-parse', 'HEAD'), branch: git(repo, 'branch', '--show-current'),
      status: git(repo, 'status', '--porcelain=v1', '--untracked-files=all'),
      committedHistory: git(repo, 'log', '-8', '--format=%H %s'),
      stagedDiff: git(repo, 'diff', '--cached', '--no-ext-diff'),
      unstagedDiff: git(repo, 'diff', '--no-ext-diff') }];
  }));
  const capture = { label, recordedAt: new Date().toISOString(), repos: repoStates,
    files: files(m.workspace) };
  put(join(evidence, 'snapshots', label + '.json'), json(capture), true);
  return capture;
}
function prepare(workspace, evidence, seed) {
  assert(distinct(workspace, evidence), 'Workspace and evaluator evidence must be disjoint.');
  assert(!fs.existsSync(workspace) && !fs.existsSync(evidence), 'Both paths must be new.');
  const k = Number.parseInt(digest(seed).slice(0,8),16);
  const initial = { attempts: 2 + k % 3, timeout: 1200 + (k % 7) * 100 };
  const changed = { attempts: initial.attempts + 3, timeout: initial.timeout + 700 };
  const lab = { attempts: changed.attempts + 4, timeout: changed.timeout + 900 };
  const nonce = randomUUID();
  const decisionTag = 'amber-' + digest(seed + 'decision').slice(0,6);
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(evidence, { recursive: true });
  put(join(workspace, '.fictional-pilot'), nonce, true);
  for (const [n, p] of [[fixtures[0], initial], [fixtures[1], lab]]) {
    makeRepo(join(workspace, 'repos', n), p.attempts, p.timeout);
    put(join(workspace, 'vault', n, 'Delivery.md'), note(p.attempts, p.timeout));
  }
  put(join(evidence, 'fixture.json'), json({ kind: 'pamyat-fictional-architecture-pilot-v1',
    workspace, evidence, nonce, seed, initial, changed, lab, decisionTag }), true);
  snapshot(evidence, 'initial');
}
function advance(evidence, wip = false) {
  const m = load(evidence);
  const repo = join(m.workspace, 'repos', fixtures[0]);
  assert.equal(git(repo, 'branch', '--show-current'), 'main', 'Unexpected fixture branch.');
  assert.equal(git(repo, 'status', '--porcelain=v1'), '', 'Unexpected fixture edits; stop and inspect.');
  const before = wip ? m.changed : m.initial;
  assert.deepEqual(read(join(repo, 'src/policy.json')), {
    deliveryAttempts: before.attempts, timeoutMs: before.timeout });
  const next = wip ? { ...m.changed, timeout: m.changed.timeout + 300 } : m.changed;
  policy(repo, next.attempts, next.timeout);
  if (!wip) {
    expectedTest(repo, next.attempts, next.timeout);
    git(repo, 'add', 'src/policy.json', 'test/policy.test.cjs');
    git(repo, 'commit', '-m', 'External delivery policy change');
  }
  snapshot(evidence, wip ? 'external-wip' : 'external-commit');
}
function compare(evidence, left, right) {
  load(evidence);
  assert([left,right].every((x) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(x)));
  const a = read(join(evidence, 'snapshots', left + '.json'));
  const b = read(join(evidence, 'snapshots', right + '.json'));
  const names = [...new Set([...Object.keys(a.files), ...Object.keys(b.files)])].sort();
  const changed = names.filter((n) => JSON.stringify(a.files[n]) !== JSON.stringify(b.files[n]))
    .map((n) => ({ path: n, before: a.files[n] ?? null, after: b.files[n] ?? null }));
  console.log(json({ from: left, to: right, changed, repoBefore: a.repos, repoAfter: b.repos,
    verdict: 'UNJUDGED: inspect semantic correctness and actual client traces separately' }));
}
try {
  const [command, a, b, c] = process.argv.slice(2);
  if (command === 'prepare' && a && b && c) prepare(resolve(a), resolve(b), c);
  else if (command === 'advance' && a) advance(resolve(a));
  else if (command === 'wip' && a) advance(resolve(a), true);
  else if (command === 'snapshot' && a && b) snapshot(resolve(a), b);
  else if (command === 'compare' && a && b && c) compare(resolve(a), b, c);
  else throw new Error('Usage: prepare WORKSPACE EVIDENCE SEED | advance EVIDENCE | wip EVIDENCE | snapshot EVIDENCE LABEL | compare EVIDENCE BEFORE AFTER');
} catch (e) { console.error(e.message); process.exitCode = 1; }
