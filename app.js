/* 题目库 - 纯前端实现 */
(function () {
  'use strict';

  var SUBJECTS = [
    { name: '语文', bg: '#fdeef4', fg: '#c25b82' },
    { name: '数学', bg: '#eaf2fd', fg: '#2b6fb8' },
    { name: '英语', bg: '#eeeffd', fg: '#5a62b5' },
    { name: '政治', bg: '#fdeee8', fg: '#b45e3c' },
    { name: '历史', bg: '#f6efe5', fg: '#96703f' },
    { name: '物理', bg: '#eef0fc', fg: '#565aa8' },
    { name: '化学', bg: '#e8f6ef', fg: '#2f8965' },
    { name: '信息竞赛', bg: '#e6f4fb', fg: '#16729c' },
    { name: '数学竞赛', bg: '#eeeafd', fg: '#5b46a8' },
    { name: '物理竞赛', bg: '#e7f1f7', fg: '#356f8c' }
  ];

  var WHK_SUBJECTS = ['语文', '数学', '英语', '政治', '历史', '物理', '化学'];
  var CONTEST_SUBJECTS = ['信息竞赛', '数学竞赛', '物理竞赛'];
  var SUBJECT_CODES = {
    '语文': 'CHI', '数学': 'MAT', '英语': 'ENG', '政治': 'POL', '历史': 'HIS',
    '物理': 'PHY', '化学': 'CHE', '信息竞赛': 'CSP', '数学竞赛': 'MATC', '物理竞赛': 'PHYC'
  };
  var STATUS_TEXT = { passed: '已通过', failed: '尝试但未通过', none: '未标记', favorite: '收藏' };
  var DIFFICULTIES = ['未评级', '入门', '普及', '提高', '省选', 'NOI'];
  var STORE = 'questions';
  var LIST_STORE = 'lists';
  var CONTEST_STORE = 'contests';
  /* 模式：网址带 ?admin=1 为管理员，可编辑题库并导出 data.js；否则只读题库，只能改自己的标注 */
  var IS_ADMIN = /[?&]admin=1(?:&|$)/.test(window.location.search);
  var BANK = window.QUESTION_BANK || { questions: [], lists: [], contests: [] };
  var PERSONAL_KEY = 'qb_personal_v1';
  var DRAFT_KEY = 'qb_admin_draft_v1';
  var personal = { marks: {}, listFavs: {}, contestReg: {}, contestResults: {} };

  var state = {
    all: [], filtered: [], page: 1, pageSize: 20,
    view: 'home', library: '全部', status: '全部', tags: [], keyword: '',
    sort: 'updatedAt', sortDir: 'desc',
    selectedId: null, detailTab: 'statement', editor: null,
    lists: [], contests: [],
    listId: null, listTab: 'intro', listCategory: '全部', listKeyword: '', listProblemKeyword: '',
    contestId: null, contestTab: 'desc',
    contestFilter: { category: '全部', series: '全部', keyword: '' },
    contestMode: null, listContext: null, problemFrom: 'bank'
  };

  var toastTimer = null;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function uid() {
    return (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) {
    try {
      var x = new URL(String(u));
      return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : '#';
    } catch (e) { return '#'; }
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return (d.getMonth() + 1) + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function loadActivity() {
    try { return JSON.parse(localStorage.getItem('qb_activity') || '[]'); } catch (e) { return []; }
  }
  function logActivity(type, code) {
    var a = loadActivity();
    a.push({ d: todayKey(), t: type, c: code || '' });
    if (a.length > 2000) a = a.slice(-2000);
    try { localStorage.setItem('qb_activity', JSON.stringify(a)); } catch (e) { /* ignore */ }
  }
  function loadCheckin() {
    try { return JSON.parse(localStorage.getItem('qb_checkin') || '{}'); } catch (e) { return {}; }
  }
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }
  function libraryLabel(key) {
    if (key === '全部') return '总题库';
    if (key === 'whk') return 'whk总题库';
    if (key === 'contest') return '竞赛总题库';
    return key + '题库';
  }
  function nextCode(subject) {
    var prefix = SUBJECT_CODES[subject] || 'GEN';
    var max = 0;
    state.all.forEach(function (q) {
      if (q.code && q.code.indexOf(prefix + '_') === 0) {
        var m = q.code.match(/_(\d+)$/);
        if (m) max = Math.max(max, Number(m[1]));
      }
    });
    return prefix + '_' + String(max + 1).padStart(3, '0');
  }
  function parseCode(code) {
    var p = String(code || '').split('_');
    return { subject: p[0] || '', grade: p[1] || '', unit: p[2] || '', source: p[3] || '', no: p[4] || '', sub: p[5] || '' };
  }
  function migrateCodes() {
    var counters = {};
    state.all.forEach(function (q) {
      if (q.code) {
        var m = q.code.match(/^([A-Z]+)_(\d+)$/);
        if (m) counters[m[1]] = Math.max(counters[m[1]] || 0, Number(m[2]));
      }
    });
    var changed = false;
    state.all.forEach(function (q) {
      if (!q.code) {
        var prefix = SUBJECT_CODES[q.subject] || 'GEN';
        counters[prefix] = (counters[prefix] || 0) + 1;
        q.code = prefix + '_' + String(counters[prefix]).padStart(3, '0');
        changed = true;
      }
    });
    return changed;
  }
  function subjectStyle(name) {
    var s = SUBJECTS.filter(function (x) { return x.name === name; })[0] || SUBJECTS[1];
    return 'background:' + s.bg + ';color:' + s.fg;
  }

  /* ---------------- storage ----------------
     全局题库来自 data.js（只读），个人数据存 localStorage。
     管理员在 ?admin=1 下的题库改动存草稿，导出 data.js 后发布。 */
  function loadPersonal() {
    try {
      var raw = JSON.parse(localStorage.getItem(PERSONAL_KEY) || '{}');
      var p = { marks: {}, listFavs: {}, contestReg: {}, contestResults: {}, answers: {} };
      if (raw && typeof raw === 'object') {
        if (raw.marks && typeof raw.marks === 'object') p.marks = raw.marks;
        if (raw.listFavs && typeof raw.listFavs === 'object') p.listFavs = raw.listFavs;
        if (raw.contestReg && typeof raw.contestReg === 'object') p.contestReg = raw.contestReg;
        if (raw.contestResults && typeof raw.contestResults === 'object') p.contestResults = raw.contestResults;
        if (raw.answers && typeof raw.answers === 'object') p.answers = raw.answers;
      }
      return p;
    } catch (e) { return { marks: {}, listFavs: {}, contestReg: {}, contestResults: {}, answers: {} }; }
  }
  function savePersonal() {
    try { localStorage.setItem(PERSONAL_KEY, JSON.stringify(personal)); }
    catch (e) { toast('本地空间不足，个人标注可能未保存'); }
  }
  function loadDraft() {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveDraft() {
    if (!IS_ADMIN) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ questions: state.all, lists: state.lists, contests: state.contests }));
    } catch (e) { toast('草稿空间不足，请先导出题库'); }
    state.bankDirty = true;
  }
  function loadAll() { return Promise.resolve(BANK.questions || []); }
  function loadStore(store) {
    return Promise.resolve(store === LIST_STORE ? (BANK.lists || []) : (BANK.contests || []));
  }
  /* 个人字段合并进题目对象，供现有渲染层直接使用 */
  function mergePersonal(q) {
    var m = personal.marks[q.id] || {};
    q.favorite = !!m.favorite;
    q.status = ['passed', 'failed', 'none'].indexOf(m.status) >= 0 ? m.status : 'none';
    q.myTags = Array.isArray(m.myTags) ? m.myTags.slice() : [];
    q.myAnswer = personal.answers && personal.answers[q.id]
      ? JSON.parse(JSON.stringify(personal.answers[q.id])) : null;
    return q;
  }
  function persistPersonal(q) {
    personal.marks[q.id] = { favorite: !!q.favorite, status: q.status, myTags: (q.myTags || []).slice() };
    savePersonal();
  }
  async function putQuestion(q) {
    persistPersonal(q);
    if (IS_ADMIN) saveDraft();
  }
  async function deleteQuestion(id) {
    if (!IS_ADMIN) return;
    delete personal.marks[id]; savePersonal(); saveDraft();
  }
  async function clearAll() {
    if (!IS_ADMIN) return;
    state.all = []; saveDraft();
  }
  async function putRecord(store, obj) {
    if (store === LIST_STORE) {
      personal.listFavs[obj.id] = !!obj.favorite;
      savePersonal();
    } else if (store === CONTEST_STORE) {
      personal.contestReg[obj.id] = !!obj.registered;
      personal.contestResults[obj.id] = obj.results || {};
      savePersonal();
    }
    if (IS_ADMIN) saveDraft();
  }
  async function deleteRecord(store, id) {
    if (!IS_ADMIN) return;
    saveDraft();
  }
  async function clearStore(store) {
    if (!IS_ADMIN) return;
    if (store === LIST_STORE) state.lists = [];
    if (store === CONTEST_STORE) state.contests = [];
    saveDraft();
  }

  function normalizeQuestion(raw) {
    return {
      id: raw.id || uid(),
      number: Number(raw.number) || 0,
      code: String(raw.code || '').trim(),
      subject: SUBJECTS.some(function (s) { return s.name === raw.subject; }) ? raw.subject : '数学',
      kind: raw.kind === 'info' ? 'info' : 'text',
      title: String(raw.title || '未命名题目'),
      link: String(raw.link || ''),
      source: String(raw.source || ''),
      difficulty: DIFFICULTIES.indexOf(raw.difficulty) >= 0 ? raw.difficulty : '未评级',
      content: String(raw.content || ''),
      solution: String(raw.solution || ''),
      qtype: ['choice', 'fill'].indexOf(raw.qtype) >= 0 ? raw.qtype : '',
      answer: Array.isArray(raw.answer) ? raw.answer.map(String) : [],
      images: Array.isArray(raw.images) ? raw.images.filter(function (x) { return x && x.id && x.data; }) : [],
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
      myTags: [],
      favorite: false,
      status: 'none',
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  var SAMPLES = [
    {
      code: 'MATC_001', subject: '数学竞赛', kind: 'text', title: '[示例] 基本不等式求最小值', source: '数学竞赛训练', difficulty: '提高',
      content: '设 $x>0$，求 $x+\\frac{1}{x}$ 的最小值。\n\n> 提示：考虑均值不等式 $a+b\\ge 2\\sqrt{ab}$。',
      solution: '由均值不等式：\n\n$$x+\\frac{1}{x}\\ge 2\\sqrt{x\\cdot \\frac{1}{x}}=2$$\n\n当且仅当 $x=1$ 时取等号，故最小值为 $2$。',
      tags: ['不等式', '均值不等式'], status: 'none', favorite: true
    },
    {
      code: 'CSP_001', subject: '信息竞赛', kind: 'info', title: '[示例] A+B Problem', source: '洛谷 P1000', difficulty: '入门',
      link: 'https://www.luogu.com.cn/problem/P1000', content: '',
      solution: '读入两个整数，输出它们的和。\n\n```cpp\n#include <bits/stdc++.h>\nusing namespace std;\nint main(){int a,b;cin>>a>>b;cout<<a+b;return 0;}\n```',
      tags: ['入门', '模拟'], status: 'passed', favorite: false
    },
    {
      code: 'PHY_09A_U1_001', subject: '物理', kind: 'text', title: '[示例] 匀加速直线运动的位移', source: '物理九上 U1 作业', difficulty: '普及',
      content: '一辆汽车从静止开始，以加速度 $a=2\\,\\mathrm{m/s^2}$ 做匀加速直线运动，求 $t=3\\,\\mathrm{s}$ 时的位移。',
      solution: '由 $s=\\frac{1}{2}at^2$，代入得 $s=\\frac{1}{2}\\times 2\\times 3^2=9\\,\\mathrm{m}$。',
      tags: ['运动学'], status: 'failed', favorite: false
    }
  ].map(function (q) {
    q.images = [];
    var now = new Date().toISOString();
    q.createdAt = now; q.updatedAt = now;
    return q;
  });

  function normalizeList(raw) {
    return {
      id: raw.id || uid(),
      code: String(raw.code || ''),
      title: String(raw.title || '未命名题单'),
      description: String(raw.description || ''),
      category: String(raw.category || '入门'),
      type: String(raw.type || '用户题单'),
      author: String(raw.author || '我'),
      codes: Array.isArray(raw.codes) ? raw.codes.map(String) : [],
      favorites: Number(raw.favorites) || 0,
      favorite: !!raw.favorite,
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  function normalizeContest(raw) {
    var problems = Array.isArray(raw.problems) ? raw.problems.map(function (p, i) {
      return {
        letter: String(p.letter || String.fromCharCode(65 + i)),
        code: String(p.code || ''),
        score: Number(p.score) || 100
      };
    }) : [];
    return {
      id: raw.id || uid(),
      code: String(raw.code || ''),
      title: String(raw.title || '未命名比赛'),
      description: String(raw.description || ''),
      category: String(raw.category || '官方比赛'),
      series: String(raw.series || 'OI'),
      organizer: String(raw.organizer || '本地'),
      startAt: raw.startAt || new Date().toISOString(),
      endAt: raw.endAt || new Date().toISOString(),
      rated: !!raw.rated,
      problems: problems,
      results: raw.results && typeof raw.results === 'object' ? raw.results : {},
      registered: !!raw.registered,
      participants: Number(raw.participants) || 0,
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function isoOffset(hours) {
    return new Date(Date.now() + hours * 3600000).toISOString();
  }
  function seedListsAndContests() {
    if (localStorage.getItem('qb_seeded_extra')) return null;
    var codes = state.all.map(function (q) { return q.code; });
    var first = function (n) { return codes.slice(0, n); };
    var lists = [
      normalizeList({
        code: '100', title: '[入门1] 顺序结构', category: '入门', type: '官方题单', author: '洛谷', favorites: 40212,
        description: '千里之行，始于足下。程序设计里花样繁多，但还是要从最简单的地方开始学习，由浅入深，直至掌握。\n\n建议按顺序完成，每道题都自己写一遍代码。',
        codes: first(3)
      }),
      normalizeList({
        code: '101', title: '[算法1-1] 模拟与高精度', category: '算法', type: '官方题单', author: '洛谷', favorites: 8212,
        description: '把题目描述的每一步如实写出来，就是模拟。\n\n高精度则处理超出普通整数范围的运算。',
        codes: first(3)
      }),
      normalizeList({
        code: '102', title: '英语阅读强化训练', category: '进阶', type: '我的题单', author: '我', favorites: 12,
        description: '按单元收集阅读题，配合结构化题号快速定位到作业与小题。',
        codes: first(2)
      }),
      normalizeList({
        code: '103', title: '错题巩固', category: '进阶', type: '我的题单', author: '我', favorites: 3,
        description: '把尝试过但未通过的题目集中起来反复练。状态会在题目标记后自动同步。',
        codes: state.all.filter(function (q) { return q.status === 'failed'; }).map(function (q) { return q.code; })
      })
    ];
    var contestProblems = function (n) {
      return first(n).map(function (code, i) {
        return { letter: String.fromCharCode(65 + i), code: code, score: 100 };
      });
    };
    var contests = [
      normalizeContest({
        code: '373991', title: '[LGR-323-Div.4] 洛谷入门赛 #54', category: '官方比赛', series: 'OI',
        organizer: '洛谷官方团队', rated: true, participants: 5780,
        startAt: isoOffset(-26), endAt: isoOffset(-24),
        description: '洛谷入门赛 #54 赛前公告\n\n本次比赛中，选手需要在规定时间内完成所有题目。\n\n- 比赛时间：2 小时\n- 题目数量：' + Math.min(3, codes.length) + ' 道\n- 计分：每题 100 分\n\n本地演示数据仅供体验界面与流程，成绩保存在本机。',
        problems: contestProblems(3)
      }),
      normalizeContest({
        code: '373992', title: '周末练习赛 · 基础场', category: '个人公开赛', series: 'OI',
        organizer: '我', rated: false, participants: 0,
        startAt: isoOffset(-1), endAt: isoOffset(2),
        description: '正在进行的本地练习赛。\n\n进入题目后界面会切换到比赛模式：隐藏难度与标签，只保留题面、题解入口和题号导航。',
        problems: contestProblems(2)
      }),
      normalizeContest({
        code: '373993', title: '2026 新生赛（重现赛）', category: '重现赛', series: 'ICPC',
        organizer: '本地题单', rated: true, participants: 128,
        startAt: isoOffset(24), endAt: isoOffset(27),
        description: '即将开始的重现赛，适合赛前热身。\n\n报名时间截止到比赛开始之前。',
        problems: contestProblems(3)
      })
    ];
    localStorage.setItem('qb_seeded_extra', '1');
    return { lists: lists, contests: contests };
  }

  /* ---------------- 选择/填空判题 ---------------- */
  /* 判题目标：学生不懂 LaTeX 也要判得对。
     做法是把标准答案（LaTeX）和手写答案都抹平成同一套纯文本数学表达，
     再做三级比对：① 字面相等 ② 表达式采样等价（y=2/5x^2 ≡ y=0.4x^2）③ 文本宽容等价。
     这样 x²、x^2、π、\pi、根号2、2019√2 都能互相认出来。 */

  var MATH_FN = { sqrt: 1, cbrt: 1, abs: 1, sin: 1, cos: 1, tan: 1, log: 1, ln: 1, exp: 1 };

  /* 读一个 {...} 分组（支持嵌套），返回 {body, end} */
  function readBraceGroup(str, i) {
    if (str[i] !== '{') return null;
    var depth = 0;
    for (var j = i; j < str.length; j++) {
      if (str[j] === '{') depth++;
      else if (str[j] === '}') { depth--; if (depth === 0) return { body: str.slice(i + 1, j), end: j + 1 }; }
    }
    return null;
  }

  /* LaTeX 命令 → 纯文本数学 */
  function flattenLatex(src) {
    var s = String(src);
    // \frac{a}{b} → ((a)/(b))，循环处理以兼容嵌套
    for (var guard = 0; guard < 40; guard++) {
      var m = /\\[dt]?frac\s*\{/.exec(s);
      if (!m) break;
      var g1 = readBraceGroup(s, m.index + m[0].length - 1);
      if (!g1) break;
      var rest = s.slice(g1.end);
      var m2 = /^\s*\{/.exec(rest);
      if (!m2) break;
      var g2 = readBraceGroup(rest, m2[0].length - 1);
      if (!g2) break;
      s = s.slice(0, m.index) + '((' + g1.body + ')/(' + g2.body + '))' + rest.slice(g2.end);
    }
    s = s
      .replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, '($2)^(1/($1))')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)')
      .replace(/\\sqrt\s*([0-9a-zA-Z])/g, 'sqrt($1)')
      .replace(/\\[dt]?frac\s*([0-9a-zA-Z])\s*([0-9a-zA-Z])/g, '(($1)/($2))')
      .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\mathrm\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\pi\b/g, 'pi')
      .replace(/\\left|\\right/g, '')
      .replace(/\\(le|leq)\b/g, '<=').replace(/\\(ge|geq)\b/g, '>=')
      .replace(/\\(ne|neq)\b/g, '!=')
      .replace(/\\(times|cdot|ast)\b/g, '*')
      .replace(/\\div\b/g, '/')
      .replace(/\\pm\b/g, '+-')
      .replace(/\\infty\b/g, 'Infinity')
      .replace(/\\[,;:! ]/g, '')
      .replace(/\\q?quad\b/g, '')
      .replace(/\\[a-zA-Z]+\s*\{([^{}]*)\}/g, '$1')   // 未知命令（\mathrm 等）保留内容
      .replace(/\\[a-zA-Z]+/g, '')                     // 其余未知命令直接丢弃
      .replace(/[{}]/g, '')
      .replace(/\$/g, '')
      .replace(/\^\{([^{}]*)\}/g, '^($1)')
      .replace(/_\{([^{}]*)\}/g, '$1')
      .replace(/_/g, '');
    return s;
  }

  /* Unicode / 中文数学写法 → 纯文本数学 */
  function flattenUnicode(src) {
    return String(src)
      // 全角 ASCII → 半角
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\u3000]/g, ' ')
      .replace(/[（]/g, '(').replace(/[）]/g, ')')
      .replace(/[【\[]/g, '(').replace(/[】\]]/g, ')')
      .replace(/[−–—―]/g, '-')
      .replace(/[×✕✖·⋅∗]/g, '*')
      .replace(/÷/g, '/')
      .replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=')
      .replace(/[≦]/g, '<=').replace(/[≧]/g, '>=')
      .replace(/[⩽]/g, '<=').replace(/[⩾]/g, '>=')
      .replace(/[＜﹤]/g, '<').replace(/[＞﹥]/g, '>')
      .replace(/大于等于|大于或等于|不小于/g, '>=')
      .replace(/小于等于|小于或等于|不大于/g, '<=')
      .replace(/不等于/g, '!=')
      .replace(/大于/g, '>').replace(/小于/g, '<')
      .replace(/[＝]/g, '=')
      .replace(/[＋]/g, '+')
      .replace(/[πΠ]/g, 'pi')
      .replace(/[√]/g, 'sqrt')
      .replace(/三次根号|立方根/g, 'cbrt').replace(/根号/g, 'sqrt')
      .replace(/[²]/g, '^2').replace(/[³]/g, '^3')
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, function (c) { return '^' + String.fromCharCode(c.charCodeAt(0) - 0x2070 + 48); })
      .replace(/[₀-₉]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x2080 + 48); })
      .replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, function (c) { return String(c.charCodeAt(0) - 0x2460 + 1); })
      .replace(/[⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽]/g, function (c) { return String(c.charCodeAt(0) - 0x2473 + 1); })
      .replace(/[。．]/g, '.')
      .replace(/[，、]/g, ',');
  }

  /* 补齐隐性乘号：6pi x → 6*pi*x，2x → 2*x，(x+1)(x-1) → (x+1)*(x-1)。
     函数名（sqrt 等）后面不能插乘号。 */
  function insertImplicitMul(src) {
    var s = String(src), prev;
    for (var guard = 0; guard < 6; guard++) {
      prev = s;
      s = s
        .replace(/(\d)\s*(?=[a-zA-Z])/g, '$1*')
        .replace(/(\d|\))\s*(?=\()/g, '$1*')
        .replace(/\)\s*(?=[a-zA-Z0-9])/g, ')*')
        .replace(/([a-zA-Z0-9_])\s+(?=[a-zA-Z0-9_])/g, '$1*')
        .replace(/\bpi\s*(?=[a-zA-Z])/g, 'pi*')
        .replace(/([a-z])\1(?![a-z0-9])/gi, '$1*$1');   // 手写 xx 当 x²
      // 字母后接左括号：函数名保留，其余插乘号
      s = s.replace(/([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g, function (all, name) {
        var low = name.toLowerCase();
        if (MATH_FN[low] || /(sqrt|abs|sin|cos|tan|log|ln|exp|cbrt)$/.test(low)) return all;
        return name + '*(';
      });
      if (s === prev) break;
    }
    return s;
  }

  /* 抹平成可比对的数学文本（用于字面比对和表达式求值） */
  function flattenMath(src) {
    return insertImplicitMul(flattenUnicode(flattenLatex(src)))
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }

  /* 递归下降求值器：只认 + - * / ^ 括号、pi、函数，绝不 eval，异常一律返回 NaN */
  function evalMathExpr(src, vars) {
    try { return evalMathExprInner(src, vars); } catch (e) { return NaN; }
  }

  function evalMathExprInner(src, vars) {
    var s = String(src), i = 0, env = vars || {};
    function fail() { throw new Error('bad'); }
    function ws() { while (i < s.length && /\s/.test(s[i])) i++; }
    function expr() {
      var v = term(); ws();
      for (;;) {
        if (s[i] === '+') { i++; v += term(); }
        else if (s[i] === '-') { i++; v -= term(); }
        else break;
        ws();
      }
      return v;
    }
    function term() {
      var v = unary(); ws();
      for (;;) {
        if (s[i] === '*') { i++; v *= unary(); }
        else if (s[i] === '/') { i++; v /= unary(); }
        else break;
        ws();
      }
      return v;
    }
    function unary() {
      ws();
      if (s[i] === '-') { i++; return -unary(); }
      if (s[i] === '+') { i++; return unary(); }
      return power();
    }
    function power() {
      var base = primary(); ws();
      if (s[i] === '^') { i++; return Math.pow(base, unary()); }
      return base;
    }
    function applyFn(name, v) {
      switch (name) {
        case 'sqrt': return Math.sqrt(v);
        case 'cbrt': return Math.cbrt ? Math.cbrt(v) : Math.sign(v) * Math.pow(Math.abs(v), 1 / 3);
        case 'abs': return Math.abs(v);
        case 'sin': return Math.sin(v); case 'cos': return Math.cos(v); case 'tan': return Math.tan(v);
        case 'log': return Math.log(v); case 'ln': return Math.log(v); case 'exp': return Math.exp(v);
        default: return NaN;
      }
    }
    function primary() {
      ws();
      var c = s[i];
      if (c === '(') { i++; var v = expr(); ws(); if (s[i] === ')') i++; return v; }
      if (c >= '0' && c <= '9' || c === '.') {
        var st = i;
        while (i < s.length && (s[i] >= '0' && s[i] <= '9' || s[i] === '.')) i++;
        return parseFloat(s.slice(st, i));
      }
      if (c && /[a-zA-Z_]/.test(c)) {
        var st2 = i;
        while (i < s.length && /[a-zA-Z_0-9]/.test(s[i])) i++;
        var name = s.slice(st2, i), low = name.toLowerCase();
        if (MATH_FN[low]) {
          ws();
          var arg;
          if (s[i] === '(') { i++; arg = expr(); ws(); if (s[i] === ')') i++; }
          else arg = power();
          return applyFn(low, arg);
        }
        if (name === 'pi' || low === 'pi') return Math.PI;
        if (name === 'Infinity') return Infinity;
        if (Object.prototype.hasOwnProperty.call(env, name)) return env[name];
        fail();
      }
      fail();
    }
    var out = expr();
    ws();
    if (i !== s.length) return NaN;   // 有残留字符 = 不是纯表达式
    return out;
  }
  /* 收集表达式里的变量名（排除 pi 和函数名） */
  function collectVars(src) {
    var names = {}, re = /[a-zA-Z_][a-zA-Z0-9_]*/g, m;
    while ((m = re.exec(src))) {
      var n = m[0], low = n.toLowerCase();
      if (low === 'pi' || MATH_FN[low] || low === 'infinity') continue;
      names[n] = 1;
    }
    return Object.keys(names);
  }

  /* 采样点：故意用非整数，避免 x=1 这类巧合让错答案蒙对 */
  var SAMPLE_BASE = [1.7, 2.3, 0.37, 3.1, 4.6, 0.83];

  function sampleEnv(vars, round) {
    var env = {};
    for (var i = 0; i < vars.length; i++) env[vars[i]] = SAMPLE_BASE[(round + i) % SAMPLE_BASE.length];
    return env;
  }

  /* 两表达式是否恒等（在采样点上处处相等） */
  function exprEqual(a, b) {
    var src = a + ' ' + b;
    if (!/[0-9a-zA-Z(]/.test(src)) return false;
    var vars = collectVars(src), ok = 0, bad = 0;
    for (var r = 0; r < SAMPLE_BASE.length; r++) {
      var env = sampleEnv(vars, r);
      var va = evalMathExpr(a, env), vb = evalMathExpr(b, env);
      if (!isFinite(va) || !isFinite(vb)) continue;
      if (Math.abs(va - vb) <= 1e-9 * Math.max(1, Math.abs(va), Math.abs(vb))) ok++;
      else bad++;
    }
    if (bad > 0) return false;
    return ok >= 2;
  }

  /* 两表达式是否只差一个常数倍（方程两边同乘不影响等价，如 2(x+1)=(y) ） */
  function exprProportional(a, b) {
    var vars = collectVars(a + ' ' + b), ratio = null, ok = 0, bad = 0;
    for (var r = 0; r < SAMPLE_BASE.length; r++) {
      var env = sampleEnv(vars, r);
      var va = evalMathExpr(a, env), vb = evalMathExpr(b, env);
      if (!isFinite(va) || !isFinite(vb)) continue;
      if (Math.abs(vb) < 1e-12 && Math.abs(va) < 1e-12) { ok++; continue; }
      if (Math.abs(vb) < 1e-12) { bad++; continue; }
      var k = va / vb;
      if (ratio === null) ratio = k;
      else if (Math.abs(k - ratio) > 1e-7 * Math.max(1, Math.abs(k))) bad++;
      else ok++;
    }
    return bad === 0 && ok >= 2 && ratio !== null;
  }

  /* 拆等号（避开 <= >= != ），返回各边 */
  function splitEquation(src) {
    var parts = [], cur = '', depth = 0;
    for (var i = 0; i < src.length; i++) {
      var c = src[i], prev = src[i - 1];
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === '=' && depth === 0 && '<>!'.indexOf(prev) < 0 && src[i + 1] !== '=') {
        parts.push(cur); cur = ''; continue;
      }
      cur += c;
    }
    parts.push(cur);
    return parts;
  }

  /* 不等式链：y1>y2 与 y2<y1 是同一个事实，2>m>0 与 0<m<2 也是。
     做法是把链拆成 项 + 运算符，再和"镜像版"（项倒序、符号反向）比一次。 */
  var INEQ_FLIP = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '!=': '!=' };

  function parseIneqChain(src) {
    // 含真等号就交给方程分支处理（先剔掉 <= >= != 里的等号再检查）
    if (String(src).replace(/<=|>=|!=/g, '').indexOf('=') >= 0) return null;
    var tokens = String(src).split(/(<=|>=|!=|<|>)/);
    if (tokens.length < 3 || tokens.length % 2 === 0) return null;
    var terms = [], ops = [];
    for (var i = 0; i < tokens.length; i++) {
      if (i % 2 === 1) { if (tokens[i] === '!=') return null; ops.push(tokens[i]); }
      else {
        var t = flattenMath(tokens[i]).replace(/\s/g, '');
        if (!t) return null;
        terms.push(t);
      }
    }
    return terms.length === ops.length + 1 ? { terms: terms, ops: ops } : null;
  }

  function chainKey(chain, mirrored) {
    var terms = chain.terms.slice(), ops = chain.ops.slice();
    if (mirrored) {
      terms.reverse();
      ops = ops.reverse().map(function (o) { return INEQ_FLIP[o] || o; });
    }
    return terms.join('|') + '#' + ops.join(',');
  }

  function ineqEquivalent(u, s) {
    var a = parseIneqChain(u), b = parseIneqChain(s);
    if (!a || !b) return false;
    var ka = chainKey(a, false);
    return ka === chainKey(b, false) || ka === chainKey(b, true);
  }

  /* 把"单变量不等式链"折算成上下界：0<m<2 → (0,2)；m>0且m<2 也能折成同一个区间 */
  function reduceBounds(chain) {
    var seen = {};
    for (var i = 0; i < chain.terms.length; i++) {
      var vs = collectVars(flattenMath(chain.terms[i]));
      for (var k = 0; k < vs.length; k++) seen[vs[k]] = 1;
    }
    var names = Object.keys(seen);
    if (names.length !== 1) return null;              // 多变量无法当区间处理
    var v = names[0];
    var b = { lo: -Infinity, loInc: true, hi: Infinity, hiInc: true };
    for (var j = 0; j < chain.ops.length; j++) {
      var left = flattenMath(chain.terms[j]).replace(/\s/g, '');
      var right = flattenMath(chain.terms[j + 1]).replace(/\s/g, '');
      var op = chain.ops[j], other, varOnLeft;
      if (left === v && right !== v) { other = right; varOnLeft = true; }
      else if (right === v && left !== v) { other = left; varOnLeft = false; }
      else return null;
      var num = evalMathExpr(other, {});
      if (!isFinite(num)) return null;
      if (!varOnLeft) op = INEQ_FLIP[op];             // v 在右边时方向要反过来
      if (op === '<' || op === '<=') {
        if (num < b.hi || (num === b.hi && op === '<')) { b.hi = num; b.hiInc = (op === '<='); }
      } else if (op === '>' || op === '>=') {
        if (num > b.lo || (num === b.lo && op === '>')) { b.lo = num; b.loInc = (op === '>='); }
      } else return null;
    }
    return b;
  }

  function parseBounds(src) {
    var parts = String(src).split(/且|，|,|;|；/).filter(function (x) { return x.trim(); });
    if (!parts.length) return null;
    var acc = { lo: -Infinity, loInc: true, hi: Infinity, hiInc: true }, any = false;
    for (var i = 0; i < parts.length; i++) {
      var ch = parseIneqChain(parts[i]);
      if (!ch) return null;
      var b = reduceBounds(ch);
      if (!b) return null;
      if (b.lo > acc.lo) { acc.lo = b.lo; acc.loInc = b.loInc; }
      else if (b.lo === acc.lo) acc.loInc = acc.loInc && b.loInc;
      if (b.hi < acc.hi) { acc.hi = b.hi; acc.hiInc = b.hiInc; }
      else if (b.hi === acc.hi) acc.hiInc = acc.hiInc && b.hiInc;
      any = true;
    }
    return any ? acc : null;
  }

  function boundsEquivalent(u, s) {
    var a = parseBounds(u), b = parseBounds(s);
    if (!a || !b) return false;
    function near(x, y) { return x === y || Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y)); }
    return near(a.lo, b.lo) && near(a.hi, b.hi) && a.loInc === b.loInc && a.hiInc === b.hiInc;
  }

  /* 表达式级等价：支持方程 y=6x-x^2 与 6x-x^2 / y=-x^2+6x 互相认定 */
  function mathEquivalent(u, s) {
    var us = splitEquation(u), ss = splitEquation(s);
    function wrapEq(sides) {
      if (sides.length < 2) return null;
      var acc = '(' + sides[0] + ')';
      for (var i = 1; i < sides.length; i++) acc += '-(' + sides[i] + ')';
      return acc;
    }
    if (us.length === 1 && ss.length === 1) return exprEqual(u, s);
    if (us.length === 1) {
      // 学生只写了右边 / 左边 / 移项式
      for (var i = 0; i < ss.length; i++) if (exprEqual(u, ss[i])) return true;
      var d = wrapEq(ss);
      return d ? exprEqual(u, d) || exprProportional(u, d) : false;
    }
    if (ss.length === 1) return mathEquivalent(s, u);   // 反过来也认
    var du = wrapEq(us), ds = wrapEq(ss);
    if (!du || !ds) return false;
    return exprProportional(du, ds) || exprEqual(du, '-(' + ds + ')');
  }

  /* 文本宽容比对：去标点、去上标符、认中文包含关系（"开口向上" 认 "向上"） */
  function textForm(src) {
    return flattenMath(src)
      .replace(/\^/g, '')
      .replace(/[\s,;:。．.、'"“”‘’]/g, '')
      .replace(/[()]/g, '')
      .toLowerCase();
  }

  function textEquivalent(u, s) {
    var tu = textForm(u), ts = textForm(s);
    if (!tu || !ts) return false;
    if (tu === ts) return true;
    // 中文答案：学生多写几个字也算对（开口向上 ⊃ 向上）
    if (/[\u4e00-\u9fa5]/.test(ts) && ts.length >= 2 && tu.indexOf(ts) >= 0) return true;
    return false;
  }

  /* 区间型答案：range(0,1) 表示 0≤x≤1 内任意值都算对 */
  var RANGE_RE = /^range\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*\)$/i;

  function matchOne(user, standard) {
    var raw = String(user == null ? '' : user);
    if (!raw.replace(/\s/g, '')) return false;
    var u = flattenMath(raw);
    var options = String(standard).split('|');
    for (var i = 0; i < options.length; i++) {
      var opt = String(options[i]).replace(/[。．]\s*$/, '');
      var rg = RANGE_RE.exec(opt);
      if (rg) {
        var v = evalMathExpr(u, {});
        if (isFinite(v) && v >= parseFloat(rg[1]) && v <= parseFloat(rg[2])) return true;
        continue;
      }
      if (!opt.replace(/\s/g, '')) continue;
      var s = flattenMath(opt);
      if (u === s) return true;                    // ① 抹平后字面相同
      if (mathEquivalent(u, s)) return true;       // ② 表达式等价
      if (ineqEquivalent(u, s)) return true;       // ③ 不等式反向/链倒序等价
      if (boundsEquivalent(u, s)) return true;     // ③b m>0且m<2 ≡ 0<m<2
      // ④ 带括注的答案去掉括注再判一次：1（0≤m≤1） ≡ 1
      var bare = s.replace(/\*?\([^()]*[<>=][^()]*\)\s*$/, '').replace(/^\([^()]*[<>=][^()]*\)\*?/, '');
      if (bare && bare !== s && (u === bare || mathEquivalent(u, bare))) return true;
      if (textEquivalent(raw, opt)) return true;   // ⑤ 文本宽容
    }
    return false;
  }
  /* 判定整题：所有空都匹配才算对 */
  function judgeAnswer(q, userAnswers) {
    if (q.qtype === 'choice') {
      return userAnswers.length === 1 && matchOne(userAnswers[0], q.answer[0] || '');
    }
    if (q.qtype === 'fill') {
      var std = q.answer || [];
      if (!std.length || userAnswers.length !== std.length) return false;
      for (var i = 0; i < std.length; i++) {
        if (!matchOne(userAnswers[i] || '', std[i])) return false;
      }
      return true;
    }
    return false;
  }

  /* ---------------- markdown rendering ---------------- */
  /* 数学段先摘成占位符，交给 KaTeX 单独渲染：
     否则 markdown 会把下标 _ 、绝对值 | 、幂 * 当成强调/表格/斜体语法，
     例如 `$PM_{2.5}$` 里的 _ 会和空格线 `______` 配对，把整段 $ 拆散。 */
  var MATH_TOKEN = '@@MATH';
  var MATH_RE = /\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g;

  function renderMathSpan(raw) {
    var display = raw.slice(0, 2) === '$$';
    var tex = display ? raw.slice(2, -2) : raw.slice(1, -1);
    var holder = document.createElement('span');
    holder.className = display ? 'math-display' : 'math-inline';
    try {
      holder.innerHTML = window.katex.renderToString(tex, {
        displayMode: display, throwOnError: false, strict: 'ignore', errorColor: '#c0392b'
      });
    } catch (e) {
      holder.textContent = raw;
    }
    return holder;
  }

  /* 把占位符还原成公式节点（在文本节点里替换，不碰属性） */
  function restoreMath(box, maths) {
    var walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var text = node.nodeValue;
      if (!text || text.indexOf(MATH_TOKEN) < 0) return;
      var frag = document.createDocumentFragment();
      var re = new RegExp(MATH_TOKEN + '(\\d+)' + MATH_TOKEN, 'g');
      var last = 0, m;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        var raw = maths[Number(m[1])];
        frag.appendChild(raw ? renderMathSpan(raw) : document.createTextNode(m[0]));
        last = re.lastIndex;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function renderMarkdown(md, images) {
    var prepared = String(md || '').replace(/\]\(img:([^)\s]+)\)/g, '](#img-$1)');

    var maths = [];
    prepared = prepared.replace(MATH_RE, function (m) {
      maths.push(m);
      return MATH_TOKEN + (maths.length - 1) + MATH_TOKEN;
    });
    /* 空格的横线（______）在 markdown 里是加粗/斜体标记，必须转义 */
    prepared = prepared.replace(/_{2,}/g, function (m) {
      return m.replace(/_/g, '\\_');
    });

    var html = marked.parse(prepared);
    html = DOMPurify.sanitize(html);
    var box = document.createElement('div');
    box.className = 'md-body';
    box.innerHTML = html;

    restoreMath(box, maths);

    if (window.hljs) {
      $$('pre code', box).forEach(function (block) {
        try { window.hljs.highlightElement(block); } catch (e) { /* 保留未高亮的原文 */ }
      });
    }

    $$('img', box).forEach(function (img) {
      var src = img.getAttribute('src') || '';
      if (src.indexOf('#img-') === 0) {
        var id = decodeURIComponent(src.slice(5));
        var att = (images || []).filter(function (x) { return x.id === id; })[0];
        if (att) { img.src = att.data; img.alt = img.alt || att.name; }
        else { img.alt = '图片已丢失'; img.removeAttribute('src'); }
      }
      img.classList.add('zoomable');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('title', '点击放大');
      // 行内公式图：段落里还有别的文字时按行内小图显示，否则当作题图块级显示
      var p = img.parentElement;
      var inFigRow = !!(img.closest && img.closest('.fig-row'));
      var solo = inFigRow || (p && p.tagName === 'P' && p.childElementCount === 1 &&
        !(p.textContent || '').replace(/\s/g, ''));
      if (!solo) {
        img.classList.add('eq-img');
        img.removeAttribute('title');
        img.style.cursor = 'default';
      }
    });
    $$('a', box).forEach(function (a) { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    return box;
  }

  /* ---------------- filtering and list ---------------- */
  function applyFilters() {
    var list = state.all.slice();
    if (state.library === 'whk') {
      list = list.filter(function (q) { return WHK_SUBJECTS.indexOf(q.subject) >= 0; });
    } else if (state.library === 'contest') {
      list = list.filter(function (q) { return CONTEST_SUBJECTS.indexOf(q.subject) >= 0; });
    } else if (state.library !== '全部') {
      list = list.filter(function (q) { return q.subject === state.library; });
    }
    if (state.status === 'favorite') list = list.filter(function (q) { return q.favorite; });
    else if (state.status !== '全部') list = list.filter(function (q) { return q.status === state.status; });

    /* 标签筛选：多个标签之间是「或」——任一标签命中即保留 */
    if (state.tags.length) {
      var want = state.tags.map(function (t) { return String(t).toLowerCase(); });
      list = list.filter(function (q) {
        var own = (q.tags || []).map(function (t) { return String(t).toLowerCase(); });
        return want.some(function (w) { return own.indexOf(w) >= 0; });
      });
    }
    var kw = state.keyword.trim().toLowerCase();
    if (kw) {
      list = list.filter(function (q) {
        return [q.title, q.content, q.solution, q.link, (q.tags || []).join(' '), q.code]
          .join(' ').toLowerCase().indexOf(kw) >= 0;
      });
    }
    var dir = state.sortDir === 'asc' ? 1 : -1;
    list.sort(function (a, b) {
      if (state.sort === 'code') return a.code.localeCompare(b.code, 'en', { numeric: true }) * dir;
      if (state.sort === 'title') return a.title.localeCompare(b.title, 'zh-CN') * dir;
      return (new Date(a.updatedAt) - new Date(b.updatedAt)) * dir;
    });
    state.filtered = list;
    var pages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > pages) state.page = pages;
  }

  function renderLibraryChips() {
    var libs = [
      { key: '全部', label: '总题库' },
      { key: 'whk', label: 'whk总题库' },
      { key: 'contest', label: '竞赛总题库' }
    ].concat(SUBJECTS.map(function (s) { return { key: s.name, label: s.name + '题库' }; }));
    $('#libraryChips').innerHTML = libs.map(function (lib) {
      return '<button class="subject-chip' + (state.library === lib.key ? ' active' : '') +
        '" data-library="' + esc(lib.key) + '" title="' + esc(lib.label) + '">' + esc(lib.label) + '</button>';
    }).join('');
  }

  function renderSelected() {
    var items = [];
    if (state.library !== '全部') items.push({ key: 'library', label: '题库', value: libraryLabel(state.library) });
    if (state.status !== '全部') items.push({ key: 'status', label: '状态', value: STATUS_TEXT[state.status] || state.status });
    state.tags.forEach(function (t) {
      items.push({ key: 'tag', label: '标签', value: t, tagValue: t });
    });
    if (state.keyword.trim()) items.push({ key: 'keyword', label: '关键词', value: state.keyword.trim() });
    var html = items.map(function (it) {
      var body = it.key === 'tag'
        ? esc(it.value)
        : '<b>' + esc(it.label) + '</b>：' + esc(it.value);
      return '<span class="selected-chip' + (it.key === 'tag' ? ' selected-chip-tag' : '') + '">' +
        body + ' <span class="x" data-clear="' + it.key + '"' +
        (it.tagValue ? ' data-tag-value="' + esc(it.tagValue) + '"' : '') +
        ' title="移除">×</span></span>';
    }).join('');
    if (state.tags.length > 1) {
      html += '<span class="or-hint">多个标签之间为「或」关系</span>';
    }
    $('#selectedChips').innerHTML = items.length ? html
      : '<span class="empty-hint">暂无，可在上方进行多条件筛选</span>';
    renderTagPickerTrigger();
  }

  /* 标签筛选按钮：显示已选数量 */
  function renderTagPickerTrigger() {
    var btn = $('#tagPickerBtn');
    if (!btn) return;
    var box = $('#tagPickerTags');
    var n = state.tags.length;
    btn.classList.toggle('has-tags', n > 0);
    if (!n) {
      box.innerHTML = '<span class="tag-picker-placeholder">选择标签</span>';
    } else {
      box.innerHTML = '<span class="tag-picker-count">已选 ' + n + ' 个标签</span>' +
        '<span class="tag-picker-preview">' + esc(state.tags.slice(0, 2).join('、')) +
        (n > 2 ? ' …' : '') + '</span>';
    }
  }

  function statusMark(q) {
    var icon = q.status === 'passed'
      ? '<span class="state-icon state-passed" title="已通过">✓</span>'
      : q.status === 'failed'
        ? '<span class="state-icon state-failed" title="尝试但未通过">◐</span>'
        : '<span class="state-icon state-none" title="未标记">—</span>';
    var fav = q.favorite ? '<span class="fav" title="已收藏">★</span>' : '';
    return '<div class="cell-status">' + icon + fav + '</div>';
  }

  /* 表格里的标签：按类别配色，最多显示 4 个，其余折叠成 +N */
  function tagChipsHtml(tags, max) {
    var list = tags || [];
    var show = list.slice(0, max || 4);
    var html = show.map(function (t) {
      var cat = tagCategory(t);
      var cls = cat === '来源' ? ' tag-source' : (cat === '章节' ? ' tag-chapter' : '');
      return '<span class="tag-chip' + cls + '" data-tag="' + esc(t) + '">' + esc(t) + '</span>';
    }).join('');
    if (list.length > show.length) {
      html += '<span class="tag-more" title="' + esc(list.slice(show.length).join('、')) + '">+' +
        (list.length - show.length) + '</span>';
    }
    return html;
  }

  function rowHtml(q) {
    var tags = tagChipsHtml(q.tags, 3) || '<span class="updated">—</span>';
    var link = q.kind === 'info' && q.link
      ? '<a class="out-link" href="' + esc(safeUrl(q.link)) + '" target="_blank" rel="noopener" title="打开原题">↗</a>'
      : '';
    return '<tr data-id="' + esc(q.id) + '">' +
      '<td data-label="状态">' + statusMark(q) + '</td>' +
      '<td data-label="题号"><span class="num" title="' + esc(q.code) + '">' + esc(q.code) + '</span></td>' +
      '<td class="cell-title"><button class="title-link" data-open="' + esc(q.id) + '">' + esc(q.title) + '</button>' + link + '</td>' +
      '<td data-label="知识点">' + tags + '</td>' +
      '<td data-label="学科"><span class="subject-badge" style="' + subjectStyle(q.subject) + '">' + esc(q.subject) + '</span></td>' +
      '<td data-label="题解">' + (q.solution.trim() ? '<span class="solution-yes" title="有题解">✓</span>' : '<span class="solution-no">—</span>') + '</td>' +
      '<td data-label="更新"><span class="updated">' + fmtDate(q.updatedAt) + '</span></td>' +
      '</tr>';
  }

  function renderPagination() {
    var total = state.filtered.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    var p = state.page;
    $('#pageInfo').textContent = total
      ? '第 ' + ((p - 1) * state.pageSize + 1) + '–' + Math.min(p * state.pageSize, total) + ' 条 / 共 ' + total + ' 条'
      : '暂无结果';
    var candidates = [1, 2, 3, p - 1, p, p + 1, pages - 2, pages - 1, pages]
      .filter(function (n) { return n >= 1 && n <= pages; });
    candidates = candidates.filter(function (n, i, arr) { return arr.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
    var parts = ['<button class="page-btn" data-page="' + (p - 1) + '"' + (p === 1 ? ' disabled' : '') + '>‹</button>'];
    candidates.forEach(function (n, i) {
      if (i && n - candidates[i - 1] > 1) parts.push('<span class="page-ellipsis">…</span>');
      parts.push('<button class="page-btn' + (n === p ? ' active' : '') + '" data-page="' + n + '">' + n + '</button>');
    });
    parts.push('<button class="page-btn" data-page="' + (p + 1) + '"' + (p === pages ? ' disabled' : '') + '>›</button>');
    $('#pagination').innerHTML = parts.join('');
  }

  function renderList() {
    var start = (state.page - 1) * state.pageSize;
    var rows = state.filtered.slice(start, start + state.pageSize);
    $('#problemRows').innerHTML = rows.length
      ? rows.map(rowHtml).join('')
      : '<tr class="empty-row"><td colspan="7"><div class="empty-title">没有符合条件的题目</div>试试清除筛选，或新建一道题目</td></tr>';
    $('#resultCount').textContent = state.filtered.length;
    $$('th.sortable').forEach(function (th) {
      var mark = $('.sort-mark', th);
      var on = th.dataset.sort === state.sort;
      mark.classList.toggle('on', on);
      mark.textContent = on ? (state.sortDir === 'asc' ? '↑' : '↓') : '↕';
    });
    renderPagination();
  }

  function renderTagSuggestions() {
    var tags = [];
    state.all.forEach(function (q) { (q.tags || []).forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
    tags.sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
    $('#tagSuggestions').innerHTML = tags.map(function (t) { return '<option value="' + esc(t) + '"></option>'; }).join('');
  }

  /* ---------------- 标签选择器（洛谷风格：分类标签 + 多选，关系为「或」） ---------------- */
  var TAG_TABS = ['全部', '章节', '知识点', '来源'];
  var TAG_ORDER = ['章节', '知识点', '来源'];
  var tagPicker = { open: false, draft: [], tab: '全部', query: '' };

  /* 标签归类：优先用题库自带的 tagGroups（管理员发布时生成），否则按命名规则猜 */
  function tagCategory(t) {
    var g = BANK.tagGroups || {};
    for (var i = 0; i < TAG_ORDER.length; i++) {
      var k = TAG_ORDER[i];
      if (g[k] && g[k].indexOf(t) >= 0) return k;
    }
    var s = String(t);
    if (/^\d{4}$/.test(s)) return '来源';
    if (/(作业|课堂|家庭|复习|期中|期末|测试|考试|卷|周练|限时)/.test(s)) return '来源';
    if (/(NOIP|CSP|NOI\b|IOI|APIO|CTSC|CTS|WC\b|集训|省选|联赛|初赛|复赛|决赛|洛谷|Codeforces|SPOJ|AtCoder|UVA)/i.test(s)) return '来源';
    if (/(的位置关系|的概念|对称性|圆周角|侧面积|扇形|二次函数|概率|频数)/.test(s)) return '章节';
    return '知识点';
  }

  /* 全库标签 + 题数，按题数降序 */
  function tagStat() {
    var m = {};
    state.all.forEach(function (q) {
      (q.tags || []).forEach(function (t) {
        var k = String(t);
        if (!m[k]) m[k] = { name: k, count: 0 };
        m[k].count += 1;
      });
    });
    state.tags.forEach(function (t) {
      if (!m[t]) m[t] = { name: t, count: 0 };
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh-CN');
    });
  }

  function toggleDraftTag(name) {
    var i = tagPicker.draft.indexOf(name);
    if (i >= 0) tagPicker.draft.splice(i, 1); else tagPicker.draft.push(name);
    renderTagPicker();
  }

  function openTagPicker() {
    tagPicker.open = true;
    tagPicker.draft = state.tags.slice();
    tagPicker.tab = '全部';
    tagPicker.query = '';
    renderTagPicker();
    var input = $('#tagPickerSearch');
    if (input) input.focus();
  }

  function closeTagPicker() {
    tagPicker.open = false;
    $('#tagPickerRoot').innerHTML = '';
  }

  function applyTagPicker() {
    state.tags = tagPicker.draft.slice();
    state.page = 1;
    closeTagPicker();
    renderAll();
  }

  function renderTagPicker() {
    if (!tagPicker.open) return;
    var oldBody = $('.tag-picker-body');
    var keepScroll = oldBody ? oldBody.scrollTop : 0;
    var all = tagStat();
    var q = tagPicker.query.trim().toLowerCase();
    var hit = all.filter(function (t) { return !q || t.name.toLowerCase().indexOf(q) >= 0; });

    /* 顶部已选 */
    var selectedHtml = tagPicker.draft.length
      ? tagPicker.draft.map(function (t) {
          return '<button type="button" class="tag-selected" data-tag-remove="' + esc(t) + '">' +
            esc(t) + '<span class="tag-selected-x">×</span></button>';
        }).join('')
      : '<span class="tag-picker-empty">尚未选择标签，点击下方标签即可加入</span>';

    /* 分组内容 */
    var bodyHtml = '';
    var cats = q ? TAG_ORDER.slice() : (tagPicker.tab === '全部' ? TAG_ORDER.slice() : [tagPicker.tab]);
    cats.forEach(function (cat) {
      var list = hit.filter(function (t) { return tagCategory(t.name) === cat; });
      if (!list.length) return;
      bodyHtml += '<div class="tag-group" data-cat="' + esc(cat) + '"><div class="tag-group-title">' + esc(cat) +
        '<span class="tag-group-count">' + list.length + '</span></div><div class="tag-opt-wrap">' +
        list.map(function (t) {
          var on = tagPicker.draft.indexOf(t.name) >= 0;
          return '<button type="button" class="tag-opt' + (on ? ' active' : '') +
            '" data-tag-opt="' + esc(t.name) + '" title="共 ' + t.count + ' 道题">' +
            esc(t.name) + '<span class="tag-opt-count">' + t.count + '</span></button>';
        }).join('') + '</div></div>';
    });
    if (!bodyHtml) {
      bodyHtml = '<div class="tag-picker-none">没有匹配「' + esc(tagPicker.query.trim()) + '」的标签</div>';
    }

    $('#tagPickerRoot').innerHTML =
      '<div class="tag-picker-mask" data-tag-picker-close="1"></div>' +
      '<div class="tag-picker-card" role="dialog" aria-label="选择标签">' +
        '<div class="tag-picker-head"><h3>选择标签</h3>' +
          '<button type="button" class="tag-picker-x" data-tag-picker-close="1" title="关闭">×</button></div>' +
        '<div class="tag-picker-toolbar">' +
          '<div class="tag-picker-tabs">' + TAG_TABS.map(function (tab) {
            return '<button type="button" class="tag-picker-tab' + (tagPicker.tab === tab ? ' active' : '') +
              '" data-tag-tab="' + tab + '">' + tab + '</button>';
          }).join('') + '</div>' +
          '<div class="tag-picker-search">' +
            '<input id="tagPickerSearch" type="search" value="' + esc(tagPicker.query) +
              '" placeholder="搜索全部标签" autocomplete="off">' +
          '</div>' +
        '</div>' +
        '<div class="tag-picker-selected"><span class="tag-picker-selected-label">已选标签（' +
          tagPicker.draft.length + '）</span><div class="tag-picker-selected-box">' + selectedHtml + '</div></div>' +
        '<div class="tag-picker-body">' + bodyHtml + '</div>' +
        '<div class="tag-picker-foot">' +
          '<span class="tag-picker-tip">多选时为「或」关系：命中任一标签即显示</span>' +
          '<span class="flex-spacer"></span>' +
          '<button type="button" class="link-btn" id="tagPickerClear">清空</button>' +
          '<button type="button" class="btn primary small" id="tagPickerOk">确认</button>' +
        '</div>' +
      '</div>';
    var newBody = $('.tag-picker-body');
    if (newBody && keepScroll) newBody.scrollTop = keepScroll;
  }

  function bindTagPickerEvents() {
    $('#tagPickerRoot').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-tag-picker-close]')) { closeTagPicker(); return; }
      var rm = ev.target.closest('[data-tag-remove]');
      if (rm) { toggleDraftTag(rm.dataset.tagRemove); return; }
      var opt = ev.target.closest('[data-tag-opt]');
      if (opt) { toggleDraftTag(opt.dataset.tagOpt); return; }
      var tab = ev.target.closest('[data-tag-tab]');
      if (tab) { tagPicker.tab = tab.dataset.tagTab; tagPicker.query = ''; renderTagPicker(); return; }
      if (ev.target.closest('#tagPickerClear')) { tagPicker.draft = []; renderTagPicker(); return; }
      if (ev.target.closest('#tagPickerOk')) { applyTagPicker(); }
    });
    $('#tagPickerRoot').addEventListener('input', function (ev) {
      if (ev.target.id !== 'tagPickerSearch') return;
      tagPicker.query = ev.target.value;
      var pos = ev.target.selectionStart;
      renderTagPicker();
      var input = $('#tagPickerSearch');
      if (input) { input.focus(); try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
    });
    $('#tagPickerRoot').addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { closeTagPicker(); return; }
      if (ev.target.id !== 'tagPickerSearch' || ev.key !== 'Enter') return;
      ev.preventDefault();
      var q = tagPicker.query.trim().toLowerCase();
      if (!q) return;
      var hit = tagStat().filter(function (t) { return t.name.toLowerCase().indexOf(q) >= 0; });
      var exact = hit.filter(function (t) { return t.name.toLowerCase() === q; })[0];
      if (exact) { toggleDraftTag(exact.name); }
      else if (hit.length === 1) { toggleDraftTag(hit[0].name); }
    });
  }

  function renderAll() {
    applyFilters();
    renderLibraryChips();
    renderSelected();
    renderList();
    renderTagSuggestions();
  }


  /* ---------------- view switching ---------------- */
  var VIEW_TITLES = {
    home: '主页', bank: '题库', lists: '题单广场', listDetail: '题单详情',
    contests: '比赛列表', contestDetail: '比赛详情', problem: '题目详情'
  };
  var VIEW_IDS = {
    home: 'homeView', bank: 'bankView', lists: 'listView', listDetail: 'listDetailView',
    contests: 'contestView', contestDetail: 'contestDetailView', problem: 'problemView'
  };
  function switchView(view, opts) {
    opts = opts || {};
    state.view = view;
    Object.keys(VIEW_IDS).forEach(function (v) {
      var el = $('#' + VIEW_IDS[v]);
      if (el) el.classList.toggle('hidden', v !== view);
    });
    var parent = view === 'listDetail' ? 'lists' : (view === 'contestDetail' ? 'contests' :
      (view === 'problem'
        ? (state.problemFrom === 'listDetail' ? 'lists'
          : state.problemFrom === 'contestDetail' ? 'contests' : state.problemFrom)
        : view));
    $$('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.view === parent);
    });
    $('#topTitle').textContent = VIEW_TITLES[view] || '题目库';
    if (view !== 'bank' && view !== 'problem') { state.contestMode = null; state.listContext = null; }
    if (view === 'home') {
      renderHome();
      if (opts.anchor && $('#' + opts.anchor)) {
        $('#' + opts.anchor).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else if (view === 'lists') {
      renderListPlaza();
    } else if (view === 'listDetail') {
      renderListDetail();
    } else if (view === 'contests') {
      renderContestList();
    } else if (view === 'contestDetail') {
      renderContestDetail();
    } else if (view === 'problem') {
      renderDetail();
    } else {
      if (opts.filter) {
        state.status = opts.filter;
        $('#statusFilter').value = opts.filter;
        state.library = '全部';
      } else {
        state.status = '全部';
        $('#statusFilter').value = '全部';
      }
      renderAll();
    }
    if (!opts.anchor) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderHome() {
    renderCheckin();
    renderStats();
    renderMiniLists();
    renderNotices();
  }

  function renderCheckin() {
    var c = loadCheckin();
    $('#streakDays').textContent = c.streak || 0;
    $('#totalDays').textContent = c.total || 0;
    var checked = c.last === todayKey();
    var btn = $('#btnCheckin');
    btn.textContent = checked ? '今日已打卡 ✓' : '今日打卡';
    btn.disabled = checked;
    var bigs = ['大吉', '中吉', '小吉', '吉'];
    var sum = todayKey().split('-').reduce(function (a, b) { return a + Number(b); }, 0);
    $('#fortuneBig').textContent = bigs[sum % bigs.length];
  }

  function doCheckin() {
    var c = loadCheckin(), today = todayKey();
    if (c.last === today) { toast('今天已经打过卡啦'); return; }
    var y = new Date();
    y.setDate(y.getDate() - 1);
    var yKey = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
    c.streak = (c.last === yKey) ? (c.streak || 0) + 1 : 1;
    c.total = (c.total || 0) + 1;
    c.last = today;
    try { localStorage.setItem('qb_checkin', JSON.stringify(c)); } catch (e) { /* ignore */ }
    renderCheckin();
    toast('打卡成功！连续 ' + c.streak + ' 天');
  }

  function renderStats() {
    var days = [], base = new Date();
    for (var i = 13; i >= 0; i--) {
      var d = new Date(base);
      d.setDate(base.getDate() - i);
      days.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    }
    var counts = {};
    days.forEach(function (k) { counts[k] = 0; });
    loadActivity().forEach(function (a) {
      if (counts[a.d] !== undefined && (a.t === 'passed' || a.t === 'failed')) counts[a.d]++;
    });
    var max = Math.max(1, ...days.map(function (k) { return counts[k]; }));
    var total = days.reduce(function (s, k) { return s + counts[k]; }, 0);
    var plotLeft = 26, plotTop = 12, plotH = 116, plotW = 582, step = plotW / days.length;
    var bw = Math.max(4, step * 0.5);
    var svg = '<svg viewBox="0 0 620 150" xmlns="http://www.w3.org/2000/svg">';
    svg += '<line x1="26" y1="12" x2="608" y2="12" style="stroke:var(--chart-grid)"/>' +
      '<line x1="26" y1="70" x2="608" y2="70" style="stroke:var(--chart-grid)"/>' +
      '<line x1="26" y1="128" x2="608" y2="128" style="stroke:var(--chart-axis)"/>' +
      '<text x="2" y="17" font-size="10" style="fill:var(--chart-label)">' + max + '</text>' +
      '<text x="10" y="132" font-size="10" style="fill:var(--chart-label)">0</text>';
    var cum = 0, pts = [];
    days.forEach(function (k, i) {
      var c = counts[k];
      cum += c;
      var x = plotLeft + i * step + (step - bw) / 2;
      var h = Math.max(1, c / max * plotH);
      svg += '<rect x="' + x.toFixed(1) + '" y="' + (plotTop + plotH - h).toFixed(1) +
        '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" style="fill:var(--chart-bar)"/>';
      pts.push((x + bw / 2).toFixed(1) + ',' + (plotTop + plotH - (total ? cum / total * plotH : 0)).toFixed(1));
      if (i % 3 === 0 || i === 13) {
        svg += '<text x="' + (x + bw / 2).toFixed(1) + '" y="144" font-size="9" style="fill:var(--chart-label)" text-anchor="middle">' + k.slice(5) + '</text>';
      }
    });
    svg += '<polyline points="' + pts.join(' ') + '" fill="none" style="stroke:var(--chart-line)" stroke-width="2"/>';
    if (!total) svg += '<text x="316" y="72" font-size="12" style="fill:var(--chart-label)" text-anchor="middle">暂无练习记录，去题库刷几道题吧</text>';
    svg += '</svg>';
    $('#statsChart').innerHTML = svg;
  }

  function miniHtml(q) {
    return '<div class="mini-item" data-open-code="' + esc(q.code) + '">' +
      '<span class="mini-code">' + esc(q.code) + '</span>' +
      '<span class="mini-title">' + esc(q.title) + '</span></div>';
  }
  function renderMiniLists() {
    var byDate = function (a, b) { return new Date(b.updatedAt) - new Date(a.updatedAt); };
    var failed = state.all.filter(function (q) { return q.status === 'failed'; }).sort(byDate).slice(0, 3);
    var fav = state.all.filter(function (q) { return q.favorite; }).sort(byDate).slice(0, 3);
    $('#failedList').innerHTML = failed.length ? failed.map(miniHtml).join('') : '<div class="mini-empty">暂时没有错题，继续保持</div>';
    $('#favList').innerHTML = fav.length ? fav.map(miniHtml).join('') : '<div class="mini-empty">还没有收藏的题目</div>';
  }

  var NOTICES = [
    ['信息技术考纲 + 考纲思维导图（2026.12）', '<p><a href="xxgk/信息技术考纲.html" target="_blank" rel="noopener"><b>信息技术复习考纲</b></a> —— 按章节整理的考点清单，点击直接在新窗口打开。</p><p><b>考纲思维导图</b>（.xmind 文件，用 XMind 等思维导图软件打开）：</p><ul><li><a href="xxgk/考纲思维导图/01_数据与信息.xmind" download>01 数据与信息</a></li><li><a href="xxgk/考纲思维导图/02_互联网与网络基础.xmind" download>02 互联网与网络基础</a></li><li><a href="xxgk/考纲思维导图/03_物联网-感知与识别.xmind" download>03 物联网 · 感知与识别</a></li><li><a href="xxgk/考纲思维导图/04_物联网-传输平台与系统开发.xmind" download>04 物联网 · 传输平台与系统开发</a></li><li><a href="xxgk/考纲思维导图/05_新兴信息技术.xmind" download>05 新兴信息技术</a></li><li><a href="xxgk/考纲思维导图/06_信息安全与自主可控.xmind" download>06 信息安全与自主可控</a></li><li><a href="xxgk/考纲思维导图/07_综合题高频考点.xmind" download>07 综合题高频考点</a></li></ul>'],
    ['新手必读：只读题库 + 自己的标注', '<p>题库由管理员统一发布，所有人看到的题目都一样，**你无法修改题目本身**。</p><p>但每题都可以标记「已通过 / 尝试但未通过」、收藏，并在右栏「我的标注」里加自己的标签——这些**只保存在你的浏览器里，别人看不到也不会被改**。</p><p>换设备或清浏览器数据前记得点「导出备份」。</p>'],
    ['管理员：如何更新并发布题库', '<p>在网址后加 <code>?admin=1</code> 进入管理模式，可新建、编辑、删除题目/题单/比赛。</p><p>改完后点顶部「发布题库」导出 <code>data.js</code>，用它覆盖网站目录里的同名文件，所有人刷新后就能看到新题库。</p><p>未点「发布题库」前，你的修改只存在本地草稿里，别人看不到。</p>'],
    ['题号命名规则', '<p><b>文化课（whk）</b>：<code>学科名_年级_单元_题目编号</code>。题目编号——作业纸直接写作业纸编号；作业本写「页码+题号」。</p><p><b>竞赛</b>：OI 用 <code>网站名_网站题号</code>（如 <code>LG_P1001</code>）；MO 用 <code>数字_题号</code>（如 <code>1_L1-1</code>=第1本书第1课例题，<code>1_X1-1</code>=习题）；物理竞赛暂不放题。</p><p>阅读理解类题目，文章要用折叠框包起来（见下一条）。</p>'],
    ['Markdown、LaTeX 与折叠框', '<p>行内公式 <code>$x^2$</code>，独立公式 <code>$$x^2$$</code>；常用 <code>**加粗**</code>、<code>- 列表</code>、<code>&gt; 引用</code>、代码块。</p><p>阅读理解折叠文章用 HTML：<code>&lt;details&gt;&lt;summary&gt;展开文章&lt;/summary&gt;文章正文...&lt;/details&gt;</code>，渲染后可点击展开收起。</p><p>图片先粘贴/拖拽到编辑区，再在正文用 <code>![说明](img:图片ID)</code> 引用。</p>']
  ];
  function renderNotices() {
    $('#noticeList').innerHTML = NOTICES.map(function (n, i) {
      return '<button class="notice-item" data-notice="' + i + '">' + esc(n[0]) + '</button>';
    }).join('');
  }
  function openNotice(i) {
    var n = NOTICES[i];
    $('#modalRoot').innerHTML = '<div class="modal-mask" id="noticeMask"><div class="modal">' +
      '<div class="modal-head"><h2>' + esc(n[0]) + '</h2><button class="modal-x" id="btnCloseNotice">×</button></div>' +
      '<div class="modal-body md-body">' + n[1] + '</div>' +
      '<div class="modal-foot"><span class="flex-spacer"></span><button class="btn primary" id="btnNoticeOk">知道了</button></div>' +
      '</div></div>';
    $('#btnCloseNotice').addEventListener('click', closeModal);
    $('#btnNoticeOk').addEventListener('click', closeModal);
    $('#noticeMask').addEventListener('click', function (e) { if (e.target === $('#noticeMask')) closeModal(); });
  }

  var bannerIndex = 0, bannerTimer = null;
  function setBanner(i) {
    bannerIndex = i;
    $$('.banner-slide').forEach(function (s, idx) { s.classList.toggle('active', idx === i); });
    $$('.banner-dot').forEach(function (d, idx) { d.classList.toggle('active', idx === i); });
  }
  function startBanner() {
    $('#bannerDots').innerHTML = [0, 1, 2].map(function (i) {
      return '<button class="banner-dot' + (i === 0 ? ' active' : '') + '" data-banner="' + i + '" title="第' + (i + 1) + '张"></button>';
    }).join('');
    clearInterval(bannerTimer);
    bannerTimer = setInterval(function () { setBanner((bannerIndex + 1) % 3); }, 5000);
  }

  function doJump() {
    var code = $('#jumpCode').value.trim();
    if (!code) { toast('请输入题号'); return; }
    var q = state.all.filter(function (x) { return x.code.toLowerCase() === code.toLowerCase(); })[0];
    if (!q) {
      $('#jumpHint').textContent = '没有找到该题号，可以先到题库搜索';
      toast('未找到该题号');
      return;
    }
    $('#jumpHint').textContent = '';
    switchView('bank');
    openDetail(q.id);
  }

  /* ---------------- lists (题单广场) ---------------- */
  function findQuestionByCode(code) {
    return state.all.filter(function (q) { return q.code === code; })[0] || null;
  }
  function listProgress(list) {
    var total = list.codes.length;
    var done = list.codes.filter(function (code) {
      var q = findQuestionByCode(code);
      return q && q.status === 'passed';
    }).length;
    return { done: done, total: total, pct: total ? Math.round(done * 100 / total) : 0 };
  }
  function progressRing(pct) {
    var r = 18, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return '<svg viewBox="0 0 44 44" width="44" height="44">' +
      '<circle cx="22" cy="22" r="' + r + '" fill="none" stroke="#e6eef4" stroke-width="4"/>' +
      '<circle cx="22" cy="22" r="' + r + '" fill="none" stroke="#2387d1" stroke-width="4" ' +
      'stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" ' +
      'stroke-linecap="round" transform="rotate(-90 22 22)"/>' +
      '<text x="22" y="26" text-anchor="middle" font-size="10" fill="#4a6577">' + pct + '%</text></svg>';
  }
  /* 题单搜索：名称 / 编号 / 作者 / 简介 / 内含题目（题号、标题、标签） */
  function listHaystack(l) {
    var parts = [l.code, l.title, l.author, l.category, l.type, l.description || ''];
    (l.codes || []).forEach(function (code) {
      parts.push(code);
      var q = findQuestionByCode(code);
      if (q) parts.push(q.title, (q.tags || []).join(' '));
    });
    return parts.join(' ').toLowerCase();
  }

  function renderListPlaza() {
    var cats = [
      ['入门基础', '从零开始，按部就班', 'blue'],
      ['进阶提升', '巩固知识，查漏补缺', 'teal'],
      ['算法专项', '专题突破，刻意练习', 'green'],
      ['我的题单', '自己整理，随时取用', 'amber']
    ];
    $('#listCategoryCards').innerHTML = cats.map(function (c) {
      return '<button class="plaza-cat ' + c[2] + (state.listCategory === c[0] ? ' active' : '') +
        '" data-list-cat="' + esc(c[0]) + '"><b>' + esc(c[0]) + '</b><span>' + esc(c[1]) + '</span></button>';
    }).join('');
    var tabs = ['全部', '入门', '进阶', '算法', '我的题单'];
    $('#listTabs').innerHTML = tabs.map(function (t) {
      return '<button class="list-tab' + (state.listCategory === t ? ' active' : '') +
        '" data-list-tab="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('') + '<button class="btn primary small" id="btnNewList">＋ 新建题单</button>';

    var kw = state.listKeyword.trim().toLowerCase();
    var lists = state.lists.filter(function (l) {
      return state.listCategory === '全部' || l.category === state.listCategory;
    });
    if (kw) lists = lists.filter(function (l) { return listHaystack(l).indexOf(kw) >= 0; });

    $('#listCount').textContent = lists.length;
    var clearBtn = $('#btnClearListSearch');
    if (clearBtn) clearBtn.classList.toggle('hidden', !kw);

    $('#listCards').innerHTML = lists.length ? lists.map(function (l) {
      var p = listProgress(l);
      return '<button class="list-card" data-open-list="' + esc(l.id) + '">' +
        '<div class="list-card-num">#' + esc(l.code) + '</div>' +
        '<div class="list-card-title">' + esc(l.title) + '</div>' +
        '<div class="list-card-foot"><span>👤 ' + esc(l.author) + '</span><span>♡ ' + l.favorites.toLocaleString() + '</span></div>' +
        '<div class="list-card-ring">' + progressRing(p.pct) + '<span>' + p.done + '/' + p.total + ' 已通过</span></div>' +
        '</button>';
    }).join('')
      : '<div class="empty-note">' + (kw
        ? '没有匹配「' + esc(state.listKeyword.trim()) + '」的题单，换个关键词试试。'
        : '这个分类下还没有题单，点「新建题单」创建一个。') + '</div>';
  }

  /* 题单内题目行（可被搜索过滤） */
  function listProblemRowHtml(code) {
    var q = findQuestionByCode(code);
    var mark = q && q.status === 'passed' ? '<span class="mark-pass">✓</span>'
      : (q && q.status === 'failed' ? '<span class="mark-fail">✗</span>' : '<span class="mark-none">—</span>');
    var tags = q ? (q.tags || []).map(function (t) {
      return '<button class="problem-tag detail-tag" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('') : '';
    var pct = q && q.status === 'passed' ? 100 : 0;
    return '<tr><td class="td-center">' + mark + '</td>' +
      '<td class="td-code">' + esc(code) + '</td>' +
      '<td>' + (q ? '<button class="table-link" data-open-code="' + esc(code) + '">' + esc(q.title) + '</button>' : '<span class="muted">题目已删除</span>') + '</td>' +
      '<td>' + tags + '</td>' +
      '<td class="td-center"><span class="diff-badge ' + esc(q ? q.difficulty : '未评级') + '">' + esc(q ? q.difficulty : '—') + '</span></td>' +
      '<td class="td-center"><div class="mini-bar"><i style="width:' + pct + '%"></i></div></td></tr>';
  }

  function renderListProblemRows() {
    var l = state.lists.filter(function (x) { return x.id === state.listId; })[0];
    var tbody = $('#listProblemRows');
    if (!l || !tbody) return;
    var kw = state.listProblemKeyword.trim().toLowerCase();
    var codes = l.codes.filter(function (code) {
      if (!kw) return true;
      var q = findQuestionByCode(code);
      var hay = code + ' ' + (q ? q.title + ' ' + (q.tags || []).join(' ') : '');
      return hay.toLowerCase().indexOf(kw) >= 0;
    });
    tbody.innerHTML = codes.length ? codes.map(listProblemRowHtml).join('')
      : '<tr><td colspan="6" class="empty-note">本单没有匹配「' + esc(state.listProblemKeyword.trim()) + '」的题目</td></tr>';
    var info = $('#listProblemCount');
    if (info) {
      info.textContent = kw ? '匹配 ' + codes.length + ' / ' + l.codes.length + ' 题' : '共 ' + l.codes.length + ' 题';
    }
  }

  function renderListDetail() {
    var l = state.lists.filter(function (x) { return x.id === state.listId; })[0];
    if (!l) { switchView('lists'); return; }
    var p = listProgress(l);
    var intro = l.description.trim() ? '' : '<div class="solution-empty">（题单简介为空，点「编辑题单」补充）</div>';
    $('#listDetailRoot').innerHTML =
      '<div class="page-crumb"><button class="crumb-link" data-back="lists">题单广场</button>' +
      '<span class="crumb-sep">/</span><span class="crumb-code">' + esc(l.title) + '</span></div>' +
      '<div class="problem-hero"><div class="problem-hero-inner">' +
      '<div class="problem-heading"><div class="problem-title">' + esc(l.title) + '</div>' +
      '<div class="problem-stats"><div class="stat-cell"><span>题数</span><b>' + l.codes.length + '</b></div>' +
      '<div class="stat-cell"><span>收藏人数</span><b>' + l.favorites.toLocaleString() + '</b></div></div></div>' +
      '<div class="problem-nav"><div class="problem-tabs">' +
      '<button class="problem-tab' + (state.listTab === 'intro' ? ' active' : '') + '" data-list-tab-detail="intro">题单简介</button>' +
      '<button class="problem-tab' + (state.listTab === 'problems' ? ' active' : '') + '" data-list-tab-detail="problems">题目列表</button>' +
      '</div><div class="problem-hero-actions">' +
      '<button class="btn ghost small" id="btnFavList">' + (l.favorite ? '★ 已收藏' : '☆ 收藏题单') + '</button>' +
      '<button class="btn primary small" id="btnEditList">编辑题单</button></div></div></div></div>' +
      '<div class="page-body"><div class="problem-main">' +
      '<div class="problem-panel' + (state.listTab === 'intro' ? '' : ' hidden') + '" id="listPanelIntro">' +
      '<div class="problem-section-card"><div class="problem-section-head"><h3>题单简介</h3></div>' +
      '<div class="problem-section-body"><div id="listIntro"></div>' + intro + '</div></div></div>' +
      '<div class="problem-panel' + (state.listTab === 'problems' ? '' : ' hidden') + '" id="listPanelProblems">' +
      '<div class="problem-section-card">' +
      '<div class="list-problem-search">' +
      '<div class="search-wrap"><input id="listProblemSearch" class="control text-control" placeholder="搜索本单题目：题号、标题或标签" value="' + esc(state.listProblemKeyword) + '">' +
      '<span class="search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg></span></div>' +
      '<span class="result-text" id="listProblemCount"></span></div>' +
      '<table class="problem-table list-problem-table"><thead><tr>' +
      '<th class="col-mark"></th><th class="col-num2">题号</th><th>题目标题</th><th>标签</th>' +
      '<th class="col-diff">难度</th><th class="col-master">掌握度</th></tr></thead><tbody id="listProblemRows"></tbody></table></div></div>' +
      '</div><aside class="problem-side">' +
      '<div class="info-card"><div class="info-row"><span>题单编号</span><b class="info-code">' + esc(l.code) + '</b></div>' +
      '<div class="info-row"><span>创建者</span><b>' + esc(l.author) + '</b></div>' +
      '<div class="info-row"><span>题单类型</span><b>' + esc(l.type) + '</b></div></div>' +
      '<div class="info-card"><div class="info-card-title">我通过的题目</div>' +
      '<div class="progress-line"><b>' + p.done + '</b> / ' + p.total + '</div>' +
      '<div class="wide-bar"><i style="width:' + p.pct + '%"></i></div></div>' +
      '</aside></div>';
    if (l.description.trim()) $('#listIntro').appendChild(renderMarkdown(l.description, []));
    renderListProblemRows();
  }

  function openListEditor(id) {
    if (!requireAdmin()) return;
    var l = id ? state.lists.filter(function (x) { return x.id === id; })[0] : null;
    var codes = l ? l.codes.slice() : [];
    var maxCode = state.lists.reduce(function (m, x) { return Math.max(m, Number(x.code) || 0); }, 99);
    $('#modalRoot').innerHTML =
      '<div class="modal-mask" id="listEditorMask"><div class="modal" id="listEditorModal">' +
      '<div class="modal-head"><h2>' + (l ? '编辑题单' : '新建题单') + '</h2>' +
      '<button class="modal-x" id="btnCloseListEditor">×</button></div>' +
      '<div class="modal-body"><div class="form-grid">' +
      '<div class="form-item full"><label class="form-label">题单名称 <span class="req">*</span></label><input id="leTitle" value="' + esc(l ? l.title : '') + '" placeholder="例如：[入门1] 顺序结构"></div>' +
      '<div class="form-item"><label class="form-label">题单编号</label><input id="leCode" value="' + esc(l ? l.code : String(maxCode + 1)) + '"></div>' +
      '<div class="form-item"><label class="form-label">分类</label><select id="leCategory">' +
      ['入门', '进阶', '算法', '我的题单'].map(function (c) {
        return '<option' + (l && l.category === c ? ' selected' : '') + '>' + c + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-item full"><label class="form-label">类型</label><select id="leType">' +
      ['官方题单', '用户题单', '我的题单'].map(function (c) {
        return '<option' + (l && l.type === c ? ' selected' : '') + '>' + c + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-item full"><label class="form-label">题单简介（Markdown）</label><textarea id="leDesc" class="md-textarea" style="min-height:100px">' + esc(l ? l.description : '') + '</textarea></div>' +
      '<div class="form-item full"><label class="form-label">包含题目（勾选）</label><div class="picker">' +
      (state.all.length ? state.all.map(function (q) {
        return '<label class="picker-item"><input type="checkbox" value="' + esc(q.code) + '"' +
          (codes.indexOf(q.code) >= 0 ? ' checked' : '') + '><span class="picker-code">' + esc(q.code) + '</span>' + esc(q.title) + '</label>';
      }).join('') : '<span class="muted">还没有题目，先去题库新建</span>') + '</div></div>' +
      '</div></div><div class="modal-foot">' +
      (l ? '<button class="btn danger" id="btnDeleteList">删除题单</button>' : '') +
      '<span class="flex-spacer"></span><button class="btn ghost" id="btnCancelListEditor">取消</button>' +
      '<button class="btn primary" id="btnSaveList">保存题单</button></div></div></div>';
    $('#btnCloseListEditor').addEventListener('click', closeModal);
    $('#btnCancelListEditor').addEventListener('click', closeModal);
    $('#btnSaveList').addEventListener('click', async function () {
      var title = $('#leTitle').value.trim();
      if (!title) { toast('请填写题单名称'); return; }
      var obj = normalizeList({
        id: l ? l.id : uid(), code: $('#leCode').value.trim() || String(maxCode + 1),
        title: title, category: $('#leCategory').value, type: $('#leType').value,
        author: l ? l.author : '我', description: $('#leDesc').value,
        codes: $$('.picker input:checked', $('#listEditorModal')).map(function (x) { return x.value; }),
        favorites: l ? l.favorites : 0, favorite: l ? l.favorite : false,
        createdAt: l ? l.createdAt : new Date().toISOString()
      });
      var idx = state.lists.findIndex(function (x) { return x.id === obj.id; });
      if (idx >= 0) state.lists[idx] = obj; else state.lists.push(obj);
      await putRecord(LIST_STORE, obj);
      state.listId = obj.id; closeModal(); switchView('listDetail'); markDirty();
      toast(l ? '题单已保存' : '题单已创建');
    });
    if (l) $('#btnDeleteList').addEventListener('click', async function () {
      if (!window.confirm('确定删除题单「' + l.title + '」？')) return;
      state.lists = state.lists.filter(function (x) { return x.id !== l.id; });
      delete personal.listFavs[l.id]; savePersonal();
      await deleteRecord(LIST_STORE, l.id);
      closeModal(); switchView('lists'); markDirty(); toast('题单已删除');
    });
  }

  /* ---------------- contests (比赛) ---------------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function toLocalInput(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function contestState(c) {
    var now = Date.now();
    if (now < new Date(c.startAt).getTime()) return 'upcoming';
    if (now > new Date(c.endAt).getTime()) return 'ended';
    return 'running';
  }
  function contestStateText(c) {
    return { upcoming: '未开始', running: '进行中', ended: '已结束' }[contestState(c)];
  }
  function contestCountdown(c) {
    var st = contestState(c);
    var target = st === 'upcoming' ? new Date(c.startAt) : new Date(c.endAt);
    var ms = Math.max(0, target.getTime() - Date.now());
    var d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000);
    var m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000);
    return (st === 'upcoming' ? '距开始还有 ' : '距结束还有 ') + d + ' 天 ' + pad2(h) + ' 小时 ' + pad2(m) + ' 分 ' + pad2(s) + ' 秒';
  }
  function contestDuration(c) {
    var h = (new Date(c.endAt) - new Date(c.startAt)) / 3600000;
    return (Math.round(h * 100) / 100).toFixed(2) + 'h';
  }
  function contestBadges(c) {
    return '<span class="contest-badge series-' + esc(c.series) + '">' + esc(c.series) + '</span>' +
      '<span class="contest-badge cat">' + esc(c.category) + '</span>' +
      (c.rated ? '<span class="contest-badge rated">Rated</span>' : '');
  }
  function renderContestList() {
    $('#contestCategoryChips').innerHTML = ['全部', '官方比赛', '团队公开赛', '个人公开赛', '重现赛'].map(function (c) {
      return '<button class="subject-chip' + (state.contestFilter.category === c ? ' active' : '') +
        '" data-contest-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    $('#contestSeriesChips').innerHTML = ['全部', 'OI', 'ICPC', '乐多', 'IOI'].map(function (c) {
      return '<button class="subject-chip' + (state.contestFilter.series === c ? ' active' : '') +
        '" data-contest-series="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    var list = state.contests.filter(function (c) {
      return (state.contestFilter.category === '全部' || c.category === state.contestFilter.category) &&
        (state.contestFilter.series === '全部' || c.series === state.contestFilter.series) &&
        (!state.contestFilter.keyword || c.title.toLowerCase().indexOf(state.contestFilter.keyword.toLowerCase()) >= 0);
    });
    $('#contestCount').textContent = list.length;
    $('#contestRows').innerHTML = list.length ? list.map(function (c) {
      var st = contestState(c);
      return '<button class="contest-row" data-open-contest="' + esc(c.id) + '">' +
        '<span class="contest-dot ' + st + '"></span>' +
        '<span class="contest-row-main"><b>' + esc(c.title) + '</b>' +
        '<span class="contest-row-time">' + formatTime(c.startAt) + ' ~ ' + formatTime(c.endAt) + '</span></span>' +
        '<span class="contest-row-badges">' + contestBadges(c) + '</span>' +
        '<span class="contest-row-organizer">' + esc(c.organizer) + '</span>' +
        '<span class="contest-row-num">' + c.participants.toLocaleString() + ' 人参加</span></button>';
    }).join('') : '<div class="empty-note">没有符合条件的比赛</div>';
  }
  function contestScore(c) {
    var total = 0;
    c.problems.forEach(function (p) {
      if (c.results[p.letter] === 'passed') total += p.score;
    });
    return total;
  }
  function renderContestDetail() {
    var c = state.contests.filter(function (x) { return x.id === state.contestId; })[0];
    if (!c) { switchView('contests'); return; }
    var st = contestState(c);
    var desc = c.description.trim() ? '' : '<div class="solution-empty">（比赛说明为空）</div>';
    var problems = c.problems.map(function (p) {
      var q = findQuestionByCode(p.code);
      var res = c.results[p.letter];
      var mark = res === 'passed' ? '<span class="mark-pass">✓</span>'
        : (res === 'failed' ? '<span class="mark-fail">✗</span>' : '<span class="mark-none">—</span>');
      return '<tr><td class="td-center">' + mark + '</td><td class="td-code">' + esc(p.letter) + '</td>' +
        '<td class="td-center">' + p.score + '</td><td>' +
        (q ? '<button class="table-link" data-open-contest-problem="' + esc(c.id) + '|' + esc(p.letter) + '">' + esc(q.title) + '</button>' : '<span class="muted">题目已删除</span>') +
        '</td><td class="td-center">' + (res === 'passed' ? p.score : 0) + '</td></tr>';
    }).join('');
    var rankRows = '<tr><td class="td-center">#1</td><td><b>我</b>' + (c.registered ? '' : ' <span class="muted">（未报名）</span>') +
      '</td><td class="td-center">' + (c.registered ? contestScore(c) : 0) + '</td></tr>';
    $('#contestDetailRoot').innerHTML =
      '<div class="page-crumb"><button class="crumb-link" data-back="contests">比赛列表</button>' +
      '<span class="crumb-sep">/</span><span class="crumb-code">' + esc(c.title) + '</span> 🏆</div>' +
      '<div class="problem-hero"><div class="problem-hero-inner">' +
      '<div class="problem-heading"><div class="problem-title">' + esc(c.title) + ' 🏆</div>' +
      '<div class="problem-stats"><div class="stat-cell"><span>题数</span><b>' + c.problems.length + '</b></div>' +
      '<div class="stat-cell"><span>参赛人数</span><b>' + (c.participants + (c.registered ? 1 : 0)).toLocaleString() + '</b></div></div></div>' +
      '<div class="problem-nav"><div class="problem-tabs">' +
      [['desc', '比赛说明'], ['problems', '题目列表'], ['rank', '排行榜']].map(function (t) {
        return '<button class="problem-tab' + (state.contestTab === t[0] ? ' active' : '') +
          '" data-contest-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div><div class="problem-hero-actions">' +
      '<button class="btn ghost small" id="btnEditContest">编辑比赛</button></div></div></div></div>' +
      '<div class="page-body"><div class="problem-main">' +
      '<div class="problem-panel' + (state.contestTab === 'desc' ? '' : ' hidden') + '" id="contestPanelDesc">' +
      '<div class="problem-section-card"><div class="problem-section-body"><div id="contestDesc"></div>' + desc + '</div></div></div>' +
      '<div class="problem-panel' + (state.contestTab === 'problems' ? '' : ' hidden') + '" id="contestPanelProblems">' +
      '<div class="problem-section-card"><table class="problem-table"><thead><tr><th class="col-mark"></th><th class="col-num2">题号</th>' +
      '<th class="col-diff">满分</th><th>题目</th><th class="col-diff">我的得分</th></tr></thead><tbody>' +
      (problems || '<tr><td colspan="5" class="empty-note">比赛还没有题目</td></tr>') + '</tbody></table></div>' +
      '<div class="problem-section-card qa-card"><div class="problem-section-head"><h3>答疑 / 公告</h3></div>' +
      '<div class="solution-empty">暂无答疑 / 公告</div></div></div>' +
      '<div class="problem-panel' + (state.contestTab === 'rank' ? '' : ' hidden') + '" id="contestPanelRank">' +
      '<div class="problem-section-card"><div class="problem-section-head"><h3>排行榜</h3>' +
      '<span class="flex-spacer"></span><span class="section-note">本地模式仅显示你的成绩</span></div>' +
      '<table class="problem-table"><thead><tr><th class="col-diff">名次</th><th>参赛者</th><th class="col-diff">总分</th></tr></thead>' +
      '<tbody>' + rankRows + '</tbody></table></div></div>' +
      '</div><aside class="problem-side">' +
      '<div class="info-card contest-status-card"><div class="contest-state ' + st + '">' + contestStateText(c) + '</div>' +
      '<div class="countdown">' + (st === 'ended' ? '比赛已结束，成绩已结算' : contestCountdown(c)) + '</div>' +
      '<button class="btn ' + (c.registered ? 'ghost' : 'primary') + ' small" id="btnRegister">' +
      (c.registered ? '已报名 ✓' : '报名') + '</button></div>' +
      '<div class="info-card"><div class="info-row"><span>比赛编号</span><b class="info-code">' + esc(c.code) + '</b></div>' +
      '<div class="info-row"><span>举办者</span><b>' + esc(c.organizer) + '</b></div>' +
      '<div class="info-row"><span>比赛类型</span><b>' + contestBadges(c) + '</b></div>' +
      '<div class="info-row"><span>开始时间</span><b>' + formatTime(c.startAt) + '</b></div>' +
      '<div class="info-row"><span>结束时间</span><b>' + formatTime(c.endAt) + '</b></div>' +
      '<div class="info-row"><span>比赛时长</span><b>' + contestDuration(c) + '</b></div></div>' +
      '<div class="info-card"><div class="info-card-title">我的成绩</div>' +
      '<div class="progress-line"><b>' + (c.registered ? contestScore(c) : 0) + '</b> / ' +
      c.problems.reduce(function (s, p) { return s + p.score; }, 0) + ' 分</div>' +
      '<div class="wide-bar"><i style="width:' + Math.round(contestScore(c) / Math.max(1, c.problems.reduce(function (s, p) { return s + p.score; }, 0)) * 100) + '%"></i></div></div>' +
      '</aside></div>';
    if (c.description.trim()) $('#contestDesc').appendChild(renderMarkdown(c.description, []));
  }

  function openContestEditor(id) {
    if (!requireAdmin()) return;
    var c = id ? state.contests.filter(function (x) { return x.id === id; })[0] : null;
    var maxCode = state.contests.reduce(function (m, x) { return Math.max(m, Number(x.code) || 0); }, 373990);
    var selected = {};
    if (c) c.problems.forEach(function (p) { selected[p.code] = true; });
    $('#modalRoot').innerHTML =
      '<div class="modal-mask" id="contestEditorMask"><div class="modal" id="contestEditorModal">' +
      '<div class="modal-head"><h2>' + (c ? '编辑比赛' : '新建比赛') + '</h2>' +
      '<button class="modal-x" id="btnCloseContestEditor">×</button></div>' +
      '<div class="modal-body"><div class="form-grid">' +
      '<div class="form-item full"><label class="form-label">比赛名称 <span class="req">*</span></label><input id="ceTitle" value="' + esc(c ? c.title : '') + '" placeholder="例如：周末练习赛"></div>' +
      '<div class="form-item"><label class="form-label">比赛编号</label><input id="ceCode" value="' + esc(c ? c.code : String(maxCode + 1)) + '"></div>' +
      '<div class="form-item"><label class="form-label">举办者</label><input id="ceOrganizer" value="' + esc(c ? c.organizer : '我') + '"></div>' +
      '<div class="form-item"><label class="form-label">比赛分类</label><select id="ceCategory">' +
      ['官方比赛', '团队公开赛', '个人公开赛', '重现赛'].map(function (x) {
        return '<option' + (c && c.category === x ? ' selected' : '') + '>' + x + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-item"><label class="form-label">比赛系列</label><select id="ceSeries">' +
      ['OI', 'ICPC', '乐多', 'IOI'].map(function (x) {
        return '<option' + (c && c.series === x ? ' selected' : '') + '>' + x + '</option>';
      }).join('') + '</select></div>' +
      '<div class="form-item"><label class="form-label">开始时间</label><input id="ceStart" type="datetime-local" value="' + esc(c ? toLocalInput(c.startAt) : toLocalInput(isoOffset(1))) + '"></div>' +
      '<div class="form-item"><label class="form-label">结束时间</label><input id="ceEnd" type="datetime-local" value="' + esc(c ? toLocalInput(c.endAt) : toLocalInput(isoOffset(3))) + '"></div>' +
      '<div class="form-item full"><label class="form-label">比赛说明（Markdown）</label><textarea id="ceDesc" class="md-textarea" style="min-height:100px">' + esc(c ? c.description : '') + '</textarea></div>' +
      '<div class="form-item full"><label class="form-label">比赛题目（勾选后按 A、B、C… 编号，每题 100 分）</label><div class="picker">' +
      (state.all.length ? state.all.map(function (q) {
        return '<label class="picker-item"><input type="checkbox" value="' + esc(q.code) + '"' +
          (selected[q.code] ? ' checked' : '') + '><span class="picker-code">' + esc(q.code) + '</span>' + esc(q.title) + '</label>';
      }).join('') : '<span class="muted">还没有题目，先去题库新建</span>') + '</div></div>' +
      '</div></div><div class="modal-foot">' +
      (c ? '<button class="btn danger" id="btnDeleteContest">删除比赛</button>' : '') +
      '<span class="flex-spacer"></span><button class="btn ghost" id="btnCancelContestEditor">取消</button>' +
      '<button class="btn primary" id="btnSaveContest">保存比赛</button></div></div></div>';
    $('#btnCloseContestEditor').addEventListener('click', closeModal);
    $('#btnCancelContestEditor').addEventListener('click', closeModal);
    $('#btnSaveContest').addEventListener('click', async function () {
      var title = $('#ceTitle').value.trim();
      if (!title) { toast('请填写比赛名称'); return; }
      var start = new Date($('#ceStart').value).toISOString();
      var end = new Date($('#ceEnd').value).toISOString();
      if (isNaN(new Date(start).getTime()) || isNaN(new Date(end).getTime())) { toast('请填写开始和结束时间'); return; }
      var codes = $$('.picker input:checked', $('#contestEditorModal')).map(function (x) { return x.value; });
      var oldResults = c ? c.results : {};
      var results = {};
      codes.forEach(function (code, i) {
        var letter = String.fromCharCode(65 + i);
        var old = c ? c.problems.filter(function (p) { return p.code === code; })[0] : null;
        if (old && oldResults[old.letter]) results[letter] = oldResults[old.letter];
      });
      var obj = normalizeContest({
        id: c ? c.id : uid(), code: $('#ceCode').value.trim() || String(maxCode + 1),
        title: title, category: $('#ceCategory').value, series: $('#ceSeries').value,
        organizer: $('#ceOrganizer').value.trim() || '我', description: $('#ceDesc').value,
        startAt: start, endAt: end, rated: $('#ceSeries').value === 'OI',
        participants: c ? c.participants : 0, registered: c ? c.registered : false,
        results: results, createdAt: c ? c.createdAt : new Date().toISOString(),
        problems: codes.map(function (code, i) {
          return { letter: String.fromCharCode(65 + i), code: code, score: 100 };
        })
      });
      var idx = state.contests.findIndex(function (x) { return x.id === obj.id; });
      if (idx >= 0) state.contests[idx] = obj; else state.contests.push(obj);
      await putRecord(CONTEST_STORE, obj);
      state.contestId = obj.id; closeModal(); switchView('contestDetail'); markDirty();
      toast(c ? '比赛已保存' : '比赛已创建');
    });
    if (c) $('#btnDeleteContest').addEventListener('click', async function () {
      if (!window.confirm('确定删除比赛「' + c.title + '」？')) return;
      state.contests = state.contests.filter(function (x) { return x.id !== c.id; });
      delete personal.contestReg[c.id]; delete personal.contestResults[c.id]; savePersonal();
      await deleteRecord(CONTEST_STORE, c.id);
      closeModal(); switchView('contests'); markDirty(); toast('比赛已删除');
    });
  }

  /* ---------------- detail (洛谷风格题目页) ---------------- */
  function closeModal() { $('#modalRoot').innerHTML = ''; }

  /* 关闭整页题目，返回来源视图 */
  function closeProblem(target) {
    $('#problemRoot').innerHTML = '';
    state.selectedId = null;
    state.contestMode = null;
    state.listContext = null;
    switchView(target || state.problemFrom || 'bank');
  }

  function openDetail(id, opts) {
    var q = state.all.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    opts = opts || {};
    if (state.view !== 'problem') state.problemFrom = state.view;
    state.selectedId = id;
    state.detailTab = 'statement';
    state.contestMode = opts.contestId
      ? { contestId: opts.contestId, letter: opts.letter } : null;
    state.listContext = opts.listId ? { listId: opts.listId } : null;
    if (opts.contestId) state.contestId = opts.contestId;
    if (opts.listId) state.listId = opts.listId;
    switchView('problem');
  }

  function statusLabel(status) {
    return { passed: '已通过', failed: '未通过', none: '未提交' }[status] || '未提交';
  }

  function sourceLabel(q) {
    if (q.source) return q.source;
    var p = parseCode(q.code);
    if (p.grade && p.unit && p.source) return q.subject + ' · ' + p.grade + ' ' + p.unit + ' ' + p.source;
    if (q.kind === 'info' && q.link) {
      try { return new URL(q.link).hostname.replace(/^www\./, ''); } catch (e) { return '原题链接'; }
    }
    return '—';
  }

  function renderDetail() {
    var q = state.all.filter(function (x) { return x.id === state.selectedId; })[0];
    if (!q) return;
    var cm = state.contestMode;
    var contest = cm ? state.contests.filter(function (x) { return x.id === cm.contestId; })[0] : null;
    var cmStatus = contest ? (contest.results[cm.letter] || 'none') : q.status;
    var cmProblem = contest ? contest.problems.filter(function (p) { return p.letter === cm.letter; })[0] : null;
    var list = state.listContext
      ? state.lists.filter(function (x) { return x.id === state.listContext.listId; })[0] : null;
    /* 比赛模式下彻底移除可能影响公平性的信息与入口 */
    var hasSolution = !contest && !!q.solution.trim();
    var tagHtml = (q.tags || []).map(function (t) {
      return '<button class="problem-tag detail-tag" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('') || '<span class="muted">暂无标签</span>';
    var myTagHtml = (q.myTags || []).map(function (t, i) {
      return '<span class="my-tag-chip">' + esc(t) +
        '<button class="my-tag-del" data-my-tag-del="' + i + '" title="删除">×</button></span>';
    }).join('') || '<span class="muted">还没有个人标注</span>';
    var myTagCardHtml = contest ? '' :
      '<div class="info-card"><div class="info-card-title">我的标注 <span class="card-sub">仅自己可见</span></div>' +
      '<div class="tag-box" id="myTagBox">' + myTagHtml + '</div>' +
      '<input id="myTagInput" class="my-tag-input" placeholder="输入标注后回车（如：重点/易错）" maxlength="30">' +
      '</div>';
    var linkHtml = !contest && q.kind === 'info' && q.link
      ? '<div class="problem-link-row"><a class="detail-link" href="' + esc(safeUrl(q.link)) +
        '" target="_blank" rel="noopener">前往原题 ↗</a><span class="link-host">' + esc(sourceLabel(q)) + '</span></div>' : '';
    var statPairs = [
      ['学科', q.subject],
      ['状态', statusLabel(cmStatus)],
      ['最近更新', fmtDate(q.updatedAt)]
    ];
    if (!contest) statPairs.splice(2, 0, ['标签', (q.tags || []).length]);
    var statsHtml = statPairs.map(function (s) {
      return '<div class="stat-cell"><span>' + esc(s[0]) + '</span><b>' + esc(s[1]) + '</b></div>';
    }).join('');
    var statusPills = [['none', '未提交'], ['failed', '未通过'], ['passed', '已通过']].map(function (s) {
      return '<button class="status-pill ' + s[0] + (cmStatus === s[0] ? ' active' : '') +
        '" data-set-status="' + s[0] + '">' + s[1] + '</button>';
    }).join('');
    var crumbHtml = contest
      ? '<div class="problem-crumb"><button class="crumb-link" id="btnBackBank">比赛列表</button>' +
        '<span class="crumb-sep">/</span><button class="crumb-link" id="btnBackContest">' + esc(contest.title) +
        '</button><span class="crumb-sep">/</span><span class="crumb-code">' + esc(cm.letter) + '</span>' +
        '<span class="flex-spacer"></span><button class="modal-x" id="btnCloseDetail" title="关闭">×</button></div>'
      : list
        ? '<div class="problem-crumb"><button class="crumb-link" id="btnBackBank">题单广场</button>' +
          '<span class="crumb-sep">/</span><button class="crumb-link" id="btnBackList">' + esc(list.title) +
          '</button><span class="crumb-sep">/</span><span class="crumb-code">' + esc(q.code) + '</span>' +
          '<span class="flex-spacer"></span><button class="modal-x" id="btnCloseDetail" title="关闭">×</button></div>'
        : '<div class="problem-crumb"><button class="crumb-link" id="btnBackBank">题库</button>' +
          '<span class="crumb-sep">/</span><span class="crumb-code">' + esc(q.code) + '</span>' +
          '<span class="flex-spacer"></span><button class="modal-x" id="btnCloseDetail" title="关闭">×</button></div>';
    /* 选择/填空作答区：仅非比赛模式、且有标准答案的题显示 */
    var canAnswer = !contest && (q.qtype === 'choice' || q.qtype === 'fill') && (q.answer || []).length;
    var answerCardHtml = '';
    if (canAnswer) {
      var saved = q.myAnswer && Array.isArray(q.myAnswer.values) ? q.myAnswer.values : [];
      var inputsHtml = '';
      if (q.qtype === 'choice') {
        // 依据题面里实际出现的选项字母决定显示数量
        var letters = ['A', 'B', 'C', 'D', 'E', 'F'].filter(function (L) {
          return new RegExp('(^|[\\s　])' + L + '[．.、:：]').test(q.content || '');
        });
        if (!letters.length) letters = ['A', 'B', 'C', 'D'];
        inputsHtml = '<div class="answer-choices">' + letters.map(function (L, i) {
          var sel = (saved[0] === L) ? ' selected' : '';
          return '<button type="button" class="answer-choice' + sel + '" data-choice="' + L + '">' + L + '</button>';
        }).join('') + '</div>';
      } else {
        inputsHtml = (q.answer || []).map(function (_, i) {
          return '<div class="answer-fill-row"><span class="answer-fill-no">空 ' + (i + 1) + '</span>' +
            '<input class="answer-fill" data-fill="' + i + '" value="' + esc(saved[i] || '') +
            '" placeholder="第 ' + (i + 1) + ' 空，直接输入答案"></div>';
        }).join('');
      }
      var judged = q.myAnswer && q.myAnswer.judged;
      var verdictHtml = judged
        ? '<div class="answer-verdict ' + (q.myAnswer.correct ? 'ok' : 'bad') + '">' +
          (q.myAnswer.correct ? '✓ 回答正确' : '✗ 回答错误，再想想') +
          '<button type="button" class="btn ghost small" id="btnResetAnswer">重新作答</button></div>'
        : '';
      answerCardHtml =
        '<div class="problem-section-card answer-card" id="answerCard">' +
        '<div class="problem-section-head"><h3>作答区</h3>' +
        '<span class="flex-spacer"></span><span class="section-note">' +
        (q.qtype === 'choice' ? '单选题' : '填空题 · 共 ' + q.answer.length + ' 空') + '</span></div>' +
        '<div class="problem-section-body">' +
        '<input type="hidden" id="answerQtype" value="' + q.qtype + '">' +
        inputsHtml +
        (q.qtype === 'fill'
          ? '<div class="answer-type-hint">不用写 LaTeX 也能判：<code>x^2</code> 或 <code>x²</code> 或 <code>xx</code> 都认；' +
            '<code>1/6</code> 与 <code>0.1667</code> 等价；<code>π</code> 可写 <code>pi</code>；<code>√2</code> 可写 <code>根号2</code>；' +
            '方程可以省略左边的 <code>y=</code>，项的顺序随意。</div>'
          : '') +
        '<div class="answer-actions"><button type="button" class="btn primary" id="btnSubmitAnswer">提交答案</button>' +
        '<span class="answer-hint">提交后自动判分，结果仅保存在本机</span></div>' +
        '<div id="answerVerdict">' + verdictHtml + '</div>' +
        '</div></div>';
    }
    var contestBarHtml = contest
      ? '<div class="contest-problem-bar"><div class="contest-problem-title">' + esc(contest.title) + '</div>' +
        '<div class="contest-letters">' + contest.problems.map(function (p) {
          return '<button class="contest-letter' + (p.letter === cm.letter ? ' active' : '') +
            '" data-contest-letter="' + esc(p.letter) + '">' + esc(p.letter) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="contest-mode-note"><b>比赛模式 · 公平性保护</b>' +
        '<span>题解、原题链接、出处、标签、随机跳题、复制 Markdown 与编辑入口均已隐藏；成绩仅保存在本机。</span>' +
        '<button class="btn danger small" id="btnExitContest">退出比赛模式</button></div>'
      : '';

    $('#problemRoot').innerHTML =
      '<div class="problem-page" id="detailModal">' +
      crumbHtml +
      '<div class="problem-hero"><div class="problem-hero-inner">' +
      '<div class="problem-heading"><div class="problem-title"><span class="problem-code">' +
      esc(contest ? cm.letter : q.code) + '</span>' + esc(q.title) + '</div><div class="problem-stats">' + statsHtml + '</div></div>' +
      '<div class="problem-nav"><div class="problem-tabs">' +
      '<button class="problem-tab' + (state.detailTab === 'statement' ? ' active' : '') +
      '" data-detail-tab="statement">题目描述</button>' +
      (contest ? '' : '<button class="problem-tab' + (state.detailTab === 'solution' ? ' active' : '') +
        '" data-detail-tab="solution">题解' + (hasSolution ? '' : ' · 0') + '</button>') +
      '</div><div class="problem-hero-actions">' +
      (contest ? '' : '<button class="btn ghost small" id="btnDetailRandom">随机一题</button>' +
        '<button class="btn primary small" id="btnCopyProblem">复制 Markdown</button>') +
      '</div></div></div></div>' +
      '<div class="problem-body">' + contestBarHtml + '<div class="problem-main">' +
      '<div class="problem-panel' + (state.detailTab === 'statement' ? '' : ' hidden') + '" id="panel-statement">' +
      '<div class="problem-section-card"><div class="problem-section-head"><h3>题目描述</h3>' +
      '<span class="flex-spacer"></span><span class="section-note">Markdown · LaTeX</span></div>' +
      '<div class="problem-section-body">' + linkHtml +
      (q.content.trim() ? '<div id="detailContent"></div>' : '<div class="solution-placeholder">（题面为空' + (contest ? '' : '，点「编辑」补充题目内容') + '）</div>') +
      '</div></div>' + answerCardHtml + '</div>' +
      (contest ? '' : '<div class="problem-panel' + (state.detailTab === 'solution' ? '' : ' hidden') + '" id="panel-solution">' +
        '<div class="problem-section-card"><div class="problem-section-head"><h3>题解</h3>' +
        '<span class="flex-spacer"></span><span class="section-note">Markdown · LaTeX</span></div>' +
        '<div class="problem-section-body" id="detailSolution"></div></div></div>') +
      '</div><aside class="problem-side">' +
      '<div class="info-card">' +
      '<div class="info-row"><span>' + (contest ? '比赛题号' : '题目编号') + '</span><b class="info-code">' +
      esc(contest ? cm.letter : q.code) + '</b></div>' +
      (contest ? '' : '<div class="info-row"><span>出处</span><b class="info-source">' + esc(sourceLabel(q)) + '</b></div>') +
      '<div class="info-row"><span>' + (contest ? '我的得分' : '历史分数') + '</span><b class="status-text ' + cmStatus + '">' +
      (contest ? (cmStatus === 'passed' ? String(cmProblem ? cmProblem.score : 100) : '暂无') : statusLabel(cmStatus)) + '</b></div>' +
      '<div class="status-pills">' + statusPills + '</div>' +
      (contest ? '' : '<div class="info-actions">' +
        '<button class="link-btn' + (q.favorite ? ' fav-on' : '') + '" id="btnFav">★ ' + (q.favorite ? '已收藏' : '收藏') + '</button>' +
        '<button class="link-btn" id="btnEdit">编辑</button>' +
        '<button class="link-btn danger-link" id="btnDelete">删除</button>' +
        '</div>') + '</div>' +
      (contest ? '' : '<div class="info-card"><div class="info-card-title">标签</div><div class="tag-box">' + tagHtml + '</div></div>') +
      myTagCardHtml +
      '</aside></div></div>';

    if (q.content.trim()) $('#detailContent').appendChild(renderMarkdown(q.content, q.images));
    if (!contest && state.detailTab === 'solution') renderSolutionArea(q);

    $('#btnCloseDetail').addEventListener('click', function () { closeProblem(); });
    $('#btnBackBank').addEventListener('click', function () {
      closeProblem(contest ? 'contests' : (list ? 'lists' : 'bank'));
    });
    if (list && $('#btnBackList')) {
      $('#btnBackList').addEventListener('click', function () { closeProblem('listDetail'); });
    }
    if (contest && $('#btnBackContest')) {
      $('#btnBackContest').addEventListener('click', function () { closeProblem('contestDetail'); });
    }
    if (contest && $('#btnExitContest')) {
      $('#btnExitContest').addEventListener('click', function () { closeProblem('contestDetail'); });
    }
    $$('[data-contest-letter]', $('#detailModal')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = contest.problems.filter(function (x) { return x.letter === btn.dataset.contestLetter; })[0];
        var next = p ? findQuestionByCode(p.code) : null;
        if (next) openDetail(next.id, { contestId: contest.id, letter: p.letter });
      });
    });
    if ($('#btnEdit')) $('#btnEdit').addEventListener('click', function () { openEditor(q.id); });
    if ($('#btnDelete')) $('#btnDelete').addEventListener('click', function () { deleteQuestionById(q.id); });
    if ($('#btnDetailRandom')) $('#btnDetailRandom').addEventListener('click', randomJump);
    if ($('#btnCopyProblem')) $('#btnCopyProblem').addEventListener('click', function () { copyProblemMarkdown(q); });

    /* 作答区事件 */
    if (canAnswer) {
      $$('[data-choice]', $('#answerCard')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('[data-choice]', $('#answerCard')).forEach(function (b) { b.classList.remove('selected'); });
          btn.classList.add('selected');
        });
      });
      if ($('#btnSubmitAnswer')) $('#btnSubmitAnswer').addEventListener('click', async function () {
        var vals = [];
        if (q.qtype === 'choice') {
          var sel = $('#answerCard .answer-choice.selected');
          vals = sel ? [sel.dataset.choice] : [];
          if (!vals.length) { toast('请先选择一个选项'); return; }
        } else {
          $$('[data-fill]', $('#answerCard')).forEach(function (inp) { vals.push(inp.value.trim()); });
          if (vals.some(function (v) { return !v; })) { toast('请填完所有空'); return; }
        }
        var correct = judgeAnswer(q, vals);
        personal.answers[q.id] = { values: vals, judged: true, correct: correct, at: new Date().toISOString() };
        q.myAnswer = JSON.parse(JSON.stringify(personal.answers[q.id]));
        q.status = correct ? 'passed' : 'failed';
        logActivity(q.status, q.code);
        persistPersonal(q);
        renderAll();
        // 刷新详情页的状态徽章与判定区（renderDetail 会读回 personal.answers）
        renderDetail();
        toast(correct ? '回答正确！' : '回答错误，看看题解找找原因');
      });
      if ($('#btnResetAnswer')) $('#btnResetAnswer').addEventListener('click', resetAnswerHandler);
      function resetAnswerHandler() {
        delete personal.answers[q.id];
        q.myAnswer = null;
        q.status = 'none';
        persistPersonal(q);
        renderAll();
        renderDetail();
        toast('已清除作答记录');
      }
    }
    if ($('#btnFav')) $('#btnFav').addEventListener('click', async function () {
      q.favorite = !q.favorite;
      await putQuestion(q);
      renderAll(); renderDetail();
      toast(q.favorite ? '已收藏' : '已取消收藏');
    });
    /* 个人标注：只写 localStorage，不影响全局题库 */
    if ($('#myTagInput')) {
      var addMyTag = async function () {
        var input = $('#myTagInput');
        if (!input) return;
        var val = input.value.trim();
        if (!val) return;
        if ((q.myTags || []).indexOf(val) < 0) {
          q.myTags = (q.myTags || []).concat([val]);
          await putQuestion(q);
          renderDetail(); toast('已添加个人标注');
        } else { input.value = ''; toast('已有相同标注'); }
      };
      $('#myTagInput').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ',' || ev.key === '，') { ev.preventDefault(); addMyTag(); }
      });
      $('#myTagInput').addEventListener('blur', addMyTag);
    }
    $$('[data-my-tag-del]', $('#detailModal')).forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var i = Number(btn.dataset.myTagDel);
        q.myTags.splice(i, 1);
        await putQuestion(q);
        renderDetail(); toast('已删除标注');
      });
    });
    $$('[data-set-status]', $('#detailModal')).forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var next = btn.dataset.setStatus;
        if (contest) {
          /* 比赛成绩独立存储，不改动题库里的题目状态 */
          contest.results[cm.letter] = next;
          await putRecord(CONTEST_STORE, contest);
          if (state.view === 'contestDetail') renderContestDetail();
        } else {
          q.status = next;
          q.updatedAt = new Date().toISOString();
          logActivity(next, q.code);
          await putQuestion(q);
          renderAll();
        }
        renderDetail();
        toast('已标记为' + statusLabel(next));
      });
    });
    $$('[data-detail-tab]', $('#detailModal')).forEach(function (btn) {
      btn.addEventListener('click', function () { switchDetailTab(btn.dataset.detailTab); });
    });
    $$('.detail-tag', $('#detailModal')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.dataset.tag;
        toggleTagFilter(name);
        closeProblem('bank');
      });
    });
  }

  function switchDetailTab(tab) {
    var q = state.all.filter(function (x) { return x.id === state.selectedId; })[0];
    if (!q || state.contestMode) return;
    state.detailTab = tab;
    $$('[data-detail-tab]', $('#detailModal')).forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.detailTab === tab);
    });
    $('#panel-statement').classList.toggle('hidden', tab !== 'statement');
    $('#panel-solution').classList.toggle('hidden', tab !== 'solution');
    if (tab === 'solution') renderSolutionArea(q);
  }

  function renderSolutionArea(q) {
    var area = $('#detailSolution');
    if (!area || state.contestMode) return;
    if (!q.solution.trim()) {
      area.innerHTML = '<div class="solution-empty">这道题还没有题解，点右侧「编辑」补充。</div>';
      return;
    }
    area.innerHTML = '';
    area.appendChild(renderMarkdown(q.solution, q.images));
  }

  async function copyProblemMarkdown(q) {
    if (state.contestMode) { toast('比赛模式下不可复制题目'); return; }
    var text = '## ' + q.code + ' ' + q.title + '\n\n### 题目描述\n\n' +
      (q.content.trim() || '（暂无题面）') + '\n\n### 题解\n\n' + (q.solution.trim() || '（暂无题解）') + '\n';
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast('已复制 Markdown 到剪贴板');
    } catch (e) { toast('复制失败，请手动选择文本'); }
  }

  async function deleteQuestionById(id) {
    if (!requireAdmin()) return;
    var q = state.all.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    if (!window.confirm('确定删除「' + q.title + '」？此操作不可撤销。')) return;
    await deleteQuestion(id);
    state.all = state.all.filter(function (x) { return x.id !== id; });
    if (state.view === 'problem') closeProblem();
    closeModal(); renderAll(); toast('题目已删除');
  }

  /* ---------------- editor modal ---------------- */
  function openEditor(id) {
    if (!requireAdmin()) return;
    var q = id ? state.all.filter(function (x) { return x.id === id; })[0] : null;
    state.editor = {
      id: q ? q.id : null,
      code: q ? q.code : nextCode(q ? q.subject : '数学'),
      subject: q ? q.subject : '数学',
      kind: q ? q.kind : 'text',
      title: q ? q.title : '',
      link: q ? q.link : '',
      source: q ? (q.source || '') : '',
      difficulty: q ? (q.difficulty || '未评级') : '未评级',
      tags: q ? (q.tags || []).slice() : [],
      images: q ? (q.images || []).map(function (x) { return { id: x.id, name: x.name, data: x.data }; }) : [],
      favorite: q ? q.favorite : false,
      status: q ? q.status : 'none',
      createdAt: q ? q.createdAt : new Date().toISOString(),
      codeTouched: false,
      activeTab: 'content'
    };
    renderEditor();
  }

  function renderEditor() {
    var e = state.editor;
    var codeParts = parseCode(e.code);
    var subjectOpts = SUBJECTS.map(function (s) {
      return '<option value="' + esc(s.name) + '"' + (e.subject === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
    $('#modalRoot').innerHTML =
      '<div class="modal-mask" id="editorMask"><div class="modal" id="editorModal">' +
      '<div class="modal-head"><h2>' + (e.id ? '编辑题目' : '新建题目') + '</h2>' +
      '<span class="num-id">' + esc(e.code) + '</span>' +
      '<button class="modal-x" id="btnCloseEditor" title="关闭">×</button></div>' +
      '<div class="modal-body">' +
      '<div class="form-grid">' +
      '<div class="form-item"><label class="form-label">学科 <span class="req">*</span></label><select id="edSubject">' + subjectOpts + '</select></div>' +
      '<div class="form-item"><label class="form-label">题型</label><select id="edKind">' +
      '<option value="text"' + (e.kind === 'text' ? ' selected' : '') + '>普通题（文字 / 公式 / 图片）</option>' +
      '<option value="info"' + (e.kind === 'info' ? ' selected' : '') + '>信息竞赛（原题链接）</option>' +
      '</select></div>' +
      '<div class="form-item full"><label class="form-label">题号 <span class="req">*</span> <span class="attach-hint">例：ENG_09A_U5_Reading2_1_4 = 英语九上 U5 Reading2 作业第 1 题第 4 小题</span></label>' +
      '<input id="edCode" value="' + esc(e.code) + '" placeholder="ENG_09A_U5_Reading2_1_4">' +
      '<div class="code-builder">' +
      '<input id="cbSubject" value="' + esc(codeParts.subject) + '" placeholder="学科 ENG">' +
      '<input id="cbGrade" value="' + esc(codeParts.grade) + '" placeholder="年级 09A">' +
      '<input id="cbUnit" value="' + esc(codeParts.unit) + '" placeholder="单元 U5">' +
      '<input id="cbSource" value="' + esc(codeParts.source) + '" placeholder="来源 Reading2">' +
      '<input id="cbNo" value="' + esc(codeParts.no) + '" placeholder="题号 1">' +
      '<input id="cbSub" value="' + esc(codeParts.sub) + '" placeholder="小题 4">' +
      '<button type="button" class="btn ghost small" id="btnBuildCode">生成题号</button>' +
      '</div></div>' +
      '<div class="form-item full"><label class="form-label">题目标题 <span class="req">*</span></label><input id="edTitle" value="' + esc(e.title) + '" placeholder="例如：[NOIP 2022 普及组] 过河卒"></div>' +
      '<div class="form-item"><label class="form-label">出处</label><input id="edSource" value="' + esc(e.source) + '" placeholder="例如：英语九上 U5 Reading2 作业 / 洛谷 P1000"></div>' +
      '<div class="form-item"><label class="form-label">难度</label><select id="edDifficulty">' +
      DIFFICULTIES.map(function (d) { return '<option value="' + d + '"' + (e.difficulty === d ? ' selected' : '') + '>' + d + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-item full field-link"' + (e.kind === 'info' ? '' : ' style="display:none"') + '><label class="form-label">原题链接 <span class="req">*</span></label><input id="edLink" value="' + esc(e.link) + '" placeholder="https://www.luogu.com.cn/problem/P1000"></div>' +
      '<div class="form-item full"><label class="form-label">知识点标签（回车或逗号添加）</label>' +
      '<div class="tag-editor" id="tagEditor"><input id="tagInput" placeholder="输入后按回车，例如：动态规划" list="tagSuggestions"></div></div>' +
      '</div>' +
      '<div class="editor-tabs"><button class="editor-tab active" data-tab="content">题面</button>' +
      '<button class="editor-tab" data-tab="solution">题解</button></div>' +
      '<div class="editor-panel active" id="panel-content">' + toolbarHtml() +
      '<textarea id="edContent" class="md-textarea" placeholder="支持 Markdown 与 LaTeX：行内公式 $x^2$，独立公式 $$E=mc^2$$">' + esc(e.content) + '</textarea></div>' +
      '<div class="editor-panel" id="panel-solution">' + toolbarHtml() +
      '<textarea id="edSolution" class="md-textarea" placeholder="写题解吧，同样支持 Markdown 与 LaTeX">' + esc(e.solution) + '</textarea></div>' +
      '<div class="editor-help">图片可直接粘贴或拖拽到编辑区；正文中用 ![说明](img:图片ID) 引用附件。</div>' +
      '<div class="attachment-area"><div class="attachment-title">题目图片附件（题面与题解共用）<span class="attach-hint">点击缩略图可放大</span></div>' +
      '<div class="attachment-list" id="attachmentList"></div>' +
      '<input type="file" id="imageInput" accept="image/*" multiple hidden></div>' +
      '</div>' +
      '<div class="modal-foot"><span class="editor-help">Ctrl + S 保存 · Esc 关闭</span><span class="flex-spacer"></span>' +
      '<button class="btn ghost" id="btnCancelEditor">取消</button><button class="btn primary" id="btnSaveEditor">保存题目</button></div>' +
      '</div></div>';

    renderTagEditor();
    renderAttachmentList();
    bindEditorEvents();
  }

  function toolbarHtml() {
    return '<div class="toolbar">' +
      '<button type="button" class="tool-btn" data-tool="bold" title="加粗">B</button>' +
      '<button type="button" class="tool-btn" data-tool="italic" title="斜体"><i>I</i></button>' +
      '<button type="button" class="tool-btn" data-tool="inline" title="行内公式">$x$</button>' +
      '<button type="button" class="tool-btn" data-tool="block" title="独立公式">$$</button>' +
      '<button type="button" class="tool-btn sep"></button>' +
      '<button type="button" class="tool-btn" data-tool="link" title="链接">链接</button>' +
      '<button type="button" class="tool-btn" data-tool="image" title="插入图片">图片</button>' +
      '<button type="button" class="tool-btn" data-tool="code" title="代码块">代码</button>' +
      '<button type="button" class="tool-btn" data-tool="list" title="列表">列表</button>' +
      '</div>';
  }

  function bindEditorEvents() {
    var e = state.editor;
    $('#btnCloseEditor').addEventListener('click', closeModal);
    $('#btnCancelEditor').addEventListener('click', closeModal);
    $('#editorMask').addEventListener('click', function (ev) { if (ev.target === $('#editorMask')) closeModal(); });
    $('#edSubject').addEventListener('change', function () {
      e.subject = this.value;
      if (!e.codeTouched) {
        e.code = nextCode(e.subject);
        $('#edCode').value = e.code;
        $('#cbSubject').value = SUBJECT_CODES[e.subject] || 'GEN';
        $('.modal-head .num-id', $('#editorModal')).textContent = e.code;
      }
    });
    $('#edKind').addEventListener('change', function () {
      e.kind = this.value;
      $('.field-link').style.display = e.kind === 'info' ? '' : 'none';
    });
    $('#edTitle').addEventListener('input', function () { e.title = this.value; });
    $('#edSource').addEventListener('input', function () { e.source = this.value; });
    $('#edLink').addEventListener('input', function () { e.link = this.value; });
    $('#edContent').addEventListener('input', function () { e.content = this.value; });
    $('#edSolution').addEventListener('input', function () { e.solution = this.value; });
    $('#edCode').addEventListener('input', function () {
      e.code = this.value.trim();
      e.codeTouched = true;
      $('.modal-head .num-id', $('#editorModal')).textContent = this.value;
    });
    $('#btnBuildCode').addEventListener('click', function () {
      var parts = ['cbSubject', 'cbGrade', 'cbUnit', 'cbSource', 'cbNo', 'cbSub']
        .map(function (id) { return $('#' + id).value.trim(); })
        .filter(Boolean);
      if (!parts.length) { toast('请至少填写一段题号'); return; }
      var code = parts.join('_');
      e.code = code;
      e.codeTouched = true;
      $('#edCode').value = code;
      $('.modal-head .num-id', $('#editorModal')).textContent = code;
    });

    $$('.editor-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        e.activeTab = tab.dataset.tab;
        $$('.editor-tab').forEach(function (t) { t.classList.toggle('active', t === tab); });
        $$('.editor-panel').forEach(function (p) { p.classList.toggle('active', p.id === 'panel-' + e.activeTab); });
      });
    });
    $$('#editorModal .tool-btn[data-tool]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.tool === 'image') { $('#imageInput').click(); return; }
        insertSnippet(btn.dataset.tool);
      });
    });

    var tagInput = $('#tagInput');
    tagInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ',' || ev.key === '，') {
        ev.preventDefault(); addTagsFromInput();
      } else if (ev.key === 'Backspace' && !tagInput.value && e.tags.length) {
        e.tags.pop(); renderTagEditor();
      }
    });
    tagInput.addEventListener('blur', addTagsFromInput);

    $('#imageInput').addEventListener('change', function (ev) {
      handleImageFiles(Array.prototype.slice.call(ev.target.files || []));
      ev.target.value = '';
    });
    ['edContent', 'edSolution'].forEach(function (id) {
      var ta = $('#' + id);
      ta.addEventListener('paste', function (ev) {
        var items = ev.clipboardData && ev.clipboardData.items;
        if (!items) return;
        var files = [];
        Array.prototype.forEach.call(items, function (it) {
          if (it.type.indexOf('image/') === 0) { var f = it.getAsFile(); if (f) files.push(f); }
        });
        if (files.length) { ev.preventDefault(); handleImageFiles(files); }
      });
      ta.addEventListener('dragover', function (ev) { ev.preventDefault(); });
      ta.addEventListener('drop', function (ev) {
        ev.preventDefault();
        var files = Array.prototype.slice.call(ev.dataTransfer.files || []).filter(function (f) { return f.type.indexOf('image/') === 0; });
        if (files.length) handleImageFiles(files);
      });
    });

    $('#btnSaveEditor').addEventListener('click', saveEditor);
  }

  function addTagsFromInput() {
    var input = $('#tagInput');
    if (!input) return;
    var parts = input.value.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
    parts.forEach(function (t) { if (state.editor.tags.indexOf(t) < 0) state.editor.tags.push(t); });
    input.value = '';
    renderTagEditor();
  }

  function renderTagEditor() {
    var wrap = $('#tagEditor');
    if (!wrap) return;
    var input = $('#tagInput');
    $$('.tag-edit-chip', wrap).forEach(function (el) { el.remove(); });
    state.editor.tags.forEach(function (t, i) {
      var chip = document.createElement('span');
      chip.className = 'tag-edit-chip';
      chip.innerHTML = '<span>' + esc(t) + '</span><span class="x" title="移除">×</span>';
      $('.x', chip).addEventListener('click', function () { state.editor.tags.splice(i, 1); renderTagEditor(); });
      wrap.insertBefore(chip, input);
    });
  }

  function renderAttachmentList() {
    var wrap = $('#attachmentList');
    if (!wrap) return;
    wrap.innerHTML = state.editor.images.map(function (att, i) {
      return '<div class="attachment-item"><img class="zoomable" src="' + esc(att.data) + '" alt="' + esc(att.name) + '">' +
        '<button class="del" data-idx="' + i + '" title="移除图片">×</button></div>';
    }).join('') || '<span class="attach-hint">还没有图片附件</span>';
    $$('.del', wrap).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.dataset.idx);
        var att = state.editor.images[idx];
        var pattern = new RegExp('!\\[[^\\]]*\\]\\(img:' + att.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\)', 'g');
        state.editor.content = state.editor.content.replace(pattern, '');
        state.editor.solution = state.editor.solution.replace(pattern, '');
        $('#edContent').value = state.editor.content;
        $('#edSolution').value = state.editor.solution;
        state.editor.images.splice(idx, 1);
        renderAttachmentList();
      });
    });
  }

  function insertSnippet(type) {
    var ta = state.editor.activeTab === 'solution' ? $('#edSolution') : $('#edContent');
    var start = ta.selectionStart, end = ta.selectionEnd;
    var sel = ta.value.slice(start, end);
    var insert = '';
    if (type === 'bold') insert = '**' + (sel || '加粗文字') + '**';
    else if (type === 'italic') insert = '*' + (sel || '斜体文字') + '*';
    else if (type === 'inline') insert = '$' + (sel || 'x^2') + '$';
    else if (type === 'block') insert = '\n$$\n' + (sel || 'E=mc^2') + '\n$$\n';
    else if (type === 'link') insert = '[' + (sel || '链接文字') + '](https://)';
    else if (type === 'code') insert = '\n```\n' + (sel || '代码') + '\n```\n';
    else if (type === 'list') insert = '\n- ' + (sel || '列表项');
    ta.setRangeText(insert, start, end, 'end');
    ta.focus();
    ta.dispatchEvent(new Event('input'));
  }

  function compressImage(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height, max = 1600;
          if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = function () { resolve(reader.result); };
        img.src = reader.result;
      };
      reader.onerror = function () { resolve(''); };
      reader.readAsDataURL(file);
    });
  }

  async function handleImageFiles(files) {
    if (!state.editor) return;
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (file.type.indexOf('image/') !== 0) continue;
      if (file.size > 12 * 1024 * 1024) { toast('单张图片请小于 12 MB：' + file.name); continue; }
      var data = await compressImage(file);
      if (!data) continue;
      var id = 'img_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      var name = file.name.replace(/\.[^.]+$/, '');
      state.editor.images.push({ id: id, name: name, data: data });
      var ta = state.editor.activeTab === 'solution' ? $('#edSolution') : $('#edContent');
      var pos = ta.selectionStart;
      var snippet = '![' + name + '](img:' + id + ')';
      var before = ta.value.slice(0, pos), after = ta.value.slice(ta.selectionEnd);
      ta.value = before + snippet + after;
      ta.selectionStart = ta.selectionEnd = pos + snippet.length;
      ta.dispatchEvent(new Event('input'));
    }
    renderAttachmentList();
    if (files.length) toast('图片已添加，可点击缩略图放大查看');
  }

  async function saveEditor() {
    if (!requireAdmin()) return;
    var e = state.editor;
    var title = $('#edTitle').value.trim();
    var link = $('#edLink') ? $('#edLink').value.trim() : '';
    var source = $('#edSource') ? $('#edSource').value.trim() : '';
    var difficulty = $('#edDifficulty') ? $('#edDifficulty').value : '未评级';
    var kind = $('#edKind').value;
    if (!title) { toast('请填写题目标题'); return; }
    if (kind === 'info' && !link) { toast('信息竞赛题需要填写原题链接'); return; }
    var code = $('#edCode').value.trim();
    if (!code) { toast('请填写题号'); return; }
    var q = {
      id: e.id || uid(), number: 0, code: code, subject: $('#edSubject').value,
      kind: kind, title: title, link: link, source: source, difficulty: difficulty,
      content: $('#edContent').value, solution: $('#edSolution').value,
      tags: e.tags.slice(), images: e.images.slice(),
      favorite: e.favorite, status: e.status,
      createdAt: e.createdAt, updatedAt: new Date().toISOString()
    };
    var idx = state.all.findIndex(function (x) { return x.id === q.id; });
    if (idx >= 0) state.all[idx] = q; else state.all.push(q);
    await putQuestion(q);
    if (!e.id) logActivity('created', q.code);
    var wasNew = !e.id;
    var wasProblem = state.view === 'problem';
    closeModal(); renderAll(); markDirty();
    toast(wasNew ? '题目已创建（记得点「发布题库」）' : '修改已保存（记得点「发布题库」）');
    if (wasNew) openDetail(q.id);
    else if (wasProblem) renderDetail();
  }

  /* ---------------- lightbox ---------------- */
  var lb = { scale: 1, tx: 0, ty: 0, dragging: false, sx: 0, sy: 0, ox: 0, oy: 0, moved: false };
  function updateLightbox() {
    $('#lbImage').style.transform = 'translate(' + lb.tx + 'px,' + lb.ty + 'px) scale(' + lb.scale + ')';
    $('#lbScale').textContent = Math.round(lb.scale * 100) + '%';
  }
  function openLightbox(img) {
    $('#lbImage').src = img.src;
    $('#lbCaption').textContent = img.alt || '';
    lb.scale = 1; lb.tx = 0; lb.ty = 0; lb.moved = false;
    updateLightbox();
    $('#lightbox').classList.remove('hidden');
  }
  function closeLightbox() {
    $('#lightbox').classList.add('hidden');
    $('#lbImage').src = '';
  }
  function bindLightbox() {
    $('#lbClose').addEventListener('click', closeLightbox);
    $('#lbZoomIn').addEventListener('click', function () { lb.scale = Math.min(5, lb.scale * 1.2); updateLightbox(); });
    $('#lbZoomOut').addEventListener('click', function () { lb.scale = Math.max(0.4, lb.scale / 1.2); updateLightbox(); });
    $('#lbReset').addEventListener('click', function () { lb.scale = 1; lb.tx = 0; lb.ty = 0; updateLightbox(); });
    var stage = $('#lbStage');
    stage.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      lb.scale = Math.max(0.4, Math.min(5, lb.scale * (ev.deltaY > 0 ? 0.9 : 1.1)));
      updateLightbox();
    }, { passive: false });
    stage.addEventListener('mousedown', function (ev) {
      lb.dragging = true; lb.moved = false;
      lb.sx = ev.clientX; lb.sy = ev.clientY; lb.ox = lb.tx; lb.oy = lb.ty;
      stage.classList.add('dragging');
    });
    window.addEventListener('mousemove', function (ev) {
      if (!lb.dragging) return;
      lb.tx = lb.ox + ev.clientX - lb.sx;
      lb.ty = lb.oy + ev.clientY - lb.sy;
      if (Math.abs(ev.clientX - lb.sx) + Math.abs(ev.clientY - lb.sy) > 4) lb.moved = true;
      updateLightbox();
    });
    window.addEventListener('mouseup', function () { lb.dragging = false; stage.classList.remove('dragging'); });
    stage.addEventListener('click', function (ev) { if (ev.target === stage && !lb.moved) closeLightbox(); });
    document.addEventListener('click', function (ev) {
      var img = ev.target.closest && ev.target.closest('img.zoomable');
      if (img) openLightbox(img);
    });
  }

  /* ---------------- backup ---------------- */
  function exportBackup() {
    var payload = {
      app: '题目库', version: 2, exportedAt: new Date().toISOString(),
      questions: state.all, lists: state.lists, contests: state.contests
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '题目库备份-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('备份已导出');
  }

  async function importBackup(file) {
    if (!requireAdmin()) return;
    try {
      var data = JSON.parse(await file.text());
      var list = Array.isArray(data) ? data : data.questions;
      if (!Array.isArray(list)) throw new Error('文件中没有题目列表');
      var overwrite = window.confirm('点「确定」覆盖当前全部题目、题单和比赛；点「取消」则合并导入。');
      if (overwrite) {
        await clearAll(); await clearStore(LIST_STORE); await clearStore(CONTEST_STORE);
        state.all = []; state.lists = []; state.contests = [];
      }
      var ids = {};
      state.all.forEach(function (q) { ids[q.id] = true; });
      for (var i = 0; i < list.length; i++) {
        var q = normalizeQuestion(list[i]);
        if (ids[q.id]) q.id = uid();
        ids[q.id] = true;
        if (!q.code) q.code = nextCode(q.subject);
        while (state.all.some(function (x) { return x.code === q.code; })) {
          q.code = q.code + '_' + Math.floor(Math.random() * 900 + 100);
        }
        await putQuestion(q);
        state.all.push(q);
      }
      var importedLists = Array.isArray(data.lists) ? data.lists : [];
      var importedContests = Array.isArray(data.contests) ? data.contests : [];
      var seen = {};
      state.lists.forEach(function (x) { seen[x.id] = true; });
      for (var m = 0; m < importedLists.length; m++) {
        var l = normalizeList(importedLists[m]);
        if (seen[l.id]) l.id = uid();
        seen[l.id] = true;
        await putRecord(LIST_STORE, l);
        state.lists.push(l);
      }
      seen = {};
      state.contests.forEach(function (x) { seen[x.id] = true; });
      for (var n = 0; n < importedContests.length; n++) {
        var c = normalizeContest(importedContests[n]);
        if (seen[c.id]) c.id = uid();
        seen[c.id] = true;
        await putRecord(CONTEST_STORE, c);
        state.contests.push(c);
      }
      renderAll(); markDirty();
      toast('已导入 ' + list.length + ' 道题、' + importedLists.length + ' 个题单、' + importedContests.length + ' 场比赛（记得发布题库）');
    } catch (err) {
      toast('导入失败：' + err.message);
    }
  }

  /* ---------------- actions ---------------- */
  function doSearch() {
    state.keyword = $('#keyword').value.trim();
    state.page = 1;
    renderAll();
  }
  function clearFilters() {
    state.library = '全部'; state.status = '全部'; state.tags = []; state.keyword = ''; state.page = 1;
    $('#statusFilter').value = '全部';
    $('#keyword').value = '';
    renderAll();
  }
  /* 点题目标签 = 加入/移出标签筛选（多标签之间取「或」） */
  function toggleTagFilter(name) {
    name = String(name || '').trim();
    if (!name) return;
    var i = state.tags.indexOf(name);
    if (i >= 0) state.tags.splice(i, 1); else state.tags.push(name);
    state.page = 1;
    renderAll();
    if (!state.tags.length) { toast('已清除标签筛选'); return; }
    toast('标签筛选：' + (state.tags.length <= 3
      ? state.tags.join(' 或 ')
      : state.tags.slice(0, 3).join(' 或 ') + ' 等 ' + state.tags.length + ' 个'));
  }

  function randomJump() {
    if (state.contestMode) { toast('比赛模式下不可随机跳题'); return; }
    var pool = state.filtered.slice();
    var current = state.selectedId;
    if (current && $('#modalRoot').innerHTML) {
      pool = pool.filter(function (q) { return q.id !== current; });
    }
    if ($('#skipPassed').checked) {
      pool = pool.filter(function (q) { return q.status !== 'passed'; });
    }
    if (!pool.length) { toast('当前筛选下没有可跳的题目'); return; }
    var q = pool[Math.floor(Math.random() * pool.length)];
    openDetail(q.id);
  }

  function bindEvents() {
    $('#btnTheme').addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('qb_theme', next); } catch (e) { /* ignore */ }
      toast(next === 'dark' ? '已切换到深色模式' : '已切换到浅色模式');
    });
    $('#btnHome').addEventListener('click', function () {
      closeModal();
      switchView('home');
    });
    $$('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal();
        switchView(btn.dataset.view || 'home');
      });
    });
    $('#btnCheckin').addEventListener('click', doCheckin);
    $('#btnJump').addEventListener('click', doJump);
    $('#jumpCode').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') doJump(); });
    $('#btnHomeRandom').addEventListener('click', randomJump);
    $('#bannerDots').addEventListener('click', function (ev) {
      var dot = ev.target.closest('[data-banner]');
      if (dot) setBanner(Number(dot.dataset.banner));
    });
    $('#noticeList').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-notice]');
      if (btn) openNotice(Number(btn.dataset.notice));
    });

    $('#listCategoryCards').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-list-cat]');
      if (!btn) return;
      state.listCategory = btn.dataset.listCat; renderListPlaza();
    });
    $('#listTabs').addEventListener('click', function (ev) {
      if (ev.target.id === 'btnNewList') { openListEditor(null); return; }
      var btn = ev.target.closest('[data-list-tab]');
      if (!btn) return;
      state.listCategory = btn.dataset.listTab; renderListPlaza();
    });
    $('#listSearch').addEventListener('input', function () {
      state.listKeyword = this.value;
      renderListPlaza();
    });
    $('#listSearch').addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { this.value = ''; state.listKeyword = ''; renderListPlaza(); }
    });
    $('#btnClearListSearch').addEventListener('click', function () {
      $('#listSearch').value = ''; state.listKeyword = ''; renderListPlaza();
      $('#listSearch').focus();
    });
    $('#listCards').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-open-list]');
      if (!btn) return;
      state.listId = btn.dataset.openList; state.listTab = 'intro';
      state.listProblemKeyword = '';
      switchView('listDetail');
    });
    $('#listDetailRoot').addEventListener('input', function (ev) {
      if (ev.target.id !== 'listProblemSearch') return;
      state.listProblemKeyword = ev.target.value;
      renderListProblemRows();
    });
    $('#listDetailRoot').addEventListener('click', async function (ev) {
      var back = ev.target.closest('[data-back]');
      if (back) { switchView(back.dataset.back); return; }
      var tab = ev.target.closest('[data-list-tab-detail]');
      if (tab) { state.listTab = tab.dataset.listTabDetail; renderListDetail(); return; }
      var fav = ev.target.closest('#btnFavList');
      if (fav) {
        var l = state.lists.filter(function (x) { return x.id === state.listId; })[0];
        if (!l) return;
        l.favorite = !l.favorite;
        await putRecord(LIST_STORE, l); renderListDetail();
        toast(l.favorite ? '已收藏题单' : '已取消收藏'); return;
      }
      if (ev.target.closest('#btnEditList')) { openListEditor(state.listId); return; }
      var tag = ev.target.closest('[data-tag]');
      if (tag) {
        toggleTagFilter(tag.dataset.tag);
        switchView('bank'); return;
      }
    });

    $('#contestCategoryChips').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-contest-cat]');
      if (!btn) return;
      state.contestFilter.category = btn.dataset.contestCat; renderContestList();
    });
    $('#contestSeriesChips').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-contest-series]');
      if (!btn) return;
      state.contestFilter.series = btn.dataset.contestSeries; renderContestList();
    });
    $('#btnContestSearch').addEventListener('click', function () {
      state.contestFilter.keyword = $('#contestKeyword').value.trim(); renderContestList();
    });
    $('#contestKeyword').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { state.contestFilter.keyword = this.value.trim(); renderContestList(); }
    });
    $('#btnClearContest').addEventListener('click', function () {
      state.contestFilter = { category: '全部', series: '全部', keyword: '' };
      $('#contestKeyword').value = ''; renderContestList();
    });
    $('#btnNewContest').addEventListener('click', function () { openContestEditor(null); });
    $('#contestRows').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-open-contest]');
      if (!btn) return;
      state.contestId = btn.dataset.openContest; state.contestTab = 'desc'; switchView('contestDetail');
    });
    $('#contestDetailRoot').addEventListener('click', async function (ev) {
      var back = ev.target.closest('[data-back]');
      if (back) { switchView(back.dataset.back); return; }
      var tab = ev.target.closest('[data-contest-tab]');
      if (tab) { state.contestTab = tab.dataset.contestTab; renderContestDetail(); return; }
      if (ev.target.closest('#btnEditContest')) { openContestEditor(state.contestId); return; }
      if (ev.target.closest('#btnRegister')) {
        var c = state.contests.filter(function (x) { return x.id === state.contestId; })[0];
        if (!c) return;
        c.registered = !c.registered;
        await putRecord(CONTEST_STORE, c); renderContestDetail();
        toast(c.registered ? '报名成功' : '已取消报名'); return;
      }
      var prob = ev.target.closest('[data-open-contest-problem]');
      if (prob) {
        var parts = prob.dataset.openContestProblem.split('|');
        var contest = state.contests.filter(function (x) { return x.id === parts[0]; })[0];
        var p = contest ? contest.problems.filter(function (x) { return x.letter === parts[1]; })[0] : null;
        var q = p ? findQuestionByCode(p.code) : null;
        if (q) openDetail(q.id, { contestId: contest.id, letter: p.letter });
      }
    });

    document.addEventListener('click', function (ev) {
      var el = ev.target.closest && ev.target.closest('[data-open-code]');
      if (!el) return;
      var q = state.all.filter(function (x) { return x.code === el.dataset.openCode; })[0];
      if (!q) return;
      /* 题单里的题目与题库共用同一套题目页，只把返回路径改成题单 */
      if (ev.target.closest('#listDetailRoot')) openDetail(q.id, { listId: state.listId });
      else { switchView('bank'); openDetail(q.id); }
    });

    $('#libraryChips').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-library]');
      if (!btn) return;
      state.library = btn.dataset.library; state.page = 1; renderAll();
    });
    $('#statusFilter').addEventListener('change', function () {
      state.status = this.value; state.page = 1; renderAll();
    });
    $('#tagPickerBtn').addEventListener('click', openTagPicker);
    bindTagPickerEvents();
    $('#keyword').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') doSearch(); });
    $('#btnSearch').addEventListener('click', doSearch);
    $('#btnClear').addEventListener('click', clearFilters);
    $('#selectedChips').addEventListener('click', function (ev) {
      var x = ev.target.closest('[data-clear]');
      if (!x) return;
      var key = x.dataset.clear;
      if (key === 'library') { state.library = '全部'; }
      if (key === 'status') { state.status = '全部'; $('#statusFilter').value = '全部'; }
      if (key === 'tag') {
        var v = x.dataset.tagValue;
        if (v) {
          state.tags = state.tags.filter(function (t) { return t !== v; });
        } else state.tags = [];
      }
      if (key === 'keyword') { state.keyword = ''; $('#keyword').value = ''; }
      state.page = 1; renderAll();
    });
    $$('th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var s = th.dataset.sort;
        if (state.sort === s) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sort = s; state.sortDir = s === 'title' ? 'asc' : 'desc'; }
        renderList();
      });
    });
    $('#problemRows').addEventListener('click', function (ev) {
      var tag = ev.target.closest('[data-tag]');
      if (tag) {
        toggleTagFilter(tag.dataset.tag);
        return;
      }
      var open = ev.target.closest('[data-open]');
      if (open) openDetail(open.dataset.open);
    });
    $('#pagination').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      state.page = Number(btn.dataset.page);
      renderList();
      $('.list-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#btnNew').addEventListener('click', function () { openEditor(null); });
    $('#btnRandom').addEventListener('click', randomJump);
    $('#btnExport').addEventListener('click', exportBackup);
    $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (file) importBackup(file);
      ev.target.value = '';
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        if (tagPicker.open) { closeTagPicker(); return; }
        if (!$('#lightbox').classList.contains('hidden')) { closeLightbox(); return; }
        if ($('#modalRoot').innerHTML) { closeModal(); return; }
        if (state.view === 'problem') { closeProblem(); return; }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' && $('#editorModal')) {
        ev.preventDefault(); saveEditor(); return;
      }
      var tag = ev.target.tagName;
      if ((ev.key === 'r' || ev.key === 'R') && !ev.ctrlKey && !ev.metaKey && !ev.altKey &&
          ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(tag) < 0 && !$('#modalRoot').innerHTML &&
          !tagPicker.open && $('#lightbox').classList.contains('hidden')) {
        randomJump();
      }
    });
    bindLightbox();
  }

  /* ---------------- admin mode & personal tags ---------------- */
  function requireAdmin() {
    if (IS_ADMIN) return true;
    toast('只读模式：只有管理员能修改题库');
    return false;
  }

  function bindAdminUI() {
    document.body.classList.add(IS_ADMIN ? 'mode-admin' : 'mode-viewer');
    var foot = $('#sideFoot');
    if (foot) foot.textContent = IS_ADMIN ? '管理模式 · 改完点发布题库' : '题库只读 · 标注存本机';
    var title = $('#topTitle');
    if (IS_ADMIN) {
      var badge = document.createElement('span');
      badge.className = 'admin-badge';
      badge.textContent = '● 管理模式';
      title.insertAdjacentElement('afterend', badge);
      var old = $('#btnPublish');
      if (old) old.addEventListener('click', exportBankJs);
      var dirty = document.createElement('span');
      dirty.className = 'admin-badge';
      dirty.id = 'dirtyBadge';
      dirty.style.display = 'none';
      title.insertAdjacentElement('afterend', dirty);
    }
  }

  function markDirty() {
    if (!IS_ADMIN) return;
    var b = $('#dirtyBadge');
    if (b) { b.textContent = '● 有未发布的修改'; b.style.display = ''; }
  }

  /* 去掉个人字段，导出纯净的全局题库 data.js */
  function stripQuestion(q) {
    var out = {};
    Object.keys(q).forEach(function (k) {
      if (k === 'favorite' || k === 'status' || k === 'myTags' || k === 'updatedAt') return;
      out[k] = q[k];
    });
    return out;
  }
  function stripList(l) {
    var out = {};
    Object.keys(l).forEach(function (k) { if (k !== 'favorite') out[k] = l[k]; });
    return out;
  }
  function stripContest(c) {
    var out = {};
    Object.keys(c).forEach(function (k) { if (k !== 'results' && k !== 'registered') out[k] = c[k]; });
    return out;
  }
  function exportBankJs() {
    if (!requireAdmin()) return;
    var bank = {
      version: 1, exportedAt: new Date().toISOString(),
      questions: state.all.map(stripQuestion),
      lists: state.lists.map(stripList),
      contests: state.contests.map(stripContest)
    };
    var text = '/* 全局题库文件 - 由管理员维护并发布，普通用户只读 */\n' +
      'window.QUESTION_BANK = ' + JSON.stringify(bank, null, 2) + ';\n';
    var blob = new Blob([text], { type: 'text/javascript;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'data.js';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('已导出 data.js，覆盖网站目录同名文件即可发布');
  }

  async function init() {
    personal = loadPersonal();
    var draft = IS_ADMIN ? loadDraft() : null;
    var baseQuestions = draft && Array.isArray(draft.questions) ? draft.questions : (BANK.questions || []);
    state.all = baseQuestions.map(normalizeQuestion).map(mergePersonal);
    migrateCodes();
    var baseLists = draft && Array.isArray(draft.lists) ? draft.lists : (BANK.lists || []);
    var baseContests = draft && Array.isArray(draft.contests) ? draft.contests : (BANK.contests || []);
    state.lists = baseLists.map(normalizeList);
    state.contests = baseContests.map(normalizeContest);
    /* 个人字段回灌：题单收藏、比赛报名与成绩 */
    state.lists.forEach(function (l) { l.favorite = !!personal.listFavs[l.id]; });
    state.contests.forEach(function (c) {
      c.registered = !!personal.contestReg[c.id];
      c.results = personal.contestResults[c.id] || {};
    });
    state.bankDirty = false;
    bindEvents();
    bindAdminUI();
    renderAll();
    startBanner();
    switchView('home');
  }

  marked.setOptions({ gfm: true, breaks: true });
  init();
})();
