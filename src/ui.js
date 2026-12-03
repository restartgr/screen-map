/*
 * SMUI — editing screens in the page. Everything stays in memory; files are only
 * read from the chosen folder and written via the browser's own "download".
 */
const SMUI = (() => {
  const L = {
    ja: {
      app: '画面遷移 説明書メーカー',
      privacy: 'ネット接続なし：コードはこのパソコンの中だけで読み込みます',
      tabs: ['① 読み込み', '② 画面遷移マップ', '③ 出力'],
      pick: 'プロジェクトのフォルダを選ぶ',
      demo: '10画面のサンプルで試す', demoSource: 'サンプルのソースコードを見る',
      pickHint: 'ソリューション（.sln）があるフォルダ、またはその上のフォルダを選んでください。クラシック ASP は .asp があるフォルダ（wwwroot など）で構いません。サブフォルダもすべて読み込みます。',
      pickWarn: 'ブラウザに「アップロード」「ファイルの閲覧を許可」などと表示されますが、どこにも送信されません。このページの中で読むだけです。',
      openJson: '保存した作業ファイル（.json）を開く',
      reading: (n, t) => `読み込み中… ${n} / ${t} ファイル`,
      analyzing: '解析中…',
      done: (f, m, s, e) => `読み込み完了：${f} ファイル → モジュール ${m}・画面 ${s}・遷移 ${e}`,
      sjis: (n) => `Shift_JIS のファイル ${n} 件を自動で変換しました。`,
      skipped: (n) => `5 MB を超えるファイル ${n} 件は解析対象外です。遷移が欠ける可能性があります。`,
      noScreen: '画面が見つかりませんでした。このツールで読めるソースコードがこのフォルダにはないようです。',
      why: {
        razor: '.cshtml / .razor があります。ASP.NET Core・MVC の画面で、このツールは対応していません（対応：WinForms・VB6・ASP.NET WebForms の .aspx・クラシック ASP の .asp）。',
        compiled: '.dll / .exe があります。サーバーに配置済み（ビルド後）のフォルダの可能性があります。ビルド前のソースコードのフォルダを選んでください。',
        otherWeb: '.php / .jsp / .html などがあります。ASP.NET WebForms・クラシック ASP 以外の Web 画面には対応していません。',
      },
      ignoredFiles: (list) => `読み込まなかったファイル：${list}`,
      saveLog: '読み込みログを保存（.txt）',
      logCode: 'ログにコード行を含める',
      logHint: (r, i, e) => `読み込み ${r}・対象外 ${i}・エラー ${e}。ファイル全体は入りません。チェックすると、漏れの調査に必要な行だけ元のコードで入ります。`,
      hadErrors: (n) => `読み込み中のエラーが ${n} 件あります。「読み込みログを保存」で内容を確認できます。`,
      analyzeFailed: (m) => `解析でエラーが発生しました：${m}　「読み込みログを保存」して開発者に送ってください。`,
      noScreenTry: '.sln / .vbproj / .csproj / .vbp / .aspx / .asp / .frm / .vb / .cs があるフォルダを選び直してください。まず「10画面のサンプルで試す」で動きを確認することもできます。',
      next: '画面遷移マップを見る →',
      steps: 'フォルダを読み込むと画面同士のつながりが表示されます。必要なら名前や遷移を直して出力してください。作業は JSON で保存できます。',
      mapHint: '左から画面を選ぶと、どこから来て、何をすると次にどこへ行くかが分かります。',
      editLinks: '遷移を直す', doneEdit: '編集を終える', destCount: (n) => `行き先 ${n}`,
      advanced: 'モジュール・画面をまとめて編集', treePreview: '全体の遷移ツリーを見る',
      aiNote: 'AI は任意です。コードは自動送信されません。',
      save: '作業を保存', saved: '保存しました',
      cId: 'ID', cMod: 'モジュール名', cKind: '種類', cLang: '言語', cCount: '画面数', cDeps: '依存先', cInc: '対象', cDesc: '説明（業務上の意味など）',
      cName: '画面名', cProg: 'プログラム名', cFile: 'ファイル', cModule: 'モジュール', cEntry: '起点',
      allMods: 'すべてのモジュール', search: '画面名を探す', onlyNoTitle: '画面名が取れなかったものだけ', showExcl: '対象外も表示',
      baseForm: '基底フォーム', modHint: '「対象」を外すと、そのモジュールと画面は説明書に出ません（共通部品・テスト用など）。',
      scrHint: '画面名は自由に直せます。「起点」はツリーの一番上に来る画面（ログイン・メニューなど）です。',
      to: 'ここから行ける画面', opPh: '操作（例：ボタン「登録」）', from: 'ここに来る画面', add: '追加', remove: '削除',
      addPh: '遷移先を選んで追加…', none: 'なし', pickLeft: '左の一覧から画面を選んでください。',
      viaMaster: () => '共通メニューからも行けます', showCode: 'コードを見る', srcTarget: '行き先の画面名が書かれている所', srcCaller: '上の処理を呼び出している所', srcLine: (n) => `${n} 行目`, srcNone: 'コードの場所は見つかりませんでした（手動で追加した遷移など）', menuCode: (n) => `共通部品「${n}」のコード`, manual: '手動', outside: 'プロジェクト外', outsideTitle: 'プロジェクト外へのリンク（ページに URL を直接記載）',
      treeHint: '起点画面から遷移できる画面を階層で表示しています。',
      exportHint: 'AI に渡すのは画面名と直接の遷移だけ。ボタンやリンク、共通メニューは図のノードや大量の線になりません。',
      outLang: '出力の言語', guess: 'AI に業務グループと画面の役割も推測させる', guessHint: '名前を ID に置き換えている場合は使えません（名前がないと推測できないため）。', anon: '名前を ID に置き換える（機密保護）', withDesc: '説明欄も出力する',
      anonHint: 'オンにすると画面名や説明は出力されず、S01 などの ID だけになります。AI が作った図は、下の「名前に戻す」で元の名前に戻せます。',
      dl: 'Markdown をダウンロード', copy: 'コピー', copied: 'コピーしました',
      restoreTitle: 'AI が作った図（Mermaid）を名前に戻す', restorePh: 'AI の回答（Mermaid コード）をここに貼り付け', restoreBtn: '名前に戻す',
      unsaved: '保存していない変更があります。',
      badJson: 'このファイルは作業ファイルではありません。',
    },
    zh: {
      app: '画面跳转 说明文档生成器',
      privacy: '不联网：代码只在这台电脑里读取',
      tabs: ['① 读取', '② 页面跳转图', '③ 导出'],
      pick: '选择项目文件夹',
      demo: '试用十页示例', demoSource: '查看示例源码',
      pickHint: '请选择有解决方案（.sln）的文件夹，或者它的上一级文件夹。经典 ASP 选有 .asp 的文件夹（比如 wwwroot）就可以。子文件夹会全部读取。',
      pickWarn: '浏览器可能会显示「上传」「允许查看文件」之类的提示，但不会发送到任何地方，只是在这个页面里读取。',
      openJson: '打开保存的进度文件（.json）',
      reading: (n, t) => `读取中… ${n} / ${t} 个文件`,
      analyzing: '解析中…',
      done: (f, m, s, e) => `读取完成：${f} 个文件 → 模块 ${m}・画面 ${s}・跳转 ${e}`,
      sjis: (n) => `已自动转换 ${n} 个 Shift_JIS 编码的文件。`,
      skipped: (n) => `${n} 个超过 5 MB 的文件未参与解析，跳转关系可能不完整。`,
      noScreen: '没有找到画面。这个文件夹里好像没有本工具能读取的源代码。',
      why: {
        razor: '里面有 .cshtml / .razor，这是 ASP.NET Core / MVC 的页面，本工具不支持（支持：WinForms、VB6、ASP.NET WebForms 的 .aspx、经典 ASP 的 .asp）。',
        compiled: '里面有 .dll / .exe，可能是已经部署到服务器上（编译后）的文件夹。请选择编译前的源代码文件夹。',
        otherWeb: '里面有 .php / .jsp / .html 等文件，本工具只支持 ASP.NET WebForms 和经典 ASP 的网页。',
      },
      ignoredFiles: (list) => `没有读取的文件：${list}`,
      saveLog: '下载读取日志（.txt）',
      logCode: '日志中包含代码行',
      logHint: (r, i, e) => `读取 ${r}・未读取 ${i}・出错 ${e}。日志不含整个文件；勾选后只附上排查漏抓所需的那几行原始代码。`,
      hadErrors: (n) => `读取时有 ${n} 个错误，可以点「下载读取日志」查看。`,
      analyzeFailed: (m) => `解析时出错：${m}　请点「下载读取日志」发给开发者。`,
      noScreenTry: '请重新选择有 .sln / .vbproj / .csproj / .vbp / .aspx / .asp / .frm / .vb / .cs 的文件夹。也可以先点「试用十页示例」看看效果。',
      next: '查看页面跳转图 →',
      steps: '读取文件夹后直接查看页面之间的关联。需要时修改名称或跳转，再导出文档。进度可以保存为 JSON。',
      mapHint: '从左侧选择页面，查看从哪里来、做什么操作、接着去哪里。',
      editLinks: '修改关系', doneEdit: '完成修改', destCount: (n) => `${n} 个去向`,
      advanced: '批量编辑模块和页面', treePreview: '查看完整跳转树',
      aiNote: '大模型是可选的。工具不会自动发送代码。',
      save: '保存进度', saved: '已保存',
      cId: 'ID', cMod: '模块名', cKind: '种类', cLang: '语言', cCount: '画面数', cDeps: '依赖', cInc: '包含', cDesc: '说明（业务含义等）',
      cName: '画面名', cProg: '程序名', cFile: '文件', cModule: '模块', cEntry: '起点',
      allMods: '全部模块', search: '搜索页面名称', onlyNoTitle: '只看没取到画面名的', showExcl: '显示未包含的',
      baseForm: '基类窗体', modHint: '取消「包含」后，这个模块和它的画面不会出现在文档里（公共组件、测试用等）。',
      scrHint: '画面名可以随意修改。「起点」是树状图最上层的画面（登录、菜单等）。',
      to: '从这里可以去', opPh: '操作（例：按钮「登录」）', from: '从这些页面进入', add: '添加', remove: '删除',
      addPh: '选择要添加的跳转目标…', none: '无', pickLeft: '请在左边列表里选择画面。',
      viaMaster: () => '也可以从公共菜单进入', showCode: '查看代码', srcTarget: '写着目标画面文件名的地方', srcCaller: '调用上面这段处理的地方', srcLine: (n) => `第 ${n} 行`, srcNone: '没有找到对应的代码位置（例如手动添加的跳转）', menuCode: (n) => `公共部件「${n}」的代码`, manual: '手动', outside: '项目外', outsideTitle: '项目外链接（页面里直接写死的 URL）',
      treeHint: '从起点画面出发，按层级显示能跳转到的画面。',
      exportHint: '给 AI 的内容只保留页面名称和直接跳转。按钮、链接和公共菜单不会变成图里的节点或满屏连线。',
      outLang: '导出语言', guess: '让 AI 顺便推测业务分组和画面作用', guessHint: '名称换成 ID 时不可用（没有名称就无法推测）。', anon: '把名称换成 ID（保护机密）', withDesc: '附上页面说明',
      anonHint: '打开后页面名和说明不会导出，只保留 S01 这样的 ID。AI 生成的图可以用下面的「换回名称」恢复。',
      dl: '下载 Markdown', copy: '复制', copied: '已复制',
      restoreTitle: '把 AI 生成的图（Mermaid）换回名称', restorePh: '把 AI 的回答（Mermaid 代码）粘贴到这里', restoreBtn: '换回名称',
      unsaved: '有未保存的修改。',
      badJson: '这不是进度文件。',
    },
  };

  let S = null; // state
  let lang = 'ja';
  let tab = 0;
  let dirty = false;
  let selected = null; // screen key on the transitions tab
  const ui = { mod: '', q: '', noTitle: false, excl: false, linkMod: '', linkQ: '', treeMod: '', anon: false, withDesc: false, guess: false, restoreIn: '', restoreOut: '' };

  try { lang = localStorage.getItem('sm-lang') || 'ja'; } catch {}
  const t = () => L[lang];

  // ---- tiny DOM helper ----
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value' || (k in el && typeof v !== 'string')) el[k] = v;
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
    return el;
  }
  const $ = (id) => document.getElementById(id);
  const touch = () => { dirty = true; };

  const modOf = (key) => S.modules.find((m) => m.key === key);
  const scrOf = (key) => S.screens.find((s) => s.key === key);
  const scrLabel = (s) => `${s.id} ${s.name}`;

  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = h('textarea', { value: text });
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    const old = btn.textContent;
    btn.textContent = t().copied;
    setTimeout(() => (btn.textContent = old), 1500);
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const safeName = (s) => (s || 'project').replace(/[\\/:*?"<>|\s]+/g, '_');

  function saveJson(btn) {
    download(`screen-map_${safeName(S.rootName)}_${today()}.json`, JSON.stringify({ app: 'screen-map', version: 1, ...S }, null, 1), 'application/json');
    dirty = false;
    if (btn) { const old = btn.textContent; btn.textContent = t().saved; setTimeout(() => (btn.textContent = old), 1500); }
  }

  // ---- loading ----
  const MAX_BYTES = 5 * 1024 * 1024;

  // Load log: every folder / file seen while reading, and why it was or wasn't used.
  // Paths and sizes only, never file contents. Kept out of S so saved .json stays small.
  let loadLog = null;
  function newLog(method, carry) {
    return { method, started: new Date(), root: '', dirs: 0, read: [], ignored: [], skipDirs: [], tooBig: [], errors: carry ? carry.errors : [], result: null };
  }
  const errText = (e) => (e && (e.name ? e.name + ': ' : '') + (e.message || '')) || String(e);
  const SKIP_DIR_NAME = /(^|\/)(bin|obj|packages|node_modules|\.git|\.svn|\.vs|TestResults)$/i;

  // File System Access API: lets us skip bin/obj without even listing them.
  async function collectFromHandle(dirHandle, log) {
    const out = [];
    const ignored = {};
    log.root = dirHandle.name;
    async function walk(handle, prefix) {
      log.dirs++;
      try {
        for await (const entry of handle.values()) {
          const p = prefix + '/' + entry.name;
          if (entry.kind === 'directory') {
            if (SKIP_DIR_NAME.test(p)) log.skipDirs.push(p);
            else await walk(entry, p);
          } else if (SMCore.isWanted(p)) out.push({ path: p, get: () => entry.getFile() });
          else { countExt(ignored, p); log.ignored.push(p); }
        }
      } catch (e) {
        log.errors.push(`${prefix}/ : ${errText(e)}`);
      }
    }
    await walk(dirHandle, dirHandle.name);
    return { root: dirHandle.name, items: out, ignored };
  }
  function collectFromInput(fileList, log) {
    const items = [], ignored = {};
    for (const f of fileList) {
      const path = f.webkitRelativePath || f.name;
      if (SMCore.isWanted(path)) items.push({ path, get: async () => f });
      else {
        countExt(ignored, path);
        // Right extension but inside bin/obj/...: say so, it's the usual surprise.
        log.ignored.push(path + (SMCore.isWanted('x/' + path.split('/').pop()) ? '  [bin/obj/packages]' : ''));
      }
    }
    const root = (fileList[0]?.webkitRelativePath || '').split('/')[0];
    log.root = root;
    return { root, items, ignored };
  }
  function countExt(counts, path) {
    const e = SMCore.extOf(path);
    if (e) counts[e] = (counts[e] || 0) + 1;
  }

  async function readAll({ root, items, ignored }, log) {
    const status = $('load-status');
    const files = [];
    let sjis = 0, done = 0, skipped = 0;
    const queue = [...items];
    async function worker() {
      while (queue.length) {
        const it = queue.shift();
        try {
          const file = await it.get();
          if (file.size <= MAX_BYTES) {
            const d = SMCore.decode(new Uint8Array(await file.arrayBuffer()));
            if (d.enc === 'shift_jis') sjis++;
            files.push({ path: it.path, text: d.text });
            log.read.push(`${it.path}  (${file.size} B, ${d.enc})`);
          } else { skipped++; log.tooBig.push(`${it.path}  (${file.size} B)`); }
        } catch (e) {
          log.errors.push(`${it.path} : ${errText(e)}`);
        }
        if (++done % 25 === 0 || done === items.length) status.textContent = t().reading(done, items.length);
      }
    }
    status.textContent = t().reading(0, items.length);
    await Promise.all(Array.from({ length: 8 }, worker));
    status.textContent = t().analyzing;
    await new Promise((r) => setTimeout(r, 20));
    loadLog = log;
    loadFiles(files, root, { sjis, skipped, ignored });
  }

  // Also used by tests: files = [{path, text}]
  function loadFiles(files, root, meta = {}) {
    let r;
    try {
      r = SMCore.analyze(files);
    } catch (e) {
      // Without this the page just sits on "analyzing..." and looks frozen.
      if (loadLog) loadLog.errors.push(`analyze : ${errText(e)}\n${e && e.stack || ''}`);
      console.error(e);
      const status = $('load-status');
      if (status) status.textContent = t().analyzeFailed(errText(e));
      renderLogButton();
      return;
    }
    const { diag = null, ...found } = r;
    S = { rootName: root, ...found, loadInfo: { files: files.length, sjis: meta.sjis || 0, skipped: meta.skipped || 0, ignored: meta.ignored || {}, at: new Date().toISOString() } };
    if (loadLog) loadLog.result = { modules: S.modules, screens: S.screens.length, edges: S.edges.length, unresolved: S.unresolved?.length || 0, unresolvedList: S.unresolved || [], diag };
    dirty = true;
    ui.linkMod = ''; ui.linkQ = '';
    selected = S.screens.find((s) => s.include && s.entry)?.key || S.screens.find((s) => s.include)?.key || null;
    // Nothing to show on the map: stay here so the reason is visible instead of an empty page.
    setTab(S.screens.length ? 1 : 0);
  }

  function loadDemo() {
    // The sample gets a log too, so the button is where people expect it.
    loadLog = newLog('demo (built-in sample)');
    loadLog.root = SMDemo.root + ' (demo)';
    loadLog.read = SMDemo.files.map((f) => `${f.path}  (${f.text.length} chars)`);
    loadFiles(SMDemo.files, SMDemo.root + ' (demo)');
    dirty = false;
  }

  async function pickFolder() {
    let log = null;
    if (window.showDirectoryPicker) {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'read' });
        log = newLog('showDirectoryPicker');
        await readAll(await collectFromHandle(handle, log), log);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        // Fall back to <input webkitdirectory>, but keep the reason in the log.
        log = log || newLog('showDirectoryPicker');
        log.errors.push(`showDirectoryPicker : ${errText(e)}`);
      }
    }
    pendingLog = log;
    $('folder-input').click();
  }
  let pendingLog = null;
  function pickedFromInput(fileList) {
    const log = newLog('input[webkitdirectory]', pendingLog);
    pendingLog = null;
    readAll(collectFromInput(fileList, log), log);
  }

  let logCode = true; // add the original source line under each shape line
  const dropCode = (s) => s.split(/\r?\n/).filter((l) => logCode || !/^\s+code: /.test(l)).join('\r\n');
  function logText() {
    const L = loadLog, x = t();
    const sec = (title, lines, max = 20000) => ['', `== ${title} (${lines.length}) ==`,
      ...lines.slice(0, max).map(dropCode), ...(lines.length > max ? [`... ${lines.length - max} more`] : [])];
    const ign = {};
    for (const p of L.ignored) countExt(ign, p.replace(/\s+\[.*$/, ''));
    const res = L.result;
    return [
      'screen-map load log',
      `time      : ${L.started.toISOString()}`,
      `browser   : ${navigator.userAgent}`,
      `page      : ${decodeURIComponent(location.pathname).slice(0, 200)}`,
      `method    : ${L.method}`,
      `folder    : ${L.root}`,
      `dirs      : ${L.dirs || '-'}`,
      `read      : ${L.read.length}`,
      `ignored   : ${L.ignored.length}  ${Object.entries(ign).sort((a, b) => b[1] - a[1]).map(([e, n]) => `${e}×${n}`).join(' ')}`,
      `skip dirs : ${L.skipDirs.length}`,
      `too big   : ${L.tooBig.length}`,
      `errors    : ${L.errors.length}`,
      res ? `result    : modules ${res.modules.length}, screens ${res.screens}, edges ${res.edges}, unresolved ${res.unresolved}` : 'result    : (analyze failed)',
      ...(res ? sec('modules', res.modules.map((m) => `${m.id || ''} ${m.name}  [${m.kind || '-'} / ${m.lang || '-'}]  ${m.path}`)) : []),
      ...(res ? sec('unresolved links (target page not found)', (res.unresolvedList || []).map((u) => `${u.raw}  ×${u.count}`)) : []),
      ...(res && res.diag ? [
        '', '== how to read the sections below ==',
        'Each line is shown as a shape: identifiers become x, strings "…", Japanese text and numbers are removed.',
        logCode ? 'Lines starting with "code:" are the original source line (untick "include code lines" before saving to leave them out).'
          : 'Original source lines were left out ("include code lines" was unticked).',
        `fallback  : ${JSON.stringify(res.diag.fallback)}`,
        `run-time navigation by kind : ${JSON.stringify(res.diag.runtimeNavKinds || {})}`,
        ...sec('pages that send back a file (CSV / Excel / PDF download): not screens, links to them not drawn', res.diag.downloads || []),
        ...sec('menus built from a database (link target is a DB value, not drawn)', res.diag.dbMenus || []),
        ...sec('buttons / links calling a function that is missing or holds no page name', res.diag.handlers || []),
        ...sec('unresolved links: which page writes them, place kind, line shape', (res.diag.unresolvedAt || [])),
        ...sec('navigation with no page name on its line (URL built at run time: variable, DB value, concatenation), max 10 per file', res.diag.runtimeNav || []),
        ...sec('<script src> / #include pointing to no file', res.diag.badRefs || []),
        ...sec('links matched only by guessing (file-name tail), check these', res.diag.guessed || []),
        ...sec('ajax calls dropped (target page returns data, not HTML)', res.diag.ajaxDropped || []),
        ...sec('pages nobody links to directly (not entry): where the file name is written, place kind, line shape', res.diag.orphans.map((x) => x.replace(/\n/g, '\r\n'))),
        ...sec('functions naming those pages: their code and every place the name is used', res.diag.openers || []),
        ...sec('web pages (in / via shared menu / out, and what the page contains)', res.diag.pages),
        ...sec('transitions found (from -> to [operation])', res.diag.edges),
      ] : []),
      ...sec('errors', L.errors),
      ...sec('read files', L.read.sort()),
      ...sec('too big (> 5 MB)', L.tooBig),
      ...sec('skipped folders (bin/obj/packages/...)', L.skipDirs.sort()),
      ...sec('ignored files', L.ignored.sort()),
      '',
    ].join('\r\n');
  }
  function saveLog() {
    if (!loadLog) return;
    download(`screen-map_log_${safeName(loadLog.root)}_${today()}.txt`, '\ufeff' + logText(), 'text/plain;charset=utf-8');
  }
  // Shown under the status line even when analysis failed and S is still empty.
  function renderLogButton() {
    const slot = $('log-slot');
    if (!slot) return;
    slot.replaceChildren(...(loadLog ? [
      h('button', { onclick: saveLog }, t().saveLog),
      h('label', { class: 'small' }, ' ', h('input', { type: 'checkbox', checked: logCode, onchange: (e) => { logCode = e.target.checked; } }), ' ' + t().logCode),
      h('span', { class: 'hint small' }, ' ' + t().logHint(loadLog.read.length, loadLog.ignored.length, loadLog.errors.length)),
    ] : []));
  }
  async function openJson(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'screen-map' || !Array.isArray(data.screens)) throw new Error();
      delete data.app; delete data.version;
      S = data;
      dirty = false;
      ui.linkMod = ''; ui.linkQ = '';
      selected = S.screens.find((s) => s.include && s.entry)?.key || S.screens.find((s) => s.include)?.key || null;
      setTab(1);
    } catch {
      alert(t().badJson);
    }
  }

  // ---- rendering ----
  function renderAll() {
    document.documentElement.lang = lang;
    document.title = t().app;
    $('app-title').textContent = t().app;
    $('privacy').textContent = t().privacy;
    $('save-btn').textContent = t().save;
    $('save-btn').disabled = !S;
    $('lang-ja').classList.toggle('on', lang === 'ja');
    $('lang-zh').classList.toggle('on', lang === 'zh');
    const tabs = $('tabs');
    tabs.replaceChildren(...t().tabs.map((name, i) => h('button', {
      class: 'tab' + (i === tab ? ' on' : ''), disabled: i > 0 && !S?.screens?.length, onclick: () => setTab(i),
    }, name)));
    const views = [renderLoad, renderMap, renderOutput];
    $('view').replaceChildren(views[tab]());
    if (tab === 0) renderLogButton();
  }
  function setTab(i) { tab = i; renderAll(); window.scrollTo(0, 0); }

  function renderMap() {
    const x = t();
    const sourceLink = S.rootName.startsWith('WebFormsShop (demo)')
      ? h('p', { class: 'hint' }, h('a', { href: 'https://github.com/restartgr/screen-map/tree/feat/simpler-map-review/examples/webforms-shop', target: '_blank', rel: 'noopener noreferrer' }, x.demoSource))
      : null;
    const disclosure = (label, contents) => {
      const summary = h('summary', {}, label);
      const box = h('details', { class: 'panel advanced' }, summary);
      box.addEventListener('toggle', () => box.replaceChildren(summary, ...(box.open ? contents() : [])));
      return box;
    };
    return h('div', {},
      h('div', { class: 'map-intro' }, h('p', { class: 'map-hint' }, x.mapHint), sourceLink),
      renderLinks(),
      disclosure(x.advanced, () => [renderModules(), renderScreens()]),
      disclosure(x.treePreview, () => [renderTree()]));
  }

  function renderLoad() {
    const x = t();
    const folderInput = h('input', { type: 'file', id: 'folder-input', webkitdirectory: true, multiple: true, hidden: true,
      onchange: (e) => e.target.files.length && pickedFromInput(e.target.files) });
    const jsonInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => e.target.files[0] && openJson(e.target.files[0]) });
    const box = h('div', { class: 'panel' },
      h('p', { class: 'lead' }, x.steps),
      h('div', { class: 'row' },
        h('button', { class: 'primary big', onclick: pickFolder }, '📁 ' + x.pick),
        h('button', { class: 'big', onclick: loadDemo }, x.demo),
        h('button', { class: 'big', onclick: () => jsonInput.click() }, x.openJson)),
      h('p', { class: 'hint' }, x.pickHint),
      h('p', { class: 'hint warn' }, x.pickWarn),
      folderInput, jsonInput,
      h('p', { id: 'load-status', class: 'status' }),
      h('p', { id: 'log-slot' }));
    if (S) {
      const v = SMReport.view(S);
      const info = S.loadInfo || {};
      box.append(h('div', { class: 'result' },
        h('p', { class: 'ok' }, x.done(info.files ?? '-', S.modules.length, S.screens.length, S.edges.length)),
        info.sjis ? h('p', {}, x.sjis(info.sjis)) : null,
        info.skipped ? h('p', { class: 'warn' }, x.skipped(info.skipped)) : null,
        S.screens.length ? null : renderNoScreen(info.ignored),
        loadLog?.errors.length ? h('p', { class: 'warn' }, x.hadErrors(loadLog.errors.length)) : null,
        v.screens.length ? h('button', { class: 'primary', onclick: () => setTab(1) }, x.next) : null));
    }
    return box;
  }

  function renderNoScreen(ignored) {
    const x = t();
    const { reasons, top } = SMCore.whyNoScreens(ignored);
    return h('div', { class: 'warn' },
      h('p', {}, x.noScreen),
      reasons.length ? h('ul', {}, reasons.map((r) => h('li', {}, x.why[r]))) : null,
      top.length ? h('p', { class: 'small muted' }, x.ignoredFiles(top.map(([e, n]) => `${e} × ${n}`).join('、'))) : null,
      h('p', {}, x.noScreenTry));
  }

  function renderModules() {
    const x = t();
    const kinds = SMReport.T[lang].kinds;
    return h('div', { class: 'panel' },
      h('p', { class: 'hint' }, x.modHint),
      h('table', {},
        h('thead', {}, h('tr', {}, [x.cId, x.cMod, x.cKind, x.cLang, x.cCount, x.cDeps, x.cInc, x.cDesc].map((c) => h('th', {}, c)))),
        h('tbody', {}, S.modules.map((m) => h('tr', { class: m.include ? '' : 'off' },
          h('td', { class: 'id' }, m.id),
          h('td', {}, h('input', { value: m.name, oninput: (e) => { m.name = e.target.value; touch(); } }), h('div', { class: 'path' }, m.path)),
          h('td', {}, kinds[m.kind] || m.kind),
          h('td', {}, m.lang),
          h('td', { class: 'num' }, S.screens.filter((s) => s.module === m.key).length),
          h('td', { class: 'small' }, m.deps.map((d) => modOf(d)?.id).filter(Boolean).join(', ')),
          h('td', { class: 'center' }, h('input', { type: 'checkbox', checked: m.include, onchange: (e) => { m.include = e.target.checked; touch(); e.target.closest('tr').classList.toggle('off', !m.include); } })),
          h('td', {}, h('input', { class: 'wide', value: m.desc, oninput: (e) => { m.desc = e.target.value; touch(); } })))))));
  }

  function moduleSelect(value, onchange) {
    return h('select', { onchange: (e) => onchange(e.target.value) },
      h('option', { value: '', selected: !value }, t().allMods),
      S.modules.map((m) => h('option', { value: m.key, selected: value === m.key }, `${m.id} ${m.name}`)));
  }
  const matchQ = (s, q) => !q || [s.id, s.name, s.program].some((v) => v.toLowerCase().includes(q.toLowerCase()));

  function renderScreens() {
    const x = t();
    const body = h('tbody');
    const fill = () => {
      const list = S.screens.filter((s) => (!ui.mod || s.module === ui.mod) && matchQ(s, ui.q)
        && (!ui.noTitle || !s.titleFound) && (ui.excl || s.include || s.base));
      body.replaceChildren(...list.map((s) => h('tr', { class: s.include ? '' : 'off' },
        h('td', { class: 'id' }, s.id),
        h('td', {}, h('input', { value: s.name, class: s.titleFound ? '' : 'guess', oninput: (e) => { s.name = e.target.value; s.titleFound = true; touch(); } })),
        h('td', {}, s.program, s.base ? h('span', { class: 'tag' }, x.baseForm) : null, h('div', { class: 'path' }, s.file)),
        h('td', { class: 'small' }, modOf(s.module)?.id),
        h('td', { class: 'center' }, h('input', { type: 'checkbox', checked: s.entry, onchange: (e) => { s.entry = e.target.checked; touch(); } })),
        h('td', { class: 'center' }, h('input', { type: 'checkbox', checked: s.include, onchange: (e) => { s.include = e.target.checked; touch(); e.target.closest('tr').classList.toggle('off', !s.include); } })),
        h('td', {}, h('input', { class: 'wide', value: s.desc, oninput: (e) => { s.desc = e.target.value; touch(); } })))));
    };
    fill();
    return h('div', { class: 'panel' },
      h('p', { class: 'hint' }, x.scrHint),
      h('div', { class: 'filters' },
        moduleSelect(ui.mod, (v) => { ui.mod = v; fill(); }),
        h('input', { type: 'search', placeholder: x.search, value: ui.q, oninput: (e) => { ui.q = e.target.value; fill(); } }),
        h('label', {}, h('input', { type: 'checkbox', checked: ui.noTitle, onchange: (e) => { ui.noTitle = e.target.checked; fill(); } }), ' ' + x.onlyNoTitle),
        h('label', {}, h('input', { type: 'checkbox', checked: ui.excl, onchange: (e) => { ui.excl = e.target.checked; fill(); } }), ' ' + x.showExcl)),
      h('table', {},
        h('thead', {}, h('tr', {}, [x.cId, x.cName, x.cProg, x.cModule, x.cEntry, x.cInc, x.cDesc].map((c) => h('th', {}, c)))),
        body));
  }

  function renderLinks() {
    const x = t();
    let editing = false;
    const icons = { button: '▣', link: '🔗', menu: '☰', list: '▤', key: '⌨', load: '⟳', other: '↗' };
    const opIcon = (e) => icons[e.triggers?.[0]?.type] || '↗';
    const list = h('div', { class: 'list' });
    const detail = h('div', { class: 'detail' });
    const outCount = (k) => S.edges.filter((e) => e.from === k).length;
    const fillList = () => {
      const items = S.screens.filter((s) => s.include && modOf(s.module)?.include && (!ui.linkMod || s.module === ui.linkMod) && matchQ(s, ui.linkQ));
      list.replaceChildren(...items.map((s) => h('button', {
        class: 'item' + (s.key === selected ? ' on' : ''), onclick: () => { selected = s.key; fillList(); fillDetail(); },
      }, h('span', { class: 'id' }, s.id), ' ', s.name, h('span', { class: 'count' }, x.destCount(outCount(s.key))))));
    };
    const fillDetail = () => {
      const s = selected && scrOf(selected);
      if (!s) { detail.replaceChildren(h('p', { class: 'hint' }, x.pickLeft)); return; }
      const outs = S.edges.filter((e) => e.from === s.key).map((e) => ({ e, s: scrOf(e.to) })).filter((o) => o.s).sort((a, b) => a.s.id.localeCompare(b.s.id));
      const ins = S.edges.filter((e) => e.to === s.key).map((e) => ({ e, s: scrOf(e.from) })).filter((o) => o.s).sort((a, b) => a.s.id.localeCompare(b.s.id));
      const masters = (S.masters || []).filter((m) => m.targets.includes(s.key));
      const options = S.screens.filter((o) => o.include && o.key !== s.key && !outs.some((x2) => x2.s.key === o.key));
      const sel = h('select', { class: 'wide' }, h('option', { value: '' }, x.addPh),
        S.modules.map((m) => {
          const opts = options.filter((o) => o.module === m.key);
          return opts.length ? h('optgroup', { label: `${m.id} ${m.name}` }, opts.map((o) => h('option', { value: o.key }, scrLabel(o)))) : null;
        }));
      const go = (target) => { selected = target.key; fillList(); fillDetail(); };
      const condNote = (e) => (e.cond?.length ? h('div', { class: 'relation-cond' }, SMReport.condText(e, lang)) : null);
      // the source lines behind a transition, folded until the user asks for them
      const codeBox = (src, summary = x.showCode) => h('details', { class: 'src' }, h('summary', {}, summary),
        ...(src?.length ? src.map((c) => h('div', { class: 'src-block' },
          h('div', { class: 'src-head' }, (c.role === 'caller' ? '↑ ' + x.srcCaller : x.srcTarget), h('span', { class: 'path' }, `${c.file}  ${x.srcLine(c.marks[0])}`)),
          h('pre', { class: 'src-code' }, c.lines.map((l, i) => h('span', { class: c.marks.includes(c.start + i) ? 'hit' : '' },
            h('i', {}, String(c.start + i).padStart(4)), ' ' + l))))) : [h('p', { class: 'muted small' }, x.srcNone)]));
      const sourceCards = ins.length ? ins.map((o) => h('div', { class: 'relation-card' },
        h('button', { class: 'relation-name', onclick: () => go(o.s) }, scrLabel(o.s)),
        h('div', { class: 'relation-op' }, h('span', { class: 'op-icon' }, opIcon(o.e)), ' ', SMReport.opText(o.e, lang) || x.manual),
        condNote(o.e), codeBox(o.e.src))) : [h('p', { class: 'muted' }, x.none)];
      const targetCards = outs.length ? outs.map((o) => h('div', { class: 'relation-card' },
        h('button', { class: 'relation-name', onclick: () => go(o.s) }, scrLabel(o.s)),
        h('div', { class: 'relation-op' }, h('span', { class: 'op-icon' }, opIcon(o.e)), ' ',
          editing ? h('input', { class: 'op', value: SMReport.opText(o.e, lang), placeholder: x.opPh, title: x.opPh,
            oninput: (ev) => { o.e.op = ev.target.value; touch(); } }) : (SMReport.opText(o.e, lang) || x.manual)),
        condNote(o.e), codeBox(o.e.src),
        editing ? h('div', { class: 'relation-actions' },
          h('button', { class: 'x', title: x.remove, onclick: () => { S.edges = S.edges.filter((e) => e !== o.e); touch(); fillList(); fillDetail(); } }, '×')) : null)) : [h('p', { class: 'muted' }, x.none)];
      const extCards = (s.external || []).map((o) => h('div', { class: 'relation-card outside' },
        h('div', { class: 'relation-name' }, h('span', { class: 'tag-outside' }, x.outside), ' ', o.url),
        h('div', { class: 'relation-op' }, h('span', { class: 'op-icon' }, opIcon(o)), ' ', SMReport.opText(o, lang) || x.manual)));
      detail.replaceChildren(...[
        h('div', { class: 'focus-screen' }, h('span', { class: 'id' }, s.id), h('strong', {}, s.name),
          h('button', { class: 'edit-toggle', onclick: () => { editing = !editing; fillDetail(); } }, editing ? x.doneEdit : x.editLinks)),
        h('div', { class: 'relation-grid' },
          h('section', {}, h('h4', {}, x.from), ...sourceCards),
          h('section', {}, h('h4', {}, x.to), ...targetCards)),
        extCards.length ? h('section', { class: 'outside-links' }, h('h4', {}, x.outsideTitle), ...extCards) : null,
        masters.length ? h('div', { class: 'hint' }, '☰ ' + x.viaMaster(),
          ...masters.filter((m) => m.src?.[s.key]).map((m) => codeBox(m.src[s.key], x.menuCode(m.name)))) : null,
        editing ? h('div', { class: 'row' }, sel, h('button', { onclick: () => {
          if (!sel.value) return;
          S.edges.push({ from: s.key, to: sel.value, auto: false, triggers: [] });
          touch(); fillList(); fillDetail();
        } }, x.add)) : null].filter(Boolean));
    };
    fillList();
    fillDetail();
    return h('div', { class: 'panel' },
      h('div', { class: 'filters' },
        S.modules.length > 1 ? moduleSelect(ui.linkMod, (v) => { ui.linkMod = v; fillList(); }) : null,
        h('input', { type: 'search', placeholder: x.search, value: ui.linkQ, oninput: (e) => { ui.linkQ = e.target.value; fillList(); } })),
      h('div', { class: 'split' }, list, detail));
  }

  function renderTree() {
    const pre = h('div');
    const fill = () => {
      const trees = SMReport.trees(S, lang).filter((tr) => !ui.treeMod || tr.module.key === ui.treeMod);
      pre.replaceChildren(...trees.map((tr) => h('section', {}, h('h3', {}, `${tr.module.id} ${tr.module.name}`), h('pre', { class: 'tree' }, tr.lines.join('\n')))));
    };
    fill();
    return h('div', { class: 'panel' },
      h('p', { class: 'hint' }, t().treeHint),
      h('div', { class: 'filters' }, moduleSelect(ui.treeMod, (v) => { ui.treeMod = v; fill(); })),
      pre);
  }

  function renderOutput() {
    const x = t();
    const ta = h('textarea', { class: 'md', readOnly: true, spellcheck: false });
    const md = () => SMReport.toMarkdown(S, { lang, anon: ui.anon, withDesc: ui.withDesc, guess: ui.guess });
    const fill = () => { ta.value = md(); };
    fill();
    const rin = h('textarea', { class: 'restore', placeholder: x.restorePh, value: ui.restoreIn, oninput: (e) => (ui.restoreIn = e.target.value) });
    const rout = h('textarea', { class: 'restore', readOnly: true, value: ui.restoreOut });
    const copyOut = h('button', { onclick: (e) => copy(rout.value, e.target) }, x.copy);
    return h('div', { class: 'panel' },
      h('p', { class: 'hint' }, x.exportHint),
      h('div', { class: 'filters' },
        h('label', {}, x.outLang + '：'),
        h('button', { class: lang === 'ja' ? 'on' : '', onclick: () => setLang('ja') }, '日本語'),
        h('button', { class: lang === 'zh' ? 'on' : '', onclick: () => setLang('zh') }, '中文'),
        h('label', {}, h('input', { type: 'checkbox', checked: ui.anon, onchange: (e) => { ui.anon = e.target.checked; fill(); } }), ' ' + x.anon),
        h('label', {}, h('input', { type: 'checkbox', checked: ui.withDesc, onchange: (e) => { ui.withDesc = e.target.checked; fill(); } }), ' ' + x.withDesc),
        h('label', { title: x.guessHint }, h('input', { type: 'checkbox', checked: ui.guess, onchange: (e) => { ui.guess = e.target.checked; fill(); } }), ' ' + x.guess)),
      h('p', { class: 'hint' }, x.anonHint),
      h('p', { class: 'hint warn' }, x.aiNote),
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: () => download(`${ui.anon ? 'system-map' : safeName(S.rootName)}_${today()}.md`, md(), 'text/markdown') }, '⬇ ' + x.dl),
        h('button', { onclick: (e) => copy(ta.value, e.target) }, x.copy),
        h('button', { onclick: (e) => saveJson(e.target) }, x.save + '（.json）')),
      ta,
      h('details', { open: !!ui.restoreIn },
        h('summary', {}, x.restoreTitle),
        rin,
        h('div', { class: 'row' }, h('button', { onclick: () => { ui.restoreOut = SMReport.restoreNames(rin.value, S); rout.value = ui.restoreOut; } }, x.restoreBtn), copyOut),
        rout));
  }

  function setLang(l) {
    lang = l;
    try { localStorage.setItem('sm-lang', l); } catch {}
    renderAll();
  }

  function init() {
    $('lang-ja').onclick = () => setLang('ja');
    $('lang-zh').onclick = () => setLang('zh');
    $('save-btn').onclick = (e) => S && saveJson(e.target);
    window.addEventListener('beforeunload', (e) => { if (dirty && S) { e.preventDefault(); e.returnValue = t().unsaved; } });
    if (new URLSearchParams(location.search).has('demo')) loadDemo();
    else renderAll();
  }

  return { init, loadFiles, state: () => S, setTab };
})();

document.addEventListener('DOMContentLoaded', SMUI.init);
