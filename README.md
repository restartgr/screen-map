# screen-map — 画面遷移 説明書メーカー

老旧日本系统（VB6 / VB.NET / C# WinForms / ASP.NET WebForms / 经典 ASP）的「模块关系・画面一览・画面跳转」整理工具。
单个 HTML 文件，用 Chrome / Edge 双击打开即可，不联网、不调用大模型，代码只在本机读取。

[在线示例](https://restartgr.github.io/screen-map/?demo=1) 会直接解析[本仓库创作的十页 WebForms 小商店](examples/webforms-shop/README.md)：10 个画面、13 条普通跳转和 1 个公共菜单。页面也可手动选择本地项目文件夹；示例不包含真实客户代码。

## 交付

- 交付文件：`dist/screen-map.html`（可作为 Gmail 附件发送）
- 开发时也可直接打开 `src/index.html`；它会从同目录读取三个脚本文件
- 修改源码后重新生成：`node build.mjs`
- `build.mjs` 会把 `examples/webforms-shop/` 的源码嵌入示例入口，并同步生成 `docs/index.html` 供 GitHub Pages 使用

## 用法

1. 双击 `screen-map.html`，选择有 `.sln` 的文件夹。
2. 在「画面遷移マップ」中点选页面，直接阅读来源、去向与触发操作。需要纠错时点「遷移を直す」修改或删除关系；模块与画面的批量编辑、完整树状图在下方可展开。
3. 导出给 AI 的简短 Markdown。它只列页面和页面之间的直接跳转，让 ChatGPT / Claude 画出只含页面节点的 Mermaid 图。按钮、链接和公共菜单仍可在工具里查看，不会展开成图里的中间节点或满屏连线。

中途可以点「作業を保存」下载 `.json`，下次打开继续。需要保密时打开「名前を ID に置き換える」；AI 生成的图可在本机用「名前に戻す」恢复名称。

读不出画面时，「① 读取」页会说明原因（发布目录、ASP.NET Core 等），并可以点「下载读取日志（.txt）」。日志列出读取的文件、没读的文件、跳过的 bin/obj 文件夹和读取错误，只有路径和大小，没有文件内容。日志还会列出：找不到目标的链接；每个页面的进出跳转数和构成（脚本、函数、事件绑定、`.js`、路径出现在哪里的个数）；所有识别到的跳转；没人直接链接到的页面（包括只能从公共菜单进入的）在哪些文件第几行被提到、那里是什么位置（属性 / 脚本 / 服务器代码 / 注释等）、所在函数被谁调用，以及那一行的「形状」。形状里标识符换成 `x`、字符串换成 `"…"`、日文和数字去掉，只留下要找的页面文件名，所以不含代码和画面文字，但足够判断是哪种写法没识别。另外，对写着这些页面名的函数，日志会列出函数的代码和这个函数名在所有文件里被用到的每一行；对「调用的函数里找不到页面名」的按钮，会列出它逐层调用到的函数（`*` 表示含页面名，`?` 表示找不到定义），方便看出是调用方式没识别还是超过了 3 层。日志的「找到的跳转」里每条跳转下面附上依据的代码（和「查看代码」相同）；`window.open(变量, …)`、`location = 变量` 这类没写页面名的地方，附一段源码分析（`[analysis]`）：这个变量在函数里由哪几段拼成、最终打开哪个页面，以及 `window.open` 的第 2 个参数只是窗口名（和某个页面同名时特别注明「没有打开那个页面」）。勾掉「ログにコード行を含める」时这些代码行不写入。

## 准确性

这是静态代码分析，能帮助快速找出候选关系，但不能证明运行时一定发生跳转。动态路由、反射、数据库或配置驱动的页面，以及条件分支，都可能漏报或误报；超过 5 MB 的文件会跳过并提示。接入大模型也不能代替运行验证，因此工具保持离线，AI 仅通过用户主动导出的文档参与后续整理。

## 能识别的内容

| 种类 | 画面名 | 跳转 | 起点 |
|---|---|---|---|
| VB.NET / C# WinForms | `Me.Text` / `this.Text`，`lblTitle.Text` | `FrmX.Show/ShowDialog`、创建后调用 `Show/ShowDialog`、`ShowForm(Of FrmX)` | `MainForm`、`StartupObject`、`Application.Run` |
| VB6 | `.frm` 的 `Caption` | `frmX.Show` | `.vbp` 的 `Startup` |
| ASP.NET WebForms | `Title=`、`<title>`、`Page.Title`、`lblTitle` | 代码和标记里的 `*.aspx`、URL 常量、用户控件、母版页菜单 | `loginUrl` / `defaultUrl` / `Default.aspx` |
| 经典 ASP（`.asp`） | `<title>`；多数页面共用同一个 `<title>`（系统名）时改用 `<h1>`〜`<h3>` | `<a href>`、`<form action>`、`onclick` 等事件 / `javascript:` 里的 `location.href`・`window.open`（包括 `<script>` 和 `<script src>` 引用的 `.js` 里的函数；用 `<!-- //-->` 包起来的旧式脚本；URL 先放进变量再打开的写法）、箭头函数 / `const f = function` / 对象方法、模板字符串、JS 里的 URL 常量和 URL 表（`var URL_CAL = "…asp"`、`{cal: "…asp"}`）、jQuery `click` / `on` / `bind` / `delegate` 和 `querySelector` / `addEventListener`（按 `#id`、`.class`、`[name=…]` 找到按钮文字）、`$('#dlg').load()` 等 Ajax 打开的弹出画面（目标页面输出 HTML 时才算，JSON 接口不算）、客户端 VBScript（`Sub btnX_onclick`、`<script for= event=>`）、`<select>` 的 `<option value="x.asp">`、`<area>`、`<frame>` / `<iframe>`、`<meta refresh>`、`<%= 变量 %>` 和 `Response.Write` 里拼接的 URL 变量、服务器代码里的页面路径、只被一两个页面引用的 `.js` 里的页面 URL、`Response.Write` 输出的链接和按钮、链接到 `.asp` 的静态 `.html` 入口页；从页面算不出的路径（基准路径变量拼接、IIS 虚拟目录名不同）按路径末尾唯一匹配、`Response.Redirect` / `Server.Transfer`（包括变量）。被 `<!-- #include -->` 的文件不算画面，里面的链接按公共菜单处理；但写在 include 文件的 `Function` / `Sub` 里的链接，如果这个过程只被 3 个以内的页面调用，就算作这些页面自己的跳转。设置了 PDF / CSV 等 `ContentType` 的页面只有在没有表单、按钮、链接时才当作下载页面（例如「`?mode=pdf` 时输出 PDF，否则显示表单」的页面仍是画面） | 应用根目录的 `default.asp` / `index.asp` / `login.asp`，否则 `*logon.asp` / `*login.asp` |
| 模块 | `.sln` / `.vbproj` / `.csproj` / `.vbp` / Web 站点；经典 ASP 按应用文件夹分（有 `global.asa` 的文件夹，否则 `.asp` 所在的上一两层文件夹） | `ProjectReference`、对自家 DLL 的 `Reference` | |

每条跳转都会写出**操作方式**（不出现函数名、控件名）：

| 操作 | 文档里的写法（日语 / 中文） | 判断依据 |
|---|---|---|
| 按钮 | ボタン「受注一覧」 / 按钮「受注一覧」 | Button 的 Click，按钮上的文字取自 Designer / Caption / Text |
| 链接 | リンク「顧客検索」 / 链接「顧客検索」 | `<a>`、HyperLink、LinkButton、LinkLabel |
| 菜单 | メニュー「顧客管理」 / 菜单「顧客管理」 | ToolStripMenuItem、VB6 Menu、asp:MenuItem |
| 功能键 | F5 キー / F5 键 | KeyDown 里的 `Keys.F5` / `vbKeyF5` |
| 列表 | 一覧の行を選択 / 选择列表中的一行 | DataGridView 双击、GridView RowCommand 等 |
| 自动 | 画面を開くと自動で / 打开画面时自动 | Form_Load、Page_Load |
| 其他 | 処理の中で / 处理过程中 | 找不到对应的用户操作时 |

自动识别的写法可以在「④ 遷移」里直接改。

每条跳转下面有「コードを見る / 查看代码」（默认折叠），点开显示这条跳转依据的几行源代码：写着目标页面文件名的地方（一直到用它的 `window.open` / `Response.Redirect`），如果那里在某个函数里，再往上找调用这个函数的那一行（最多 3 层，例如 `.js` 函数 → 被 include 文件里的按钮调用 → 被页面调用）。来自公共菜单的跳转同样可以查看。代码只在工具里显示，不进入导出给 AI 的 Markdown。

只标明显的条件：指向目标的地方全部在服务器端的 `If Session(...)`、`If Request(...)`、权限类变量的判断里（WebForms 也认 `if (User.IsInRole(...))` 和 `控件.Visible = User.IsInRole(...)`），跳转旁边会注明「条件：…」，内容是代码里的原文。客户端 JavaScript 的 if、其他判断，以及在别的函数里判断的情况都不标。

页面里直接写死的外部 URL（`http(s)://…`，不是项目里的文件）带「项目外」标签单独列出，不算画面，也不算跳转。

识别不到的：画面名或跳转目标存在数据库 / 配置文件里、用反射或字符串动态打开画面、MVC 路由。这些需要在工具里手动补充。

## 测试

```bash
node test/run.mjs test/fixtures/Sample          # 树状图
node test/run.mjs test/fixtures/Sample --md     # Markdown
node test/check.mjs                             # 回归断言
node test/stress.mjs                            # 500 画面 / 每个文件约 200KB
```
