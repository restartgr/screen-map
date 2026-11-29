// Inline the scripts into one HTML file that can be sent by mail: node build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL('./src/' + f, import.meta.url), 'utf8');
const scripts = ['core.js', 'report.js', 'ui.js']
  .map((f) => `<script>\n${src(f).replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .join('\n');
const template = src('index.html');
const marker = /<!--SCRIPTS-->[\s\S]*?<!--\/SCRIPTS-->/;
if (!marker.test(template)) throw new Error('Script block missing from src/index.html');
const html = template.replace(marker, () => scripts);
const out = new URL('./dist/screen-map.html', import.meta.url);
writeFileSync(out, html);
console.log(`${out.pathname} ${(html.length / 1024).toFixed(1)} KB`);
const docs = new URL('./docs/', import.meta.url);
mkdirSync(docs, { recursive: true });
writeFileSync(new URL('./docs/index.html', import.meta.url), html);
