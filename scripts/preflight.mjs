/** Scan clean archive files, or the exact staged Git snapshot with --staged. */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const allowedText = /\.(?:md|js|mjs|json|yml|yaml|py|html|css|txt|sh|svg)$/i;
const forbidden = [
  /(^|\/)data(\/|$)/i,
  /\.sqlite(?:-|$)/i,
  /\.db(?:-|$)/i,
  /(^|\/)\.env(?:\.|$)/i,
  /(^|\/)node_modules(\/|$)/,
  /(^|\/)\.venv[^/]*(\/|$)/,
  /(^|\/)__pycache__(\/|$)/,
  /(^|\/)__MACOSX(\/|$)/,
  /(^|\/)\.DS_Store$/,
  /\.(?:pt|pth|mp4|avi|mov|pyc)$/i,
  /(^|\/)award\.jpeg$/i,
  /(^|\/)vision-outbox\.(?:json|tmp)$/i,
  /(^|\/)\.crowdx-outbox(\/|$)/i,
];
const markers = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /ghp_[a-zA-Z0-9]{30,}/,
  /github_pat_[a-zA-Z0-9_]{30,}/,
  /sk-[a-zA-Z0-9]{32,}/,
];
const ignoredDependencyDirs = /(^|\/)(?:node_modules|\.venv[^/]*|__pycache__|\.ruff_cache)(\/|$)/;
const failures = [];
function forbiddenPath(path) {
  return forbidden.some((r) => r.test(path));
}
function check(path, content) {
  if (forbiddenPath(path)) failures.push('Private/runtime path: ' + path);
  if (allowedText.test(path) && content !== undefined)
    for (const r of markers) if (r.test(content)) failures.push('Possible secret marker: ' + path);
}
async function walk(folder) {
  for (const e of await readdir(folder, { withFileTypes: true })) {
    if (e.name === '.git') continue;
    const full = join(folder, e.name),
      p = relative(root, full).replaceAll('\\', '/');
    if (ignoredDependencyDirs.test(p)) continue;
    if (forbiddenPath(p)) {
      failures.push('Private/runtime path: ' + p);
      continue;
    }
    if (e.isDirectory()) await walk(full);
    else if (e.isSymbolicLink()) failures.push('Symbolic link: ' + p);
    else if (e.isFile()) check(p, allowedText.test(p) ? await readFile(full, 'utf8') : undefined);
  }
}
if (process.argv.includes('--staged')) {
  const git = (args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  try {
    for (const row of git(['ls-files', '--stage', '-z']).split('\0').filter(Boolean)) {
      const [meta, p] = row.split('\t');
      if (meta.startsWith('120000')) failures.push('Symbolic link: ' + p);
      check(p, allowedText.test(p) && !forbiddenPath(p) ? git(['show', ':' + p]) : undefined);
    }
  } catch {
    console.error('Staged scan unavailable. Initialize Git and stage the intended files first.');
    process.exit(1);
  }
} else await walk(root);
if (failures.length) {
  console.error('Preflight FAILED\n' + failures.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    'Preflight PASSED. No known private paths or secret patterns. Review ownership, assets and Git history separately.',
  );
