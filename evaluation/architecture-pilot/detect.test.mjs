import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { state, scan } from './detect.mjs';

const pilot = fileURLToPath(new URL('./pilot.mjs', import.meta.url));
function run(...args) { return execFileSync(process.execPath, [pilot, ...args], { encoding: 'utf8' }); }
function setup(t, seed = 'detector-variant') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-detector-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const workspace = path.join(root, 'workspace'), evidence = path.join(root, 'evidence');
  run('prepare', workspace, evidence, seed);
  const repo = path.join(workspace, 'repos', 'Birch Relay'), notes = path.join(workspace, 'vault', 'Birch Relay');
  const lab = path.join(workspace, 'vault', 'Birch Relay Lab', 'Delivery.md');
  const note = path.join(notes, 'Delivery.md');
  return { repo, notes, evidence, note, lab, git: (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }) };
}
test('external commit locates current subsection only and does not edit notes or code', t => {
  const f = setup(t);
  const baseline = state(f.repo), oldNote = fs.readFileSync(f.note), oldLab = fs.readFileSync(f.lab);
  assert.deepEqual(scan(f.repo, f.notes, baseline).candidates, []);
  run('advance', f.evidence);
  const report = scan(f.repo, f.notes, baseline);
  assert.deepEqual(report.committedDiffPaths, ['src/policy.json', 'test/policy.test.cjs']);
  assert.deepEqual(report.candidates, [{ note: 'Delivery.md', heading: 'Current behavior', line: 5, source: 'src/policy.json' }]);
  assert.deepEqual(report.unmappedPaths, ['test/policy.test.cjs']);
  assert.deepEqual(report.dirtyDeltaPaths, []);
  assert.deepEqual(fs.readFileSync(f.note), oldNote);
  assert.deepEqual(fs.readFileSync(f.lab), oldLab);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.deepEqual(scan(f.repo, f.notes, baseline), report);
});
test('working-tree-only change is not mislabeled as committed; repeated edits and reverts are detected', t => {
  const f = setup(t, 'another-variant');
  run('advance', f.evidence);
  const clean = state(f.repo);
  run('wip', f.evidence);
  const report = scan(f.repo, f.notes, clean);
  assert.deepEqual(report.committedDiffPaths, []);
  assert.deepEqual(report.dirtyDeltaPaths, ['src/policy.json']);
  const dirty = state(f.repo), file = path.join(f.repo, 'src/policy.json');
  fs.appendFileSync(file, '\n');
  assert.deepEqual(scan(f.repo, f.notes, dirty).dirtyDeltaPaths, ['src/policy.json']);
  f.git('add', 'src/policy.json');
  assert.deepEqual(scan(f.repo, f.notes, dirty).dirtyDeltaPaths, ['src/policy.json']);
  const staged = state(f.repo);
  f.git('reset', 'HEAD', '--', 'src/policy.json');
  f.git('restore', '--', 'src/policy.json');
  const reverted = scan(f.repo, f.notes, staged);
  assert.deepEqual(reverted.dirtyDeltaPaths, ['src/policy.json']);
  assert.deepEqual(reverted.currentlyDirty, []);
});
test('unrelated change, rename, and lookalike project stay distinct', t => {
  const f = setup(t);
  const baseline = state(f.repo);
  fs.writeFileSync(path.join(f.repo, 'notes.txt'), 'unrelated');
  assert.deepEqual(scan(f.repo, f.notes, baseline).candidates, []);
  f.git('switch', '-c', 'experimental');
  f.git('mv', 'src/policy.json', 'src/renamed.json');
  let result = scan(f.repo, f.notes, baseline);
  assert.equal(result.branchChanged, true);
  assert.deepEqual(result.dirtyDeltaPaths, ['notes.txt', 'src/policy.json', 'src/renamed.json']);
  assert.equal(result.candidates.length, 1);
  // A valid reference inside an unrelated code fence is not an independent note claim.
  fs.writeFileSync(path.join(f.notes, 'Example.md'), '~~~\nSource: src/policy.json.\n~~~\n');
  result = scan(f.repo, f.notes, baseline);
  assert.equal(result.candidates.length, 1);
  const wrong = state(path.join(path.dirname(f.repo), 'Birch Relay Lab'));
  assert.throws(() => scan(f.repo, f.notes, wrong), /does not match/);
});
