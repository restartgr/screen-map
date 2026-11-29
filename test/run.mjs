// Run the analyzer on a folder from Node: node test/run.mjs <folder> [--md] [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SMCore = require('../src/core.js');
const SMReport = require('../src/report.js');

const root = process.argv[2];
const files = [];
let sjis = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = basename(root) + '/' + relative(root, p).split('\\').join('/');
      if (!SMCore.isWanted(rel)) continue;
      const d = SMCore.decode(new Uint8Array(readFileSync(p)));
      if (d.enc === 'shift_jis') sjis++;
      files.push({ path: rel, text: d.text });
    }
  }
})(root);

const t0 = performance.now();
const r = SMCore.analyze(files);
const ms = Math.round(performance.now() - t0);
const st = { rootName: basename(root), ...r };

if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
else if (process.argv.includes('--md')) console.log(SMReport.toMarkdown(st, { lang: process.argv.includes('--zh') ? 'zh' : 'ja', anon: process.argv.includes('--anon') }));
else {
  console.log(`files=${files.length} sjis=${sjis} modules=${r.modules.length} screens=${r.screens.length} edges=${r.edges.length} masters=${r.masters.length} unresolved=${r.unresolved.length} time=${ms}ms`);
  for (const tr of SMReport.trees(st, 'ja')) console.log(`\n## ${tr.module.id} ${tr.module.name}\n` + tr.lines.join('\n'));
}
