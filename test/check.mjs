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
assert.equal(demo.edges.length, 14);
assert.deepEqual(demo.edges.filter((e) => e.cond).map((e) => [e.from.split('/').pop(), e.to.split('/').slice(-2).join('/'), e.cond]), [
  ['Dashboard.aspx', 'Orders/List.aspx', ['User.IsInRole("Staff")']],
  ['Login.aspx', 'page:WebFormsShop/Dashboard.aspx', ['(string)Session["Role"] == "admin"']],
  ['Login.aspx', 'page:WebFormsShop/Profile.aspx', ['Not ((string)Session["Role"] == "admin")']],
], 'demo: Visible = IsInRole, if / else on the session; Products/List.aspx is another page');
assert.equal(demo.masters.length, 1);
assert.deepEqual(demo.screens.filter((s) => s.external).map((s) => [s.name, s.external.map((o) => [o.url, o.triggers[0].type, o.triggers[0].label])]), [
  ['注文確認', [['https://pay.example.com/checkout', 'button', 'カードで支払う']]],
  ['ヘルプ', [['https://support.example.com/manual', 'link', 'オンラインマニュアル']]],
], 'demo: outside links, the redirect named by its OnClick button');
assert.equal(demo.unresolved.length, 0);
const edgeFiles = demo.edges.map((e) => [demo.screens.find((s) => s.key === e.from).file, demo.screens.find((s) => s.key === e.to).file]);
assert.ok(edgeFiles.some(([from, to]) => from.endsWith('Products/List.aspx') && to.endsWith('Products/Detail.aspx')));
assert.ok(edgeFiles.some(([from, to]) => from.endsWith('Orders/List.aspx') && to.endsWith('Orders/Detail.aspx')));
assert.equal(demo.masters[0].users.length, 9);
{ // source lines behind a transition: Orders/List.aspx is found on its own line, not on the Products/List.aspx one
  const e = demo.edges.find((x) => x.from.endsWith('/Dashboard.aspx') && x.to.endsWith('Orders/List.aspx'));
  const mark = (c) => c.lines[c.marks[0] - c.start];
  assert.ok(e.src.length && e.src.every((c) => c.role === 'target' && !mark(c).includes('Products/')) && mark(e.src[0]).includes('OrdersLink'), 'demo: code shown for the right List.aspx');
  assert.ok(demo.edges.every((x) => x.src && x.src.length), 'demo: every transition has its source lines');
}
const demoMd = report.toMarkdown({ rootName: 'webforms-shop', ...demo }, { lang: 'zh' });
assert.equal((demoMd.match(/^- S\d+ [^→\n]+$/gm) || []).length, 10, 'AI input lists each page once');
assert.equal((demoMd.match(/^- S\d+ → S\d+$/gm) || []).length, 14, 'AI input lists direct page pairs only');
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
  assert.equal(r.screens.length, 22, 'included files and file downloads are not screens');
  // a variable assigned inside one function (var wkURL = "x.asp") is not a URL constant for the others
  assert.ok(!edge('mitumori_a.asp', 'SetRingiSubWin.asp') && edge('mitumori_a.asp', 'SetChumonSubWinEBS.asp'), "setChumonsaki's button does not reach setRingi's page");
  // load log: a function naming a page with no direct way in, its code and where its name is used
  const op = r.diag.openers.find((x) => x.startsWith('setRingi '));
  assert.ok(op && /code:\s+\d+\| +var wkURL = "\/ampd\/workflow\/common\/SetRingiSubWin\.asp/.test(op) && /SetChumonSubWinEBS\.asp:4 .*\r\n\s+code: .*setTimeout\("setRingi/.test(op), 'load log: opener function code and its use');
  // load log source analysis: how the URL variable is built, the page it opens, and the window name that is not a page
  const ana = r.diag.runtimeNav.find((l) => l.includes("window.open(wkURL, 'SetRingiSubWin', wkIchi"));
  assert.ok(ana && /\[analysis\] URL wkURL = '' \+ '\/workflow\/chumonsho\/SetChumonSubWinEBS\.asp' \+ '\?ownerFormName=' \+ formName/.test(ana)
    && /\[analysis\] opens SetChumonSubWinEBS\.asp \(.*chumonsho\/SetChumonSubWinEBS\.asp\)/.test(ana)
    && /'SetRingiSubWin' is only the browser window name, not a page \(a page SetRingiSubWin\.asp exists, but it is NOT opened here\)/.test(ana), 'load log: window.open analysis');
  // load log: each transition carries its code; a shared-.js function the page never calls is not shown
  const el = r.diag.edges.find((l) => l.startsWith('ClassicAsp/cgi-bin64/ampd/workflow/chumonsho/mitumori_a.asp -> ') && l.includes('SetChumonSubWinEBS'));
  assert.ok(el && /calls the function above: .*mitumori_a\.asp:3/.test(el) && !el.includes('ownerFormName'), 'load log: transition code');
  // a page that sends a PDF in one branch but otherwise writes a form (through an include's Function) stays a screen
  assert.ok(byFile('chumonsho/chumon_pdf.asp') && !r.diag.downloads.some((p) => p.endsWith('chumon_pdf.asp')), 'PDF branch + form: still a screen');
  // a button written inside an include's Function, calling a .js function: a direct transition of the page calling it
  const pick = edge('chumon_pdf.asp', 'SetChumonSubWinEBS.asp');
  assert.deepEqual(pick && pick.triggers, [{ type: 'button', label: '注文先を選ぶ' }], "include Function's button -> page's own transition");
  assert.ok(!r.masters.some((m) => m.key.endsWith('ChumonData.asp')), 'that include is not a shared menu');
  assert.deepEqual(pick.src.map((c) => [c.role, c.file.split('/').pop(), c.marks]),
    [['target', 'SetChumonSubWin_Call.js', [5, 7]], ['caller', 'ChumonData.asp', [7]], ['caller', 'chumon_pdf.asp', [8]]],
    'source lines: the page name and window.open, the button calling the function, the page calling the Function');
  assert.ok(pick.src[0].lines.some((l) => l.includes('SetChumonSubWinEBS.asp')));
  assert.ok(!byFile('kosu_csv.asp') && r.diag.downloads.some((p) => p.endsWith('bp/kosu_csv.asp')), 'CSV download page is not a screen, listed in the load log');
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

