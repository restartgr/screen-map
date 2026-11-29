// 250 WinForms + 250 ASP.NET pages, each code file ~200KB, in memory
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SMCore = require('../src/core.js'), SMReport = require('../src/report.js');
const files = [{ path: 'Big/Win/Win.vbproj', text: '<Project><OutputType>WinExe</OutputType></Project>' }, { path: 'Big/Web/Web.vbproj', text: '<Project></Project>' }, { path: 'Big/Web/web.config', text: '<configuration/>' }];
const filler = (i) => Array.from({ length: 2500 }, (_, k) => `        Dim v${k} As String = "値${k}" ' コメント ${i}\n        If v${k} = "" Then Call DoSomething(v${k}, ${k})\n`).join('');
for (let i = 0; i < 250; i++) {
  files.push({ path: `Big/Win/Frm${i}.Designer.vb`, text: `Partial Class Frm${i}\n    Inherits System.Windows.Forms.Form\n    Sub Init()\n        Me.Text = "画面${i}"\n    End Sub\nEnd Class` });
  files.push({ path: `Big/Win/Frm${i}.vb`, text: `Public Class Frm${i}\n    Sub Go()\n${filler(i)}        Dim f As New Frm${(i * 7 + 1) % 250}\n        f.ShowDialog()\n        Frm${(i * 3 + 2) % 250}.Show()\n    End Sub\nEnd Class` });
  files.push({ path: `Big/Web/P${i}.aspx`, text: `<%@ Page Title="ページ${i}" CodeFile="P${i}.aspx.vb" %><a href="P${(i + 1) % 250}.aspx">next</a>` });
  files.push({ path: `Big/Web/P${i}.aspx.vb`, text: `Partial Class P${i}\n    Inherits System.Web.UI.Page\n    Sub Go()\n${filler(i)}        Response.Redirect("P${(i * 5) % 250}.aspx?x=1")\n    End Sub\nEnd Class` });
}
const mb = files.reduce((a, f) => a + f.text.length, 0) / 1e6;
let t0 = performance.now();
const r = SMCore.analyze(files);
const tA = performance.now() - t0; t0 = performance.now();
const md = SMReport.toMarkdown({ rootName: 'Big', ...r }, { lang: 'ja' });
console.log(`files=${files.length} chars=${mb.toFixed(0)}M screens=${r.screens.length} edges=${r.edges.length} analyze=${Math.round(tA)}ms markdown=${Math.round(performance.now() - t0)}ms md=${(md.length / 1024).toFixed(0)}KB`);
const parts = md.split(/\n(?=## )/);
for (const p of parts) console.log(p.split('\n')[0].slice(0, 30), (p.length / 1024).toFixed(0) + 'K');
const tl = SMReport.trees({ rootName: 'Big', ...r }, 'ja').flatMap((t) => t.lines);
console.log('tree lines', tl.length, 'max len', Math.max(...tl.map((l) => l.length)));
