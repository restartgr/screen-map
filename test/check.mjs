import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const core = require('../src/core.js');
const report = require('../src/report.js');

const winBase = [
  { path: 'App/App.vbproj', text: '<Project><OutputType>WinExe</OutputType></Project>' },
  { path: 'App/B.vb', text: 'Public Class B\n Inherits Form\nEnd Class' },
];
const form = (body) => ({ path: 'App/A.vb', text: `Public Class A\n Inherits Form\n Sub Go()\n${body}\n End Sub\nEnd Class` });
assert.equal(core.analyze([...winBase, form('Dim preview As New B()')]).edges.length, 0, 'construction alone must not create an edge');
assert.equal(core.analyze([...winBase, form('Dim x = GetType(B)')]).edges.length, 0, 'type inspection alone must not create an edge');
assert.equal(core.analyze([...winBase, form('Dim preview As New B()\n preview.ShowDialog()')]).edges.length, 1, 'displayed form must create an edge');
assert.equal(core.analyze([...winBase, form('ShowForm(Of B)')]).edges.length, 1, 'explicit ShowForm call must create an edge');

const webBase = [
  { path: 'Web/Web.vbproj', text: '<Project></Project>' },
  { path: 'Web/web.config', text: '<configuration/>' },
  { path: 'Web/Local/Detail.aspx', text: '<%@ Page Title="Local" %>' },
];
const external = core.analyze([...webBase, {
  path: 'Web/Start.aspx', text: '<%@ Page Title="Start" %><a href="/External/Detail.aspx">Outside</a>',
}]);
assert.equal(external.edges.length, 0, 'a path must not match a different local page by basename');
assert.equal(external.unresolved.length, 1);

const constants = core.analyze([...webBase,
  { path: 'Web/Start.aspx', text: '<%@ Page Title="Start" CodeFile="Start.aspx.vb" %>' },
  { path: 'Web/Start.aspx.vb', text: 'Public Class Start\n Sub Go()\n Dim x = Flag\n End Sub\nEnd Class' },
  { path: 'Web/Other.vb', text: 'Public Class Other\n Const Flag = "~/Local/Detail.aspx"\nEnd Class' },
]);
assert.equal(constants.edges.length, 0, 'reading a URL constant is not navigation');

const redirect = core.analyze([...webBase,
  { path: 'Web/Start.aspx', text: '<%@ Page Title="Start" CodeFile="Start.aspx.vb" %>' },
  { path: 'Web/Start.aspx.vb', text: 'Public Class Start\n Sub Go()\n Response.Redirect(DETAIL_URL)\n End Sub\nEnd Class' },
  { path: 'Web/Urls.vb', text: 'Public Module Urls\n Public Const DETAIL_URL As String = "~/Local/Detail.aspx"\nEnd Module' },
]);
assert.equal(redirect.edges.length, 1, 'a navigation call using a URL constant must still resolve');

const st = { rootName: 'PrivateProject', ...redirect };
const md = report.toMarkdown(st, { lang: 'zh', anon: true });
assert.match(md, /⚠/);
assert.match(md, /↗|🔗|▣/);
assert.doesNotMatch(md, /PrivateProject|Local\/Detail|DETAIL_URL/);
redirect.edges[0].verified = true;
assert.doesNotMatch(report.toMarkdown(st, { lang: 'zh', anon: true }), /\| ↗ 处理过程中 ⚠ \|/);

const uiSource = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const demoFiles = runInNewContext(uiSource + '\nSMUI._demoFiles()', { document: { addEventListener() {} } });
const demo = core.analyze(demoFiles);
assert.equal(demo.screens.length, 4);
assert.equal(demo.edges.length, 4);
assert.equal(demo.screens.filter((s) => s.entry).length, 1);
console.log('screen-map regression checks passed');