// Classic ASP: more ways of linking, each seen in in-house systems
{
  const page = (path, body, title = path) => ({ path: 'W/app/' + path, text: `<html><head><title>${title}</title>${body}` });
  const files = [
    page('menu.asp', `<script>
      const openCal = (f) => { const u = \`cal/calendar.asp?f=\${f}\`; window.open(u, 'c'); };
      const showRoom = function () { $('#dlg').load('room_pop.asp'); };
      $('#list').on('click', () => { $.getJSON('api/rooms_json.asp'); });
      </script></head><body>
      <input type="button" name="btnCal" value="日付" onclick="openCal('d1')">
      <button id="room" onclick="showRoom()">会議室</button>
      <button id="list">一覧更新</button>
      <select onchange="location.href=this.value"><option value="visit_all.asp">来客一覧</option></select>
      <a href="<%= strUrl %>">新規予約</a>
      <% strUrl = "yoyaku_new.asp?mode=1" %>
      </body></html>`),
    page('vb.asp', `<script language="VBScript">
      Sub btnGo_onclick
        window.navigate "visit_all.asp"
      End Sub
      </script></head><body><input type="button" id="btnGo" value="来客へ"></body></html>`),
    page('base.asp', `<script>var BASE = "/cgi-bin64/";
      function goVisit() { location.href = BASE + "app/visit_all.asp"; }</script></head><body><a href="javascript:goVisit()">来客</a></body></html>`),
    page('cal/calendar.asp', '</head><body><table></table></body></html>'),
    page('room_pop.asp', '</head><body><div>pop</div></body></html>'),
    { path: 'W/app/api/rooms_json.asp', text: '<% Response.ContentType = "application/json" : Response.Write "[]" %>' },
    page('visit_all.asp', '</head><body></body></html>'),
    page('yoyaku_new.asp', '</head><body></body></html>'),
  ];
  const r = core.analyze(files);
  const key = (p) => 'asp:W/app/' + p;
  const trig = (a, b) => (r.edges.find((e) => e.from === key(a) && e.to === key(b)) || {}).triggers;
  assert.deepEqual(trig('menu.asp', 'cal/calendar.asp'), [{ type: 'button', label: '日付' }], 'arrow function, template string');
  assert.deepEqual(trig('menu.asp', 'room_pop.asp'), [{ type: 'button', label: '会議室' }], '$.load of an HTML page = pop-up');
  assert.equal(trig('menu.asp', 'api/rooms_json.asp'), undefined, 'JSON endpoint is not a screen transition');
  assert.ok(!r.unresolved.some((u) => /rooms_json/.test(u.raw)));
  assert.deepEqual(trig('menu.asp', 'visit_all.asp'), [{ type: 'menu', label: '来客一覧' }], '<select> option');
  assert.deepEqual(trig('menu.asp', 'yoyaku_new.asp'), [{ type: 'link', label: '新規予約' }], '<%= variable %>');
  assert.deepEqual(trig('vb.asp', 'visit_all.asp'), [{ type: 'button', label: '来客へ' }], 'client VBScript Sub id_onclick');
  assert.deepEqual(trig('base.asp', 'visit_all.asp'), [{ type: 'link', label: '来客' }], 'base path variable resolved by the unique path tail');
  const d = r.diag;
  assert.ok(d.pages.length === r.screens.length && d.edges.length >= r.edges.length);
  assert.ok(!d.orphans.join('\n').includes('BASE') && !d.pages.join('\n').includes('来客'), 'log keeps no identifiers or screen text');
  console.log('classic ASP pattern checks passed');
}

