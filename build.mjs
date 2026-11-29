// Inline the scripts into one HTML file that can be sent by mail: node build.mjs
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL('./src/' + f, import.meta.url), 'utf8');
const demoRoot = new URL('./examples/webforms-shop/', import.meta.url);
function demoFiles(dir = demoRoot, prefix = '') {
  return readdirSync(dir).flatMap((name) => {
    const url = new URL(name, dir);
    const path = prefix + name;
    if (statSync(url).isDirectory()) return demoFiles(new URL(name + '/', dir), path + '/');
    if (!/\.(?:csproj|aspx|cs|master|config)$/i.test(name)) return [];
    return [{ path: 'WebFormsShop/' + path, text: readFileSync(url, 'utf8') }];
  });
}
const demo = { root: 'WebFormsShop', files: demoFiles() };
writeFileSync(new URL('./src/demo-data.js', import.meta.url),
  `// Generated from examples/webforms-shop by build.mjs\nconst SMDemo = ${JSON.stringify(demo)};\nif (typeof module !== 'undefined') module.exports = SMDemo;\n`);
const scripts = ['core.js', 'report.js', 'demo-data.js', 'ui.js']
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
