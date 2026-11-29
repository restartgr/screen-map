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
      demo: 'サンプルで試す',
      pickHint: 'ソリューション（.sln）があるフォルダ、またはその上のフォルダを選んでください。サブフォルダもすべて読み込みます。',
      pickWarn: 'ブラウザに「アップロード」「ファイルの閲覧を許可」などと表示されますが、どこにも送信されません。このページの中で読むだけです。',
      openJson: '保存した作業ファイル（.json）を開く',
      reading: (n, t) => `読み込み中… ${n} / ${t} ファイル`,
      analyzing: '解析中…',
      done: (f, m, s, e) => `読み込み完了：${f} ファイル → モジュール ${m}・画面 ${s}・遷移 ${e}`,
      sjis: (n) => `Shift_JIS のファイル ${n} 件を自動で変換しました。`,
      skipped: (n) => `5 MB を超えるファイル ${n} 件は解析対象外です。遷移が欠ける可能性があります。`,
      noScreen: '画面が見つかりませんでした。フォルダが正しいか確認してください。',
      unresolved: (n) => `行き先の画面が見つからなかったリンク ${n} 件（外部サイトや削除済み画面の可能性）`,
      next: '画面遷移マップを見る →',
      steps: 'フォルダを読み込むと画面同士のつながりが表示されます。推定された遷移を確認・修正してから出力してください。作業は JSON で保存できます。',
      mapHint: '左から画面を選ぶと、前後の画面と操作が見えます。⚠ はコードからの推定です。実際の動作を確認したら「確認済み」にしてください。',
      advanced: 'モジュール・画面をまとめて編集', treePreview: '全体の遷移ツリーを見る',
      verify: '確認済み', inferred: 'コードから推定',
      aiNote: 'AI は任意です。⚠ の遷移は未確認のため、図でも点線として区別してください。コードは自動送信されません。',
      save: '作業を保存', saved: '保存しました',
      cId: 'ID', cMod: 'モジュール名', cKind: '種類', cLang: '言語', cCount: '画面数', cDeps: '依存先', cInc: '対象', cDesc: '説明（業務上の意味など）',
      cName: '画面名', cProg: 'プログラム名', cFile: 'ファイル', cModule: 'モジュール', cEntry: '起点',
      allMods: 'すべてのモジュール', search: '検索（ID・画面名・プログラム名）', onlyNoTitle: '画面名が取れなかったものだけ', showExcl: '対象外も表示',
      baseForm: '基底フォーム', modHint: '「対象」を外すと、そのモジュールと画面は説明書に出ません（共通部品・テスト用など）。',
      scrHint: '画面名は自由に直せます。「起点」はツリーの一番上に来る画面（ログイン・メニューなど）です。',
      to: '遷移先（操作 → 行ける画面）', opPh: '操作（例：ボタン「登録」）', from: '遷移元（この画面に来る画面）', add: '追加', remove: '削除',
      addPh: '遷移先を選んで追加…', none: 'なし', pickLeft: '左の一覧から画面を選んでください。',
      viaMaster: (n) => `共通メニュー（${n}）からも行けます`, manual: '手動',
      treeHint: '起点画面から遷移できる画面を階層で表示しています。この内容がそのまま説明書に入ります。',
      outLang: '説明書の言語', guess: 'AI に業務グループと画面の役割も推測させる', guessHint: '名前を ID に置き換えている場合は使えません（名前がないと推測できないため）。', anon: '名前を ID に置き換える（機密保護）', withDesc: '説明欄も出力する',
      anonHint: 'オンにすると、モジュール名・画面名・プログラム名・説明は出力されず、M01・S01 などの ID だけになります。AI が作った図は、下の「名前に戻す」で元の名前に戻せます。',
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
      demo: '试用示例',
      pickHint: '请选择有解决方案（.sln）的文件夹，或者它的上一级文件夹。子文件夹会全部读取。',
      pickWarn: '浏览器可能会显示「上传」「允许查看文件」之类的提示，但不会发送到任何地方，只是在这个页面里读取。',
      openJson: '打开保存的进度文件（.json）',
      reading: (n, t) => `读取中… ${n} / ${t} 个文件`,
      analyzing: '解析中…',
      done: (f, m, s, e) => `读取完成：${f} 个文件 → 模块 ${m}・画面 ${s}・跳转 ${e}`,
      sjis: (n) => `已自动转换 ${n} 个 Shift_JIS 编码的文件。`,
      skipped: (n) => `${n} 个超过 5 MB 的文件未参与解析，跳转关系可能不完整。`,
      noScreen: '没有找到画面，请确认文件夹是否正确。',
      unresolved: (n) => `有 ${n} 个链接找不到目标画面（可能是外部网站或已删除的画面）`,
      next: '查看页面跳转图 →',
      steps: '读取文件夹后直接查看页面之间的关联。请核对并修正自动推断的跳转，再导出文档。进度可以保存为 JSON。',
      mapHint: '从左侧选择页面，就能看到来源、去向和触发操作。⚠ 表示代码推断；核对实际行为后可标记“已确认”。',
      advanced: '批量编辑模块和页面', treePreview: '查看完整跳转树',
      verify: '已确认', inferred: '代码推断',
      aiNote: '大模型是可选的。⚠ 跳转尚未核对，生成图时应以虚线区分。工具不会自动发送代码。',
      save: '保存进度', saved: '已保存',
      cId: 'ID', cMod: '模块名', cKind: '种类', cLang: '语言', cCount: '画面数', cDeps: '依赖', cInc: '包含', cDesc: '说明（业务含义等）',
      cName: '画面名', cProg: '程序名', cFile: '文件', cModule: '模块', cEntry: '起点',
      allMods: '全部模块', search: '搜索（ID・画面名・程序名）', onlyNoTitle: '只看没取到画面名的', showExcl: '显示未包含的',
      baseForm: '基类窗体', modHint: '取消「包含」后，这个模块和它的画面不会出现在文档里（公共组件、测试用等）。',
      scrHint: '画面名可以随意修改。「起点」是树状图最上层的画面（登录、菜单等）。',
      to: '可以跳转到（操作 → 画面）', opPh: '操作（例：按钮「登录」）', from: '从哪些画面跳过来', add: '添加', remove: '删除',
      addPh: '选择要添加的跳转目标…', none: '无', pickLeft: '请在左边列表里选择画面。',
      viaMaster: (n) => `也可以从公共菜单（${n}）跳过来`, manual: '手动',
      treeHint: '从起点画面出发，按层级显示能跳转到的画面。这部分会原样放进文档。',
      outLang: '文档语言', guess: '让 AI 顺便推测业务分组和画面作用', guessHint: '名称换成 ID 时不可用（没有名称就无法推测）。', anon: '把名称换成 ID（保护机密）', withDesc: '导出说明栏',
      anonHint: '打开后，模块名、画面名、程序名和说明都不会导出，只保留 M01、S01 这样的 ID。AI 生成的图可以用下面的「换回名称」恢复。',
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
  const ui = { mod: '', q: '', noTitle: false, excl: false, linkMod: '', linkQ: '', treeMod: '', anon: false, withDesc: true, guess: false, restoreIn: '', restoreOut: '' };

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

  // File System Access API: lets us skip bin/obj without even listing them.
  async function collectFromHandle(dirHandle) {
    const out = [];
    async function walk(handle, prefix) {
      for await (const entry of handle.values()) {
        const p = prefix + '/' + entry.name;
        if (entry.kind === 'directory') {
          if (!/(^|\/)(bin|obj|packages|node_modules|\.git|\.svn|\.vs|TestResults)$/i.test(p)) await walk(entry, p);
        } else if (SMCore.isWanted(p)) out.push({ path: p, get: () => entry.getFile() });
      }
    }
    await walk(dirHandle, dirHandle.name);
    return { root: dirHandle.name, items: out };
  }
  function collectFromInput(fileList) {
    const items = [...fileList].filter((f) => SMCore.isWanted(f.webkitRelativePath || f.name))
      .map((f) => ({ path: f.webkitRelativePath || f.name, get: async () => f }));
    const root = (fileList[0]?.webkitRelativePath || '').split('/')[0];
    return { root, items };
  }

  async function readAll({ root, items }) {
    const status = $('load-status');
    const files = [];
    let sjis = 0, done = 0, skipped = 0;
    const queue = [...items];
    async function worker() {
      while (queue.length) {
        const it = queue.shift();
        const file = await it.get();
        if (file.size <= MAX_BYTES) {
          const d = SMCore.decode(new Uint8Array(await file.arrayBuffer()));
          if (d.enc === 'shift_jis') sjis++;
          files.push({ path: it.path, text: d.text });
        } else skipped++;
        if (++done % 25 === 0 || done === items.length) status.textContent = t().reading(done, items.length);
      }
    }
    status.textContent = t().reading(0, items.length);
    await Promise.all(Array.from({ length: 8 }, worker));
    status.textContent = t().analyzing;
    await new Promise((r) => setTimeout(r, 20));
    loadFiles(files, root, { sjis, skipped });
  }

  // Also used by tests: files = [{path, text}]
  function loadFiles(files, root, meta = {}) {
    const r = SMCore.analyze(files);
    S = { rootName: root, ...r, loadInfo: { files: files.length, sjis: meta.sjis || 0, skipped: meta.skipped || 0, at: new Date().toISOString() } };
    dirty = true;
    ui.linkMod = ''; ui.linkQ = '';
    selected = S.screens.find((s) => s.include && s.entry)?.key || S.screens.find((s) => s.include)?.key || null;
    setTab(1);
  }

  // Fictional screens for the public preview. No user files are needed.
  const DEMO_FILES = [
    { path: 'SampleSales/App/App.vbproj', text: '<Project><OutputType>WinExe</OutputType><StartupObject>FrmLogin</StartupObject></Project>' },
    { path: 'SampleSales/App/FrmLogin.vb', text: 'Public Class FrmLogin\n Inherits Form\n Sub Setup()\n  Me.Text = "ログイン"\n  Me.btnLogin.Text = "ログイン"\n End Sub\n Private Sub btnLogin_Click() Handles btnLogin.Click\n  FrmMenu.Show()\n End Sub\nEnd Class' },
    { path: 'SampleSales/App/FrmMenu.vb', text: 'Public Class FrmMenu\n Inherits Form\n Sub Setup()\n  Me.Text = "メニュー"\n  Me.btnOrders.Text = "受注一覧"\n End Sub\n Private Sub btnOrders_Click() Handles btnOrders.Click\n  FrmOrderList.Show()\n End Sub\nEnd Class' },
    { path: 'SampleSales/App/FrmOrderList.vb', text: 'Public Class FrmOrderList\n Inherits Form\n Sub Setup()\n  Me.Text = "受注一覧"\n  Me.btnDetails.Text = "詳細を見る"\n End Sub\n Private Sub btnDetails_Click() Handles btnDetails.Click\n  FrmOrderDetail.ShowDialog()\n End Sub\nEnd Class' },
    { path: 'SampleSales/App/FrmOrderDetail.vb', text: 'Public Class FrmOrderDetail\n Inherits Form\n Sub Setup()\n  Me.Text = "受注詳細"\n  Me.btnBack.Text = "戻る"\n End Sub\n Private Sub btnBack_Click() Handles btnBack.Click\n  FrmOrderList.Show()\n End Sub\nEnd Class' },
  ];
  function loadDemo() { loadFiles(DEMO_FILES, 'SampleSales (demo)'); dirty = false; }

  async function pickFolder() {
    if (window.showDirectoryPicker) {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'read' });
        await readAll(await collectFromHandle(handle));
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    $('folder-input').click();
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
      class: 'tab' + (i === tab ? ' on' : ''), disabled: i > 0 && !S, onclick: () => setTab(i),
    }, name)));
    const views = [renderLoad, renderMap, renderOutput];
    $('view').replaceChildren(views[tab]());
  }
  function setTab(i) { tab = i; renderAll(); window.scrollTo(0, 0); }

  function renderMap() {
    const x = t();
    const disclosure = (label, contents) => {
      const summary = h('summary', {}, label);
      const box = h('details', { class: 'panel advanced' }, summary);
      box.addEventListener('toggle', () => box.replaceChildren(summary, ...(box.open ? contents() : [])));
      return box;
    };
    return h('div', {},
      h('p', { class: 'lead map-hint' }, x.mapHint),
      renderLinks(),
      disclosure(x.advanced, () => [renderModules(), renderScreens()]),
      disclosure(x.treePreview, () => [renderTree()]));
  }

  function renderLoad() {
    const x = t();
    const folderInput = h('input', { type: 'file', id: 'folder-input', webkitdirectory: true, multiple: true, hidden: true,
      onchange: (e) => e.target.files.length && readAll(collectFromInput(e.target.files)) });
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
      h('p', { id: 'load-status', class: 'status' }));
    if (S) {
      const v = SMReport.view(S);
      const info = S.loadInfo || {};
      box.append(h('div', { class: 'result' },
        h('p', { class: 'ok' }, x.done(info.files ?? '-', S.modules.length, S.screens.length, S.edges.length)),
        info.sjis ? h('p', {}, x.sjis(info.sjis)) : null,
        info.skipped ? h('p', { class: 'warn' }, x.skipped(info.skipped)) : null,
        S.screens.length ? null : h('p', { class: 'warn' }, x.noScreen),
        S.unresolved?.length ? h('details', {}, h('summary', {}, x.unresolved(S.unresolved.length)),
          h('ul', { class: 'small' }, S.unresolved.slice(0, 200).map((u) => h('li', {}, `${u.raw}（${u.count}）`)))) : null,
        v.screens.length ? h('button', { class: 'primary', onclick: () => setTab(1) }, x.next) : null));
    }
    return box;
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
    const icons = { button: '▣', link: '🔗', menu: '☰', list: '▤', key: '⌨', load: '⟳', other: '↗' };
    const opIcon = (e) => icons[e.triggers?.[0]?.type] || '↗';
    const list = h('div', { class: 'list' });
    const detail = h('div', { class: 'detail' });
    const outCount = (k) => S.edges.filter((e) => e.from === k).length;
    const fillList = () => {
      const items = S.screens.filter((s) => s.include && modOf(s.module)?.include && (!ui.linkMod || s.module === ui.linkMod) && matchQ(s, ui.linkQ));
      list.replaceChildren(...items.map((s) => h('button', {
        class: 'item' + (s.key === selected ? ' on' : ''), onclick: () => { selected = s.key; fillList(); fillDetail(); },
      }, h('span', { class: 'id' }, s.id), ' ', s.name, h('span', { class: 'count' }, '→ ' + outCount(s.key)))));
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
      const sourceCards = ins.length ? ins.map((o) => h('div', { class: 'relation-card' },
        h('button', { class: 'relation-name', onclick: () => go(o.s) }, scrLabel(o.s)),
        h('div', { class: 'relation-op' }, h('span', { class: 'op-icon' }, opIcon(o.e)), ' ', SMReport.opText(o.e, lang) || (o.e.auto ? x.inferred : x.manual),
          o.e.auto && !o.e.verified ? h('span', { class: 'unverified', title: x.inferred }, ' ⚠') : null))) : [h('p', { class: 'muted' }, x.none)];
      const targetCards = outs.length ? outs.map((o) => h('div', { class: 'relation-card' },
        h('button', { class: 'relation-name', onclick: () => go(o.s) }, scrLabel(o.s)),
        h('div', { class: 'relation-op' }, h('span', { class: 'op-icon' }, opIcon(o.e)), ' ',
          h('input', { class: 'op', value: SMReport.opText(o.e, lang), placeholder: x.opPh, title: x.opPh,
            oninput: (ev) => { o.e.op = ev.target.value; touch(); } })),
        h('div', { class: 'relation-actions' },
          h('label', {}, h('input', { type: 'checkbox', checked: !!o.e.verified,
            onchange: (ev) => { o.e.verified = ev.target.checked; touch(); fillList(); fillDetail(); } }), ' ' + x.verify),
          o.e.auto && !o.e.verified ? h('span', { class: 'unverified' }, '⚠ ' + x.inferred) : null,
          h('button', { class: 'x', title: x.remove, onclick: () => { S.edges = S.edges.filter((e) => e !== o.e); touch(); fillList(); fillDetail(); } }, '×')))) : [h('p', { class: 'muted' }, x.none)];
      detail.replaceChildren(
        h('div', { class: 'relation-grid' },
          h('section', {}, h('h4', {}, x.from), ...sourceCards),
          h('div', { class: 'focus-screen' }, h('span', { class: 'id' }, s.id), h('strong', {}, s.name),
            h('span', { class: 'path' }, `${s.program} ・ ${s.file}`)),
          h('section', {}, h('h4', {}, x.to), ...targetCards)),
        masters.length ? h('div', { class: 'master-review' }, masters.map((m) => h('label', {},
          h('span', {}, '☰ ' + x.viaMaster(m.name) + ' '),
          h('input', { type: 'checkbox', checked: !!m.verifiedTargets?.[s.key], onchange: (ev) => {
            if (!m.verifiedTargets) m.verifiedTargets = {};
            m.verifiedTargets[s.key] = ev.target.checked;
            touch(); fillDetail();
          } }), ' ' + x.verify))) : null,
        h('div', { class: 'row' }, sel, h('button', { onclick: () => {
          if (!sel.value) return;
          S.edges.push({ from: s.key, to: sel.value, auto: false, verified: true, triggers: [] });
          touch(); fillList(); fillDetail();
        } }, x.add)));
    };
    fillList();
    fillDetail();
    return h('div', { class: 'panel' },
      h('div', { class: 'filters' },
        moduleSelect(ui.linkMod, (v) => { ui.linkMod = v; fillList(); }),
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

  return { init, loadFiles, state: () => S, setTab, _demoFiles: () => DEMO_FILES };
})();

document.addEventListener('DOMContentLoaded', SMUI.init);