// Classic ASP: full URLs to the own server, helper .js linked through server code, function-only .asp
{
  const page = (path, body) => ({ path: 'S/cgi/app/' + path, text: `<html><head><title>${path}</title></head><body>${body}</body></html>` });
  const files = [
    page('kintai/a.asp', '<% Response.Write "<a href=""http://10.1.2.3/app/kintai/b.asp?d=1"">B</a>" %>'),
    page('kintai/b.asp', '<p>b</p>'),
    page('menu/w.asp', `<%
      Response.Write "<script src=""" & gRoot & "common/Sub_Call.js""></script>"
      Response.Write "<input type=button value=""担当"" onclick=""OpenSub('x')"">"
    %>`),
    page('menu/m.asp', '<script src="<%=gRoot%>common/Sub_Call.js"></script><button onclick="OpenSub()">選ぶ</button>'),
    { path: 'S/cgi/app/common/Sub_Call.js', text: "function OpenSub(f) {\n  var u = gPath;\n  u += 'SubWin.asp';\n  var w = window.open(u, 'SubWin', 'width=1');\n}\n" },
    page('common/SubWin.asp', '<table></table>'),
    { path: 'S/cgi/lib/Func.asp', text: '<%\nFunction Fmt(x)\n  Fmt = x\nEnd Function\n%>\n' },
    page('tool/meibo.asp', '<p>m</p>'),
    page('tool/edit_meibo.asp', '<% Response.Write "<a href=""edit_meibo.asp?x=1"">self</a>" %>'),
  ];
  const r = core.analyze(files);
  const key = (p) => 'asp:S/cgi/app/' + p;
  const trig = (a, b) => (r.edges.find((e) => e.from === key(a) && e.to === key(b)) || {}).triggers;
  assert.deepEqual(trig('kintai/a.asp', 'kintai/b.asp'), [{ type: 'link', label: 'B' }], 'http://host/path to this site');
  assert.deepEqual(trig('menu/w.asp', 'common/SubWin.asp'), [{ type: 'button', label: '担当' }], 'Response.Write <script src> + onclick');
  assert.deepEqual(trig('menu/m.asp', 'common/SubWin.asp'), [{ type: 'button', label: '選ぶ' }], '<script src="<%= base %>x.js">');
  assert.ok(!r.screens.some((s) => s.file.endsWith('Func.asp')), 'function-only .asp is not a screen');
  assert.equal(r.unresolved.length, 0);
  const orphan = r.diag.orphans.find((o) => o.startsWith('S/cgi/app/tool/meibo.asp'));
  assert.ok(orphan && orphan.includes('(file name not written anywhere)'), 'edit_meibo.asp does not count as meibo.asp');
  console.log('classic ASP full-URL / helper js checks passed');
}

