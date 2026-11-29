// Inline the scripts into one HTML file that can be sent by mail: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL('./src/' + f, import.meta.url), 'utf8');
const scripts = ['core.js', 'report.js', 'ui.js']
  .map((f) => `<script>\n${src(f).replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .join('\n');
const html = src('index.html').replace('<!--INLINE-->', () => scripts);
const out = new URL('./dist/screen-map.html', import.meta.url);
writeFileSync(out, html);
console.log(`${out.pathname} ${(html.length / 1024).toFixed(1)} KB`);
