/* Experimental, read-only repository drift detector. No model, vault writes or network. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const hash = value => createHash('sha256').update(value).digest('hex');
const git = (repo, ...args) => execFileSync('git', ['--no-optional-locks', '-C', repo,
  '-c', 'core.fsmonitor=false', ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const list = s => s.split('\0').filter(Boolean);
const unique = a => [...new Set(a)].sort();
const canon = p => fs.realpathSync(p);
const inside = (root, p) => {
  const rel = path.relative(root, p);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
};
const compareNames = (repo, ...args) => list(git(repo, 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', ...args, '--'));
const fileState = (repo, name) => {
  const target = path.resolve(repo, name);
  if (!inside(repo, target)) throw new Error('File escaped repository');
  let stat;
  try {
    if (!inside(repo, canon(path.dirname(target)))) throw new Error('File parent resolves outside repository');
    stat = fs.lstatSync(target);
  } catch (e) {
    // A deleted intermediate directory and deleted file have the same result.
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return 'missing';
    throw e;
  }
  if (stat.isSymbolicLink()) return 'symlink:' + hash(fs.readlinkSync(target));
  if (!inside(repo, canon(target))) throw new Error('File resolves outside repository');
  if (!stat.isFile()) return 'non-file';
  if (stat.size > 16 * 1024 * 1024) throw new Error('Large changed file; review manually: ' + name);
  return 'sha256:' + hash(fs.readFileSync(target));
};
export function state(repo) {
  repo = canon(repo);
  if (canon(git(repo, 'rev-parse', '--show-toplevel').trim()) !== repo) throw new Error('Register the repository root');
  const head = git(repo, 'rev-parse', '--verify', 'HEAD').trim();
  const branch = git(repo, 'branch', '--show-current').trim() || '(detached)';
  const staged = compareNames(repo, '--cached', 'HEAD');
  const unstaged = compareNames(repo);
  const untracked = list(git(repo, 'ls-files', '-z', '--others', '--exclude-standard'));
  const dirty = Object.fromEntries(unique([...staged, ...unstaged, ...untracked]).map(name => {
    // Staged content may differ from the working tree, even when its path is the same.
    const index = staged.includes(name) ? git(repo, 'ls-files', '--stage', '-z', '--', name) : '';
    return [name, { staged: staged.includes(name), unstaged: unstaged.includes(name),
      untracked: untracked.includes(name), index: hash(index), worktree: fileState(repo, name) }];
  }));
  return { version: 1, repo, head, branch, dirty };
}
function noteSections(notes, changed) {
  const output = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const p = path.join(dir, entry.name);
      if (!inside(notes, canon(p))) throw new Error('Note path escaped scope');
      if (entry.isDirectory()) { walk(p); continue; }
      if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue;
      if (fs.statSync(p).size > 1024 * 1024) throw new Error('Large note; review manually: ' + p);
      const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
      let heading = '(preamble)', fence = null;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
        if (marker) {
          if (!fence) fence = marker[1][0];
          else if (fence === marker[1][0]) fence = null;
          continue;
        }
        if (fence) continue;
        if (/^#{1,6}\s/.test(line)) heading = line.replace(/^#+\s+/, '');
        for (const name of changed) {
          // Literal source-file references only; no fuzzy matching or claim that a note is stale.
          const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp('(^|[\\s`"\\[(])' + escaped + '(?=$|[\\s`"\\])},:;]|\\.(?:$|\\s))').test(line)) {
            output.push({ note: path.relative(notes, p), heading, line: i + 1, source: name });
          }
        }
      }
    }
  }
  walk(notes);
  return output;
}
export function scan(repo, notes, baseline) {
  repo = canon(repo); notes = canon(notes);
  if (inside(repo, notes) || inside(notes, repo)) throw new Error('Keep code and notes in distinct roots');
  const now = state(repo);
  if (baseline.version !== 1 || baseline.repo !== repo) throw new Error('Checkpoint does not match repository');
  // A branch switch/rebase can be evaluated, but must not be treated as a release.
  const committed = baseline.head === now.head ? [] : compareNames(repo, baseline.head, now.head);
  const dirtyChanges = unique([...Object.keys(baseline.dirty), ...Object.keys(now.dirty)])
    .filter(k => JSON.stringify(baseline.dirty[k]) !== JSON.stringify(now.dirty[k]));
  const paths = unique([...committed, ...dirtyChanges]);
  const candidates = paths.length ? noteSections(notes, paths) : [];
  return {
    previous: { head: baseline.head, branch: baseline.branch }, current: { head: now.head, branch: now.branch },
    branchChanged: baseline.branch !== now.branch, committedDiffPaths: committed, dirtyDeltaPaths: dirtyChanges,
    currentlyDirty: Object.keys(now.dirty), candidates,
    unmappedPaths: paths.filter(p => !candidates.some(c => c.source === p)),
    classification: 'REVIEW_REQUIRED: changed files are not proof of stale documentation or deployed behavior'
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [command, repo, notes, checkpoint] = process.argv.slice(2);
    if (!['init','scan'].includes(command) || !repo || !notes || !checkpoint) throw new Error('Usage: detect.mjs init|scan REPOSITORY PROJECT_NOTE_FOLDER CHECKPOINT');
    const root = canon(repo), noteRoot = canon(notes), statePath = path.resolve(checkpoint);
    const parent = canon(path.dirname(statePath));
    if (inside(root, parent) || inside(noteRoot, parent) || inside(root, statePath) || inside(noteRoot, statePath)) throw new Error('Checkpoint must be outside source and notes');
    if (inside(root, noteRoot) || inside(noteRoot, root)) throw new Error('Keep code and notes in distinct roots');
    if (command === 'init') {
      fs.writeFileSync(statePath, JSON.stringify(state(root), null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      console.log('Initialized baseline. No note or source file modified.');
    } else {
      if (fs.lstatSync(statePath).isSymbolicLink()) throw new Error('Checkpoint cannot be a symlink');
      console.log(JSON.stringify(scan(root, noteRoot, JSON.parse(fs.readFileSync(statePath,'utf8'))), null, 2));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