// Load log: run-time navigation, unresolved locations, references to missing files, guesses
{
  const page = (path, body) => ({ path: 'L/app/' + path, text: `<html><head><title>t</title></head><body>${body}</body></html>` });
  const files = [
    page('a.asp', `<script src="missing_Call.js"></script><!--#include file="nope.inc"-->
<script>function go(u) { window.open(u, 'w'); }
function goB() {
  var x = BASE + "b.asp";
  location.href = x;
}</script>
<% Response.Redirect strNext %>
<a href="gone.asp">x</a>`),
    page('x/b.asp', '<p>b</p>'),
  ];
  const r = core.analyze(files);
  const d = r.diag;
  assert.ok(d.runtimeNav.some((l) => /a\.asp:2 {2}window\.open .*\[no page name in the function\]/.test(l)), 'window.open with a variable');
  assert.ok(d.runtimeNav.some((l) => /location .*\[a page name is elsewhere in the function\]/.test(l)), 'URL set on another line');
  assert.ok(d.runtimeNav.some((l) => /Response\.Redirect/.test(l)) && d.runtimeNavKinds['Response.Redirect'] === 1);
  assert.ok(d.unresolvedAt.some((l) => l.startsWith('gone.asp') && /L\/app\/a\.asp:8/.test(l)), 'unresolved link with its line');
  assert.ok(d.badRefs.some((l) => /#include {2}-> nope\.inc/.test(l)) && d.badRefs.some((l) => /<script src> {2}-> missing_Call\.js/.test(l)));
  assert.ok(d.guessed.some((l) => /a\.asp {2}-> L\/app\/x\/b\.asp/.test(l)), 'tail guess listed');
  const noCode = JSON.stringify(d).replace(/\\r\\n {8}code: (?:[^"\\]|\\.)*?(?=\\r\\n|")/g, '');
  assert.ok(JSON.stringify(d).includes('code: <% Response.Redirect strNext'), 'original line kept for the log');
  assert.ok(!noCode.includes('strNext') && !noCode.includes('BASE'), 'without code lines the log keeps no identifiers');
  console.log('load log diagnostics checks passed');
}

// Classic ASP: a Response.Write button calling a sub-window function (shin_yoyaku_sub.asp case)
{
  const btn = `Response.Write "<input type=button name=setmem value='検索' onClick=""setMember('inp1', 'shain', 1, '名前検索入力')"">" & vbCrLf`;
  const fn = 'function setMember(id, kind, n, t) {\n  var url = gRoot;\n  url += "SetMemberSubWin.asp?id=" + id;\n  window.open(url, "mem", "width=400");\n}';
  const target = { path: 'B/ampd/workflow/common/SetMemberSubWin.asp', text: '<html><title>人検索小窓</title><table></table></html>' };
  const sub = (text) => ({ path: 'B/ampd/yoyaku/shin_yoyaku_sub.asp', text });
  const trigOf = (files) => {
    const r = core.analyze([...files, target]);
    return (r.edges.find((e) => e.from.endsWith('shin_yoyaku_sub.asp')) || {}).triggers;
  };
  const want = [{ type: 'button', label: '検索' }];
  assert.deepEqual(trigOf([sub(`<html><script>${fn}</script><body><% ${btn} %></body></html>`)]), want, "value='x' in Response.Write");
  const writtenFn = fn.split('\n').map((l) => `Response.Write "${l.replace(/"/g, '""')}" & vbCrLf`).join('\n');
  assert.deepEqual(trigOf([sub(`<html><body><%\nResponse.Write "<script>"\n${writtenFn}\nResponse.Write "</script>"\n${btn} %></body></html>`)]), want, 'function written by Response.Write');
  assert.deepEqual(trigOf([sub(`<html><body><% ${btn} %></body></html>`), { path: 'B/ampd/workflow/common/mem.js', text: fn }]), want, 'function in a .js the page does not visibly link');
  assert.deepEqual(trigOf([sub('<html><script>function go(a){ if (a > 0) location.href = "../workflow/common/SetMemberSubWin.asp"; }</script><body><input type=button value="選ぶ" onclick="if (1 > 0) go(1)"></body></html>')]),
    [{ type: 'button', label: '選ぶ' }], '">" inside a quoted handler');
  assert.deepEqual(trigOf([sub(`<html><script>${fn}</script><body><input type=button value=検索 onclick=setMember(1)></body></html>`)]), want, 'unquoted handler and value');

  const r = core.analyze([sub(`<html><body><%\n${btn}\nResponse.Write "<a href=""javascript:openX()"">X</a>"\n%><script>function openX() { window.open(u); }</script></body></html>`), target]);
  const h = r.diag.handlers.join('\n');
  assert.match(h, /calls a function: not defined in any read/, 'missing function reported');
  assert.match(h, /calls a function: found, but no page name inside/, 'function without a page name reported');
  assert.match(h, /code: Response\.Write "<input type=button name=setmem/, 'original line kept for the log');
  console.log('classic ASP sub-window button checks passed');
}

// Classic ASP: pages writing HTML from Subs stay screens; a menu built from a database
{
  const files = [
    { path: 'D/ampd/bp/bp.asp', text: '<%\nCall Main()\nSub Main()\n  RW "<input type=button value=\'消化表\' onclick=""window.open(\'./forcast.asp?s=1\')"">"\nEnd Sub\nSub RW(s)\n  Response.Write s\nEnd Sub\n%>' },
    { path: 'D/ampd/bp/forcast.asp', text: '<%\nOption Explicit\nDim a\nmain\nSub main()\n  Response.Write "<table></table>"\nEnd Sub\n%>' },
    { path: 'D/ampd/lib/CommonFunc.asp', text: '<%\nOption Explicit\nFunction Fmt(x)\n  Fmt = x\nEnd Function\n%>' },
    { path: 'D/ampd/workflow/wf_menu.asp', text: '<html><title>m</title><a href="wf_menu2.asp?g=1">一般</a></html>' },
    { path: 'D/ampd/workflow/wf_menu2.asp', text: `<html><title>m2</title><body><%
Set ObjRS = Conn.Execute(sql)
Do While Not ObjRS.EOF
  Response.Write MakeLink(ObjRS("path"), ObjRS("post"), ObjRS("target"), ObjRS("content"))
  ObjRS.MoveNext
Loop
Function MakeLink(dt_path, dt_post, dt_target, dt_content)
  ret = ret & "<a href=" & dt_path
  If dt_post = True then
    ret = ret & "?shainb=" & shainb
  End If
  If dt_target <> "" then ret = ret & " target=" & dt_target
  ret = ret & ">" & dt_content & "</a><br>" & vbCrLf
  MakeLink = ret
End Function
%></body></html>` },
    { path: 'D/ampd/yoyaku/shin_yoyaku_all.asp', text: '<html><title>予約</title><table></table></html>' },
    { path: 'D/ampd/register/keiyakusho.asp', text: '<html><title>契約書</title><table></table></html>' },
    { path: 'D/ampd/register/linked.asp', text: '<html><title>l</title></html>' },
    { path: 'D/ampd/register/other.asp', text: '<html><title>o</title><a href="linked.asp">l</a></html>' },
  ];
  const r = core.analyze(files);
  const key = (p) => 'asp:D/ampd/' + p;
  const trig = (a, b) => (r.edges.find((e) => e.from === key(a) && e.to === key(b)) || {}).triggers;
  assert.ok(r.screens.some((s) => s.key === key('bp/forcast.asp')) && r.screens.some((s) => s.key === key('bp/bp.asp')), 'pages writing HTML from Subs are screens');
  assert.ok(!r.screens.some((s) => s.file.endsWith('CommonFunc.asp')), 'function-only file is not a screen');
  assert.deepEqual(trig('bp/bp.asp', 'bp/forcast.asp'), [{ type: 'button', label: '消化表' }], 'RW helper writes the button');
  assert.equal(trig('workflow/wf_menu2.asp', 'yoyaku/shin_yoyaku_all.asp'), undefined, 'DB menu items are not guessed');
  assert.equal(trig('workflow/wf_menu2.asp', 'register/keiyakusho.asp'), undefined);
  assert.ok(!r.edges.some((e) => e.triggers.some((t) => t.type === 'dbmenu')), 'no DB menu edges');
  assert.ok(r.diag.dbMenus.includes('D/ampd/workflow/wf_menu2.asp'), 'DB menu page still listed in the load log');
  console.log('classic ASP DB menu checks passed');
}

// Classic ASP: page paths held in VBScript variables, as written in real in-house systems (from load logs)
{
  const cases = [
    ['var with concat', `url = "./kosu2.asp?shainb=" & shainb\nRW "<input type=button value='戻る' onclick=""location.href='" & url & "'"">"`, ['kosu2.asp:button「戻る」']],
    ['chained var', `url = "./kosu2.asp?shainb=" & shainb\nurl_ = url & "&mode=1"\nRW "<input type=button value='戻る' onclick=""location.href='" & url_ & "'"">"`, ['kosu2.asp:button「戻る」']],
    ['self-append keeps the page', `url = "a.asp?x=1"\nurl = url & "&y=2"\nResponse.Write "<a href='" & url & "'>A</a>"`, ['a.asp:link「A」']],
    ['Const + Redirect', `Const BASE_FILE = "bp_edit.asp"\nResponse.Redirect HOME_URL & BASE_FILE & "?shainb=" & x`, ['bp_edit.asp:other']],
    ['form action var unquoted', `url = "kosu2.asp?shainb=" & s\nRW "<form name=myForm method=post action=" & url & "?mode=2>"\nRW "<input type=submit value='登録'>"\nRW "</form>"`, ['kosu2.asp:button「登録」']],
    ['if/else two values', `If a Then\n  url = "a.asp"\nElse\n  url = "b.asp"\nEnd If\nResponse.Write "<a href='" & url & "'>次へ</a>"`, ['a.asp:link「次へ」', 'b.asp:link「次へ」']],
    ['one-line If', `If a Then url = "a.asp" Else url = "b.asp"\nResponse.Redirect url`, ['a.asp:other', 'b.asp:other']],
    ['colon statements', `Dim url : url = "a.asp"\nResponse.Redirect url`, ['a.asp:other']],
    ['option values in select', `url = "a.asp?s=" & s\nRW "<select name=sel1 onChange='location.href=value;'>"\nRW "<option value='" & url & "&k=1'>一覧</option>"\nRW "</select>"`, ['a.asp:menu「一覧」']],
    ['Server.Transfer var', `nextPage = "sub/c.asp"\nServer.Transfer nextPage`, ['sub/c.asp:other']],
    ['var in <%= %>', `url = "a.asp"\n%><a href="<%=url%>?x=1">A</a><%`, ['a.asp:link「A」']],
    ['var in a written script', `url = "a.asp"\nRW "<script>function go(){ location.href='" & url & "'; }</script>"\nRW "<input type=button value='行く' onclick='go()'>"`, ['a.asp:button「行く」']],
    ['line continuation', `RW "<a href='a.asp?x=" & _\n  x & "'>続き</a>"`, ['a.asp:link「続き」']],
    ['Chr(34) quotes', `Response.Write "<a href=" & Chr(34) & "a.asp" & Chr(34) & ">C34</a>"`, ['a.asp:link「C34」']],
    ['link text before title', `Response.Write "<a href='a.asp' title='詳細を表示'>詳細</a>"`, ['a.asp:link「詳細」']],
    ['comments ignored', `' Response.Redirect "a.asp"\nRem Response.Redirect "b.asp"`, []],
    ['self post ignored', `RW "<form method=post action=''>"`, []],
    ['JS function parameter', `RW "<input type=button value='X' onclick=""go('b.asp')"">"\nRW "<script>function go(u){ location.href = u; }</script>"`, ['b.asp:button「X」']],
  ];
  const others = ['a.asp', 'b.asp', 'kosu2.asp', 'bp_edit.asp', 'sub/c.asp'].map((n) => ({ path: 'V/app/' + n, text: `<html><title>${n}</title><table></table></html>` }));
  for (const [name, body, want] of cases) {
    const r = core.analyze([{ path: 'V/app/p.asp', text: `<html><title>p</title><body><%\n${body}\n%></body></html>` }, ...others]);
    const got = r.edges.filter((e) => e.from === 'asp:V/app/p.asp')
      .map((e) => e.to.replace('asp:V/app/', '') + ':' + e.triggers.map((t) => t.type + (t.label ? `「${t.label}」` : '')).join(',')).sort();
    assert.deepEqual(got, [...want].sort(), name);
  }
  console.log('classic ASP variable checks passed');
}

// Links to sites outside the project: only full URLs written in the page, tagged, never screens
{
  const files = [
    { path: 'W/app/menu.asp', text: `<html><title>メニュー</title><body>
<a href="http://www.google.co.jp/search?q=1">検索</a>
<a href="http://intra.example.local/app/list.asp">一覧</a>
<input type="button" value="マニュアル" onclick="window.open('https://manual.example.com/doc.pdf')">
<form action="https://pay.example.com/checkout"><input type="submit" value="支払う"></form>
<script src="https://cdn.example.com/jquery.js"></script><img src="http://img.example.com/a.png">
<% Response.Redirect "http://sso.example.com/login" %>
<% Response.Write "<a href='http://help.example.com/'>ヘルプ</a>" %>
<a href="missing.asp">gone</a>
</body></html>` },
    { path: 'W/app/list.asp', text: '<html><title>一覧</title></html>' },
  ];
  const r = core.analyze(files);
  const menu = r.screens.find((s) => s.file.endsWith('menu.asp'));
  assert.equal(r.screens.length, 2, 'outside links are not screens');
  assert.ok(r.edges.some((e) => e.from === menu.key && e.to.endsWith('list.asp')), 'full URL to a project page stays a transition');
  assert.deepEqual(menu.external.map((o) => [o.url, o.triggers[0].type, o.triggers[0].label]), [
    ['http://help.example.com/', 'link', 'ヘルプ'],
    ['http://sso.example.com/login', 'other', ''],
    ['http://www.google.co.jp/search', 'link', '検索'],
    ['https://manual.example.com/doc.pdf', 'button', 'マニュアル'],
    ['https://pay.example.com/checkout', 'button', '支払う'],
  ], 'script src / img / relative missing pages are left out');
  const st = { rootName: 'W', ...r };
  assert.ok(report.trees(st, 'zh')[0].lines.some((l) => l.includes('http://help.example.com/ [项目外]')));
  assert.match(report.toMarkdown(st, { lang: 'ja', anon: true }), /→ \[プロジェクト外\] ×5/);
  assert.ok(!report.toMarkdown(st, { lang: 'ja', anon: true }).includes('example.com'), 'anonymized document hides URLs');
  console.log('outside-the-project link checks passed');
}

// Obvious conditions on a transition: server-side If on the session / request / a permission variable
{
  const files = [
    { path: 'W/app/menu.asp', text: `<html><title>メニュー</title><body>
<a href="list.asp">一覧</a>
<% If Session("kengen") = "1" Then %>
  <input type="button" value="管理" onclick="location.href='admin.asp'">
<% Else %>
  <a href="request.asp">申請</a>
<% End If %>
<% If rs.EOF Then %><a href="empty.asp">空</a><% End If %>
<%
If Request("mode") = "edit" Then Response.Write "<input type=button value='編集' onclick=""location.href='edit.asp'"">"
If Session("level") >= 3 Then
  Response.Write "<a href='both.asp'>両方</a>"
End If
%>
<a href="both.asp">両方2</a>
<script>if (x) { location.href = 'client.asp'; }</script>
</body></html>` },
    ...['list', 'admin', 'request', 'empty', 'edit', 'both', 'client'].map((n) => ({ path: `W/app/${n}.asp`, text: `<html><title>${n}</title></html>` })),
  ];
  const r = core.analyze(files);
  const cond = (n) => r.edges.find((e) => e.to.endsWith('/' + n + '.asp')).cond;
  assert.deepEqual(cond('admin'), ['Session("kengen") = "1"']);
  assert.deepEqual(cond('request'), ['Not (Session("kengen") = "1")'], 'Else branch');
  assert.deepEqual(cond('edit'), ['Request("mode") = "edit"'], 'one-line If');
  assert.equal(cond('list'), undefined);
  assert.equal(cond('empty'), undefined, 'not a permission check');
  assert.equal(cond('both'), undefined, 'also linked without a condition');
  assert.equal(cond('client'), undefined, 'client-side if');
  const st = { rootName: 'W', ...r };
  assert.ok(report.trees(st, 'ja')[0].lines.some((l) => l.includes('「管理」') && l.includes('［条件：ログイン中のユーザーの「kengen」が「1」のとき］')));
  const anon = report.toMarkdown(st, { lang: 'zh', anon: true });
  assert.match(anon, /有条件的跳转/);
  assert.ok(anon.includes('［有条件］') && !anon.includes('kengen'), 'anonymized: no condition text');
  console.log('transition condition checks passed');
}
