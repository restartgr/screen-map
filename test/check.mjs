import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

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
assert.match(md, /S\d+ → S\d+/);
assert.doesNotMatch(md, /PrivateProject|Local\/Detail|DETAIL_URL/);
assert.doesNotMatch(md, /按钮「|链接「|公共菜单（母版页）|```text/);

const sample = require('../src/demo-data.js');
const demo = core.analyze(sample.files);
assert.equal(demo.screens.length, 10);
assert.equal(demo.edges.length, 13);
assert.equal(demo.masters.length, 1);
assert.equal(demo.unresolved.length, 0);
const edgeFiles = demo.edges.map((e) => [demo.screens.find((s) => s.key === e.from).file, demo.screens.find((s) => s.key === e.to).file]);
assert.ok(edgeFiles.some(([from, to]) => from.endsWith('Products/List.aspx') && to.endsWith('Products/Detail.aspx')));
assert.ok(edgeFiles.some(([from, to]) => from.endsWith('Orders/List.aspx') && to.endsWith('Orders/Detail.aspx')));
assert.equal(demo.masters[0].users.length, 9);
const demoMd = report.toMarkdown({ rootName: 'webforms-shop', ...demo }, { lang: 'zh' });
assert.equal((demoMd.match(/^- S\d+ [^→\n]+$/gm) || []).length, 10, 'AI input lists each page once');
assert.equal((demoMd.match(/^- S\d+ → S\d+$/gm) || []).length, 13, 'AI input lists direct page pairs only');
assert.doesNotMatch(demoMd, /按钮「|链接「|Site\.master|```text/);
console.log('screen-map regression checks passed');

// A deployed IIS folder (only web.config + build output) gives no screens; explain why.
const deployed = core.analyze([
  { path: 'wwwroot/cgi-bin/web.config', text: '<configuration/>' },
  { path: 'wwwroot/MyCoreApp/web.config', text: '<configuration><system.webServer><aspNetCore processPath="dotnet"/></system.webServer></configuration>' },
]);
assert.equal(deployed.screens.length, 0);
const why = core.whyNoScreens({ '.dll': 40, '.json': 3, '.cshtml': 2, '.css': 5 });
assert.deepEqual(why.reasons, ['razor', 'compiled']);
assert.deepEqual(why.top[0], ['.dll', 40]);
assert.deepEqual(core.whyNoScreens({}).reasons, []);
assert.equal(core.extOf('wwwroot/MyCoreApp/MyCoreApp.DLL'), '.dll');
assert.equal(core.extOf('wwwroot/LICENSE'), '');
console.log('no-screen diagnosis checks passed');

// Classic ASP fixture: modelled on a real wwwroot/cgi-bin64 layout (content written for this repo).
{
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('./fixtures/ClassicAsp/', import.meta.url).pathname;
  const files = [];
  (function walk(dir, rel) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p, rel + name + '/');
      else if (core.isWanted(rel + name)) files.push({ path: 'ClassicAsp/' + rel + name, text: core.decode(new Uint8Array(readFileSync(p))).text });
    }
  })(root, '');
  const r = core.analyze(files);
  const byFile = (end) => r.screens.find((s) => s.file.endsWith(end));
  const edge = (a, b) => r.edges.find((e) => e.from === byFile(a).key && e.to === byFile(b).key);
  assert.deepEqual(r.modules.map((m) => [m.name, m.kind]), [['ampd', 'asp'], ['cgi-bin', 'web'], ['prosui', 'asp'], ['smark', 'asp']], 'one module per ASP app; the portal .html folder kept');
  assert.equal(r.screens.length, 18, 'included files are not screens');
  assert.deepEqual(edge('cgi-bin/ampd.html', 'amrd_logon.asp').triggers, [{ type: 'link', label: 'AMPD' }], 'static portal page');
  assert.deepEqual(edge('raikyaku_all.asp', 'SetDateSubWin.asp').triggers, [{ type: 'button', label: 'カレンダー' }], '<script><!-- ... //--> function, URL in a variable, <img onclick>');
  assert.deepEqual(edge('raikyaku_all.asp', 'raikyaku_sub.asp').triggers, [{ type: 'button', label: '来客を登録' }], "jQuery $('#id').on('click')");
  assert.deepEqual(edge('shin_yoyaku_all.asp', 'SetDateSubWin.asp').triggers, [{ type: 'link', label: '日付を選ぶ' }], 'page-only .js, $(document).on(click, .class), URL in a variable');
  assert.deepEqual(edge('wf_menu.asp', 'raikyaku_all.asp').triggers, [{ type: 'button', label: '来客予約' }], "Response.Write'd button");
  assert.ok(!byFile('subsub.asp') && !byFile('CommonFunc.asp'));
  assert.equal(byFile('shin_yoyaku_all.asp').name, '会議室予約 一覧', 'Shift_JIS title');
  assert.equal(byFile('wf_menu.asp').name, '申請メニュー', 'system-name <title> falls back to the heading');
  assert.ok(byFile('amrd_logon.asp').entry && byFile('global/prosui/asp/logon.asp').entry);
  assert.deepEqual(edge('amrd_logon.asp', 'workflow/wf_main.asp').triggers, [{ type: 'other', label: '' }], 'Response.Redirect');
  assert.deepEqual(edge('workflow/wf_main.asp', 'wf_inbox.asp').triggers, [{ type: 'link', label: '受信箱' }]);
  assert.deepEqual(edge('workflow/wf_main.asp', 'wf_menu.asp').triggers, [{ type: 'button', label: '新規申請' }], 'onclick -> function -> location.href');
  assert.deepEqual(edge('workflow/wf_main.asp', 'SetMemberSubWin.asp').triggers, [{ type: 'button', label: '担当者を選ぶ' }], 'onclick -> function in linked .js -> window.open');
  assert.deepEqual(edge('workflow/wf_main.asp', 'chumonsho_top.asp').triggers, [{ type: 'link', label: '注文書を作る' }], 'href="javascript:..." -> form.action');
  assert.deepEqual(edge('wf_inbox.asp', 'workflow/wf_main.asp').triggers, [{ type: 'link', label: 'メインへ戻る' }], 'Response.Write link');
  assert.deepEqual(edge('wf_inbox.asp', 'chumonsho/chumonsho.asp').triggers, [{ type: 'button', label: '注文書を開く' }], 'form action + submit label');
  assert.ok(edge('chumonsho/chumonsho.asp', 'chumonsho_top.asp'), 'Response.Redirect through a variable');
  assert.ok(edge('smark_main.asp', 'global/prosui/asp/wf_main.asp'), 'virtual path across apps');
  assert.ok(!r.screens.some((s) => /old_main/.test(s.file)) && r.unresolved.length === 0, 'commented-out links ignored');
  const header = r.masters.find((m) => m.name === 'subsub.asp');
  assert.ok(header && header.users.length === 7 && header.targets.includes(byFile('amrd_logon.asp').key), 'included header = shared menu');
  console.log('classic ASP checks passed');
}
