#!/usr/bin/env node
/* eslint-disable */

/**
 * Block deep-path imports from `@redash/viz/lib/*`.
 *
 * The visualization library is the lower layer of the frontend; business pages
 * and services in `client/app` must only consume its top-level public surface
 * (`@redash/viz`). Deep-path imports cause two problems:
 *   1. They couple app code to the internal directory layout of `viz-lib`
 *      (which is an implementation detail that can change between releases).
 *   2. They bypass the public-entry re-exports and defeat tree-shaking /
 *      bundle caching in webpack.
 *
 * This script is wired into the regular `lint` and `build` tasks so that any
 * accidental regression is caught immediately.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const CLIENT_DIR = path.join(ROOT, "client");

// Walk `client/*` for files that could contain imports.
// Scans all first-level subdirectories under client/ (app, cypress, etc.)
// so future business entry points are covered automatically.
function walk(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      walk(full, list);
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      list.push(full);
    }
  }
  return list;
}

// Heuristic: any require/import string that begins with `@redash/viz/lib`
// (with or without a trailing slash) is disallowed.
const FORBIDDEN = /from\s+["']@redash\/viz\/lib(?:\/|["'])|require\(\s*["']@redash\/viz\/lib(?:\/|["'])/g;

const files = walk(CLIENT_DIR);
const offenders = [];

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  let match;
  FORBIDDEN.lastIndex = 0;
  while ((match = FORBIDDEN.exec(source)) !== null) {
    const before = source.slice(0, match.index);
    const line = before.split("\n").length;
    offenders.push({ file, line, match: match[0].trim() });
  }
}

if (offenders.length > 0) {
  process.stderr.write(
    `[viz-boundary] Found ${offenders.length} deep-path import(s) into @redash/viz/lib:\n`
  );
  for (const o of offenders) {
    const rel = path.relative(ROOT, o.file);
    process.stderr.write(`  - ${rel}:${o.line}  ${o.match}\n`);
  }
  process.stderr.write(
    "\nUse the top-level `@redash/viz` entry instead. If you need something " +
      "that is not currently exported, add a re-export to viz-lib/src/index.ts.\n"
  );
  process.exit(1);
}

process.stdout.write(`[viz-boundary] OK: scanned ${files.length} files, no deep-path imports.\n`);
