// scripts/structure.mjs — генерирует Structure_Main.json (структура проекта по .gitignore)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ALWAYS_SKIP = new Set(['.git', 'Structure_Main.json']);

function loadGitignore() {
  const gi = path.join(ROOT, '.gitignore');
  if (!fs.existsSync(gi)) return [];
  return fs.readFileSync(gi, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('!'));
}

function compilePattern(pattern) {
  let p = pattern;
  const dirOnly = p.endsWith('/');
  if (dirOnly) p = p.slice(0, -1);
  const anchored = p.startsWith('/');
  if (anchored) p = p.slice(1);
  const hasSlash = p.includes('/');

  let globRe = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*') {
      if (p[i + 1] === '*') { globRe += '.*'; i++; }
      else globRe += '[^/]*';
    } else if (c === '?') globRe += '[^/]';
    else if ('\\^$.|+()[]{}'.includes(c)) globRe += '\\' + c;
    else globRe += c;
  }

  const prefix = (anchored || hasSlash) ? '^' : '(?:^|.*/)';
  return dirOnly
    ? new RegExp(prefix + globRe + '(?:$|/)')
    : new RegExp(prefix + globRe + '$');
}

function buildMatchers() {
  const patterns = loadGitignore();
  return patterns.map(compilePattern);
}

function isIgnored(rel, matchers) {
  const base = path.posix.basename(rel);
  if (ALWAYS_SKIP.has(base)) return true;
  return matchers.some((r) => r.test(rel));
}

function walk(abs, rel, matchers) {
  const out = {};
  let entries;
  try {
    entries = fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const e of entries) {
    const childRel = rel ? rel + '/' + e.name : e.name;
    if (isIgnored(childRel, matchers)) continue;
    const childAbs = path.join(abs, e.name);
    if (e.isDirectory()) out[e.name] = walk(childAbs, childRel, matchers);
    else out[e.name] = null;
  }
  return out;
}

function countFiles(tree) {
  let n = 0;
  for (const v of Object.values(tree)) {
    if (v === null) n++;
    else if (v && typeof v === 'object') n += countFiles(v);
  }
  return n;
}

function main() {
  const matchers = buildMatchers();
  const tree = walk(ROOT, '', matchers);
  const outPath = path.join(ROOT, 'Structure_Main.json');
  fs.writeFileSync(outPath, JSON.stringify(tree, null, 2) + '\n', 'utf8');
  console.log('✓ Structure_Main.json записан');
  console.log('  путь:   ' + outPath);
  console.log('  файлов: ' + countFiles(tree));
}

main();