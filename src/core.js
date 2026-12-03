/*
 * SMCore — reads project files (already decoded to text) and extracts
 * modules, screens and screen-to-screen transitions.
 * Supports VB6, VB.NET / C# WinForms and ASP.NET WebForms.
 * Pure functions only: no DOM, no network. Runs in the browser and in Node (tests).
 */
const SMCore = (() => {
  // ---- file selection ----
  const SKIP_DIRS = /(^|\/)(bin|obj|packages|node_modules|\.git|\.svn|\.vs|TestResults|_ReSharper[^/]*|_UpgradeReport_Files)(\/|$)/i;
  const WANTED_EXT = /\.(sln|vbproj|csproj|vbp|frm|bas|cls|ctl|vb|cs|aspx|ascx|master|config|myapp|asp|inc|asa|js|html?)$/i;

  function isWanted(path) {
    return WANTED_EXT.test(path) && !SKIP_DIRS.test(path);
  }

  // Why a folder gave no screens, from the extensions of the files we ignored ({".dll": 12, ...}).
  // Codes: 'razor' = ASP.NET Core / MVC views, 'compiled' = published build output without source,
  // 'otherWeb' = classic ASP / PHP / JSP / plain HTML. Also returns the most common ignored extensions.
  function whyNoScreens(ignored = {}) {
    const n = (...exts) => exts.reduce((sum, e) => sum + (ignored[e] || 0), 0);
    const reasons = [];
    if (n('.cshtml', '.vbhtml', '.razor')) reasons.push('razor');
    if (n('.dll', '.exe', '.pdb')) reasons.push('compiled');
    if (n('.php', '.jsp', '.html', '.htm', '.pl', '.cgi')) reasons.push('otherWeb');
    const top = Object.entries(ignored).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { reasons, top };
  }
  const extOf = (path) => (/\.[^./]+$/.exec(path)?.[0] || '').toLowerCase();

  // Decode bytes: BOM first, then strict UTF-8, otherwise Shift_JIS (old Japanese systems).
  function decode(bytes) {
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), enc: 'utf-8' };
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), enc: 'utf-16' };
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), enc: 'utf-16' };
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), enc: 'utf-8' };
    } catch {
      return { text: new TextDecoder('shift_jis').decode(bytes), enc: 'shift_jis' };
    }
  }

  // ---- path helpers (all paths use "/" and are compared lower-case, like Windows) ----
  const norm = (p) => p.replace(/\\/g, '/');
  const dirname = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const basename = (p) => p.slice(p.lastIndexOf('/') + 1);
  const stem = (p) => basename(p).replace(/\.[^.]+$/, '');
  const ext = (p) => (basename(p).match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
  function join(dir, rel) {
    const parts = (dir ? dir.split('/') : []).concat(norm(rel).split('/'));
    const out = [];
    for (const s of parts) {
      if (s === '' || s === '.') continue;
      if (s === '..') out.pop();
      else out.push(s);
    }
    return out.join('/');
  }
  const lastSeg = (name) => name.slice(name.lastIndexOf('.') + 1);

  // ---- comment stripping (keeps string literals intact) ----
  function stripVB(text) {
    return text
      .split(/\r?\n/)
      .map((line) => {
        if (/^\s*Rem\b/i.test(line)) return '';
        let inStr = false;
        for (let i = 0; i < line.length; i++) {
          const c = line[i];
          if (c === '"') inStr = !inStr;
          else if (c === "'" && !inStr) return line.slice(0, i);
        }
        return line;
      })
      .join('\n');
  }

  function stripCS(text) {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      const n = text[i + 1];
      if (c === '/' && n === '/') {
        while (i < text.length && text[i] !== '\n') i++;
      } else if (c === '/' && n === '*') {
        i = text.indexOf('*/', i + 2);
        if (i < 0) break;
        i += 2;
      } else if (c === '"' || c === "'") {
        // copy string / char literal as is
        const q = c;
        const verbatim = q === '"' && text[i - 1] === '@';
        out += c;
        i++;
        while (i < text.length) {
          const d = text[i];
          out += d;
          i++;
          if (verbatim) {
            if (d === '"' && text[i] === '"') { out += '"'; i++; continue; }
            if (d === '"') break;
          } else {
            if (d === '\\') { out += text[i] || ''; i++; continue; }
            if (d === q || d === '\n') break;
          }
        }
      } else {
        out += c;
        i++;
      }
    }
    return out;
  }

  // HTML comments are dropped, but not inside <script>: old pages hide their whole script in
  // "<!-- ... //-->", which would otherwise delete every function. Script comments are stripped instead.
  const stripScript = (js) => stripJS(js.replace(/^[ \t]*<!--.*$/gm, '').replace(/-->/g, ''));
  // JavaScript: like stripCS, plus `template strings` (multi-line, may hold "//").
  function stripJS(text) {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      const n = text[i + 1];
      if (c === '/' && n === '/') {
        while (i < text.length && text[i] !== '\n') i++;
      } else if (c === '/' && n === '*') {
        i = text.indexOf('*/', i + 2);
        if (i < 0) break;
        i += 2;
      } else if (c === '"' || c === "'" || c === '`') {
        const start = i++;
        while (i < text.length && text[i] !== c && (c === '`' || text[i] !== '\n')) i += text[i] === '\\' ? 2 : 1;
        i++;
        out += text.slice(start, i);
      } else {
        out += c;
        i++;
      }
    }
    return out;
  }
  const stripMarkup = (text) => text.replace(/<%--[\s\S]*?--%>/g, '')
    .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)|<!--[\s\S]*?-->/gi, (all, open, body, close) => (open ? open + stripScript(body) + close : ''));

  function cleanCode(path, text) {
    const e = ext(path);
    if (e === 'cs') return stripCS(text);
    if (['vb', 'frm', 'bas', 'cls', 'ctl'].includes(e)) return stripVB(text);
    if (['aspx', 'ascx', 'master'].includes(e)) return stripMarkup(text);
    if (e === 'js') return stripJS(text);
    return text;
  }

  const allMatches = (re, text) => Array.from(text.matchAll(re));

  // Identifiers that may point to a displayed form. Construction alone is not a transition.
  function formRefs(code) {
    code = code.replace(/"(?:[^"\\\n]|\\.)*"/g, '""'); // text inside strings is not a transition
    const names = new Set();
    const pats = [
      /\bNew\s+([\w.]+)\s*(?:\([^)]*\))?\s*\.\s*(?:Show|ShowDialog)\b/gi,
      /\b([\w.]+)\s*\.\s*(?:Show|ShowDialog)\b/gi,
      /\bShowForm\s*\(\s*Of\s+([\w.]+)\s*\)/gi,
      /\bShowForm\s*<\s*([\w.]+)\s*>\s*\(/g,
    ];
    for (const re of pats) for (const m of allMatches(re, code)) names.add(lastSeg(m[1]).toLowerCase());
    const bindings = [
      /\b(?:Dim|Using)\s+(\w+)\s+As\s+New\s+([\w.]+)/gi,
      /\b(\w+)\s*=\s*(?:New|new)\s+([\w.]+)/g,
    ];
    for (const re of bindings) for (const m of allMatches(re, code)) {
      const shown = new RegExp('\\b' + m[1] + '\\s*\\.\\s*(?:Show|ShowDialog)\\b', 'i');
      if (shown.test(code)) names.add(lastSeg(m[2]).toLowerCase());
    }
    return names;
  }

  // "xxx.aspx" / classic "xxx.asp" tokens in markup / code (not "xxx.aspx.vb").
  const ASPX_TOKEN = /([\w~./\-%]*[\w\-%]+\.aspx?)(?![\w.]*\w)/gi;
  const TILDE_TOKEN = /["'](~\/[\w\-./]*)/g;
  function aspxTokens(text) {
    return [...allMatches(ASPX_TOKEN, text).map((m) => m[1]), ...allMatches(TILDE_TOKEN, text).map((m) => m[1]).filter((u) => !/\.\w+$/.test(u))];
  }

  const DEFAULT_TITLES = /^(untitled page|無題のページ|page sans titre)$/i;
  const attr = (tag, name) => {
    // value="x", value='x' (common inside Response.Write "..."), value=x
    const m = tag.match(new RegExp('(?:^|[\\s"\'])' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i'));
    return m ? m[1] ?? m[2] ?? m[3] : null;
  };
  // A start tag; a ">" inside a quoted attribute (onclick="if (a > b) ...") does not end it.
  // Unbalanced quotes (VBScript strings cut by & var &) fall back to the first ">".
  const TAG_RE = /<([A-Za-z][\w:]*)\b((?:"[^"\n]*"|'[^'\n]*'|[^'">])*|[^>]*)>/g;
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  // "受注(&O)" / "&Order" -> "受注" / "Order"
  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
  const caption = (s) => clean(String(s || '').replace(/\u0000/g, ' ').replace(/""/g, '"').replace(/\(&\w\)/g, '').replace(/&(?=\w)(?!(?:amp|lt|gt|quot|apos|nbsp|#39);)/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m, k) => ENTITIES[k]));

  // ---- triggers: which user operation leads to a transition ----
  // trigger = {type: button|link|menu|list|key|load|other, label}

  // Split VB code into procedures. Handles "Handles btnX.Click" and line continuations.
  function vbProcs(code) {
    const lines = code.replace(/[ \t]_[ \t]*\r?\n/g, ' ').split(/\r?\n/);
    const procs = [];
    const outside = [];
    let cur = null;
    for (const line of lines) {
      const m = !cur && line.match(/^\s*(?:(?:Private|Public|Protected|Friend|Shared|Overrides|Overridable|Overloads|Async|Static|Shadows)\s+)*(?:Sub|Function)\s+(\w+)/i);
      if (m && !/^\s*(?:Declare|Delegate)\b/i.test(line)) {
        const hs = (line.match(/\bHandles\s+(.+)$/i) || [, ''])[1];
        cur = { name: m[1], handles: hs ? hs.split(',').map((x) => x.trim().split('.')).filter((p) => p.length >= 2).map((p) => ({ ctrl: p[p.length - 2], event: p[p.length - 1] })) : [], body: [] };
        continue;
      }
      if (cur && /^\s*End\s+(?:Sub|Function)\b/i.test(line)) {
        procs.push({ ...cur, body: cur.body.join('\n') });
        cur = null;
        continue;
      }
      (cur ? cur.body : outside).push(line);
    }
    return { procs, outside: outside.join('\n') };
  }

  const CS_KEYWORDS = new Set(['if', 'for', 'foreach', 'while', 'switch', 'catch', 'using', 'lock', 'fixed', 'return', 'new', 'else', 'do', 'try', 'checked', 'unchecked', 'nameof', 'typeof', 'sizeof', 'base', 'this']);
  function csProcs(code) {
    const procs = [];
    const re = /\b(\w+)\s*\([^;{}()]*(?:\([^()]*\)[^;{}()]*)*\)\s*(?::\s*(?:base|this)\s*\([^)]*\)\s*)?\{/g;
    let outside = '';
    let last = 0;
    let m;
    while ((m = re.exec(code))) {
      if (CS_KEYWORDS.has(m[1])) continue;
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < code.length && depth) {
        if (code[i] === '{') depth++;
        else if (code[i] === '}') depth--;
        i++;
      }
      outside += code.slice(last, m.index);
      procs.push({ name: m[1], handles: [], body: code.slice(m.index + m[0].length, i - 1) });
      last = i;
      re.lastIndex = i;
    }
    return { procs, outside: outside + code.slice(last) };
  }

  const procsOf = (f) => (ext(f.path) === 'cs' ? csProcs(f.code) : vbProcs(f.code));

  // method -> [{ctrl, event}] from "AddHandler btnX.Click, AddressOf Foo" / "btnX.Click += new EventHandler(Foo)"
  function eventWiring(code, map) {
    for (const m of allMatches(/AddHandler\s+(?:Me\.)?(\w+)\.(\w+)\s*,\s*AddressOf\s+(?:Me\.)?(\w+)/gi, code)) push(map, m[3], { ctrl: m[1], event: m[2] });
    for (const m of allMatches(/(?:this\.)?(\w+)\.(\w+)\s*\+=\s*(?:new\s+[\w.]+\s*\(\s*)?(?:this\.)?(\w+)\s*\)?\s*;/g, code)) push(map, m[3], { ctrl: m[1], event: m[2] });
  }
  function push(map, key, v) {
    const k = key.toLowerCase();
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  }

  // controls on a WinForms form: name -> {type, label}
  function winControls(texts, map = new Map()) {
    for (const t of texts) {
      for (const m of allMatches(/\b(?:Friend|Private|Public|Protected|Dim)\s+(?:WithEvents\s+)?(\w+)\s+As\s+(?:New\s+)?([\w.]+)/gi, t)) setCtl(map, m[1], { type: m[2] });
      for (const m of allMatches(/\b(?:private|internal|public|protected)\s+(?:readonly\s+)?([\w.]+)\s+(\w+)\s*;/g, t)) setCtl(map, m[2], { type: m[1] });
      for (const m of allMatches(/\b(?:Me|this)\.(\w+)\.Text\s*=\s*"((?:[^"\\\n]|\\.|"")*)"/gi, t)) setCtl(map, m[1], { label: caption(m[2]) });
    }
    return map;
  }
  // controls on a VB6 form: "Begin VB.CommandButton cmdOK ... Caption = "OK""
  function vb6Controls(text, map = new Map()) {
    for (const m of allMatches(/Begin\s+(\w+)\.(\w+)\s+(\w+)\s*\r?\n((?:(?!\s*(?:Begin|End)\b)[^\n]*\n)*)/gi, text)) {
      const cap = m[4].match(/^\s*Caption\s*=\s*"((?:[^"]|"")*)"/im);
      setCtl(map, m[3], { type: m[2], label: cap ? caption(cap[1]) : '' });
    }
    return map;
  }
  function setCtl(map, name, v) {
    const k = name.toLowerCase();
    const cur = map.get(k) || {};
    map.set(k, { type: v.type || cur.type || '', label: v.label || cur.label || '' });
  }

  const SELF = new Set(['mybase', 'me', 'page', 'form', 'this', 'usercontrol', 'mdiform']);
  function classifyEvent(h, controls, body, selfName) {
    const ev = (h.event || '').toLowerCase();
    const cn = (h.ctrl || '').toLowerCase();
    if (SELF.has(cn) || cn === (selfName || '').toLowerCase()) {
      if (ev.startsWith('key')) return { type: 'key', label: fkeys(body) };
      if (/^(load|shown|activated|initialize|init|prerender|loadcomplete|preload)$/.test(ev)) return { type: 'load', label: '' };
      return { type: 'other', label: '' };
    }
    const ctl = controls.get(cn) || {};
    const ty = (ctl.type || '').toLowerCase().split('.').pop();
    let type = 'other';
    if (/menu|treenode/.test(ty) || /^(mnu|menu|tsmi)/.test(cn)) type = 'menu';
    else if (/link/.test(ty) || /^(lnk|link)/.test(cn)) type = 'link';
    else if (/button/.test(ty) || /^(btn|cmd|button)/.test(cn)) type = 'button';
    else if (/grid|listview|listbox|treeview|datalist|repeater|flex/.test(ty) || /^(dgv|grd|grid|lst|lv|tv)/.test(cn)
      || /doubleclick|cellclick|rowcommand|itemcommand|selectedindexchanged/.test(ev)) type = 'list';
    else if (ev.startsWith('key')) return { type: 'key', label: fkeys(body) };
    return { type, label: ctl.label || '' };
  }
  const fkeys = (body) => [...new Set(allMatches(/\b(?:Keys\.|vbKey)(F\d{1,2})\b/gi, body).map((m) => m[1].toUpperCase()))].join('・');

  // Triggers of one procedure: own event, else the event handlers that call it (one level), else "other".
  function procTriggers(proc, procs, ctx) {
    const own = handlersOf(proc, ctx);
    if (own.length) return own.map((h) => classifyEvent(h, ctx.controls, proc.body, ctx.selfName));
    const callRe = new RegExp('\\b' + proc.name + '\\b', 'i');
    const callers = procs.filter((p) => p !== proc && callRe.test(p.body) && handlersOf(p, ctx).length);
    if (callers.length) return callers.flatMap((p) => handlersOf(p, ctx).map((h) => classifyEvent(h, ctx.controls, p.body, ctx.selfName)));
    return [{ type: 'other', label: '' }];
  }
  function handlersOf(proc, ctx) {
    if (proc.handles.length) return proc.handles;
    const wired = ctx.wiring.get(proc.name.toLowerCase());
    if (wired) return wired;
    const m = proc.name.match(/^(\w+)_([A-Za-z]+)$/); // btnOrder_Click, Form_Load, Page_Load
    return m ? [{ ctrl: m[1], event: m[2] }] : [];
  }

  // Links written in markup, with what the user operates: <a>, asp:HyperLink, asp:Button PostBackUrl, asp:MenuItem ...
  // What the user operates for one tag match m = [all, tagName, attrs] found in text.
  // Lower-cased text is cached: pages have hundreds of tags and lowering per tag is quadratic.
  let lowerCache = { text: null, lower: '' };
  const lowerOf = (text) => (lowerCache.text === text ? lowerCache.lower : (lowerCache = { text, lower: text.toLowerCase() }).lower);
  function tagTrigger(m, text) {
    const tn = m[1].toLowerCase();
    const inputType = (attr(m[2], 'type') || '').toLowerCase();
    let type = 'other';
    if (tn === 'a' || tn === 'asp:hyperlink' || tn === 'asp:linkbutton') type = 'link';
    else if (tn === 'asp:button' || tn === 'asp:imagebutton' || tn === 'button' || (tn === 'input' && /button|submit|image/.test(inputType))) type = 'button';
    else if (tn === 'asp:menuitem' || tn === 'asp:treenode' || tn === 'sitemapnode') type = 'menu';
    else if (tn === 'form') type = 'button'; // <form action="x.asp"> is sent by its submit button
    else if (tn === 'area') type = 'link'; // image map
    else if (tn === 'option') type = 'menu'; // <select onchange="location.href=this.value"><option value="x.asp">
    else if (tn === 'frame' || tn === 'iframe' || tn === 'meta' || tn === 'body' || tn === 'frameset') type = 'load';
    // a link is named by its text; title / alt only when it has none
    const hint = attr(m[2], 'title') || attr(m[2], 'alt') || '';
    let label = tn === 'form' ? '' : attr(m[2], 'Text') || (tn === 'option' ? '' : attr(m[2], 'value')) || (tn === 'a' ? '' : hint);
    if (!label && !m[2].trim().endsWith('/')) {
      const end = lowerOf(text).indexOf('</' + tn, m.index + m[0].length);
      if (end > 0 && (end - m.index < 600 || tn === 'form')) {
        const inner = text.slice(m.index + m[0].length, end);
        if (tn === 'form') {
          const sub = inner.match(/<input\b[^>]*\btype\s*=\s*["']?(?:submit|image)\b[^>]*>|<button\b[^>]*>[\s\S]*?<\/button>/i);
          if (sub) label = attr(sub[0], 'value') || attr(sub[0], 'alt') || sub[0].replace(/<[^>]*>/g, ' ');
        } else if (!inner.includes('<%')) label = inner.replace(/<[^>]*>/g, ' ');
        if (tn === 'a' && !caption(label)) label = hint || attr(inner, 'alt') || '';
      }
    }
    if (tn === 'a' && !caption(label)) label = hint;
    return { type, label: caption(label) };
  }

  function markupLinks(markup, { tagsOnly = false } = {}) {
    const out = [];
    let rest = markup.replace(/<%@[\s\S]*?%>/g, '');
    for (const m of allMatches(TAG_RE, rest)) {
      const toks = aspxTokens(m[2]);
      if (!toks.length) continue;
      const trig = tagTrigger(m, rest);
      for (const raw of toks) out.push({ raw, trig });
    }
    if (tagsOnly) return out;
    rest = rest.replace(/<([A-Za-z][\w:]*)\b[^>]*>/g, (tag) => (aspxTokens(tag).length ? '' : tag));
    for (const raw of aspxTokens(rest)) out.push({ raw, trig: { type: 'other', label: '' } }); // scripts, inline code
    return out;
  }

  // ---- classic ASP ----
  // Split a page into the HTML the browser receives and the server-side VBScript.
  // <%= expr %> becomes \u0000 so href="x.asp?id=<%=id%>" stays one attribute and labels lose it.
  // <%= url %> / Response.Write "<a href='" & url & "'>": when url is a VBScript variable set to a page
  // path in the same file (url = "raikyaku_all.asp?d=" & d), the path is put in its place.
  function splitAsp(text) {
    let markup = '', code = '', last = 0;
    const exprs = [];
    for (const m of text.matchAll(/<%([\s\S]*?)%>/g)) {
      markup += text.slice(last, m.index);
      const body = m[1];
      if (body.startsWith('=')) { markup += '\u0000'; exprs.push(body.slice(1)); }
      else if (!body.startsWith('@')) { code += '\n' + body; markup += ' '; }
      last = m.index + m[0].length;
    }
    markup += text.slice(last);
    markup = markup.replace(/<script\b[^>]*\brunat\s*=\s*["']?server["']?[^>]*>([\s\S]*?)<\/script>/gi, (all, body) => { code += '\n' + body; return ' '; });
    code = stripVB(code);
    // VBScript variables holding a page path: url = "./x.asp?a=" & a, url_ = url & "&m=1" (chain),
    // Const BASE = "x.asp", Dim u : u = "x.asp", and every value an If / Else / Select gives it.
    const vars = new Map(); // lower name -> [path, ...]
    const addVar = (k, p) => { const l = vars.get(k) || []; if (!l.includes(p) && l.length < 6) l.push(p); vars.set(k, l); };
    const statements = (line) => { // split at ":" outside strings
      const out = [];
      let cur = '', q = false;
      for (const ch of line) { if (ch === '"') q = !q; if (ch === ':' && !q) { out.push(cur); cur = ''; } else cur += ch; }
      out.push(cur);
      return out;
    };
    for (const line of code.split('\n')) for (const st of statements(line)) {
      const m = st.match(/(?:^|\bThen\s+|\bElse\s+)\s*(?:(?:Const|Public|Private)\s+)?([A-Za-z_]\w*)\s*=(?![=<>])\s*(.+)$/i);
      if (!m || /^(?:if|elseif|while|until|case|for|set)$/i.test(m[1])) continue;
      const k = m[1].toLowerCase(), expr = m[2];
      const lit = expr.match(/"([^"]*\.aspx?\b[^"]*)"/i);
      if (lit) { addVar(k, lit[1]); continue; }
      const from = expr.match(/^\s*([A-Za-z_]\w*)\b/);
      if (from && from[1].toLowerCase() !== k && vars.has(from[1].toLowerCase())) for (const p of vars.get(from[1].toLowerCase())) addVar(k, p);
    }
    const noQuery = (p) => p.replace(/[?#].*$/, '');
    const pathOf = (expr) => {
      const id = expr.trim().match(/^(\w+)\b/);
      const v = id && vars.get(id[1].toLowerCase());
      return v ? noQuery(v[0]) : null;
    };
    let k = 0;
    markup = markup.replace(/\u0000/g, () => pathOf(exprs[k++] || '') || '\u0000');
    // "..." & url & "..." in written HTML, and Response.Redirect url / Server.Transfer url: one copy of the
    // line per value the variable can have.
    if (vars.size) {
      const REF = /"\s*&\s*(\w+)\s*&\s*"/g;
      code = code.split('\n').map((line) => {
        const nav = line.match(/\b(Response\.Redirect|Server\.(?:Transfer|Execute))\s*\(?\s*([A-Za-z_]\w*)\b(?!\s*\()/i);
        const ids = [...new Set(allMatches(REF, line).map((r) => r[1].toLowerCase()))].filter((id) => vars.has(id));
        const out = [];
        if (ids.length) {
          const n = Math.max(...ids.map((id) => vars.get(id).length));
          for (let i = 0; i < n; i++) out.push(line.replace(REF, (all, id) => { const l = vars.get(id.toLowerCase()); return l ? noQuery(l[Math.min(i, l.length - 1)]) : all; }));
        } else out.push(line);
        if (nav && vars.has(nav[2].toLowerCase())) for (const p of vars.get(nav[2].toLowerCase())) out.push(`${nav[1]} "${noQuery(p)}"`);
        return out.join('\n');
      }).join('\n');
    }
    return { markup: stripMarkup(markup), code };
  }
  // The text server code sends to the browser (Response.Write, RW "...", ret = ret & "..."): the string
  // literals of each line joined, "" unescaped, variables dropped.
  function writtenHtml(code) {
    const out = [];
    for (const line of code.split('\n')) {
      if (!line.includes('"')) continue;
      out.push(allMatches(/"((?:[^"]|"")*)"/g, line).map((s) => s[1].replace(/""/g, '"')).join(''));
    }
    return out.join('\n');
  }
  const INCLUDE_RE = /<!--\s*#include\s+(?:file|virtual)\s*=\s*["']?([^"'\s>]+)["']?\s*-->/gi;

  // Client-side navigation: location.href = "x.asp", window.open("x.asp"), form.action = "x.asp" ...
  const JS_NAV = /(?:location(?:\.href)?\s*=|location\.(?:replace|assign)\s*\(|\bopen\s*\(|\.action\s*=|\.navigate\s*\(|show(?:Modal|Modeless)Dialog\s*\()\s*['"]([^'"\s)+]*?\.aspx?)(?![\w.]*\w)/gi;
  const jsNavTokens = (js) => allMatches(JS_NAV, js).map((m) => m[1]);
  // Page URLs in string literals of script the user triggers: covers URLs built in variables
  // (var url = "SetDateSubWin.asp?d=" + d; window.open(url ...)). Ajax endpoints are data, not screens.
  // Ajax calls usually fetch data, but $('#dlg').load('x.asp') / $.get('x.asp', html => ...) also show a
  // page inside a pop-up. Their URLs are marked "ajax:" and kept only when the target page writes HTML.
  const AJAX_BEFORE = /(?:\$\.(?:ajax|get|post|getJSON)|\.load|\bfetch|\baxios(?:\.\w+)?|\burl\s*:|\.open\s*\(\s*["'](?:GET|POST)["']\s*,)\s*\(?\s*$/i;
  function jsUrlTokens(js) {
    const out = [];
    for (const m of js.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*?\.aspx?\b(?:(?!\1)[^\\\n])*)\1/gi)) {
      const ajax = AJAX_BEFORE.test(js.slice(Math.max(0, m.index - 40), m.index));
      for (const t of aspxTokens(m[2].replace(/\$\{[^}]*\}/g, ''))) out.push(ajax ? 'ajax:' + t : t);
    }
    return out;
  }
  // function name -> body, for <script> blocks and .js files. Braces inside strings are skipped and a
  // body is capped, so minified libraries (jQuery etc.) stay linear.
  const MAX_FN = 20000;
  // function f() {, f = function () {, const f = (a) => {, f: function () {, f(a) { (class / object method)
  const FN_RE = /(?:\bfunction\s+([\w$]+)\s*\([^)]*\)|\b([\w$]+)\s*[:=]\s*(?:async\s+)?(?:function\b\s*[\w$]*\s*\([^)]*\)|\([^)]*\)\s*=>|[\w$]+\s*=>)|^[ \t]*(?:async\s+)?([\w$]+)\s*\([^)]*\))\s*\{/gm;
  const NOT_FN = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'function', 'return', '$', 'jquery']);
  function jsFunctions(js) {
    const map = new Map();
    const bodies = []; // [start, end] of each function body: variables assigned there are local
    for (const m of js.matchAll(FN_RE)) {
      const name = m[1] || m[2] || m[3];
      if (NOT_FN.has(name.toLowerCase())) continue;
      let depth = 1, i = m.index + m[0].length;
      const start = i, stop = Math.min(js.length, start + MAX_FN);
      while (i < stop && depth) {
        const c = js[i++];
        if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '"' || c === "'" || c === '`') {
          while (i < stop && js[i] !== c && (c === '`' || js[i] !== '\n')) i += js[i] === '\\' ? 2 : 1;
          i++;
        }
      }
      const key = name.toLowerCase();
      bodies.push([start, i]);
      map.set(key, (map.has(key) ? map.get(key) + '\n' : '') + js.slice(start, depth ? i : i - 1));
    }
    // URL constants / tables: var URL_CAL = "x.asp"; const PAGES = { cal: "x.asp" }; stored as "=name"
    for (const m of js.matchAll(/(?:\b(?:var|let|const)\s+|^[ \t]*|[{,][ \t]*)([\w$]+)\s*[:=](?!=)\s*(?=["'`{\[])/gm)) {
      const at = m.index + m[0].length;
      if (bodies.some(([a, b]) => a <= m.index && m.index < b)) continue; // var wkURL = "x.asp" inside one function
      let val;
      if (js[at] === '{' || js[at] === '[') {
        const body = chunkAfter(js, at + 1, 3000); // up to the matching close
        val = body;
      } else val = js.slice(at, (js.slice(at).search(/[;\n]/) + 1 || js.length - at + 1) + at - 1);
      if (!/\.aspx?\b/i.test(val)) continue;
      const key = '=' + m[1].toLowerCase();
      map.set(key, (map.get(key) || '') + '\n' + val);
    }
    // client-side VBScript procedures
    for (const m of js.matchAll(/^[ \t]*(?:(?:Public|Private)\s+)?(?:Sub|Function)\s+(\w+)[^\n]*\n([\s\S]{0,20000}?)^[ \t]*End\s+(?:Sub|Function)\b/gim)) {
      const key = m[1].toLowerCase();
      if (!map.has(key)) map.set(key, m[2]);
    }
    return map;
  }
  // Functions a script calls or passes as a handler ($('#b').click(openCal)); callers look them up by name.
  const calledNames = (js) => new Set(allMatches(/[A-Za-z_$][\w$]*/g, js).map((x) => x[0].toLowerCase()));
  // URLs reachable from one function: its own page URLs plus those of functions it uses (3 levels).
  const funcMemo = new WeakMap(); // funcs -> name -> urls
  function funcUrls(name, funcs, depth = 0, seen = new Set()) {
    const body = funcs.get(name);
    if (body == null || seen.has(name)) return [];
    let memo = funcMemo.get(funcs);
    if (!memo) funcMemo.set(funcs, (memo = new Map()));
    if (depth === 0 && memo.has(name)) return memo.get(name);
    seen.add(name);
    const out = jsUrlTokens(body);
    for (const c of calledNames(body)) if (funcs.has('=' + c)) out.push(...jsUrlTokens(funcs.get('=' + c)));
    if (depth < 3) for (const c of calledNames(body)) if (funcs.has(c)) out.push(...funcUrls(c, funcs, depth + 1, seen));
    if (depth === 0) memo.set(name, out);
    return out;
  }
  // URLs a piece of handler code reaches: functions it calls and URL constants it names.
  function refUrls(js, funcs) {
    const out = [];
    for (const c of calledNames(js)) {
      if (funcs.has(c)) out.push(...funcUrls(c, funcs));
      if (funcs.has('=' + c)) out.push(...jsUrlTokens(funcs.get('=' + c)));
    }
    return out;
  }
  // The code of a call's arguments / an assignment's value starting at i: up to the closing ")" or ";".
  function chunkAfter(js, i, max = 4000) {
    let depth = 0;
    const start = i, stop = Math.min(js.length, i + max);
    while (i < stop) {
      const c = js[i++];
      if (c === '(' || c === '{' || c === '[') depth++;
      else if (c === ')' || c === '}' || c === ']') { if (--depth < 0) break; }
      else if (c === ';' && depth === 0) break;
      else if (c === '"' || c === "'" || c === '`') {
        while (i < stop && js[i] !== c && js[i] !== '\n') i += js[i] === '\\' ? 2 : 1;
        i++;
      }
    }
    return js.slice(start, i);
  }
  // Handlers bound in script: $(sel).click(...), $(sel).on / bind / one('click', ...), $(document).on('click', sel, ...),
  // $(document).delegate(sel, 'click', ...), getElementById(id) / querySelector(sel) .onclick = ... /
  // .addEventListener('click', ...). The element the selector names gives the label.
  const EV = String.raw`(?:click|dblclick|change|submit|mousedown|mouseup|touchend|keydown|keyup)`;
  const Q = String.raw`["']([^"']+)["']`;
  const BIND_RE = new RegExp([
    String.raw`(?:\$|jQuery)\(\s*` + Q + String.raw`\s*\)\s*\.\s*(?:(?:on|bind|one|live)\s*\(\s*["']` + EV + String.raw`[^"']*["']\s*,|` + EV + String.raw`\s*\()`,
    String.raw`(?:\$|jQuery)\(\s*(?:document|window|["']body["'])\s*\)\s*\.\s*on\s*\(\s*["']` + EV + String.raw`[^"']*["']\s*,\s*` + Q + String.raw`\s*,`,
    String.raw`\.\s*delegate\s*\(\s*` + Q + String.raw`\s*,\s*["']` + EV + String.raw`["']\s*,`,
    String.raw`(?:getElementById|querySelector(?:All)?|getElementsByName)\(\s*` + Q + String.raw`\s*\)(?:\s*\[\s*\d+\s*\])?\s*\.\s*(?:on` + EV + String.raw`\s*=|addEventListener\s*\(\s*["']` + EV + String.raw`["']\s*,|forEach\s*\()`,
  ].join('|'), 'gi');
  // The first tag a simple CSS selector names: #id, [name=x], .class, tag (last compound of the selector).
  function findTag(sel, markup, attrName = '') {
    const last = sel.trim().split(/[\s>+~,]+/).pop() || '';
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const conds = [];
    let m;
    if (attrName) conds.push(String.raw`\b` + attrName + String.raw`\s*=\s*["']?` + esc(sel.trim()) + String.raw`["'\s/>]`);
    else {
      if ((m = last.match(/#([\w-]+)/))) conds.push(String.raw`\bid\s*=\s*["']?` + esc(m[1]) + String.raw`["'\s/>]`);
      for (const a of last.matchAll(/\[\s*([\w-]+)\s*(?:[*^$|~]?=\s*["']?([^"'\]]*)["']?)?\s*\]/g)) {
        conds.push(String.raw`\b` + esc(a[1]) + (a[2] != null ? String.raw`\s*=\s*["']?` + esc(a[2]) : ''));
      }
      for (const c of last.matchAll(/\.([\w-]+)/g)) conds.push(String.raw`\bclass\s*=\s*["'][^"']*\b` + esc(c[1]) + String.raw`\b`);
    }
    const tag = attrName ? '' : (last.match(/^([A-Za-z][\w]*)/) || [, ''])[1];
    if (!conds.length && !tag) return null;
    const re = new RegExp(String.raw`<(` + (tag ? esc(tag) : String.raw`[A-Za-z][\w:]*`) + String.raw`)\b(` + conds.map((c) => '(?=[^>]*' + c + ')').join('') + String.raw`[^>]*)>`, 'i');
    return re.exec(markup);
  }
  function boundLinks(scripts, markup, funcs) {
    const out = [];
    for (const js of scripts) {
      for (const m of js.matchAll(BIND_RE)) {
        const sel = m[1] || m[2] || m[3] || m[4];
        const body = chunkAfter(js, m.index + m[0].length);
        const urls = new Set(jsUrlTokens(body));
        for (const u of refUrls(body, funcs)) urls.add(u);
        if (!urls.size) continue;
        const tag = findTag(sel, markup, /getElementById/i.test(m[0]) ? 'id' : /getElementsByName/i.test(m[0]) ? 'name' : '');
        let trig = tag ? tagTrigger(tag, markup) : { type: 'other', label: '' };
        if (tag && trig.type === 'other') trig = { ...trig, type: 'button' };
        for (const raw of urls) out.push({ raw, trig });
      }
    }
    return out;
  }
  // Client-side VBScript (old IE intranets): Sub btnCal_onclick ... End Sub, and <script for="btnCal" event="onclick">.
  function vbClientLinks(markup, funcs) {
    const out = [];
    const label = (id) => {
      const tag = findTag(id, markup, 'id') || findTag(id, markup, 'name');
      const trig = tag ? tagTrigger(tag, markup) : { type: 'other', label: '' };
      return trig.type === 'other' && tag ? { ...trig, type: 'button' } : trig;
    };
    for (const sc of allMatches(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, markup)) {
      const forId = attr(sc[1], 'for') || (sc[1].match(/\bfor\s*=\s*'?([\w-]+)/i) || [])[1];
      if (forId) {
        const urls = new Set(jsUrlTokens(sc[2]));
        for (const u of refUrls(sc[2], funcs)) urls.add(u);
        for (const raw of urls) out.push({ raw, trig: label(forId) });
        continue;
      }
      if (!/vbscript/i.test(sc[1])) continue;
      for (const m of allMatches(/\bSub\s+([\w-]+?)_on(click|dblclick|change)\b[^\n]*\n([\s\S]*?)\bEnd\s+Sub\b/gi, sc[2])) {
        const urls = new Set(jsUrlTokens(m[3]));
        for (const u of refUrls(m[3], funcs)) urls.add(u);
        for (const raw of urls) out.push({ raw, trig: label(m[1]) });
      }
    }
    return out;
  }
  // Buttons / links whose onclick (or href="javascript:...") navigates, directly or through a function.
  function scriptedLinks(markup, funcs) {
    const out = [];
    for (const m of allMatches(TAG_RE, markup)) {
      const handlers = allMatches(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi, m[2]).map((h) => h[1] ?? h[2] ?? h[3]);
      const href = attr(m[2], 'href');
      if (href && /^\s*javascript:/i.test(href)) handlers.push(href);
      const urls = new Set();
      for (const js of handlers) {
        for (const u of jsNavTokens(js)) urls.add(u);
        for (const u of refUrls(js, funcs)) urls.add(u);
      }
      if (!urls.size) continue;
      let trig = tagTrigger(m, markup);
      // <img onclick> / <span onclick>: still something the user clicks
      if (trig.type === 'other' && /\bon(?:click|dblclick)\s*=/i.test(m[2])) trig = { ...trig, type: 'button' };
      if (/\bonload\s*=/i.test(m[2]) && !/\bon(?:click|dblclick|change)\s*=/i.test(m[2])) trig = { type: 'load', label: '' };
      for (const raw of urls) out.push({ raw, trig });
    }
    return out;
  }

  // ASP.NET server controls: ID -> {type, label}; method -> [{ctrl, event}] from OnClick="..." etc.
  function aspControls(markup, controls, wiring) {
    for (const m of allMatches(TAG_RE, markup)) {
      const id = attr(m[2], 'ID');
      if (!id) continue;
      let type = m[1].split(':').pop();
      const it = attr(m[2], 'type');
      if (m[1].toLowerCase() === 'input' && it) type = it + 'button';
      setCtl(controls, id, { type, label: caption(attr(m[2], 'Text') || attr(m[2], 'value') || '') });
      for (const ev of allMatches(/\bOn(?!Client)(\w+)\s*=\s*"(\w+)"/gi, m[2])) push(wiring, ev[2], { ctrl: id, event: ev[1].replace(/^server/i, '') });
    }
  }

  // ---- main ----
  /**
   * @param files [{path, text}] paths relative to the selected folder
   * @returns {modules, screens, edges, masters, unresolved}
   */
  function analyze(files) {
    files = files.filter((f) => isWanted(f.path)).map((f) => ({ path: norm(f.path), text: f.text, code: cleanCode(f.path, f.text) }));
    const byLower = new Map(files.map((f) => [f.path.toLowerCase(), f]));
    const ofExt = (...es) => files.filter((f) => es.includes(ext(f.path)));
    for (const f of ofExt('asp', 'inc', 'asa', 'htm', 'html')) { f.asp = splitAsp(f.text); f.code = f.asp.markup; }

    // What the load log needs beyond the result: references that point nowhere, guesses, dropped calls.
    const note = { badRefs: [], guessed: [], ajaxDropped: [], unresolvedFrom: new Map() };
    const noteOnce = (list, item, key) => { if (list.length < 400 && !list.some((x) => key(x) === key(item))) list.push(item); };
    // Paths written in pages. "/app/x.asp" is a virtual path: try each enclosing folder as the site root,
    // also without the first one or two segments (virtual directory names).
    function resolvePath(raw, fromPath) {
      // "http://10.0.0.1/app/x.asp", "//host/app/x.asp": the host is this site, keep the path
      const u = norm(raw.split(/[?#]/)[0].replace(/^(?:[a-z][\w+.-]*:)?\/\/[^/\\]*/i, ''));
      if (!u) return null;
      if (!u.startsWith('/')) return byLower.get(join(dirname(fromPath), u).toLowerCase()) || null;
      const segs = u.slice(1).split('/');
      for (let drop = 0; drop < Math.min(3, segs.length); drop++) {
        const rel = segs.slice(drop).join('/');
        let d = dirname(fromPath);
        while (true) {
          const hit = byLower.get(join(d, rel).toLowerCase());
          if (hit) return hit;
          if (!d) break;
          d = dirname(d);
        }
      }
      return null;
    }
    // classic ASP #include: file -> included files (direct), and every file included somewhere
    const aspIncludes = new Map();
    const includedSet = new Set();
    for (const f of ofExt('asp', 'inc', 'asa')) {
      const list = [];
      for (const m of allMatches(INCLUDE_RE, f.text)) {
        const hit = resolvePath(m[1], f.path);
        if (hit && hit !== f) { list.push(hit); includedSet.add(hit.path.toLowerCase()); }
        else if (!hit) note.badRefs.push({ from: f.path, raw: m[1], kind: '#include', at: m.index });
      }
      aspIncludes.set(f.path, list);
    }
    const includeClosure = (f) => {
      const seen = new Set();
      const walk = (x) => { for (const i of aspIncludes.get(x.path) || []) if (!seen.has(i)) { seen.add(i); walk(i); } };
      walk(f);
      return [...seen];
    };
    // A .asp holding only Function / Sub definitions (an unused copy of a shared include) is not a screen.
    function isAspLibrary(f) {
      if (ext(f.path) !== 'asp' || f.asp.markup.replace(/<!--[\s\S]*?-->/g, '').trim()) return false;
      const PROC = /^[ \t]*(?:(?:Public|Private)\s+)?(Function|Sub)\s+\w+[\s\S]*?^[ \t]*End\s+\1\b/gim;
      if (!PROC.test(f.asp.code)) return false;
      // Outside the procedures only declarations: nothing runs when the file is requested. A page that
      // writes its HTML from Subs (Call Main / RW "...") has a statement there and stays a screen.
      return f.asp.code.replace(PROC, '').split('\n').every((l) => !l.trim() || /^\s*(?:Option\s+Explicit|(?:Dim|Const|Public|Private)\b)/i.test(l));
    }
    // Static .htm(l) pages of an ASP site (portal / menu pages) count when they link to .asp pages.
    const hasAsp = ofExt('asp').length > 0;
    const aspPages = [...ofExt('asp'), ...(hasAsp ? ofExt('htm', 'html').filter((f) => /\.asp\b/i.test(f.asp.markup)) : [])]
      .filter((f) => !includedSet.has(f.path.toLowerCase()) && !isAspLibrary(f));

    // 1. Modules: .vbproj / .csproj / .vbp, plus ASP.NET "web site" folders (web.config without a project file)
    const modules = new Map(); // key -> module
    const moduleByDir = new Map(); // lower dir -> module key
    function addModule(m) {
      if (moduleByDir.has(m.dir.toLowerCase())) return modules.get(moduleByDir.get(m.dir.toLowerCase()));
      modules.set(m.key, m);
      moduleByDir.set(m.dir.toLowerCase(), m.key);
      return m;
    }
    const newModule = (key, dir, name, lang) => ({
      key, dir, name, lang, kind: '', solutions: [], deps: new Set(), assembly: name,
      startup: null, refsRaw: [], projRefsRaw: [], outputType: '',
    });

    for (const f of ofExt('vbproj', 'csproj')) {
      const m = newModule(f.path, dirname(f.path), stem(f.path), ext(f.path) === 'vbproj' ? 'VB.NET' : 'C#');
      const t = f.text;
      m.assembly = (t.match(/<AssemblyName>([^<]+)</i) || [, m.name])[1].trim();
      m.outputType = (t.match(/<OutputType>([^<]+)</i) || [, ''])[1].trim().toLowerCase();
      m.startup = (t.match(/<StartupObject>([^<]+)</i) || [, null])[1];
      m.projRefsRaw = allMatches(/<ProjectReference\s+Include="([^"]+)"/gi, t).map((x) => x[1]);
      m.refsRaw = allMatches(/<Reference\s+Include="([^",]+)/gi, t).map((x) => x[1].trim());
      m.isWebProject = /349c5851-65df-11da-9384-00065b846f21/i.test(t) || /Microsoft\.NET\.Sdk\.Web/i.test(t);
      addModule(m);
    }
    for (const f of ofExt('vbp')) {
      const m = newModule(f.path, dirname(f.path), (f.text.match(/^Name="([^"]+)"/m) || [, stem(f.path)])[1], 'VB6');
      m.outputType = ((f.text.match(/^Type=(\w+)/m) || [, ''])[1] || '').toLowerCase();
      const st = f.text.match(/^Startup="([^"]+)"/m);
      m.startup = st ? st[1] : null;
      addModule(m);
    }
    // My Project/Application.myapp: <MainForm>
    for (const f of ofExt('myapp')) {
      const mf = f.text.match(/<MainForm>([^<]+)</i);
      const projDir = dirname(dirname(f.path)).toLowerCase();
      const key = moduleByDir.get(projDir);
      if (mf && key && !modules.get(key).startup) modules.get(key).startup = mf[1];
    }
    const webConfigs = files.filter((f) => basename(f.path).toLowerCase() === 'web.config');
    for (const f of webConfigs) {
      const dir = dirname(f.path);
      let d = dir.toLowerCase();
      let covered = false;
      while (true) {
        if (moduleByDir.has(d)) { covered = true; break; }
        if (!d) break;
        d = dirname(d);
      }
      if (!covered) {
        const m = newModule('site:' + dir, dir, basename(dir) || 'WebSite', '');
        m.isWebProject = true;
        addModule(m);
      }
    }

    // Classic ASP applications: folders with global.asa, else the folders under the common root
    // that hold .asp files (one level, or two when the first level has no .asp of its own).
    {
      const coveredByProject = (p) => {
        let d = dirname(p).toLowerCase();
        while (true) {
          const k = moduleByDir.get(d);
          if (k && !k.startsWith('site:')) return true;
          if (!d) return false;
          d = dirname(d);
        }
      };
      const aspAll = ofExt('asp', 'inc').map((f) => f.path).filter((p) => !coveredByProject(p));
      const roots = new Set(ofExt('asa').filter((f) => basename(f.path).toLowerCase() === 'global.asa').map((f) => dirname(f.path)));
      const under = (p, d) => !d || p.toLowerCase().startsWith(d.toLowerCase() + '/');
      const pending = aspAll.filter((p) => ![...roots].some((d) => under(p, d)));
      const rootsUnder = (dir, paths, depth) => {
        if (paths.some((p) => dirname(p) === dir) || depth >= 2) return [dir];
        const groups = new Map();
        for (const p of paths) {
          const seg = p.slice(dir ? dir.length + 1 : 0).split('/')[0];
          const child = dir ? dir + '/' + seg : seg;
          if (!groups.has(child)) groups.set(child, []);
          groups.get(child).push(p);
        }
        return [...groups].flatMap(([child, list]) => rootsUnder(child, list, depth + 1));
      };
      if (pending.length) {
        const parts = pending.map((p) => dirname(p).split('/'));
        let n = 0;
        while (parts.every((x) => x.length > n && x[n].toLowerCase() === parts[0][n].toLowerCase())) n++;
        for (const r of rootsUnder(parts[0].slice(0, n).join('/'), pending, 0)) roots.add(r);
      }
      for (const dir of roots) {
        const b = basename(dir) || 'ASP';
        const name = /^(asp|web|www|wwwroot|htdocs|src|app)$/i.test(b) && dirname(dir) ? basename(dirname(dir)) + '/' + b : b;
        const sample = ofExt('asp').find((f) => under(f.path, dir));
        const m = addModule(newModule('asp:' + dir, dir, name, /<%@[^%]*\bLanguage\s*=\s*"?JScript/i.test(sample ? sample.text : '') ? 'JScript' : 'VBScript'));
        m.isAsp = true;
        if (!m.lang) m.lang = 'VBScript';
      }
    }

    function moduleOf(path) {
      let d = dirname(path).toLowerCase();
      while (true) {
        if (moduleByDir.has(d)) return moduleByDir.get(d);
        if (!d) break;
        d = dirname(d);
      }
      // outside any project: group by top-level folder
      const top = path.split('/')[0];
      const key = 'dir:' + top;
      if (!modules.has(key)) modules.set(key, newModule(key, top, top, ''));
      return key;
    }

    // web.config per directory -> web root, login / default pages
    const webRootOf = (path) => {
      let d = dirname(path);
      while (true) {
        if (byLower.has((d ? d + '/' : '') + 'web.config')) return d;
        if (!d) break;
        d = dirname(d);
      }
      return modules.get(moduleOf(path)).dir;
    };

    // Solutions
    for (const f of ofExt('sln')) {
      const slnDir = dirname(f.path);
      for (const m of allMatches(/Project\("\{[^}]+\}"\)\s*=\s*"([^"]+)",\s*"([^"]+)"/g, f.text)) {
        const p = join(slnDir, m[2]);
        const key = /proj$|\.vbp$/i.test(p) ? (byLower.has(p.toLowerCase()) ? byLower.get(p.toLowerCase()).path : null) : moduleByDir.get(p.replace(/\/$/, '').toLowerCase());
        if (key && modules.has(key)) modules.get(key).solutions.push(stem(f.path));
      }
    }

    // 2. Classes (VB.NET / C#) -> base class, files
    const classes = new Map(); // "modkey::lowername" -> {name, base, files:Set, module}
    const classesByName = new Map(); // lowername -> [cls]
    function cls(name, module) {
      const k = module + '::' + name.toLowerCase();
      if (!classes.has(k)) {
        const c = { name, base: null, files: new Set(), module };
        classes.set(k, c);
        if (!classesByName.has(name.toLowerCase())) classesByName.set(name.toLowerCase(), []);
        classesByName.get(name.toLowerCase()).push(c);
      }
      return classes.get(k);
    }
    for (const f of ofExt('vb', 'cs')) {
      if (/\.(aspx|ascx|master)\.(vb|cs)$/i.test(f.path)) continue; // code-behind handled with pages
      const mod = moduleOf(f.path);
      if (ext(f.path) === 'vb') {
        for (const m of allMatches(/(?<!End\s+)\b(?:Class|Module)\s+(\w+)/gi, f.code)) cls(m[1], mod).files.add(f);
        for (const m of allMatches(/(?<!End\s+)\bClass\s+(\w+)[^\n]*\n\s*Inherits\s+([\w.]+)/gi, f.code)) cls(m[1], mod).base = m[2];
      } else {
        for (const m of allMatches(/\bclass\s+(\w+)/g, f.code)) cls(m[1], mod).files.add(f);
        for (const m of allMatches(/\bclass\s+(\w+)(?:<[^>]*>)?\s*:\s*([\w.]+)/g, f.code)) cls(m[1], mod).base = m[2];
      }
    }
    const findClass = (name, module) => {
      const list = classesByName.get(lastSeg(name).toLowerCase()) || [];
      return list.find((c) => c.module === module) || (list.length === 1 ? list[0] : null);
    };
    const formCache = new Map();
    function isForm(c, seen = new Set()) {
      if (formCache.has(c)) return formCache.get(c);
      if (!c.base || seen.has(c)) return false;
      seen.add(c);
      const b = lastSeg(c.base).toLowerCase();
      let r = b === 'form';
      if (!r) {
        const bc = findClass(c.base, c.module);
        r = bc ? isForm(bc, seen) : false;
      }
      formCache.set(c, r);
      return r;
    }

    // 3. Screens
    const screens = new Map(); // key -> screen
    const newScreen = (key, kind, program, module) => ({
      key, kind, program, module, name: '', titleFound: false, entry: false, base: false, include: true, desc: '', file: '',
    });

    // 3a. WinForms (VB.NET / C#)
    const formByModName = new Map(); // "mod::lower" -> screen key
    for (const c of classes.values()) {
      if (!isForm(c)) continue;
      const files = [...c.files];
      const s = newScreen('form:' + c.module + '::' + c.name, 'winforms', c.name, c.module);
      s.file = (files.find((f) => !/\.designer\./i.test(f.path)) || files[0]).path;
      s.srcFiles = files;
      const raw = files.map((f) => f.text).join('\n');
      let t = raw.match(/\bMe\.Text\s*=\s*"((?:[^"]|"")+)"/i) || raw.match(/\bthis\.Text\s*=\s*"((?:[^"\\]|\\.)+)"/);
      if (!t) t = raw.match(/\b(?=\w*(?:lbl|label))(?=\w*(?:title|midashi))\w+\.Text\s*=\s*"((?:[^"]|"")+)"/i);
      if (t) { s.name = clean(t[1].replace(/""/g, '"')); s.titleFound = true; }
      screens.set(s.key, s);
      formByModName.set(c.module + '::' + c.name.toLowerCase(), s.key);
      const bc = c.base && findClass(c.base, c.module);
      if (bc && isForm(bc)) s.baseKey = 'form:' + bc.module + '::' + bc.name;
    }
    for (const s of screens.values()) if (s.baseKey && screens.has(s.baseKey)) {
      const b = screens.get(s.baseKey);
      b.base = true;
      b.include = false;
    }

    // 3b. VB6 forms
    for (const f of ofExt('frm')) {
      const name = (f.text.match(/Attribute\s+VB_Name\s*=\s*"([^"]+)"/i) || [, stem(f.path)])[1];
      const mod = moduleOf(f.path);
      const s = newScreen('vb6:' + mod + '::' + name, 'vb6', name, mod);
      s.file = f.path;
      const head = f.text.split(/\n\s+Begin\s/)[0];
      const cap = head.match(/^\s*Caption\s*=\s*"((?:[^"]|"")*)"/im);
      if (cap && cap[1].trim()) { s.name = clean(cap[1].replace(/""/g, '"')); s.titleFound = true; }
      s.srcFiles = [f];
      screens.set(s.key, s);
      formByModName.set(mod + '::' + name.toLowerCase(), s.key);
    }

    // 3c. ASP.NET WebForms pages
    const codeBehind = (f) => {
      const tag = (f.text.match(/<%@\s*(?:Page|Control|Master)[^%]*%>/i) || [''])[0];
      const cf = attr(tag, 'CodeFile') || attr(tag, 'CodeBehind');
      const cands = [cf && join(dirname(f.path), cf), f.path + '.vb', f.path + '.cs'].filter(Boolean);
      for (const c of cands) if (byLower.has(c.toLowerCase())) return byLower.get(c.toLowerCase());
      return null;
    };
    const pageText = new Map(); // aspx/ascx/master path -> {markup, code, raw}
    for (const f of ofExt('aspx', 'ascx', 'master')) {
      const cb = codeBehind(f);
      pageText.set(f.path, { f, cb, all: f.code + '\n' + (cb ? cb.code : '') });
    }
    for (const f of ofExt('aspx')) {
      const mod = moduleOf(f.path);
      const s = newScreen('page:' + f.path, 'aspx', basename(f.path), mod);
      s.file = f.path;
      const { cb } = pageText.get(f.path);
      const tag = (f.text.match(/<%@\s*Page[^%]*%>/i) || [''])[0];
      let name = attr(tag, 'Title');
      if (!name) { const t = f.text.match(/<title>\s*([^<]*?)\s*<\/title>/i); if (t && t[1] && !t[1].includes('<%')) name = t[1]; }
      if (!name && cb) { const t = cb.text.match(/\b(?:Page|Me|this)\.Title\s*=\s*"((?:[^"]|"")+)"/i); if (t) name = t[1]; }
      if (!name) {
        for (const lab of allMatches(/<asp:Label\b[^>]*>/gi, f.text)) {
          const id = attr(lab[0], 'ID') || '';
          const txt = attr(lab[0], 'Text');
          if (/title|midashi/i.test(id) && txt) { name = txt; break; }
        }
      }
      if (name && clean(name) && !DEFAULT_TITLES.test(clean(name))) { s.name = clean(name); s.titleFound = true; }
      s.masterFile = attr(tag, 'MasterPageFile');
      screens.set(s.key, s);
    }

    // 3d. Classic ASP pages (.asp that no other file #includes)
    const pageTitle = (markup) => {
      const t = markup.match(/<title[^>]*>([^<]*)<\/title>/i);
      return t ? caption(t[1]) : '';
    };
    const pageHeading = (markup) => {
      const h = markup.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
      return h ? caption(h[1].replace(/<[^>]*>/g, ' ')) : '';
    };
    // Something the user can operate: a form, button, input, select or link, in the page's HTML or the HTML
    // its server code writes. An include counts when the page writes a <body> / <html> itself, or calls an
    // include's Function / Sub that writes such HTML (ret = ret & "<form ...": the page body comes from there).
    const UI_RE = /<(?:form|input|button|select|textarea)\b|<a\b[^>]*\bhref\s*=/i;
    const showsUi = (f) => {
      const own = f.asp.markup + '\n' + writtenHtml(f.asp.code);
      if (UI_RE.test(own)) return true;
      const body = /<(?:body|html)\b/i.test(own);
      const called = calledNames(f.asp.code);
      for (const i of includeClosure(f)) {
        if (body && UI_RE.test(i.asp.markup + '\n' + writtenHtml(i.asp.code))) return true;
        for (const p of allMatches(/^[ \t]*(?:(?:Public|Private)\s+)?(Function|Sub)\s+(\w+)[\s\S]*?^[ \t]*End\s+\1\b/gim, i.asp.code)) {
          if (called.has(p[2].toLowerCase()) && UI_RE.test(writtenHtml(p[0]))) return true;
        }
      }
      return false;
    };
    const aspScreens = [];
    for (const f of aspPages) {
      const s = newScreen('asp:' + f.path, 'asp', basename(f.path), moduleOf(f.path));
      s.file = f.path;
      s.title = pageTitle(f.asp.markup);
      s.heading = pageHeading(f.asp.markup);
      // A page that sends back a file (CSV / Excel / PDF download) is not a screen: links to it are not drawn.
      // A page that only sends a file in one branch (?mode=pdf) but otherwise shows a form stays a screen.
      s.download = /\bResponse\.ContentType\s*=\s*"(?!text\/html)[^"]+"|Content-Disposition[^\n]*attachment/i.test(f.asp.code) && !showsUi(f);
      if (!s.download) screens.set(s.key, s);
      aspScreens.push(s);
    }
    // Many old systems put the system name in every <title>: then the page heading names the screen.
    const titleUse = new Map();
    for (const s of aspScreens) if (s.title) titleUse.set(s.module + '|' + s.title, (titleUse.get(s.module + '|' + s.title) || 0) + 1);
    for (const s of aspScreens) {
      const mod = modules.get(s.module);
      const shared = s.title && (titleUse.get(s.module + '|' + s.title) >= 2 || (mod && s.title.toLowerCase() === mod.name.toLowerCase()));
      const name = shared ? s.heading : s.title || s.heading;
      if (name) { s.name = name; s.titleFound = true; }
      delete s.title; delete s.heading;
    }

    // 4. Entry points
    function markEntryByName(name, mod) {
      const k = formByModName.get(mod + '::' + lastSeg(name).toLowerCase());
      if (k) { screens.get(k).entry = true; return true; }
      return false;
    }
    for (const m of modules.values()) {
      if (!m.startup) continue;
      if (/^Sub\s+Main$/i.test(m.startup) || !markEntryByName(m.startup, m.key)) {
        // Sub Main: forms opened from the startup module are entries
        const owner = /^Sub\s+Main$/i.test(m.startup) ? null : findClass(m.startup, m.key);
        const code = owner ? [...owner.files].map((f) => f.code).join('\n')
          : files.filter((f) => moduleOf(f.path) === m.key && /\bSub\s+Main\b/i.test(f.code)).map((f) => f.code).join('\n');
        for (const n of formRefs(code)) markEntryByName(n, m.key);
      }
    }
    for (const f of files) {
      for (const r of allMatches(/Application\.Run\s*\(\s*New\s+([\w.]+)/gi, f.code)) markEntryByName(r[1], moduleOf(f.path));
    }

    // ASP.NET: loginUrl / defaultUrl / defaultDocument, else Default.aspx / Login.aspx at web root
    const aspxByLower = new Map([...screens.values()].filter((s) => s.kind === 'aspx').map((s) => [s.file.toLowerCase(), s]));
    function resolveAspx(raw, fromPath) {
      const u = norm(raw.split(/[?#]/)[0]);
      const root = webRootOf(fromPath);
      const cands = [];
      if (u.startsWith('~/')) cands.push(join(root, u.slice(2)));
      else if (u.startsWith('/')) {
        cands.push(join(root, u.slice(1)));
        const parts = u.slice(1).split('/');
        if (parts.length > 1) cands.push(join(root, parts.slice(1).join('/'))); // "/VirtualDir/Page.aspx"
      } else cands.push(join(dirname(fromPath), u));
      for (const c of cands) {
        for (const v of /\.aspx$/i.test(c) ? [c] : [c + '.aspx', join(c, 'Default.aspx')]) {
          if (aspxByLower.has(v.toLowerCase())) return aspxByLower.get(v.toLowerCase());
        }
      }
      return null;
    }
    for (const f of webConfigs) {
      const urls = [
        ...allMatches(/\b(?:loginUrl|defaultUrl)\s*=\s*"([^"]+)"/gi, f.text).map((m) => m[1]),
        ...allMatches(/<defaultDocument[\s\S]*?<\/defaultDocument>/gi, f.text).flatMap((m) => allMatches(/value\s*=\s*"([^"]+)"/gi, m[0]).map((v) => v[1])),
      ];
      let found = false;
      for (const u of urls) {
        const s = /\.aspx/i.test(u) && resolveAspx(u.startsWith('~') || u.startsWith('/') ? u : '~/' + u, f.path);
        if (s) { s.entry = true; found = true; }
      }
      if (!found) {
        const root = dirname(f.path);
        for (const n of ['default.aspx', 'login.aspx', 'index.aspx']) {
          const s = aspxByLower.get((root ? root + '/' : '').toLowerCase() + n);
          if (s) { s.entry = true; break; }
        }
      }
    }

    // Classic ASP: default / index / login page at the application root, else *logon / *login pages
    const aspByLower = new Map(aspScreens.map((s) => [s.file.toLowerCase(), s]));
    for (const m of modules.values()) {
      if (!m.isAsp) continue;
      const mine = aspScreens.filter((s) => s.module === m.key);
      const atRoot = ['default.asp', 'index.asp', 'login.asp', 'logon.asp'].map((n) => aspByLower.get(((m.dir ? m.dir + '/' : '') + n).toLowerCase())).find(Boolean);
      if (atRoot) atRoot.entry = true;
      else for (const s of mine) if (/^(\w+_)?(logon|login)\.asp$/i.test(basename(s.file))) s.entry = true;
    }
    const resolveAsp = (raw, fromPath) => {
      const f = resolvePath(raw, fromPath);
      return f ? aspByLower.get(f.path.toLowerCase()) || null : null;
    };
    const resolveAny = (raw, fromPath) => (/\.asp$/i.test(raw.split(/[?#]/)[0]) ? resolveAsp(raw, fromPath) : resolveAspx(raw, fromPath));
    // Classic ASP links: "ajax:" URLs only when the target writes HTML (a page shown in a pop-up), and a path that
    // does not resolve from the page (built from a base-path variable, or relative to a .js) by its unique tail.
    const writesHtml = (s) => {
      const f = byLower.get(s.file.toLowerCase());
      return !!f && /<(?:html|body|table|div|form|ul|select|input|iframe)\b/i.test(f.asp ? f.asp.markup + '\n' + f.asp.code : f.text);
    };
    function resolveLink(raw, fromPath) {
      const ajax = raw.startsWith('ajax:');
      if (ajax) raw = raw.slice(5);
      let t = resolveAny(raw, fromPath);
      if (!t && /\.asp$/i.test(raw.split(/[?#]/)[0])) {
        const tail = raw.split(/[?#]/)[0].replace(/\\/g, '/').split('/').filter((x) => x && x !== '.' && x !== '..').join('/').toLowerCase();
        const hits = aspScreens.filter((s) => ('/' + s.file.toLowerCase()).endsWith('/' + tail));
        const near = hits.filter((s) => s.module === moduleOf(fromPath));
        t = hits.length === 1 ? hits[0] : near.length === 1 ? near[0] : null;
        if (t) {
          via.tail = (via.tail || 0) + 1;
          noteOnce(note.guessed, { from: fromPath, raw, to: t.file, kind: 'page by path tail' }, (x) => x.from + '|' + x.raw);
        }
      }
      if (t && ajax && !writesHtml(t)) {
        noteOnce(note.ajaxDropped, { from: fromPath, raw, to: t.file }, (x) => x.from + '|' + x.to);
        return { skip: true };
      }
      return t ? { t, ajax } : { skip: ajax };
    }
    const via = {}; // how many links needed a fallback, for the load log

    // 5. Transitions, each with the user operations that trigger it
    const edges = new Map(); // "from|to" -> edge
    const trigKey = (t) => t.type + '|' + t.label.toLowerCase();
    const addEdge = (from, to, trigs) => {
      if (from === to || !screens.has(from) || !screens.has(to)) return;
      const k = from + '|' + to;
      if (!edges.has(k)) edges.set(k, { from, to, auto: true, triggers: [] });
      const e = edges.get(k);
      for (const t of trigs) if (!e.triggers.some((x) => trigKey(x) === trigKey(t))) e.triggers.push(t);
    };
    // drop "other" when a concrete operation is known for the same transition
    const tidy = () => {
      for (const e of edges.values()) {
        if (e.triggers.some((t) => t.type !== 'other')) e.triggers = e.triggers.filter((t) => t.type !== 'other');
        // a labelled trigger makes the unlabelled one of the same type redundant
        e.triggers = e.triggers.filter((t) => t.label || !e.triggers.some((x) => x.type === t.type && x.label));
      }
    };

    // 5a. Forms (WinForms / VB6)
    const formsByLower = new Map();
    for (const s of screens.values()) {
      if (s.kind === 'aspx' || s.kind === 'asp') continue;
      const n = s.program.toLowerCase();
      if (!formsByLower.has(n)) formsByLower.set(n, []);
      formsByLower.get(n).push(s);
    }
    const formTarget = (n, s) => {
      const list = formsByLower.get(n);
      if (!list) return null;
      const t = list.find((x) => x.module === s.module) || (list.length === 1 ? list[0] : null);
      return t && !t.base ? t : null;
    };
    for (const s of screens.values()) {
      if (s.kind === 'aspx' || s.kind === 'asp') continue;
      const controls = s.kind === 'vb6' ? vb6Controls(s.srcFiles[0].text) : winControls(s.srcFiles.map((f) => f.text));
      const wiring = new Map();
      s.srcFiles.forEach((f) => eventWiring(f.code, wiring));
      const ctx = { controls, wiring, selfName: s.program };
      const parts = s.srcFiles.map(procsOf);
      const procs = parts.flatMap((p) => p.procs);
      for (const proc of procs) {
        const targets = [...formRefs(proc.body)].map((n) => formTarget(n, s)).filter(Boolean);
        if (!targets.length) continue;
        const trigs = procTriggers(proc, procs, ctx);
        for (const t of targets) addEdge(s.key, t.key, trigs);
      }
      for (const p of parts) for (const n of formRefs(p.outside)) {
        const t = formTarget(n, s);
        if (t) addEdge(s.key, t.key, [{ type: 'other', label: '' }]);
      }
    }

    // 5b. ASP.NET: links in markup, redirects in code-behind, URL constants, user controls (.ascx)
    const urlConsts = new Map(); // lower identifier -> [{url, from, module}]
    for (const f of ofExt('vb', 'cs')) {
      const pats = [
        /\b(?:Const|ReadOnly)\s+(\w+)\s+As\s+String\s*=\s*"([^"]*\.aspx[^"]*)"/gi,
        /\bConst\s+(\w+)\s*=\s*"([^"]*\.aspx[^"]*)"/gi,
        /\b(?:const|readonly)\s+string\s+(\w+)\s*=\s*"([^"]*\.aspx[^"]*)"/g,
      ];
      for (const re of pats) for (const m of allMatches(re, f.code)) {
        const k = m[1].toLowerCase();
        if (!urlConsts.has(k)) urlConsts.set(k, []);
        urlConsts.get(k).push({ url: m[2], from: f.path, module: moduleOf(f.path) });
      }
    }
    for (const f of ofExt('asp', 'inc')) {
      for (const m of allMatches(/\b(\w+)\s*=\s*"([^"]*\.aspx?\b[^"]*)"/gi, f.asp.code)) {
        const k = m[1].toLowerCase();
        if (!urlConsts.has(k)) urlConsts.set(k, []);
        urlConsts.get(k).push({ url: m[2], from: f.path, module: moduleOf(f.path) });
      }
    }
    // Only navigation operations count. An arbitrary URL string or constant use is not a transition.
    function codeUrls(code, source) {
      const out = [];
      const nav = /\b(?:Response\.(?:Redirect|RedirectPermanent)|Server\.(?:Transfer|Execute)|(?:NavigateUrl|PostBackUrl)\s*=)\s*(?:\(\s*)?([^\r\n;)]*)/gi;
      for (const m of allMatches(nav, code)) {
        const arg = m[1];
        out.push(...aspxTokens(arg));
        for (const id of new Set(allMatches(/[A-Za-z_]\w*/g, arg).map((x) => x[0].toLowerCase()))) {
          const candidates = urlConsts.get(id) || [];
          const local = candidates.filter((c) => c.from === source.path);
          const sameModule = candidates.filter((c) => c.module === moduleOf(source.path));
          const chosen = local.length === 1 ? local[0] : sameModule.length === 1 ? sameModule[0] : candidates.length === 1 ? candidates[0] : null;
          if (chosen) out.push(chosen.url);
        }
      }
      return out;
    }
    function linksOf(path, seen = new Set()) {
      if (seen.has(path.toLowerCase())) return [];
      seen.add(path.toLowerCase());
      const pt = pageText.get(path);
      if (!pt) return [];
      const out = [];
      // markup: what the user clicks
      for (const l of markupLinks(pt.f.code)) out.push({ ...l, from: path });
      // code-behind: which event handler redirects
      if (pt.cb) {
        const controls = new Map();
        const wiring = new Map();
        aspControls(pt.f.code, controls, wiring);
        eventWiring(pt.cb.code, wiring);
        const ctx = { controls, wiring, selfName: '' };
        const { procs, outside } = procsOf(pt.cb);
        for (const proc of procs) {
          const urls = codeUrls(proc.body, pt.cb);
          if (!urls.length) continue;
          const trigs = procTriggers(proc, procs, ctx);
          for (const raw of urls) for (const trig of trigs) out.push({ raw, trig, from: path });
        }
        for (const raw of codeUrls(outside, pt.cb)) out.push({ raw, trig: { type: 'other', label: '' }, from: path });
      }
      // registered user controls
      for (const r of allMatches(/<%@\s*Register\b[^%]*%>/gi, pt.f.text)) {
        const src = attr(r[0], 'Src');
        if (!src) continue;
        const p = src.startsWith('~/') ? join(webRootOf(path), src.slice(2)) : join(dirname(path), src);
        const hit = byLower.get(p.toLowerCase());
        if (hit) out.push(...linksOf(hit.path, seen));
      }
      return out;
    }
    const unresolved = new Map(); // raw -> count
    for (const s of screens.values()) {
      if (s.kind !== 'aspx') continue;
      for (const l of linksOf(s.file)) {
        const t = resolveAny(l.raw, l.from);
        if (t) addEdge(s.key, t.key, [l.trig]);
        else aspUnresolved(l.raw, l.from);
      }
    }

    // 5b'. Classic ASP: markup links and forms, onclick / javascript: through functions in <script> and
    // linked .js, Response.Write'd HTML, Response.Redirect / Server.Transfer. Included files are shared parts.
    const other = { type: 'other', label: '' };
    // <script src> in the markup or written by Response.Write; a src starting with <%= base %> or a
    // VBScript variable is found by its file name (unique, or the one nearest the page).
    const jsFiles = ofExt('js');
    const scriptMemo = new Map();
    function scriptFiles(f) {
      if (scriptMemo.has(f)) return scriptMemo.get(f);
      const out = [];
      const written = f.asp.code.replace(/""/g, '"').replace(/"\s*&[^&]*&\s*"/g, '');
      for (const src of [f.asp.markup, written]) for (const m of allMatches(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]*\.js)\b/gi, src)) {
        const raw = m[1].replace(/\u0000/g, '');
        let hit = m[1].includes('\u0000') ? null : resolvePath(raw, f.path);
        if (!hit) {
          const name = '/' + basename(raw).toLowerCase();
          const tail = '/' + norm(raw).split('/').filter((x) => x && x !== '.' && x !== '..').join('/').toLowerCase();
          let hits = jsFiles.filter((j) => ('/' + j.path.toLowerCase()).endsWith(tail));
          if (!hits.length) hits = jsFiles.filter((j) => ('/' + j.path.toLowerCase()).endsWith(name));
          if (hits.length > 1) {
            // nearest: longest shared folder prefix with the page
            const common = (p) => { const a = dirname(p).toLowerCase().split('/'), b = dirname(f.path).toLowerCase().split('/'); let n = 0; while (n < a.length && a[n] === b[n]) n++; return n; };
            const best = Math.max(...hits.map((j) => common(j.path)));
            hits = hits.filter((j) => common(j.path) === best);
          }
          hit = hits.length === 1 ? hits[0] : null;
          if (hit) noteOnce(note.guessed, { from: f.path, raw, to: hit.path, kind: 'script by file name' }, (x) => x.from + '|' + x.raw);
          else note.badRefs.push({ from: f.path, raw, kind: hits.length ? `<script src> (${hits.length} files match)` : '<script src>', at: -1 });
        }
        if (hit && ext(hit.path) === 'js' && !out.includes(hit)) out.push(hit);
      }
      scriptMemo.set(f, out);
      return out;
    }
    // .js files linked from only a page or two are that page's own script: every page URL in them counts.
    const jsUsers = new Map(); // js path -> number of pages linking it
    for (const s of aspScreens) for (const js of scriptFiles(byLower.get(s.file.toLowerCase()))) jsUsers.set(js.path, (jsUsers.get(js.path) || 0) + 1);
    const inlineScripts = (markup) => allMatches(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script\s*>/gi, markup).map((m) => m[1]);
    function aspOwnLinks(f, funcs) {
      const { markup, code } = f.asp;
      const written = code.replace(/""/g, '"'); // HTML written by Response.Write "..."
      const own = scriptFiles(f).filter((js) => (jsUsers.get(js.path) || 0) <= 2);
      const scripts = inlineScripts(markup);
      const out = [
        ...markupLinks(markup.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script\s*>)/gi, '$1$2')),
        ...scripts.flatMap(jsUrlTokens).map((raw) => ({ raw, trig: other })),
        ...scriptedLinks(markup, funcs),
        ...boundLinks([...scripts, ...own.map((js) => js.code)], markup, funcs),
        ...vbClientLinks(markup, funcs),
        ...jsUrlTokens(code).filter((u) => !u.startsWith('ajax:')).map((raw) => ({ raw, trig: other })), // any page path in server code
        ...own.flatMap((js) => jsUrlTokens(js.code)).map((raw) => ({ raw, trig: other })),
        ...markupLinks(written, { tagsOnly: true }),
        ...scriptedLinks(written, funcs),
        ...jsNavTokens(code).map((raw) => ({ raw, trig: other })),
        ...codeUrls(code, f).map((raw) => ({ raw, trig: other })),
      ];
      return out.map((l) => ({ ...l, from: f.path }));
    }
    const fnCache = new Map(); // path -> functions, each file parsed once
    const functionsOf = (path, text) => fnCache.get(path) || fnCache.set(path, jsFunctions(text)).get(path);
    // Functions that open a page, defined in exactly one .js file: a page calling one it does not visibly
    // link (script tag built in a way not recognised) still reaches it.
    const globalFns = new Map(); // name -> {body, file} | null when defined in several files
    for (const js of jsFiles) for (const [k, v] of functionsOf(js.path, js.code)) {
      if (k.startsWith('=') || !/\.aspx?\b/i.test(v)) continue;
      globalFns.set(k, globalFns.has(k) && globalFns.get(k)?.file !== js.path ? null : { body: v, file: js.path });
    }
    function funcsFor(f, parts, { global = true } = {}) {
      const funcs = new Map();
      if (global) for (const [k, v] of globalFns) if (v) funcs.set(k, v.body);
      for (const p of parts) {
        for (const js of scriptFiles(p)) for (const [k, v] of functionsOf(js.path, js.code)) funcs.set(k, v);
        for (const [k, v] of functionsOf(p.path, p.asp.markup)) funcs.set(k, v);
        // <script> written by Response.Write "function x() {" ...
        for (const [k, v] of functionsOf(p.path + '#written', writtenHtml(p.asp.code))) funcs.set(k, v);
      }
      return funcs;
    }
    function aspUnresolved(raw, from) {
      unresolved.set(raw, (unresolved.get(raw) || 0) + 1);
      if (!note.unresolvedFrom.has(raw)) note.unresolvedFrom.set(raw, new Set());
      note.unresolvedFrom.get(raw).add(from);
    }
    for (const s of aspScreens) {
      const f = byLower.get(s.file.toLowerCase());
      const incs = includeClosure(f);
      for (const l of aspOwnLinks(f, funcsFor(f, [f, ...incs]))) {
        const r = resolveLink(l.raw, l.from);
        if (r.t) addEdge(s.key, r.t.key, [l.trig]);
        else if (!r.skip) aspUnresolved(l.raw, l.from);
      }
      s.includes = incs.map((i) => i.path);
    }
    // Included libraries of Functions / Subs (ChumonData.asp: ret = ret & "<input onclick=...>"): a link
    // written inside a procedure belongs to the pages that call it. A procedure called by at most
    // PROC_PAGES pages gives those pages direct transitions; one called by more is a shared header / menu.
    const PROC_PAGES = 3;
    const VB_PROC = /^[ \t]*(?:(?:Public|Private)\s+)?(Function|Sub)\s+(\w+)[^\n]*\n[\s\S]*?^[ \t]*End\s+\1\b/gim;
    const procMemo = new Map(); // include path -> [{name, body}]
    const procsOfInc = (f) => procMemo.get(f.path) || procMemo.set(f.path,
      allMatches(VB_PROC, f.asp.code).map((m) => ({ name: m[2].toLowerCase(), body: m[0], inc: f }))).get(f.path);
    const procLinkMemo = new Map();
    const procLinks = (p) => {
      const k = p.inc.path + '|' + p.name;
      if (!procLinkMemo.has(k)) {
        const pseudo = { path: p.inc.path, asp: { markup: '', code: p.body } };
        procLinkMemo.set(k, aspOwnLinks(pseudo, funcsFor(p.inc, [p.inc, ...includeClosure(p.inc)])));
      }
      return procLinkMemo.get(k);
    };
    // procedures a page runs: called from its own code, then procedures those call (3 levels)
    function procsRun(f) {
      const all = includeClosure(f).flatMap(procsOfInc);
      if (!all.length) return [];
      const byName = new Map(all.map((p) => [p.name, p]));
      const out = new Set();
      let front = [...calledNames(f.asp.code)].map((n) => byName.get(n)).filter(Boolean);
      for (let d = 0; d < 4 && front.length; d++) {
        const next = [];
        for (const p of front) if (!out.has(p)) { out.add(p); for (const n of calledNames(p.body.replace(/^[^\n]*\n/, ''))) if (byName.has(n)) next.push(byName.get(n)); }
        front = next;
      }
      return [...out];
    }
    const procUsers = new Map(); // proc -> [screen]
    for (const s of aspScreens) {
      if (!screens.has(s.key)) continue;
      for (const p of procsRun(byLower.get(s.file.toLowerCase()))) {
        if (!procUsers.has(p)) procUsers.set(p, []);
        procUsers.get(p).push(s);
      }
    }
    const procOwned = new Set(); // procedures whose links became direct transitions
    for (const [p, users] of procUsers) {
      if (users.length > PROC_PAGES) continue;
      procOwned.add(p);
      for (const l of procLinks(p)) {
        const r = resolveLink(l.raw, l.from);
        if (r.t) for (const s of users) addEdge(s.key, r.t.key, [l.trig]);
      }
    }
    // Links to sites outside the project: only full URLs written in the page itself (http://host/...),
    // whose path is no file of the project. Shown on the page as "outside the project", never as screens.
    const EXT_ATTR = { a: ['href'], area: ['href'], form: ['action'], frame: ['src'], iframe: ['src'], 'asp:hyperlink': ['NavigateUrl'] };
    const EXT_NAV = /(?:location(?:\.href)?\s*=|location\.(?:replace|assign)\s*\(|\bopen\s*\(|\.action\s*=|\.navigate\s*\(|Response\.Redirect\s*\(?)\s*['"](https?:\/\/[^'"\s<>]+)/gi;
    const extUrl = (raw) => {
      const m = raw.match(/^https?:\/\/[^\s"'<>\\]+/i);
      if (!m) return null;
      const url = m[0].split('\u0000')[0].replace(/[?#].*$/, '').replace(/[.,;)]+$/, '');
      return /^https?:\/\/[\w.-]+\.[\w-]+/i.test(url) || /^https?:\/\/localhost\b/i.test(url) ? url : null;
    };
    function externalLinks(path, markups, codes) {
      const found = new Map(); // url -> triggers
      const add = (raw, trig) => {
        const url = extUrl(raw);
        if (!url || resolvePath(url, path)) return;
        if (!found.has(url)) found.set(url, []);
        const list = found.get(url);
        if (!list.some((x) => trigKey(x) === trigKey(trig))) list.push(trig);
      };
      for (const mk of markups) {
        for (const m of allMatches(TAG_RE, mk)) {
          const tn = m[1].toLowerCase();
          const urls = [];
          for (const a of EXT_ATTR[tn] || []) { const v = attr(m[2], a); if (v) urls.push(v.trim()); }
          for (const a of ['onclick', 'ondblclick', 'onchange']) {
            const v = attr(m[2], a);
            if (v) urls.push(...allMatches(/https?:\/\/[^'"\s<>]+/gi, v).map((x) => x[0]));
          }
          if (urls.length) { const trig = tagTrigger(m, mk); for (const u of urls) add(u, trig); }
        }
        for (const js of inlineScripts(mk)) for (const m of allMatches(EXT_NAV, js)) add(m[1], other);
      }
      for (const c of codes) for (const m of allMatches(EXT_NAV, c)) add(m[1], other);
      return [...found].map(([url, triggers]) => {
        if (triggers.some((t) => t.type !== 'other')) triggers = triggers.filter((t) => t.type !== 'other');
        return { url, triggers };
      }).sort((a, b) => a.url.localeCompare(b.url));
    }
    for (const s of screens.values()) {
      const f = s.file && byLower.get(s.file.toLowerCase());
      if (!f) continue;
      if (s.kind === 'asp' && f.asp) {
        const written = f.asp.code.replace(/""/g, '"');
        const own = scriptFiles(f).filter((js) => (jsUsers.get(js.path) || 0) <= 2).map((js) => js.code);
        s.external = externalLinks(f.path, [f.asp.markup, written], [f.asp.code, ...own]);
      } else if (s.kind === 'aspx') {
        const pt = pageText.get(f.path);
        const cb = pt && pt.cb ? pt.cb.text : '';
        const list = externalLinks(f.path, [f.text], [cb]);
        // Response.Redirect("http://...") in a click handler: the button with OnClick="handler" names it
        for (const o of list) {
          if (o.triggers.some((t) => t.type !== 'other')) continue;
          const btns = [];
          for (const m of allMatches(/\b(?:void|Sub)\s+(\w+)\s*\(/gi, cb)) {
            const next = cb.slice(m.index + 1).search(/\b(?:void|Sub)\s+\w+\s*\(/i);
            const body = cb.slice(m.index, next < 0 ? cb.length : m.index + 1 + next);
            if (!body.includes(o.url)) continue;
            for (const t of allMatches(TAG_RE, f.text)) if ((attr(t[2], 'OnClick') || '').toLowerCase() === m[1].toLowerCase()) btns.push(tagTrigger(t, f.text));
          }
          if (btns.length) o.triggers = btns;
        }
        s.external = list;
      }
    }
    // Conditions on a transition, only the obvious ones: every place the page names the target is inside a
    // server-side If on the session, the request or a permission-like variable (If Session("kengen") = "1" Then).
    // Client-side ifs, other conditions and targets reached through functions elsewhere get no note.
    const PERM_COND = /\bSession\s*[([]|\bIsInRole\b|\bUser\.Identity\b|\bRequest(?:\.\w+)?\s*\(|kengen|権限|\bauth|admin|\brole|\blevel|kanri|管理|user_?type|yakushoku|shokui/i;
    function vbConditions(text) {
      const points = [{ pos: 0, stack: [] }]; // stack of {cond, perm} after pos
      const lines = []; // single-line If: {start, end, cond}
      let stack = [];
      const set = (pos, next) => { stack = next; points.push({ pos, stack }); };
      const statements = (line) => {
        const out = [];
        let cur = '', q = false, at = 0;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') q = !q;
          if (!q && ch === "'") break; // comment
          if (!q && ch === ':') { out.push([cur, at]); cur = ''; at = i + 1; } else cur += ch;
        }
        out.push([cur, at]);
        return out;
      };
      const clip = (c) => { c = c.replace(/\s+/g, ' ').trim(); return c.length > 80 ? c.slice(0, 77) + '…' : c; };
      for (const m of text.matchAll(/<%(?!=|@)([\s\S]*?)%>/g)) {
        let off = m.index + 2;
        for (const line of m[1].split('\n')) {
          for (const [st, at] of statements(line)) {
            const pos = off + at;
            let r;
            if ((r = st.match(/^\s*If\s+(.+?)\s+Then\s*(.*)$/i))) {
              const c = { cond: clip(r[1]), perm: PERM_COND.test(r[1]) && !/\.(?:EOF|BOF)\b/i.test(r[1]) };
              if (r[2].trim()) lines.push({ start: pos, end: off + line.length, ...c });
              else set(pos, [...stack, c]);
            } else if ((r = st.match(/^\s*ElseIf\s+(.+?)\s+Then\b/i)) && stack.length) {
              set(pos, [...stack.slice(0, -1), { cond: clip(r[1]), perm: PERM_COND.test(r[1]) && !/\.(?:EOF|BOF)\b/i.test(r[1]) }]);
            } else if (/^\s*Else\s*$/i.test(st) && stack.length) {
              const top = stack[stack.length - 1];
              set(pos, [...stack.slice(0, -1), { cond: 'Not (' + top.cond + ')', perm: top.perm }]);
            } else if (/^\s*End\s+If\b/i.test(st) && stack.length) {
              set(pos, stack.slice(0, -1));
            }
          }
          off += line.length + 1;
        }
      }
      return (pos) => {
        let st = [];
        for (const p of points) { if (p.pos > pos) break; st = p.stack; }
        const all = [...st, ...lines.filter((l) => l.start <= pos && pos <= l.end)];
        return all.filter((c) => c.perm).map((c) => c.cond);
      };
    }
    // C# code-behind: if (cond) { ... } / if (cond) stmt; / else
    function csConditions(code) {
      const points = [{ pos: 0, stack: [] }];
      const ranges = [];
      let stack = [], lastIf = null, pendingElse = null;
      const set = (pos, next) => { stack = next; points.push({ pos, stack }); };
      const perm = (c) => PERM_COND.test(c);
      const clip = (c) => { c = c.replace(/\s+/g, ' ').trim(); return c.length > 80 ? c.slice(0, 77) + '…' : c; };
      const skipWs = (i) => { while (i < code.length && /\s/.test(code[i])) i++; return i; };
      const stmtEnd = (i) => { let d = 0; for (; i < code.length; i++) { const ch = code[i]; if (ch === '"') { i++; while (i < code.length && code[i] !== '"') { if (code[i] === '\\') i++; i++; } } else if (ch === '(' || ch === '{') d++; else if (ch === ')' || ch === '}') d--; else if (ch === ';' && d <= 0) return i; } return code.length; };
      const open = (i, c) => {
        const j = skipWs(i);
        if (code[j] === '{') { set(j, [...stack, c]); return j + 1; }
        ranges.push({ start: j, end: stmtEnd(j), ...c });
        return j;
      };
      for (let i = 0; i < code.length; i++) {
        const ch = code[i];
        if (ch === '"') { i++; while (i < code.length && code[i] !== '"') { if (code[i] === '\\') i++; i++; } continue; }
        if (ch === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i); if (i < 0) break; continue; }
        if (ch === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i); if (i < 0) break; i++; continue; }
        if (/[A-Za-z_]/.test(ch) && !/[\w.]/.test(code[i - 1] || '')) {
          const w = code.slice(i).match(/^[A-Za-z_]\w*/)[0];
          if (w === 'if') {
            let j = skipWs(i + 2);
            if (code[j] !== '(') { i += 1; continue; }
            let d = 0, k = j;
            for (; k < code.length; k++) { if (code[k] === '(') d++; else if (code[k] === ')' && --d === 0) break; }
            const raw = code.slice(j + 1, k);
            const c = { cond: clip(raw), perm: perm(raw) };
            lastIf = c;
            i = open(k + 1, { ...c, isIf: true }) - 1;
            continue;
          }
          if (w === 'else' && lastIf) {
            const j = skipWs(i + 4);
            if (code.slice(j, j + 2) === 'if' && !/\w/.test(code[j + 2] || '')) { i = j - 1; continue; }
            const c = { cond: 'Not (' + lastIf.cond + ')', perm: lastIf.perm };
            i = open(i + 4, c) - 1;
            continue;
          }
          i += w.length - 1;
          continue;
        }
        if (ch === '{') set(i, [...stack, null]);
        else if (ch === '}' && stack.length) { const top = stack[stack.length - 1]; if (top && top.isIf) lastIf = top; set(i, stack.slice(0, -1)); }
      }
      return (pos) => {
        let st = [];
        for (const p of points) { if (p.pos > pos) break; st = p.stack; }
        return [...st.filter(Boolean), ...ranges.filter((r) => r.start <= pos && pos <= r.end)].filter((c) => c.perm).map((c) => c.cond);
      };
    }
    // Where a page names its target, the conditions there; null when one place has none
    // A place naming another page of the same file name ("Products/List.aspx" for "Orders/List.aspx") is skipped.
    function placesConds(texts, to, fromPath) {
      const name = basename(to.file).toLowerCase();
      const sets = new Set();
      let seen = 0;
      for (const { low, at } of texts) {
        for (let i = low.indexOf(name); i >= 0; i = low.indexOf(name, i + 1)) {
          if (/[\w-]/.test(low[i - 1] || '')) continue;
          let b = i;
          while (b > 0 && /[\w~./\\%-]/.test(low[b - 1])) b--;
          const other = b < i && resolveAny(low.slice(b, i + name.length), fromPath);
          if (other && other.key !== to.key) continue;
          seen++;
          const conds = at(i);
          if (!conds.length) return null;
          sets.add(conds.join(' And '));
        }
      }
      return seen && sets.size <= 2 ? [...sets] : null;
    }
    {
      const condMemo = new Map();
      for (const e of edges.values()) {
        const from = screens.get(e.from), to = screens.get(e.to);
        if (!from || from.kind !== 'aspx' || !to || !to.file) continue;
        const f = byLower.get(from.file.toLowerCase());
        const pt = f && pageText.get(f.path);
        if (!pt) continue;
        if (!condMemo.has(f.path)) {
          const cb = pt.cb ? pt.cb.text : '';
          const cbAt = !cb ? () => [] : /\.vb$/i.test(pt.cb.path) ? ((at) => (i) => at(i + 2))(vbConditions('<%' + cb + '%>')) : csConditions(cb);
          // a control in the markup shown only when ID.Visible = <permission check> in the code-behind
          const markAt = (i) => {
            const lt = f.text.lastIndexOf('<', i);
            const gt = f.text.indexOf('>', lt);
            const id = lt >= 0 && gt >= i ? attr(f.text.slice(lt, gt + 1), 'ID') : null;
            const v = id && cb.match(new RegExp('\\b' + id + '\\.Visible\\s*=\\s*([^;\\n]+)'));
            return v && PERM_COND.test(v[1]) ? [v[1].trim().replace(/\s+/g, ' ')] : [];
          };
          condMemo.set(f.path, [{ low: f.text.toLowerCase(), at: markAt }, { low: cb.toLowerCase(), at: cbAt }]);
        }
        const c = placesConds(condMemo.get(f.path), to, f.path);
        if (c) e.cond = c;
      }
    }
    {
      const condMemo = new Map();
      for (const e of edges.values()) {
        const from = screens.get(e.from), to = screens.get(e.to);
        if (!from || from.kind !== 'asp' || !to || !to.file) continue;
        const f = byLower.get(from.file.toLowerCase());
        if (!f) continue;
        if (!condMemo.has(f.path)) condMemo.set(f.path, { at: vbConditions(f.text), low: f.text.toLowerCase() });
        const c = placesConds([condMemo.get(f.path)], to, f.path);
        if (c) e.cond = c;
      }
    }

    // 5b''. Where each transition is written: a few source lines per transition, shown only when the user
    // asks ("show the code"). The place naming the target page (down to the window.open / Redirect using
    // it), then, when that place is inside a function, the line calling that function (up to 3 levels).
    const SRC_MAX = 5, LINE_MAX = 220, NAV_SPAN = 15;
    let evidenceForMaster = () => {};
    const NAV_LINE = /window\.open|\bopen\s*\(|location|\.action\s*=|\.submit\s*\(|Response\.Redirect|Server\.(?:Transfer|Execute)|show(?:Modal|Modeless)Dialog|\.navigate\s*\(|\.Show(?:Dialog)?\b|href\s*=/i;
    const COMMENT_LINE = /^\s*(?:'|\/\/|rem\s|\/\*|\*)/i;
    const linesMemo = new Map();
    const linesOf = (file) => linesMemo.get(file.path) || linesMemo.set(file.path, file.text.split(/\r?\n/)).get(file.path);
    const lineAt = (text, i) => { let n = 1; for (let k = text.indexOf('\n'); k >= 0 && k < i; k = text.indexOf('\n', k + 1)) n++; return n; };
    const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // innermost JS function (brace body) or VBScript Function / Sub around position i
    function srcFnAt(text, i) {
      let best = null;
      for (const m of text.matchAll(new RegExp(FN_RE.source, 'gm'))) {
        if (m.index > i) break;
        const name = m[1] || m[2] || m[3];
        if (NOT_FN.has(name.toLowerCase())) continue;
        let depth = 1, k = m.index + m[0].length;
        const stop = Math.min(text.length, k + MAX_FN);
        while (k < stop && depth) { const c = text[k++]; if (c === '{') depth++; else if (c === '}') depth--; }
        if (k > i) best = { name, start: m.index, end: k };
      }
      if (best) return best;
      for (const m of text.matchAll(VB_PROC)) {
        if (m.index > i) break;
        if (m.index + m[0].length > i) return { name: m[2], start: m.index, end: m.index + m[0].length };
      }
      return null;
    }
    // lines a..b (1-based) of a file, long lines clipped
    const snip = (file, a, b, marks, role) => {
      const L = linesOf(file);
      a = Math.max(1, a); b = Math.min(L.length, b);
      return { file: file.path, start: a, lines: L.slice(a - 1, b).map((l) => (l.length > LINE_MAX ? l.slice(0, LINE_MAX) + ' …' : l)), marks, role };
    };
    function placeSnip(file, i, role) {
      const L = linesOf(file);
      const n = lineAt(file.text, i);
      const fn = srcFnAt(file.text, i);
      const last = fn ? lineAt(file.text, fn.end) : L.length;
      let nav = 0;
      if (role === 'target' && !NAV_LINE.test(L[n - 1])) for (let k = n + 1; k <= Math.min(last, n + NAV_SPAN); k++) if (NAV_LINE.test(L[k - 1] || '') && !COMMENT_LINE.test(L[k - 1]) && !/^\s*<!--/.test(L[k - 1])) { nav = k; break; }
      return { s: nav ? snip(file, n - 1, nav + 1, [n, nav], role) : snip(file, n - 2, n + 2, [n], role), fn };
    }
    // the name used anywhere but its own definition line (a call, or a handler passed by name)
    function fnUsed(name, files) {
      const re = new RegExp('(?<![\\w$])' + escRe(name) + '(?![\\w$])', 'gi');
      const def = new RegExp('(?:function\\s+|(?:Sub|Function)\\s+)' + escRe(name) + '\\b|\\b' + escRe(name) + '\\s*[:=]\\s*(?:async\\s+)?(?:function|\\()', 'i');
      for (const file of files) for (const m of file.text.matchAll(re)) {
        const line = linesOf(file)[lineAt(file.text, m.index) - 1] || '';
        if (!def.test(line) && !COMMENT_LINE.test(line)) return true;
      }
      return false;
    }
    function findCall(name, files, skip) {
      const re = new RegExp('(?<![\\w.$])' + escRe(name) + '\\s*\\(', 'gi');
      const def = new RegExp('(?:function\\s+|(?:Sub|Function)\\s+)' + escRe(name) + '\\b|\\b' + escRe(name) + '\\s*[:=]\\s*(?:async\\s+)?(?:function|\\()', 'i');
      for (const file of files) {
        for (const m of file.text.matchAll(re)) {
          const L = linesOf(file), n = lineAt(file.text, m.index), line = L[n - 1] || '';
          if (def.test(line) || COMMENT_LINE.test(line) || skip.has(file.path + ':' + n)) continue;
          return { file, i: m.index };
        }
      }
      return null;
    }
    // files: where the page is written, in search order; extra: other files whose functions it may call
    function evidence(to, files, extra = []) {
      const web = to.kind === 'asp' || to.kind === 'aspx';
      if (web ? !to.file : !to.program) return [];
      const nameRe = web ? new RegExp('(?<![\\w-])' + escRe(basename(to.file)) + '(?![\\w])', 'gi') : new RegExp('\\b' + escRe(to.program) + '\\b', 'g');
      const out = [], used = new Set();
      // "Products/List.aspx" while looking for "Orders/List.aspx": the path in front names another page
      const otherPage = (text, i, len) => {
        if (!web) return false;
        let b = i;
        while (b > 0 && /[\w~./\\%-]/.test(text[b - 1])) b--;
        if (b === i) return false;
        const t = resolveAny(text.slice(b, i + len), files[0].path);
        return !!t && t.key !== to.key;
      };
      const add = (s) => { const k = s.file + ':' + s.marks[0]; if (used.has(k)) return false; for (const m of s.marks) used.add(s.file + ':' + m); out.push(s); return true; };
      const chain = (fn) => {
        for (let d = 0; fn && d < 3 && out.length < SRC_MAX; d++) {
          const c = findCall(fn.name, files, used);
          if (!c) break;
          const p = placeSnip(c.file, c.i, 'caller');
          if (!add(p.s)) break;
          fn = p.fn;
        }
      };
      for (const file of files) {
        if (out.length >= SRC_MAX) break;
        let hits = 0;
        for (const m of file.text.matchAll(nameRe)) {
          const L = linesOf(file), n = lineAt(file.text, m.index);
          if (COMMENT_LINE.test(L[n - 1] || '') || used.has(file.path + ':' + n) || otherPage(file.text, m.index, m[0].length)) continue;
          const p = placeSnip(file, m.index, 'target');
          if (p.fn && !fnUsed(p.fn.name, files)) continue; // a function of a shared .js this page never uses
          if (!add(p.s)) continue;
          chain(p.fn);
          if (++hits >= 2 || out.length >= SRC_MAX) break;
        }
      }
      // functions defined in a .js the page does not visibly link: keep only those the page calls
      if (!out.length) for (const file of extra) {
        for (const m of file.text.matchAll(nameRe)) {
          if (otherPage(file.text, m.index, m[0].length)) continue;
          const p = placeSnip(file, m.index, 'target');
          if (!p.fn || !findCall(p.fn.name, files, used)) continue;
          add(p.s); chain(p.fn);
          break;
        }
        if (out.length) break;
      }
      return out;
    }
    {
      const aspFiles = (f) => {
        const parts = [f, ...includeClosure(f)];
        const js = [];
        for (const p of parts) for (const j of scriptFiles(p)) if (!js.includes(j)) js.push(j);
        return [...parts, ...js];
      };
      for (const e of edges.values()) {
        const from = screens.get(e.from), to = screens.get(e.to);
        if (!from || !to) continue;
        try {
          if (from.kind === 'asp') {
            const f = byLower.get(from.file.toLowerCase());
            const files = aspFiles(f);
            e.src = evidence(to, files, jsFiles.filter((j) => !files.includes(j)));
          } else if (from.kind === 'aspx') {
            const pt = pageText.get(from.file);
            if (pt) e.src = evidence(to, [pt.f, ...(pt.cb ? [pt.cb] : [])]);
          } else if (from.srcFiles) e.src = evidence(to, from.srcFiles);
        } catch { /* evidence is optional */ }
        if (e.src && !e.src.length) delete e.src;
      }
      evidenceForMaster = (m) => {
        const f = byLower.get(m.key.toLowerCase());
        if (!f) return;
        const files = f.asp ? aspFiles(f) : [f];
        m.src = {};
        for (const k of m.targets) {
          const to = screens.get(k);
          try { const s = to && evidence(to, files); if (s && s.length) m.src[k] = s; } catch { /* optional */ }
        }
      };
    }
    // Menus read from a database: ret = ret & "<a href=" & dt_path, where dt_path is a DB value. Which item
    // opens which page is not in the code, so nothing is drawn; such pages are only listed in the load log.
    const dbMenus = [];
    for (const s of aspScreens) {
      const f = byLower.get(s.file.toLowerCase());
      const all = [f, ...includeClosure(f)];
      const code = f.asp.code.replace(/""/g, '"');
      const vars = allMatches(/<a\b[^"]*?\bhref\s*=\s*['"]?"\s*&\s*([A-Za-z_]\w*)/gi, code).map((m) => m[1].toLowerCase());
      const pageVar = (v) => new RegExp('\\b' + v + '\\s*=\\s*"[^"\\n]*\\.aspx?\\b', 'i').test(f.asp.code);
      const db = all.some((x) => /\.(?:MoveNext|EOF)\b|\bRecordset\b|\.Fields\b|\bObjRS\s*\(/i.test(x.asp ? x.asp.code : x.text));
      if (db && vars.some((v) => !pageVar(v))) dbMenus.push(s);
    }
    tidy();

    // 5c. Master pages: shared menus, kept apart from the per-screen transitions
    const masters = [];
    for (const f of ofExt('master')) {
      const targets = new Map(); // key -> triggers
      for (const l of linksOf(f.path)) {
        const t = resolveAny(l.raw, l.from);
        if (!t) continue;
        if (!targets.has(t.key)) targets.set(t.key, []);
        const list = targets.get(t.key);
        if (!list.some((x) => trigKey(x) === trigKey(l.trig))) list.push(l.trig);
      }
      const users = [...screens.values()].filter((s) => {
        if (!s.masterFile) return false;
        const p = s.masterFile.startsWith('~/') ? join(webRootOf(s.file), s.masterFile.slice(2)) : join(dirname(s.file), s.masterFile);
        return p.toLowerCase() === f.path.toLowerCase();
      }).map((s) => s.key);
      if (targets.size) {
        const triggers = {};
        for (const [k, list] of targets) triggers[k] = list.some((t) => t.type !== 'other') ? list.filter((t) => t.type !== 'other') : list;
        masters.push({ key: f.path, name: basename(f.path), module: moduleOf(f.path), targets: [...targets.keys()], triggers, users });
      }
    }

    // Classic ASP: included files with links act like master pages (shared header / menu / session check)
    for (const f of ofExt('asp', 'inc')) {
      if (!includedSet.has(f.path.toLowerCase())) continue;
      const targets = new Map();
      // procedures already drawn as direct transitions of the pages calling them are left out
      const owned = procsOfInc(f).filter((p) => procOwned.has(p));
      const shared = owned.length ? { path: f.path, asp: { markup: f.asp.markup, code: owned.reduce((c, p) => c.replace(p.body, ''), f.asp.code) } } : f;
      for (const l of aspOwnLinks(shared, funcsFor(f, [f, ...includeClosure(f)]))) {
        const t = resolveLink(l.raw, l.from).t;
        if (!t) continue;
        if (!targets.has(t.key)) targets.set(t.key, []);
        const list = targets.get(t.key);
        if (!list.some((x) => trigKey(x) === trigKey(l.trig))) list.push(l.trig);
      }
      if (!targets.size) continue;
      const users = aspScreens.filter((s) => s.includes.some((p) => p.toLowerCase() === f.path.toLowerCase())).map((s) => s.key);
      const triggers = {};
      for (const [k, list] of targets) triggers[k] = list.some((t) => t.type !== 'other') ? list.filter((t) => t.type !== 'other') : list;
      masters.push({ key: f.path, name: basename(f.path), module: moduleOf(f.path), targets: [...targets.keys()], triggers, users });
    }

    for (const m of masters) evidenceForMaster(m);

    // ---- load log diagnostics: structure only, never code or on-screen text ----
    // A line's "shape": identifiers that are not well-known API words become x, strings become "…"
    // (except the page path being looked for), non-ASCII text and numbers are dropped.
    const KEEP = new Set(('var let const function return if else new this true false null typeof void async await of in for while ' +
      'window document location href replace assign open close self top parent opener frames forms action submit target value innerhtml ' +
      'src getelementbyid queryselector queryselectorall getelementsbyname addeventlistener onclick ondblclick onchange onload onsubmit ' +
      'onfocus onblur onkeydown onmousedown showmodaldialog showmodelessdialog navigate settimeout encodeuricomponent escape focus ' +
      '$ jquery on click dblclick change bind one live delegate load ajax get post getjson fetch axios html dialog modal attr prop data val ' +
      'ready then fire swal url type success done each find append show hide trigger ' +
      'response write redirect server transfer execute urlencode request querystring form session dim set call sub end const not and or ' +
      'a input button img form select option iframe frame frameset area meta script name id class method alt title body div span td tr ' +
      'li ul language vbscript javascript event http equiv refresh content include file virtual').split(' '));
    function shape(line, target) {
      const strs = [];
      const keep = (x) => String.fromCharCode(0xe000 + strs.push(x) - 1); // private-use char: untouched below
      return line.replace(/[^\x00-\x7f]+/g, '')
        .replace(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g, (all, q, body) => {
          const low = body.toLowerCase();
          if (target && low.includes(target)) return keep(q + (low.indexOf(target) > 0 ? '…' : '') + target + (low.includes('?') ? '?…' : '') + q);
          if (/\.aspx?\b/.test(low)) return keep(q + '….asp' + q);
          return keep(q + (body ? '…' : '') + q);
        })
        .replace(/[A-Za-z_$][\w$]*/g, (w) => (KEEP.has(w.toLowerCase()) ? w : 'x'))
        .replace(/\d+/g, '0')
        .replace(/[\ue000-\uf8ff]/g, (c) => strs[c.charCodeAt(0) - 0xe000])
        .replace(/\s+/g, ' ').trim().slice(0, 180);
    }
    // What kind of place offset i of file f is in.
    function placeOf(f, i) {
      const t = f.text, e = ext(f.path);
      const before = t.slice(0, i), low = before.toLowerCase();
      if (e === 'js') {
        const line = before.slice(before.lastIndexOf('\n') + 1);
        return { where: /\/\/|^\s*\*/.test(line) || low.lastIndexOf('/*') > low.lastIndexOf('*/') ? 'js file, comment' : 'js file', js: true };
      }
      if (['vb', 'cs', 'config', 'aspx', 'ascx', 'master'].includes(e)) return { where: e + ' file' };
      const lastOpen = before.lastIndexOf('<%'), lastClose = before.lastIndexOf('%>');
      if (lastOpen > lastClose) {
        const line = before.slice(before.lastIndexOf('\n') + 1);
        const inStr = ((line.match(/"/g) || []).length % 2) === 1;
        if (/^\s*'|^\s*rem\b/i.test(line) || (!inStr && /'/.test(line.replace(/"[^"]*"/g, '')))) return { where: 'server code, comment' };
        if (t[lastOpen + 2] === '=') return { where: 'server <%= %>' };
        return { where: /Response\.Write/i.test(line) ? 'server code, Response.Write' : 'server code' };
      }
      if (before.lastIndexOf('<!--') > before.lastIndexOf('-->') && /<!--\s*#include/i.test(t.slice(before.lastIndexOf('<!--'), i))) return { where: '#include' };
      const sOpen = low.lastIndexOf('<script'), sClose = low.lastIndexOf('</script');
      if (sOpen > sClose) {
        const tag = t.slice(sOpen, t.indexOf('>', sOpen) + 1);
        const lang = /vbscript/i.test(tag) ? 'VBScript' : 'JS';
        const line = before.slice(before.lastIndexOf('\n') + 1);
        const comment = /(^|[^:])\/\//.test(line.replace(/(["'`])(?:(?!\1).)*\1/g, '""')) || low.lastIndexOf('/*') > Math.max(low.lastIndexOf('*/'), sOpen);
        return { where: `<script> ${lang}${/\brunat\s*=\s*["']?server/i.test(tag) ? ' (server)' : ''}${comment ? ', comment' : ''}`, js: true, from: sOpen };
      }
      const cOpen = before.lastIndexOf('<!--'), cClose = before.lastIndexOf('-->');
      if (cOpen > cClose) return { where: 'HTML comment' };
      const tOpen = before.lastIndexOf('<'), tClose = before.lastIndexOf('>');
      if (tOpen > tClose) {
        const tagName = (t.slice(tOpen + 1).match(/^[\w:]+/) || [''])[0].toLowerCase();
        const attrs = t.slice(tOpen, i);
        const an = (attrs.match(/([\w:-]+)\s*=\s*["']?[^"'=]*$/) || [, '?'])[1].toLowerCase();
        return { where: `<${tagName} ${an}=>` };
      }
      return { where: 'page text' };
    }
    // The function around offset i in a script, and where its name is used elsewhere.
    function enclosingFn(text, i, from = 0) {
      let best = null;
      for (const m of text.slice(from, i).matchAll(FN_RE)) best = { name: m[1] || m[2] || m[3], at: from + m.index };
      if (!best) return null;
      // still inside it? count braces from the header to i
      let depth = 0;
      for (let k = text.indexOf('{', best.at); k >= 0 && k < i; k++) { if (text[k] === '{') depth++; else if (text[k] === '}') depth--; }
      return depth > 0 ? best.name : null;
    }
    function fnUses(name, defFile) {
      const re = new RegExp('\\b' + name.replace(/\$/g, '\\$') + '\\b', 'gi');
      let attr = 0, script = 0, bind = 0, server = 0, pages = new Set();
      const at = [];
      const seen = (f, i, pl) => { if (at.length < 3) at.push(`${f.path}:${lineNo(f.text, i)} ${pl.where}`); };
      for (const f of files) {
        if (!['asp', 'inc', 'htm', 'html', 'js'].includes(ext(f.path))) continue;
        for (const m of f.text.matchAll(re)) {
          const pl = placeOf(f, m.index);
          if (f === defFile && /\bfunction\s*$|[:=]\s*$/.test(f.text.slice(Math.max(0, m.index - 12), m.index) + '') ) continue;
          const after = f.text.slice(m.index + name.length, m.index + name.length + 3);
          if (/^\s*[:=](?!=)/.test(after) || /function\s+$/.test(f.text.slice(Math.max(0, m.index - 10), m.index))) continue; // definition
          if (/^<\w+ on\w+=>$/.test(pl.where) || /^<a href=>$/.test(pl.where)) { attr++; pages.add(f.path); seen(f, m.index, pl); }
          else if (pl.js) {
            const back = f.text.slice(Math.max(0, m.index - 200), m.index);
            if (/(?:click|on|bind|delegate|addEventListener)\s*\([^;]*$/i.test(back)) bind++; else script++;
            if (!/comment/.test(pl.where)) seen(f, m.index, pl);
          } else if (/^server/.test(pl.where) && !/comment/.test(pl.where)) { server++; pages.add(f.path); seen(f, m.index, pl); }
        }
      }
      return `used: on*/href attr ${attr} (pages ${pages.size}), event binding ${bind}, other script ${script}, server code ${server}` +
        (at.length ? `; at ${at.join(', ')}` : '');
    }
    // The original line, for logs saved with code lines (the reader can untick that before saving).
    const rawLine = (line) => `\r\n        code: ${line.replace(/\t/g, ' ').trim().slice(0, 240)}`;
    const lineNo = (text, i) => { let n = 1; for (let k = text.indexOf('\n'); k >= 0 && k < i; k = text.indexOf('\n', k + 1)) n++; return n; };

    // Navigation whose line names no page: the URL is built at run time (variable, DB value, concatenation).
    // These are where transitions can be missed, so the log lists each with the shape of its line.
    const NAV_DIAG = /\bwindow\.open\s*\(|(?<![.\w])open\s*\(|\bshow(?:Modal|Modeless)Dialog\s*\(|\blocation\.(?:replace|assign)\s*\(|\blocation(?:\.href)?\s*=(?!=)|\.navigate\s*\(|\.action\s*=(?!=)|\bResponse\.Redirect\b|\bServer\.(?:Transfer|Execute)\b|<(?:form|i?frame)\b[^>]*?\b(?:action|src)\s*=|http-equiv\s*=\s*["']?refresh/gi;
    const navKind = (s) => {
      const l = s.toLowerCase();
      if (l.includes('redirect')) return 'Response.Redirect';
      if (l.includes('server.')) return 'Server.Transfer/Execute';
      if (l.includes('dialog')) return 'showModalDialog';
      if (l.includes('open')) return 'window.open';
      if (l.includes('location')) return 'location';
      if (l.includes('navigate')) return 'navigate';
      if (l.includes('refresh')) return 'meta refresh';
      if (l.startsWith('<form')) return '<form action>';
      if (l.startsWith('<')) return '<frame src>';
      return '.action =';
    };
    // Source analysis of window.open(url, name) / location = url / .action = url with a variable: how the
    // variable is built in the function (url = '…'; url += '…' + x), which page that opens, and that the
    // 2nd argument of window.open is only a window name (even when a page of that name exists).
    const pageByStem = new Map([...screens.values()].filter((x) => x.file).map((x) => [stem(x.file).toLowerCase(), x]));
    function navAnalysis(g, i, hit) {
      const isOpen = /open\s*\(|Dialog\s*\(/i.test(hit);
      const after = g.text.slice(i + hit.length);
      const args = [];
      if (isOpen) {
        let depth = 0, cur = '', q = '';
        for (const c of after.slice(0, 600)) {
          if (q) { cur += c; if (c === q) q = ''; continue; }
          if (c === '"' || c === "'" || c === '`') { q = c; cur += c; continue; }
          if (c === '(' || c === '[' || c === '{') depth++;
          if (c === ')' || c === ']' || c === '}') { if (depth-- === 0) { args.push(cur); break; } }
          if (c === ',' && depth === 0) { args.push(cur); cur = ''; continue; }
          cur += c;
        }
      } else args.push((after.match(/^[^;\n]*/) || [''])[0]);
      const url = (args[0] || '').trim();
      const v = url.match(/^([A-Za-z_$][\w$]*)$/);
      const out = [];
      const fromPath = g.path;
      const pagesIn = (txt) => [...new Set(aspxTokens(txt))].map((t) => {
        const hitPage = resolveAny(t, fromPath);
        return hitPage ? `${basename(t)} (${hitPage.file})` : `${basename(t)} (no such file found)`;
      });
      if (v) {
        const fn = srcFnAt(g.text, i);
        const from = fn ? fn.start : Math.max(0, i - 3000);
        const body = g.text.slice(from, i);
        const re = new RegExp('(?<![\\w$.])' + v[1].replace(/\$/g, '\\$') + '\\s*(\\+?=)(?!=)\\s*([^;\\n]*)', 'g');
        let pieces = [];
        for (const a of body.matchAll(re)) {
          if (a[1] === '=') pieces = [];
          if (a[2].trim()) pieces.push(a[2].trim());
        }
        if (pieces.length) {
          const built = pieces.join(' + ');
          const lits = allMatches(/(["'])((?:(?!\1)[^\\\n]|\\.)*)\1/g, built).map((x) => x[2]).join('');
          const pages = pagesIn(lits);
          out.push(`URL ${v[1]} = ${built.slice(0, 300)}`);
          out.push(pages.length ? `opens ${pages.join(', ')}` : 'no page name in how the URL is built (variable / parameter / DB value)');
        } else out.push(`URL ${v[1]} is not assigned in this function (a parameter or a global value)`);
      } else if (url) {
        const pages = pagesIn(url);
        out.push(`URL = ${url.slice(0, 200)}` + (pages.length ? `  opens ${pages.join(', ')}` : ''));
      }
      if (isOpen && args[1] != null) {
        const w = args[1].trim();
        const lit = w.match(/^(["'])(.*)\1$/);
        if (lit) {
          const same = pageByStem.get(lit[2].toLowerCase());
          out.push(`2nd argument ${w} is only the browser window name, not a page` + (same ? ` (a page ${basename(same.file)} exists, but it is NOT opened here)` : ''));
        }
      }
      return out.length ? out.map((x) => `\r\n        code: [analysis] ${x}`).join('') : '';
    }
    function dynamicNav() {
      const lines = [], kinds = {}, perFile = new Map();
      const fnMemo = new Map();
      for (const g of files) {
        if (!['asp', 'inc', 'htm', 'html', 'js'].includes(ext(g.path))) continue;
        let n = 0;
        for (const m of g.text.matchAll(NAV_DIAG)) {
          const ls = g.text.lastIndexOf('\n', m.index) + 1, le = g.text.indexOf('\n', m.index);
          const line = g.text.slice(ls, le < 0 ? undefined : le);
          if (/\.aspx?\b/i.test(line)) continue; // a page name is on the line: the parser reads it
          const pl = placeOf(g, m.index);
          if (/comment/i.test(pl.where)) continue;
          const kind = navKind(m[0]);
          kinds[kind] = (kinds[kind] || 0) + 1;
          perFile.set(g.path, (perFile.get(g.path) || 0) + 1);
          let extra = '';
          if (pl.js) {
            const fn = enclosingFn(g.text, m.index, pl.from || 0);
            if (fn) {
              if (!fnMemo.has(g.path)) fnMemo.set(g.path, jsFunctions(g.text));
              const body = fnMemo.get(g.path).get(fn.toLowerCase()) || '';
              extra = /\.aspx?\b/i.test(body) ? '  [a page name is elsewhere in the function]' : '  [no page name in the function]';
            } else extra = '  [top level of script]';
          }
          if (n++ < 10 && lines.length < 400) {
            let ana = '';
            try { ana = navAnalysis(g, m.index, m[0]); } catch { /* analysis is optional */ }
            lines.push(`${g.path}:${lineNo(g.text, m.index)}  ${kind}  ${pl.where}${extra}\r\n        ${shape(line, '')}${rawLine(line)}${ana}`);
          }
        }
      }
      return { lines, kinds, perFile };
    }
    function where(from, raw) {
      const g = byLower.get(from.toLowerCase());
      const needle = raw.replace(/^ajax:/, '').split(/[?#]/)[0].toLowerCase();
      const i = g ? g.text.toLowerCase().indexOf(needle) : -1;
      if (i < 0) return `    ${from}  (written in an included file or built from parts)`;
      const ls = g.text.lastIndexOf('\n', i) + 1, le = g.text.indexOf('\n', i);
      return `    ${from}:${lineNo(g.text, i)}  ${placeOf(g, i).where}\r\n        ${shape(g.text.slice(ls, le < 0 ? undefined : le), basename(needle))}${rawLine(g.text.slice(ls, le < 0 ? undefined : le))}`;
    }

    function diagnostics() {
      const dyn = dynamicNav();
      const inn = new Map(), outn = new Map(), viaMenu = new Map();
      for (const e of edges.values()) { outn.set(e.from, (outn.get(e.from) || 0) + 1); inn.set(e.to, (inn.get(e.to) || 0) + 1); }
      for (const m of masters) for (const k of m.targets) viaMenu.set(k, (viaMenu.get(k) || 0) + 1);
      const web = [...screens.values()].filter((s) => s.kind === 'asp' || s.kind === 'aspx');
      const pages = [], orphans = [], edgeLines = [], openers = [];
      for (const s of web) {
        const f = byLower.get(s.file.toLowerCase());
        const bits = [`in ${inn.get(s.key) || 0}`, `menu ${viaMenu.get(s.key) || 0}`, `out ${outn.get(s.key) || 0}`];
        if (s.entry) bits.push('ENTRY');
        if (dyn.perFile.get(s.file)) bits.push(`run-time nav ${dyn.perFile.get(s.file)}`);
        if (f && f.asp) {
          const mk = f.asp.markup;
          const scripts = inlineScripts(mk);
          const js = scriptFiles(f);
          const own = js.filter((j) => (jsUsers.get(j.path) || 0) <= 2).length;
          const funcs = funcsFor(f, [f, ...includeClosure(f)], { global: false });
          const handlers = allMatches(/<[A-Za-z][\w:]*\b[^>]*\bon[a-z]+\s*=/gi, mk).length;
          const binds = [...scripts, ...js.map((j) => j.code)].reduce((n, x) => n + allMatches(BIND_RE, x).length, 0);
          const tok = (txt) => allMatches(ASPX_TOKEN, txt).length;
          const ajax = scripts.concat(js.map((j) => j.code)).reduce((n, x) => n + jsUrlTokens(x).filter((u) => u.startsWith('ajax:')).length, 0);
          bits.push(`includes ${includeClosure(f).length}`, `<script> ${scripts.length}`, `js own ${own} shared ${js.length - own}`, `functions ${funcs.size}`,
            `on*= ${handlers}`, `bindings ${binds}`, `paths: markup ${tok(mk.replace(/<script\b[\s\S]*?<\/script\s*>/gi, ''))} script ${scripts.reduce((n, x) => n + tok(x), 0)} server ${tok(f.asp.code)} ajax ${ajax}`);
          if (/<frameset|<iframe/i.test(mk)) bits.push('frames');
          if (/\bshowModalDialog|\bwindow\.open|\bopen\s*\(/i.test(mk + js.map((j) => j.code).join('\n'))) bits.push('window.open');
          if (/\.dialog\s*\(|\.modal\s*\(|Swal\.fire/i.test(mk + js.map((j) => j.code).join('\n'))) bits.push('dialog/modal');
        }
        pages.push(`${s.file}  ${bits.join(' | ')}`);
        if (!s.entry && !inn.get(s.key) && orphans.length < 200) {
          const name = basename(s.file).toLowerCase(), st = stem(s.file).toLowerCase();
          const lines = [s.file + (viaMenu.get(s.key) ? '  (only via a shared menu / include)' : '')];
          let n = 0;
          for (const needle of st.length >= 4 ? [name, st] : [name]) { // a short stem ("bp") matches unrelated strings
            for (const g of files) {
              if (g.path === s.file || n >= 12) continue;
              const low = g.text.toLowerCase();
              for (let i = low.indexOf(needle); i >= 0 && n < 12; i = low.indexOf(needle, i + needle.length)) {
                if (/[\w-]/.test(low[i - 1] || '')) continue; // "edit_meibo.asp" is not "meibo.asp"
                if (needle === st && (low.startsWith(name, i) ||!/["'`/\\]/.test(low[i - 1] || '') || !/["'`]/.test(low[i + st.length] || ''))) continue; // stem only as a whole string
                const pl = placeOf(g, i);
                const ls = g.text.lastIndexOf('\n', i) + 1, le = g.text.indexOf('\n', i);
                let extra = '';
                if (pl.js) {
                  const fn = enclosingFn(g.text, i, pl.from || 0);
                  extra = fn ? `  [inside a function, ${fnUses(fn, g)}]` : '  [top level of script]';
                  if (fn && openers.length < 120 && !openers.some((o) => o.g === g && o.fn === fn)) openers.push({ g, fn, page: s.file, i });
                }
                const users = ext(g.path) === 'js' ? ` (linked by ${jsUsers.get(g.path) || 0} pages)` : '';
                lines.push(`    ${g.path}:${lineNo(g.text, i)}${users}  ${pl.where}${needle === st ? '  (name without .asp)' : ''}${extra}`);
                lines.push(`        ${shape(g.text.slice(ls, le < 0 ? undefined : le), name)}${rawLine(g.text.slice(ls, le < 0 ? undefined : le))}`);
                n++;
              }
            }
          }
          if (n === 0) lines.push('    (file name not written anywhere)');
          orphans.push(lines.join('\n'));
        }
      }
      // Functions that name a page nobody links to directly: their code and every place their name is used,
      // so a missed call (body onload, setTimeout("f()"), opener.f(), a chain deeper than 3) shows in the log.
      const openerLines = [];
      for (const o of openers) {
        const { g, fn } = o;
        const re = new RegExp('function\\s+' + fn.replace(/\$/g, '\\$') + '\\b|\\b' + fn.replace(/\$/g, '\\$') + '\\s*[:=]\\s*(?:async\\s+)?(?:function|\\()', 'i');
        let def = -1;
        for (const m of g.text.slice(0, o.i + 1).matchAll(new RegExp(re.source, 'gi'))) def = m.index;
        const L = g.text.split(/\r?\n/);
        const a = def >= 0 ? lineNo(g.text, def) : Math.max(1, lineNo(g.text, o.i) - 10);
        const b = Math.min(L.length, a + 39);
        const out = [`${fn}  defined in ${g.path}:${a}  (names ${basename(o.page)})`, '    function code:'];
        let depth = 0, started = false;
        for (let k = a; k <= b; k++) {
          const l = L[k - 1];
          out.push(`      code: ${String(k).padStart(5)}| ${l.replace(/\t/g, '  ').slice(0, 240)}`);
          for (const c of l) { if (c === '{') { depth++; started = true; } else if (c === '}') depth--; }
          if (started && depth <= 0) break;
          if (/^\s*End\s+(?:Sub|Function)\b/i.test(l)) break;
        }
        out.push('    where the name is used:');
        let n = 0;
        const use = new RegExp('(?<![\\w$])' + fn.replace(/\$/g, '\\$') + '(?![\\w$])', 'gi');
        for (const h of files) {
          if (!['asp', 'inc', 'htm', 'html', 'js'].includes(ext(h.path))) continue;
          for (const m of h.text.matchAll(use)) {
            const ls = h.text.lastIndexOf('\n', m.index) + 1, le = h.text.indexOf('\n', m.index);
            const line = h.text.slice(ls, le < 0 ? undefined : le);
            if (h === g && lineNo(h.text, m.index) === a) continue; // the definition itself
            if (n++ >= 15) break;
            const users = ext(h.path) === 'js' ? ` (linked by ${jsUsers.get(h.path) || 0} pages)` : '';
            out.push(`      ${h.path}:${lineNo(h.text, m.index)}${users}  ${placeOf(h, m.index).where}${rawLine(line).replace(/^\r\n\s+/, '\r\n        ')}`);
          }
          if (n > 15) break;
        }
        if (!n) out.push('      (not used anywhere else)');
        openerLines.push(out.join('\r\n'));
      }
      // Buttons / links whose handler calls a function: is the function found, and does it hold a page name?
      const handlerLines = [];
      // what a handler's function calls, level by level (the parser follows 3 levels): "a -> b, c -> d*"
      // * = holds a page name, ? = called but not defined in the files this page loads
      const fnTrail = (name, funcs) => {
        const seen = new Set([name]), levels = [];
        let front = [name];
        for (let d = 0; d < 6 && front.length; d++) {
          levels.push(front.map((n) => n + (!funcs.has(n) ? '?' : /\.aspx?\b/i.test(funcs.get(n)) ? '*' : '')).join(', '));
          const next = [];
          for (const n of front) if (funcs.has(n)) for (const c of calledNames(funcs.get(n))) {
            if (seen.has(c) || BUILTIN.has(c)) continue;
            if (funcs.has(c) || new RegExp('\\b' + c.replace(/\$/g, '\\$') + '\\s*\\(', 'i').test(funcs.get(n))) { seen.add(c); next.push(c); }
          }
          front = next.slice(0, 12);
        }
        return levels.join(' -> ');
      };
      const BUILTIN = new Set(('alert confirm prompt return if void eval parseint parsefloat settimeout setinterval cleartimeout escape unescape ' +
        'encodeuricomponent decodeuricomponent encodeuri isnan number string boolean date array object math regexp new typeof ' +
        'document window history location self parent top opener event this navigator screen').split(' '));
      for (const s of web) {
        const f = byLower.get(s.file.toLowerCase());
        if (!f || !f.asp || handlerLines.length >= 400) continue;
        const local = funcsFor(f, [f, ...includeClosure(f)], { global: false });
        const all = funcsFor(f, [f, ...includeClosure(f)]);
        let n = 0;
        for (const [src, text] of [['markup', f.asp.markup], ['Response.Write', writtenHtml(f.asp.code)]]) {
          for (const m of allMatches(TAG_RE, text)) {
            const hs = allMatches(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi, m[2]).map((h) => h[1] ?? h[2] ?? h[3]);
            const href = attr(m[2], 'href');
            if (href && /^\s*javascript:/i.test(href)) hs.push(href.replace(/^\s*javascript:/i, ''));
            for (const h of hs) for (const c of allMatches(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g, h)) {
              const name = c[1].toLowerCase();
              if (BUILTIN.has(name) || n >= 10) continue;
              let state;
              if (local.has(name)) state = funcUrls(name, local).length ? null : 'found, but no page name inside (URL built at run time)';
              else if (all.has(name)) state = `found only in ${globalFns.get(name).file} (not linked from this page; used anyway)`;
              else {
                const defs = jsFiles.filter((j) => functionsOf(j.path, j.code).has(name)).map((j) => j.path);
                state = defs.length ? `defined in ${defs.slice(0, 3).join(', ')}${defs.length > 3 ? ' ...' : ''} (not linked from this page)` : 'not defined in any read .js / page';
              }
              if (!state) continue;
              if (local.has(name)) state += '\r\n        functions reached: ' + fnTrail(name, local);
              const i = f.text.indexOf(c[1] + '(') >= 0 ? f.text.indexOf(c[1] + '(') : f.text.search(new RegExp(c[1].replace(/\$/g, '\\$') + '\\s*\\('));
              const ls = f.text.lastIndexOf('\n', i) + 1, le = f.text.indexOf('\n', i);
              const line = i >= 0 ? f.text.slice(ls, le < 0 ? undefined : le) : '';
              handlerLines.push(`${s.file}${i >= 0 ? ':' + lineNo(f.text, i) : ''}  <${m[1].toLowerCase()}> in ${src} calls a function: ${state}` +
                (line ? `\r\n        ${shape(line, '')}${rawLine(line)}` : ''));
              n++;
            }
          }
        }
      }
      const kind = new Map([...screens.values()].map((s) => [s.key, s.file]));
      // the code behind each transition (the same lines as "show the code" on the page)
      const srcLines = (src) => (src || []).map((c) => [
        `    ${c.role === 'caller' ? 'calls the function above' : 'page name written here'}: ${c.file}:${c.marks[0]}`,
        ...c.lines.map((l, k) => `        code: ${c.marks.includes(c.start + k) ? '>' : ' '}${String(c.start + k).padStart(5)}| ${l.replace(/\t/g, '  ')}`),
      ].join('\r\n')).join('\r\n');
      for (const e of edges.values()) {
        const sl = srcLines(e.src);
        edgeLines.push(`${kind.get(e.from)} -> ${kind.get(e.to)}  [${e.triggers.map((t) => t.type).join(',')}]` + (sl ? '\r\n' + sl : ''));
      }
      for (const m of masters) {
        edgeLines.push(`(shared ${m.key}, used by ${m.users.length}) -> ${m.targets.map((k) => kind.get(k)).join(', ')}`);
        for (const k of m.targets) {
          const sl = srcLines(m.src && m.src[k]);
          if (sl) edgeLines.push(`  (shared ${basename(m.key)}) -> ${kind.get(k)}\r\n${sl}`);
        }
      }
      const unresolvedAt = [...note.unresolvedFrom].map(([raw, froms]) =>
        [raw, ...[...froms].slice(0, 5).map((fr) => where(fr, raw)), ...(froms.size > 5 ? [`    ... ${froms.size - 5} more pages`] : [])].join('\r\n'));
      const refLine = (r) => {
        const g = byLower.get(r.from.toLowerCase());
        const i = g ? (r.at >= 0 ? r.at : g.text.toLowerCase().indexOf(basename(r.raw).toLowerCase())) : -1;
        return `${r.from}${i >= 0 ? ':' + lineNo(g.text, i) : ''}  ${r.kind}  -> ${basename(norm(r.raw.replace(/\u0000/g, '')))}`;
      };
      return {
        pages, orphans, edges: edgeLines, fallback: { ...via },
        unresolvedAt,
        handlers: handlerLines,
        openers: openerLines,
        dbMenus: dbMenus.map((m) => m.file),
        downloads: aspScreens.filter((x) => x.download).map((x) => x.file),
        runtimeNav: dyn.lines,
        runtimeNavKinds: dyn.kinds,
        badRefs: note.badRefs.slice(0, 400).map(refLine),
        guessed: note.guessed.map((g) => `${g.from}  -> ${g.to}  (${g.kind}, written as ${basename(norm(g.raw))})`),
        ajaxDropped: note.ajaxDropped.map((a) => `${a.from}  -> ${a.to}`),
      };
    }

    // 6. Module kinds and dependencies
    const modByAssembly = new Map();
    for (const m of modules.values()) {
      modByAssembly.set(m.assembly.toLowerCase(), m.key);
      modByAssembly.set(m.name.toLowerCase(), m.key);
    }
    for (const m of modules.values()) {
      for (const r of m.projRefsRaw) {
        const p = join(m.dir, r).toLowerCase();
        const hit = byLower.get(p);
        if (hit && modules.has(hit.path)) m.deps.add(hit.path);
        else if (modByAssembly.has(stem(p))) m.deps.add(modByAssembly.get(stem(p)));
      }
      for (const r of m.refsRaw) {
        const k = modByAssembly.get(r.toLowerCase());
        if (k && k !== m.key) m.deps.add(k);
      }
      m.deps.delete(m.key);
    }
    const screenList = [...screens.values()];
    for (const m of modules.values()) {
      const mine = screenList.filter((s) => s.module === m.key);
      const hasAspx = mine.some((s) => s.kind === 'aspx');
      if (!m.lang && hasAspx) {
        const cb = mine.map((s) => pageText.get(s.file).cb).find(Boolean);
        m.lang = cb ? (ext(cb.path) === 'vb' ? 'VB.NET' : 'C#') : '';
      }
      if (m.isAsp) m.kind = 'asp';
      else if (m.isWebProject || hasAspx) m.kind = 'web';
      else if (m.lang === 'VB6') m.kind = m.outputType === 'exe' ? 'winapp' : 'library';
      else if (m.outputType === 'winexe' || mine.length) m.kind = 'winapp';
      else if (m.outputType === 'exe') m.kind = 'console';
      else if (m.key.startsWith('dir:')) m.kind = 'other';
      else m.kind = 'library';
    }

    // drop folder-only modules with no screens
    for (const [k, m] of [...modules]) if (/^(dir|asp|site):/.test(k) && !screenList.some((s) => s.module === k)) modules.delete(k);

    // 7. Stable IDs: modules M01.., screens S01.. (grouped by module, entries first)
    const modOrder = [...modules.values()].sort((a, b) => (a.solutions[0] || '~').localeCompare(b.solutions[0] || '~') || a.name.localeCompare(b.name));
    const pad = (n, total) => String(n).padStart(Math.max(2, String(total).length), '0');
    const modIndex = new Map(modOrder.map((m, i) => [m.key, i]));
    modOrder.forEach((m, i) => (m.id = 'M' + pad(i + 1, modOrder.length)));
    screenList.sort((a, b) => modIndex.get(a.module) - modIndex.get(b.module) || b.entry - a.entry || a.file.localeCompare(b.file));
    screenList.forEach((s, i) => {
      s.id = 'S' + pad(i + 1, screenList.length);
      if (!s.name) s.name = s.kind === 'aspx' || s.kind === 'asp' ? stem(s.file) : s.program;
    });

    return {
      modules: modOrder.map((m) => ({
        key: m.key, id: m.id, name: m.name, kind: m.kind, lang: m.lang, solutions: [...new Set(m.solutions)],
        deps: [...m.deps].filter((d) => modules.has(d)), path: m.dir || '.', desc: '', include: true,
      })),
      screens: screenList.map((s) => ({
        key: s.key, id: s.id, name: s.name, program: s.program, file: s.file, kind: s.kind, module: s.module,
        entry: s.entry, base: s.base, titleFound: s.titleFound, include: s.include, desc: '',
        ...(s.external && s.external.length ? { external: s.external } : {}),
      })),
      edges: [...edges.values()],
      masters,
      unresolved: [...unresolved].map(([raw, count]) => ({ raw, count })),
      diag: (() => { try { return diagnostics(); } catch (e) { return { pages: [], orphans: [], edges: [], fallback: { error: String(e && e.message || e) } }; } })(),
    };
  }

  return { isWanted, whyNoScreens, extOf, decode, analyze, _internal: { stripVB, stripCS, formRefs, aspxTokens, join } };
})();

if (typeof module !== 'undefined') module.exports = SMCore;
