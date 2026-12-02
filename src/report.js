/*
 * SMReport — turns the (edited) analysis state into a text tree and a Markdown
 * document that can be handed to ChatGPT / Claude to draw diagrams.
 * state = {rootName, modules, screens, edges, masters}
 */
const SMReport = (() => {
  const T = {
    ja: {
      title: 'システム構成・画面遷移 説明書',
      target: '対象フォルダ', date: '作成日', counts: (m, s, e) => `モジュール数: ${m} / 画面数: ${s} / 遷移数: ${e}`,
      anonNote: '※ 機密保護のため、モジュール名・画面名は ID に置き換えています。',
      h1: '1. モジュール一覧', h2: '2. モジュール間の依存関係', h3: '3. 画面一覧', h4: '4. 画面遷移',
      h5: '5. 画面遷移ツリー', h6: '6. 要確認', h7: '7. AI への依頼',
      iconLegend: '操作アイコン：▣ ボタン / 🔗 リンク / ☰ メニュー / ▤ 一覧 / ⌨ キー / ⟳ 自動 / ↗ その他。',
      cId: 'ID', cMod: 'モジュール名', cKind: '種類', cLang: '言語', cCount: '画面数', cDesc: '説明',
      cUser: '利用する側', cUsed: '利用される側', cScreen: '画面', cName: '画面名', cProg: 'プログラム名',
      cEntry: '起点', cTo: '遷移先', cOp: '操作', none: 'なし',
      ops: { button: 'ボタン', link: 'リンク', menu: 'メニュー', list: '一覧の行を選択', key: 'キー', load: '画面を開くと自動で', other: '処理の中で' },
      q: (s) => `「${s}」`, keyLabel: (k) => `${k} キー`,
      kinds: { web: 'Web（ASP.NET）', asp: 'Web（クラシック ASP）', winapp: 'Windows アプリ', library: 'クラスライブラリ', console: 'コンソール', other: 'その他' },
      master: '共通メニュー（マスターページ）', masterNote: (n) => `このマスターページを使う画面（${n} 画面）からは、すべて以下の画面へ遷移できます。`,
      masterLabel: (i) => `共通メニュー${i}`,
      treeNote: '起点画面から、遷移できる画面を階層で表しています。「操作 → 画面」は、その操作で次の画面へ進むことを表します。同じ画面が二度目に出る場合は「（↑ 既出）」として展開しません。',
      seen: '（↑ 既出）', toModule: (m) => `（→ ${m}）`, noLink: '遷移なし', cond: '条件', condAny: '条件あり', aiCond: '条件付きの遷移（図には入れない）',
      cx: {
        session: (n) => `ログイン中のユーザーの「${n}」`, param: (n) => `画面を開くときの「${n}」`, input: (n) => `入力された「${n}」`, plain: (n) => `「${n}」`,
        role: (r) => `アカウントの権限が「${r}」`, notRole: (r) => `アカウントの権限が「${r}」以外`,
        eq: (a, v) => `${a}が「${v}」`, ne: (a, v) => `${a}が「${v}」以外`, empty: (a) => `${a}が空`, filled: (a) => `${a}が空でない`,
        ge: (a, v) => `${a}が ${v} 以上`, le: (a, v) => `${a}が ${v} 以下`, gt: (a, v) => `${a}が ${v} より大きい`, lt: (a, v) => `${a}が ${v} 未満`,
        on: (a) => `${a}がオン`, off: (a) => `${a}がオフ`, and: ' かつ ', or: ' または ', not: (x) => `「${x}」ではない`,
        when: (x) => (x.endsWith('ない') ? `${x}とき` : `${x}のとき`), unknown: '特定の条件のとき',
      }, outside: 'プロジェクト外', outsideTitle: 'プロジェクト外へのリンク', aiOutside: 'プロジェクト外へのリンク（ページに URL を直接記載。図には入れない）',
      noIn: 'どこからも遷移してこない画面（起点を除く）', noInNote: '廃止画面、外部から直接開く画面、または自動で検出できなかった遷移の可能性があります。',
      noTitle: '画面名を自動で取得できなかった画面（プログラム名で仮表示）',
      aiTitle: 'AI に渡す画面遷移図の資料', aiPages: '画面', aiEdges: '画面から画面への直接遷移', aiExtra: '補足（図には入れない）',
      ai: (anon) => [
        '以下の「画面」と「直接遷移」だけで、見やすい Mermaid の画面遷移図を作ってください。',
        '- ノードは S 番号の画面だけ。ボタン・リンク・メニュー・操作名・モジュールをノードにしない。',
        '- 矢印は「直接遷移」の画面ペアだけ。途中のノードや矢印上の文字は不要。',
        '- 共通メニューの遷移は図に描かない。全画面から線を引くと読めなくなるため。',
        anon ? '- ノードの表示は ID のみ（例: S01）。後で名前に戻します。' : '- ノードの表示は「S01 画面名」の形式。',
        '- 書かれていない画面や矢印を追加しない。画面が多ければ図を分ける。',
        '- Mermaid のコードブロックだけを出力する。',
      ],
      guess: [
        '',
        '追加の依頼：',
        '3. 画面名・プログラム名から、業務機能ごとのグループ分け（例：受注、顧客管理、マスタ管理）と各画面の役割を推測し、表（グループ / 画面ID / 推測される役割）にまとめてください。',
        '- 推測であることが分かるように書く。判断できない画面は「不明」とする。',
        '- この表は Mermaid コードブロックの後に出力してよい。',
      ],
    },
    zh: {
      title: '系统构成・画面跳转 说明文档',
      target: '对象文件夹', date: '生成日期', counts: (m, s, e) => `模块数: ${m} / 画面数: ${s} / 跳转数: ${e}`,
      anonNote: '※ 为保护机密，模块名和画面名已替换为 ID。',
      h1: '1. 模块一览', h2: '2. 模块之间的依赖', h3: '3. 画面一览', h4: '4. 画面跳转',
      h5: '5. 画面跳转树', h6: '6. 需要确认', h7: '7. 给 AI 的指令',
      iconLegend: '操作图标：▣ 按钮 / 🔗 链接 / ☰ 菜单 / ▤ 列表 / ⌨ 功能键 / ⟳ 自动 / ↗ 其他。',
      cId: 'ID', cMod: '模块名', cKind: '种类', cLang: '语言', cCount: '画面数', cDesc: '说明',
      cUser: '依赖方', cUsed: '被依赖方', cScreen: '画面', cName: '画面名', cProg: '程序名',
      cEntry: '起点', cTo: '可以跳转到', cOp: '操作', none: '无',
      ops: { button: '按钮', link: '链接', menu: '菜单', list: '选择列表中的一行', key: '按键', load: '打开画面时自动', other: '处理过程中' },
      q: (s) => `「${s}」`, keyLabel: (k) => `${k} 键`,
      kinds: { web: 'Web（ASP.NET）', asp: 'Web（经典 ASP）', winapp: 'Windows 程序', library: '类库', console: '控制台', other: '其他' },
      master: '公共菜单（母版页）', masterNote: (n) => `使用这个母版页的画面（${n} 个）都可以跳转到以下画面。`,
      masterLabel: (i) => `公共菜单${i}`,
      treeNote: '从起点画面出发，按层级列出可以跳转到的画面。「操作 → 画面」表示通过这个操作进入下一个画面。同一个画面第二次出现时标记「（↑ 已出现）」，不再展开。',
      seen: '（↑ 已出现）', toModule: (m) => `（→ ${m}）`, noLink: '没有跳转', cond: '条件', condAny: '有条件', aiCond: '有条件的跳转（不要画进图）',
      cx: {
        session: (n) => `登录账号的「${n}」`, param: (n) => `打开画面时带的「${n}」`, input: (n) => `输入的「${n}」`, plain: (n) => `「${n}」`,
        role: (r) => `账号权限是「${r}」`, notRole: (r) => `账号权限不是「${r}」`,
        eq: (a, v) => `${a}是「${v}」`, ne: (a, v) => `${a}不是「${v}」`, empty: (a) => `${a}为空`, filled: (a) => `${a}不为空`,
        ge: (a, v) => `${a}大于等于 ${v}`, le: (a, v) => `${a}小于等于 ${v}`, gt: (a, v) => `${a}大于 ${v}`, lt: (a, v) => `${a}小于 ${v}`,
        on: (a) => `${a}已开启`, off: (a) => `${a}未开启`, and: '，并且', or: '，或者', not: (x) => `不是「${x}」的情况`,
        when: (x) => `${x}时`, unknown: '满足特定条件时',
      }, outside: '项目外', outsideTitle: '项目外链接', aiOutside: '指向项目外的链接（页面里直接写死的 URL，不要画进图）',
      noIn: '没有任何画面跳进来的画面（起点除外）', noInNote: '可能是废弃画面、从外部直接打开的画面，或者自动识别漏掉了跳转。',
      noTitle: '没能自动取到画面名的画面（暂用程序名）',
      aiTitle: '给 AI 的页面跳转图资料', aiPages: '页面', aiEdges: '页面之间的直接跳转', aiExtra: '补充信息（不要画进图）',
      ai: (anon) => [
        '只根据下面的「页面」和「直接跳转」，画一张容易阅读的 Mermaid 页面跳转图。',
        '- 节点只能是 S 编号的页面；按钮、链接、菜单、操作文字、模块都不能成为节点。',
        '- 只给「直接跳转」中的页面对画箭头，不加中间节点，也不在箭头上写字。',
        '- 公共菜单的跳转不要画线；从所有页面画到菜单目标会让图无法阅读。',
        anon ? '- 节点只显示 ID（例如 S01），之后会把名称换回来。' : '- 节点显示为「S01 页面名」。',
        '- 不要添加没有列出的页面或箭头。页面很多时可以拆图。',
        '- 只输出 Mermaid 代码块。',
      ],
      guess: [
        '',
        '追加要求：',
        '3. 根据画面名和程序名，推测按业务功能的分组（例如：订单、客户管理、主数据管理）以及每个画面的作用，整理成表格（分组 / 画面ID / 推测的作用）。',
        '- 要写明是推测。无法判断的画面写「不明」。',
        '- 这个表格可以放在 Mermaid 代码块之后输出。',
      ],
    },
  };

  // Only included modules / screens count; edges touching excluded screens are dropped.
  function view(st) {
    const mods = st.modules.filter((m) => m.include);
    const modKeys = new Set(mods.map((m) => m.key));
    const screens = st.screens.filter((s) => s.include && modKeys.has(s.module));
    const sk = new Map(screens.map((s) => [s.key, s]));
    const edges = st.edges.filter((e) => sk.has(e.from) && sk.has(e.to));
    const edgeMap = new Map(edges.map((e) => [e.from + '|' + e.to, e]));
    const out = new Map(screens.map((s) => [s.key, []]));
    const inc = new Map(screens.map((s) => [s.key, []]));
    for (const e of edges) { out.get(e.from).push(sk.get(e.to)); inc.get(e.to).push(sk.get(e.from)); }
    for (const l of [...out.values(), ...inc.values()]) l.sort((a, b) => a.id.localeCompare(b.id));
    const modMap = new Map(mods.map((m) => [m.key, m]));
    const masters = (st.masters || [])
      .map((ms, i) => ({ ...ms, no: i + 1, targets: ms.targets.filter((k) => sk.has(k)).map((k) => sk.get(k)).sort((a, b) => a.id.localeCompare(b.id)), users: ms.users.filter((k) => sk.has(k)) }))
      .filter((ms) => ms.targets.length && modKeys.has(ms.module));
    const viaMaster = new Set(masters.flatMap((ms) => ms.targets.map((x) => x.key)));
    return { mods, screens, sk, edges, edgeMap, out, inc, modMap, masters, viaMaster };
  }

  const label = (x, anon) => (anon ? x.id : `${x.id} ${x.name}`);

  // How the user gets there: "ボタン「受注」", "F5 キー", "画面を開くと自動で". No code names.
  function trigText(tr, lang, anon) {
    const t = T[lang];
    if (tr.type === 'key') return tr.label ? tr.label.split('・').map(t.keyLabel).join('・') : t.ops.key;
    const base = t.ops[tr.type] || t.ops.other;
    return tr.label && !anon ? base + t.q(tr.label) : base;
  }
  function opText(e, lang, anon = false) {
    if (!e) return '';
    if (e.op != null && !anon) return e.op;
    const seen = new Set();
    const list = (e.triggers || []).map((tr) => trigText(tr, lang, anon)).filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
    return list.join('／');
  }
  const OP_ICONS = { button: '▣', link: '🔗', menu: '☰', list: '▤', key: '⌨', load: '⟳', other: '↗' };
  function opDisplay(e, lang, anon = false) {
    if (!e) return '';
    const icons = [...new Set((e.triggers || []).map((tr) => OP_ICONS[tr.type] || OP_ICONS.other))];
    return (icons.length ? icons.join('') : '↗') + ' ' + opText(e, lang, anon);
  }

  // A condition from the code in plain words for people who do not read code:
  // (string)Session["Role"] == "admin" -> 登录账号的「Role」是「admin」时. What cannot be read safely -> 满足特定条件时.
  function explainCond(code, lang) {
    const c = T[lang].cx;
    const strip = (x) => {
      x = x.trim();
      while (x.startsWith('(') && x.endsWith(')')) {
        let d = 0, whole = true;
        for (let i = 0; i < x.length; i++) { if (x[i] === '(') d++; else if (x[i] === ')' && --d === 0 && i < x.length - 1) { whole = false; break; } }
        if (!whole) break;
        x = x.slice(1, -1).trim();
      }
      return x;
    };
    const split = (x, re) => { // at top level, outside strings and brackets
      const out = []; let d = 0, q = false, last = 0;
      for (let i = 0; i < x.length; i++) {
        const ch = x[i];
        if (ch === '"') q = !q;
        if (q) continue;
        if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--;
        else if (d === 0) { const m = x.slice(i).match(re); if (m && /[\s)]/.test(x[i - 1] || ' ')) { out.push(x.slice(last, i)); last = i + m[0].length; i = last - 1; } }
      }
      out.push(x.slice(last));
      return out;
    };
    const subject = (x) => {
      x = strip(x).replace(/^\((?:string|int|bool|object)\)\s*/i, '').replace(/\.ToString\(\)$/i, '');
      let m = x.match(/^(?:C(?:Str|Int|Lng|Bool)|Trim|LCase|UCase|Convert\.To\w+)\s*\((.*)\)$/i);
      if (m) x = strip(m[1]);
      if ((m = x.match(/^Session\s*[([]\s*"([^"]+)"\s*[)\]]$/i))) return c.session(m[1]);
      if ((m = x.match(/^Request\.Form\s*[([]\s*"([^"]+)"\s*[)\]]$/i))) return c.input(m[1]);
      if ((m = x.match(/^Request(?:\.QueryString)?\s*[([]\s*"([^"]+)"\s*[)\]]$/i))) return c.param(m[1]);
      if ((m = x.match(/^[A-Za-z_]\w*$/))) return c.plain(m[0]);
      return null;
    };
    const value = (x) => {
      x = strip(x);
      let m;
      if ((m = x.match(/^"([^"]*)"$/))) return { v: m[1] };
      if (/^-?\d+(?:\.\d+)?$/.test(x)) return { v: x };
      if (/^(?:true|false)$/i.test(x)) return { b: /^true$/i.test(x) };
      return null;
    };
    function atom(x, neg) {
      x = strip(x);
      let m = x.match(/^(?:Not\s+|!)\s*(.+)$/i);
      if (m) return atom(m[1], !neg);
      if ((m = x.match(/^(?:(?:HttpContext\.Current\.|Page\.|this\.)?User)\.IsInRole\s*\(\s*"([^"]+)"\s*\)$/i))) return neg ? c.notRole(m[1]) : c.role(m[1]);
      const parts = x.match(/^(.+?)\s*(==|!=|<>|>=|<=|=|>|<)\s*(.+)$/);
      if (!parts) { const a = subject(x); return a ? (neg ? c.off(a) : c.on(a)) : null; }
      let [, l, op, r] = parts;
      let a = subject(l), v = value(r);
      if (!a || !v) { a = subject(r); v = value(l); if (!a || !v) return null; op = { '>': '<', '<': '>', '>=': '<=', '<=': '>=' }[op] || op; }
      if (neg) op = { '=': '<>', '==': '<>', '!=': '=', '<>': '=', '>=': '<', '<=': '>', '>': '<=', '<': '>=' }[op];
      if (v.b !== undefined) return (op === '=' || op === '==') === v.b ? c.on(a) : c.off(a);
      if (op === '=' || op === '==') return v.v === '' ? c.empty(a) : c.eq(a, v.v);
      if (op === '<>' || op === '!=') return v.v === '' ? c.filled(a) : c.ne(a, v.v);
      return { '>=': c.ge, '<=': c.le, '>': c.gt, '<': c.lt }[op](a, v.v);
    }
    function expr(x, neg) {
      x = strip(x);
      const m = x.match(/^Not\s*\((.*)\)$/i) || x.match(/^!\s*\((.*)\)$/);
      if (m && strip('(' + m[1] + ')') === strip(m[1])) return expr(m[1], !neg);
      const ors = split(x, /^(?:\|\||Or\b|OrElse\b)/i);
      if (ors.length > 1) {
        const p = ors.map((y) => expr(y, false));
        if (p.some((y) => !y)) return null;
        const j = p.join(c.or);
        return neg ? c.not(j) : j;
      }
      const ands = split(x, /^(?:&&|And\b|AndAlso\b)/i);
      if (ands.length > 1) {
        const p = ands.map((y) => expr(y, false));
        if (p.some((y) => !y)) return null;
        const j = p.join(c.and);
        return neg ? c.not(j) : j;
      }
      return atom(x, neg);
    }
    let out = null;
    try { out = expr(code, false); } catch (e) { out = null; }
    return out ? c.when(out) : c.unknown;
  }
  // An obvious condition on a transition: " ［条件：登录账号的「Role」是「admin」时］", only "条件あり" when anonymized
  const condText = (e, lang, anon = false) => {
    if (!e || !e.cond || !e.cond.length) return '';
    const t = T[lang];
    if (anon) return `［${t.condAny}］`;
    const list = [...new Set(e.cond.map((x) => explainCond(x, lang)))];
    return `［${t.cond}：${list.join(t.cx.or)}］`;
  };

  // A link to a site outside the project: "URL（項目外）", only the tag when anonymized
  const extLabel = (o, lang, anon) => (anon ? '' : o.url + ' ') + `[${T[lang].outside}]`;

  // Text tree for one module.
  // Each screen is expanded once, under the parent that reaches it first in breadth-first
  // order (shortest path from the start screens), so the tree stays shallow. Other links
  // to an already placed screen are listed as "seen".
  function moduleTree(v, mod, lang, anon) {
    const t = T[lang];
    const mine = v.screens.filter((s) => s.module === mod.key);
    const linked = mine.filter((s) => v.out.get(s.key).length || v.inc.get(s.key).length || v.viaMaster.has(s.key));
    const isolated = mine.filter((s) => !linked.includes(s));
    const sameIn = (s) => v.inc.get(s.key).filter((x) => x.module === mod.key && x !== s).length + (v.viaMaster.has(s.key) ? 1 : 0);
    const masters = v.masters.filter((ms) => ms.module === mod.key);
    const local = (s) => s.module === mod.key;

    // 1. Breadth-first placement: parent.get(child) = who expands it
    const parent = new Map();
    const blocks = []; // {root: screen} or {master}
    function bfs(seeds, owner) {
      const queue = [];
      for (const s of seeds) if (local(s) && !parent.has(s.key)) { parent.set(s.key, owner(s)); queue.push(s); }
      while (queue.length) {
        const cur = queue.shift();
        for (const k of v.out.get(cur.key)) if (local(k) && !parent.has(k.key)) { parent.set(k.key, cur.key); queue.push(k); }
      }
    }
    const entries = linked.filter((s) => s.entry);
    entries.forEach((s) => blocks.push({ root: s }));
    bfs(entries, () => null);
    for (const ms of masters) {
      blocks.push({ master: ms });
      bfs(ms.targets, () => 'master:' + ms.no);
    }
    const addRoots = (list) => { for (const s of list) if (!parent.has(s.key)) { blocks.push({ root: s }); bfs([s], () => null); } };
    addRoots(linked.filter((s) => sameIn(s) === 0));
    addRoots(linked); // screens only reachable inside a loop

    // 2. Render
    const lines = [];
    const shown = new Set();
    function node(s, prefix, last, owner, op) {
      const head = prefix + (last ? '└─ ' : '├─ ') + (op ? op + ' → ' : '');
      if (!local(s)) {
        const m = v.modMap.get(s.module);
        lines.push(head + label(s, anon) + ' ' + t.toModule(m ? label(m, anon) : '?'));
      } else if (parent.get(s.key) !== owner || shown.has(s.key)) {
        lines.push(head + label(s, anon) + ' ' + t.seen);
      } else {
        lines.push(head + label(s, anon));
        children(s, prefix + (last ? '   ' : '│  '));
      }
    }
    function children(s, prefix) {
      shown.add(s.key);
      const kids = v.out.get(s.key).filter((k) => k !== s);
      kids.forEach((k, i) => {
        const e = v.edgeMap.get(s.key + '|' + k.key);
        node(k, prefix, i === kids.length - 1, s.key, opDisplay(e, lang, anon) + (condText(e, lang, anon) ? ' ' + condText(e, lang, anon) : ''));
      });
    }
    for (const b of blocks) {
      if (lines.length) lines.push('');
      if (b.root) {
        lines.push(label(b.root, anon));
        children(b.root, '');
      } else {
        const ms = b.master;
        lines.push(`[${t.master}] ${anon ? t.masterLabel(ms.no) : ms.name}`);
        ms.targets.forEach((k, i) => node(k, '', i === ms.targets.length - 1, 'master:' + ms.no,
          opDisplay({ triggers: (ms.triggers || {})[k.key] }, lang, anon)));
      }
    }
    if (isolated.length) {
      if (lines.length) lines.push('');
      lines.push(`[${t.noLink}] ` + isolated.map((s) => label(s, anon)).join(' / '));
    }
    // Links out of the project, kept apart from the screen transitions
    const ext = mine.filter((s) => s.external?.length);
    if (ext.length) {
      if (lines.length) lines.push('');
      lines.push(`[${t.outsideTitle}]`);
      for (const s of ext) {
        lines.push(label(s, anon));
        s.external.forEach((o, i) => lines.push((i === s.external.length - 1 ? '└─ ' : '├─ ') + opDisplay(o, lang, anon) + ' → ' + extLabel(o, lang, anon)));
      }
    }
    return lines;
  }

  function trees(st, lang, anon = false) {
    const v = view(st);
    return v.mods
      .filter((m) => v.screens.some((s) => s.module === m.key))
      .map((m) => ({ module: m, lines: moduleTree(v, m, lang, anon) }));
  }

  function issues(st) {
    const v = view(st);
    return {
      noIncoming: v.screens.filter((s) => !s.entry && v.inc.get(s.key).length === 0 && !v.viaMaster.has(s.key)),
      noTitle: v.screens.filter((s) => !s.titleFound && s.name === (s.kind === 'aspx' || s.kind === 'asp' ? s.file.replace(/^.*\//, '').replace(/\.aspx?$/i, '') : s.program)),
    };
  }

  function toMarkdown(st, { lang = 'ja', anon = false, withDesc = false, guess = false } = {}) {
    const t = T[lang];
    const v = view(st);
    const L = [`# ${t.aiTitle}`, '', ...t.ai(anon), '', `## ${t.aiPages}`, ''];
    L.push(...v.screens.map((s) => `- ${label(s, anon)}`));
    L.push('', `## ${t.aiEdges}`, '');
    const pairs = [...new Set(v.edges.map((e) => `${v.sk.get(e.from).id} → ${v.sk.get(e.to).id}`))].sort();
    L.push(...(pairs.length ? pairs.map((pair) => `- ${pair}`) : [t.none]));
    if (!anon && (withDesc || guess)) {
      L.push('', `## ${t.aiExtra}`, '');
      L.push(...v.screens.filter((s) => (withDesc && s.desc) || guess).map((s) =>
        `- ${s.id}: ${[guess ? s.program : '', withDesc ? s.desc : ''].filter(Boolean).join(' / ')}`));
    }
    const conds = v.edges.filter((e) => e.cond && e.cond.length);
    if (conds.length) {
      L.push('', `## ${t.aiCond}`, '');
      for (const e of conds) L.push(`- ${v.sk.get(e.from).id} → ${v.sk.get(e.to).id} ${condText(e, lang, anon)}`);
    }
    const ext = v.screens.filter((s) => s.external && s.external.length);
    if (ext.length) {
      L.push('', `## ${t.aiOutside}`, '');
      for (const s of ext) {
        if (anon) L.push(`- ${s.id} → [${t.outside}] ×${s.external.length}`);
        else for (const o of s.external) L.push(`- ${s.id} → ${extLabel(o, lang, anon)}`);
      }
    }
    if (guess && !anon) L.push(...t.guess);
    L.push('');
    return L.join('\n');
  }

  // Put names back into an AI answer made from the anonymized document: ["S01"] -> ["S01 ログイン"]
  function restoreNames(text, st) {
    const names = new Map([...st.modules, ...st.screens].map((x) => [x.id, x.name.replace(/"/g, '#quot;')]));
    return text
      .replace(/(\[|\(|\{)\s*"?\s*([MS]\d+)\s*"?\s*(\]|\)|\})/g, (all, a, id, b) => (names.has(id) ? `${a}"${id} ${names.get(id)}"${b}` : all))
      .replace(/"([MS]\d+)"/g, (all, id) => (names.has(id) ? `"${id} ${names.get(id)}"` : all));
  }

  return { T, view, trees, issues, toMarkdown, restoreNames, opText, opDisplay, condText, explainCond };
})();

if (typeof module !== 'undefined') module.exports = SMReport;
