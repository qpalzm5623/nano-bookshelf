// 실제 화면 코드와 API를 실행하되 운영 DB·외부 발송은 사용하지 않는다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const seed = JSON.parse(read('lib/literacy-item-bank.json'));
function load(file, deps = {}) {
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  // 같은 realm에서 실행해 기존 엔진 테스트의 deepStrictEqual도 그대로 검증한다.
  new Function('exports', 'require', 'process', code)(exports, name => deps[name] || require(name),
    { env: { PORTAL_AUTH_SECRET: 'literacy-test-only-secret-32-characters' } });
  return exports;
}
const engine = load('lib/literacy-engine.ts');
load('scripts/literacy-engine.test.ts', { '../lib/literacy-engine': engine, '../lib/literacy-item-bank.json': seed });

test('관리자 전체 스크립트 문법과 문해력 탭 전환·빈 목록·오류 복구', async () => {
  const source = read('public_html/admin_preview.js');
  new vm.Script(source);
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', value: id.includes('Filter') ? 'ALL' : '', style: {}, classList: { add() {}, remove() {} } });
    return elements.get(id);
  };
  let fail = false;
  const ctx = vm.createContext({ document: { getElementById: el, querySelector: () => null },
    URLSearchParams, AbortSignal, fetch: async () => ({ ok: !fail, json: async () => fail ? { error: '연결 실패' } : { items: [] } }),
    scrollTo() {}, setTimeout });
  ctx.window = ctx;
  for (const file of ['literacy-common', 'literacy-admin']) vm.runInContext(read('public_html/js/literacy/' + file + '.js'), ctx);
  const ast = ts.createSourceFile('admin.js', source, ts.ScriptTarget.Latest, true);
  const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name.text === 'switchTab');
  vm.runInContext(fn.getText(ast), ctx);
  ctx.switchTab('literacy');
  assert.equal(el('view-literacy').style.display, 'block');
  assert.match(el('view-literacy').innerHTML, /테스트 부여/);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(el('litTableBody').innerHTML, /배정된 문해력 테스트가 없습니다/);
  fail = true;
  await ctx.NanoLiteracyAdmin.refresh();
  assert.match(el('litTableBody').innerHTML, /연결 실패/);
  fail = false;
  await ctx.NanoLiteracyAdmin.refresh();
  assert.match(el('litTableBody').innerHTML, /배정된 문해력 테스트가 없습니다/);
  delete ctx.NanoLiteracyAdmin;
  ctx.switchTab('literacy');
  assert.match(el('view-literacy').innerHTML, /새로고침/);
});

function fixture() {
  let rows = new Map(), failResult = false;
  const student = { id: 'student-001', name: '검증 원생', username: 'test-student', grade: '초등 1학년', role: 'STUDENT', status: 'APPROVED', academyId: 'academy-a', classGroup: { name: '검증반' } };
  let user = { ...student, id: 'director-001', role: 'DIRECTOR', academy: { code: 'A' } };
  const db = {
    member: { findMany: async () => [student] },
    portalSetting: {
      upsert: async ({ where, create }) => {
        if (!rows.has(where.key)) rows.set(where.key, { revision: 1, ...structuredClone(create) });
        return rows.get(where.key);
      },
      findUnique: async ({ where }) => structuredClone(rows.get(where.key) || null),
      findMany: async ({ where }) => [...rows.values()].filter(r => r.scope === where.scope && (!where.value || r.value.memberId === where.value.equals)),
      create: async ({ data }) => {
        if (failResult && data.key.startsWith('literacy_result:')) throw new Error('TEST_WRITE_FAILURE');
        const row = { revision: 1, ...structuredClone(data) }; rows.set(data.key, row); return row;
      },
      updateMany: async ({ where, data }) => {
        const row = rows.get(where.key);
        if (!row || row.revision !== where.revision) return { count: 0 };
        rows.set(where.key, { ...row, value: structuredClone(data.value), revision: row.revision + 1 }); return { count: 1 };
      }
    },
    $transaction: async fn => { const before = structuredClone(rows); try { return await fn(db); } catch (e) { rows = before; throw e; } }
  };
  const brand = require('./test-portal-brand.cjs')(db);
  const billingPolicy = load('lib/billing-policy.ts');
  const http = load('lib/portal-http.ts', { './prisma': { prisma: db }, './portal-auth': {}, './portal-brand': brand });
  const handler = load('api/literacy.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-brand': brand,
    '../lib/billing-policy': billingPolicy,
    '../lib/kakao-wallet': {},
    '../lib/portal-http': { ...http, authenticate: async () => user },
    '../lib/literacy-engine': engine,
    '../lib/literacy-item-bank.json': seed,
    undici: { ProxyAgent: class {} },
  }).default;
  return {
    student, rows, as(role, academyId = 'academy-a') { user = { ...student, role, academyId, academy: { code: 'A' } }; },
    failResult(on) { failResult = on; },
    async call(action, body, params = {}) {
      const res = { code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; }, send(data) { this.data = data; return this; } };
      await handler({ query: { action, ...params }, body, method: body ? 'POST' : 'GET', headers: { host: 'test.example' } }, res);
      return res;
    }
  };
}

test('배정 → 학생 출제 → 채점 → 관리자 결과지·공유 링크, 재제출과 학원 분리', async () => {
  const f = fixture();
  const students = await f.call('students');
  assert.equal(students.data.items[0].band, 1);
  const entry = { memberId: f.student.id, band: 1, gradeStep: 1 };
  const assigned = await f.call('assign', { items: [entry, entry] });
  assert.equal(assigned.data.created.length, 1);
  assert.equal(assigned.data.skipped.length, 1);
  const id = (await f.call('assignments')).data.items[0].id;
  f.as('STUDENT');
  assert.equal((await f.call('my')).data.active[0].id, id);
  const started = await f.call('start', { assignmentId: id });
  assert.equal(started.data.items.length, 35);
  assert.ok(started.data.items.every(i => i.answer === undefined));
  const answers = started.data.items.map(i => ({ itemId: i.id, choice: seed.items.find(s => s.id === i.id).answer, ms: 1000 }));
  assert.equal((await f.call('submit', { assignmentId: id, answers: answers.map(a => ({ ...a, choice: null })) })).code, 400);
  f.failResult(true);
  assert.equal((await f.call('submit', { assignmentId: id, answers })).code, 500);
  assert.equal((await f.call('my')).data.active[0].status, 'IN_PROGRESS');
  f.failResult(false);
  assert.equal((await f.call('submit', { assignmentId: id, answers })).data.score, 100);
  assert.equal((await f.call('submit', { assignmentId: id, answers })).data.score, 100);
  assert.equal((await f.call('my')).data.history.length, 1);
  f.as('DIRECTOR');
  const record = (await f.call('assignments')).data.items[0];
  assert.equal(record.status, 'COMPLETED');
  const report = await f.call('result', undefined, { id: record.resultId });
  assert.equal(report.data.record.result.correct, 35);
  assert.equal(report.data.history.length, 1);
  const link = new URL((await f.call('share_link', undefined, { id: record.resultId })).data.url);
  const shared = await f.call('public_report', undefined, { id: record.resultId, t: link.searchParams.get('t') });
  assert.equal(shared.code, 200);
  assert.equal(shared.data.record.responses, undefined);
  assert.equal((await f.call('public_report', undefined, { id: record.resultId, t: 'invalid' })).code, 403);
  f.as('DIRECTOR', 'other-academy');
  assert.equal((await f.call('assignments')).data.items.length, 0);
  assert.equal((await f.call('result', undefined, { id: record.resultId })).code, 403);
});

test('같은 밴드 재응시 시 직전 35문항을 모두 피해 새 35문항으로 출제하고, 구버전 DB 편집본은 최신 시드로 폴백한다', async () => {
  const f = fixture();
  // 구버전(25문항용, 영역당 선정 5개) DB 편집본이 남아 있는 상태 시뮬레이션
  const staleItems = seed.items.filter(it => it.status === '선정').slice(0, 60);
  f.rows.set('literacy_bank', { key: 'literacy_bank', scope: 'literacy_bank', revision: 4, value: { version: '2026-10-14-edited', items: staleItems } });

  await f.call('assign', { items: [{ memberId: f.student.id, band: 1, gradeStep: 1 }] });
  const id1 = (await f.call('assignments')).data.items[0].id;
  f.as('STUDENT');
  const firstStart = await f.call('start', { assignmentId: id1 });
  assert.equal(firstStart.code, 200);
  assert.equal(firstStart.data.items.length, 35);
  const firstIds = new Set(firstStart.data.items.map(i => i.id));
  const answers1 = firstStart.data.items.map(i => ({ itemId: i.id, choice: seed.items.find(s => s.id === i.id).answer, ms: 500 }));
  assert.equal((await f.call('submit', { assignmentId: id1, answers: answers1 })).code, 200);

  // 같은 밴드(밴드1) 재배정 및 시작 -> 직전 35문항과 중복 0개
  f.as('DIRECTOR');
  await f.call('assign', { items: [{ memberId: f.student.id, band: 1, gradeStep: 1 }] });
  const id2 = (await f.call('assignments')).data.items.find(a => a.id !== id1).id;
  f.as('STUDENT');
  const secondStart = await f.call('start', { assignmentId: id2 });
  assert.equal(secondStart.code, 200);
  assert.equal(secondStart.data.items.length, 35);
  assert.equal(secondStart.data.items.filter(i => firstIds.has(i.id)).length, 0);

  // 마스터 신규 문항 저장: 밴드1 학습도구어 3층(4보기), 밴드2 학습도구어 5층(4보기), 밴드1 요약(어려움, 3보기)
  f.as('MASTER');
  const bankInfo = await f.call('bank');
  assert.equal(bankInfo.data.items.length, 341);
  assert.equal(bankInfo.data.revision, 4);
  const saveToolB1S3 = await f.call('bank_save', {
    revision: bankInfo.data.revision,
    item: { band: 1, area: '학습도구어', status: '예비', stratum: '3', question: '테스트 3층 문항', choices: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ'], answer: 0 },
  });
  assert.equal(saveToolB1S3.code, 200);
  const saveToolB2S5 = await f.call('bank_save', {
    revision: bankInfo.data.revision + 1,
    item: { band: 2, area: '학습도구어', status: '예비', stratum: '5', question: '테스트 5층 문항', choices: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ'], answer: 1 },
  });
  assert.equal(saveToolB2S5.code, 200);
  const saveHard = await f.call('bank_save', {
    revision: bankInfo.data.revision + 2,
    item: { band: 1, area: '요약', status: '예비', stratum: '어려움', question: '테스트 어려움 문항', choices: ['ㄱ', 'ㄴ', 'ㄷ'], answer: 2 },
  });
  assert.equal(saveHard.code, 200);
});

test('개편된 문해력 프런트엔드 스크립트 구문 무결성', () => {
  for (const rel of [
    'public_html/js/literacy/literacy-bank-data.js',
    'public_html/js/literacy/literacy-common.js',
    'public_html/js/literacy/literacy-student.js',
    'public_html/js/literacy/literacy-admin.js',
    'public_html/js/master/master-literacy.js',
  ]) {
    new vm.Script(read(rel));
  }
});

test('이미지 업로드 권한·형식 검증과 신규 문항 저장 후 이미지 조회', async () => {
  const f = fixture();
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
  const body = { mime: 'image/png', base64: png };
  assert.equal((await f.call('image_upload', body)).code, 403);
  f.as('MASTER');
  assert.equal((await f.call('image_upload', { ...body, base64: Buffer.from('<svg>invalid</svg>').toString('base64') })).code, 400);
  assert.equal((await f.call('image_upload', { ...body, base64: 'a'.repeat(700001) })).code, 413);
  const uploaded = await f.call('image_upload', body);
  assert.equal(uploaded.code, 200);
  const item = { ...seed.items[0], id: undefined, image: uploaded.data.url };
  const saved = await f.call('bank_save', { revision: 0, item });
  assert.equal(saved.code, 200);
  assert.ok((await f.call('bank')).data.items.some(i => i.id === saved.data.id && i.image === uploaded.data.url));
  f.as('STUDENT');
  const id = new URL(uploaded.data.url, 'https://test.example').searchParams.get('id');
  const image = await f.call('image', undefined, { id });
  assert.equal(image.code, 200);
  assert.equal(image.data.toString('base64'), png);
});

test('문항 이미지와 화면 연결 자산이 존재한다', () => {
  for (const item of seed.items) {
    for (const asset of [item.image, ...(item.choiceImages || [])].filter(Boolean)) {
      if (!asset.startsWith('https:')) assert.ok(fs.existsSync(path.join(root, 'public_html', asset)), asset);
    }
  }
  for (const page of ['admin_preview.html', 'student_preview.html', 'master_preview.html', 'literacy_report.html']) {
    for (const match of read('public_html/' + page).matchAll(/(?:src|href)="([^"?]*(?:literacy)[^"?]*)(?:\?[^"]*)?"/g)) {
      assert.ok(fs.existsSync(path.join(root, 'public_html', match[1])), match[1]);
    }
  }
});

test('문해력 진단 API는 개설 학급 전체를 반환하고 배정 내역의 학급을 최신 학생 소속으로 동기화한다', async () => {
  const rows = new Map();
  const s1 = { id: 'std-1', name: '김일번', username: 's1', grade: '초등 4학년', role: 'STUDENT', status: 'APPROVED', academyId: 'academy-a', classGroup: { id: 'c1', name: 'A Class' } };
  const s2 = { id: 'std-2', name: '이번님', username: 's2', grade: '초등 5학년', role: 'STUDENT', status: 'APPROVED', academyId: 'academy-a', classGroup: null };
  const classRows = [
    { id: 'c1', name: 'A Class', targetGrade: '초등 4학년', academyId: 'academy-a' },
    { id: 'c2', name: 'B Class', targetGrade: '초등 5학년', academyId: 'academy-a' },
  ];
  const user = { id: 'dir-1', role: 'DIRECTOR', name: '원장님', academyId: 'academy-a', academy: { code: 'ACAD-A' } };
  const db = {
    member: { findMany: async () => [s1, s2] },
    classGroup: { findMany: async ({ where }) => classRows.filter(c => c.academyId === where.academyId) },
    portalSetting: {
      findUnique: async ({ where }) => structuredClone(rows.get(where.key) || null),
      findMany: async ({ where }) => [...rows.values()].filter(r => r.scope === where.scope),
      create: async ({ data }) => {
        const row = { revision: 1, ...structuredClone(data) };
        rows.set(data.key, row);
        return row;
      },
    },
  };
  const brand = require('./test-portal-brand.cjs')(db);
  const billingPolicy = load('lib/billing-policy.ts');
  const http = load('lib/portal-http.ts', { './prisma': { prisma: db }, './portal-auth': {}, './portal-brand': brand });
  const handler = load('api/literacy.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-brand': brand,
    '../lib/billing-policy': billingPolicy,
    '../lib/kakao-wallet': {},
    '../lib/portal-http': { ...http, authenticate: async () => user },
    '../lib/literacy-engine': engine,
    '../lib/literacy-item-bank.json': seed,
    undici: { ProxyAgent: class {} },
  }).default;
  const call = async (action, body) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; }, send(d) { this.data = d; return this; } };
    await handler({ query: { action }, body, method: body ? 'POST' : 'GET', headers: { host: 'test.example' } }, res);
    return res;
  };

  // 학생이 없더라도 개설된 학급(B Class)이 students 응답의 classes에 모두 포함되어야 함
  const studentsRes = await call('students');
  assert.equal(studentsRes.code, 200);
  assert.deepEqual(studentsRes.data.classes.map(c => c.name), ['A Class', 'B Class']);
  assert.equal(studentsRes.data.items.find(i => i.id === 'std-2').classGroup, '미지정');

  // 배정 시점에는 미지정이었던 s2를 이후 B Class로 옮기면 assignments 응답에서도 B Class로 동기화
  await call('assign', { items: [{ memberId: 'std-2', band: 1, gradeStep: 2 }] });
  s2.classGroup = { id: 'c2', name: 'B Class' };
  const assignRes = await call('assignments');
  assert.equal(assignRes.code, 200);
  assert.deepEqual(assignRes.data.classes.map(c => c.name), ['A Class', 'B Class']);
  assert.equal(assignRes.data.items[0].classGroup, 'B Class');
});

test('문해력 진단 테스트 부여 모달의 학급 드롭다운·즉시 필터·실시간 학급 동기화 및 교사 권한 제한이 동작한다', async () => {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', textContent: '', value: id.includes('Filter') ? 'ALL' : '', checked: false, disabled: false, style: {}, classList: { add() {}, remove() {}, toggle() {} } });
    return elements.get(id);
  };
  let isTeacher = false;
  const apiStudents = {
    items: [
      { id: 's1', name: '김태환', username: 'look03', grade: '초등 4학년', classGroup: 'A Class', gradeStep: 3, band: 2, hasActive: false },
      { id: 's2', name: '김빵빵', username: 'look4', grade: '초등 2학년', classGroup: '미지정', gradeStep: 2, band: 1, hasActive: false },
    ],
    classes: [
      { id: 'c1', name: 'A Class', grade: '초등 4학년' },
      { id: 'c2', name: 'B Class', grade: '초등 5학년' },
    ],
  };
  let modalsCreated = false;
  const ctx = vm.createContext({
    document: {
      getElementById: id => (id === 'litAssignModal' && !modalsCreated ? null : el(id)),
      querySelector: () => null,
      body: { insertAdjacentHTML: (_p, html) => { modalsCreated = true; elements.set('__modals', { innerHTML: html }); } }
    },
    jQuery: () => ({ modal() {} }),
    URLSearchParams,
    AbortSignal,
    academyClassList: [
      { id: 'c1', serverId: 'c1', name: 'A Class', grade: '초등 4학년' },
      { id: 'c2', serverId: 'c2', name: 'B Class', grade: '초등 5학년' },
    ],
    isCurrentLoggedInTeacher: () => isTeacher,
    getTeacherAssignedClasses: () => [{ id: 'c1', name: 'A Class', grade: '초등 4학년' }],
    fetch: async (url) => ({
      ok: true,
      json: async () => (url.includes('action=students') ? apiStudents : { items: [], classes: apiStudents.classes }),
    }),
    scrollTo() {},
    setTimeout,
  });
  ctx.window = ctx;
  for (const file of ['literacy-common', 'literacy-admin']) vm.runInContext(read('public_html/js/literacy/' + file + '.js'), ctx);

  await ctx.NanoLiteracyAdmin.openAssign();
  const modalsHtml = elements.get('__modals').innerHTML;
  assert.match(modalsHtml, /id="litPickClass"[^>]*onchange="NanoLiteracyAdmin\.renderPick\(\)"/);
  assert.ok(el('litPickClass').innerHTML.includes('value="A Class"'));
  assert.ok(el('litPickClass').innerHTML.includes('value="B Class"'), '원생이 없어도 개설된 B Class가 드롭다운에 연동되어야 함');
  assert.ok(el('litPickClass').innerHTML.includes('value="미지정"'));

  // 학급 필터 변경 시 해당 학급 원생만 즉시 노출되고 전체 선택 상태가 동기화됨
  el('litPickClass').value = 'A Class';
  ctx.NanoLiteracyAdmin.renderPick();
  assert.ok(el('litPickList').innerHTML.includes('김태환'));
  assert.ok(!el('litPickList').innerHTML.includes('김빵빵'));

  el('litPickClass').value = 'B Class';
  ctx.NanoLiteracyAdmin.renderPick();
  assert.match(el('litPickList').innerHTML, /조건에 맞는 원생이 없습니다/);

  // 회원/학급 관리에서 신규 학급 추가 시 syncClasses로 즉시 반영
  ctx.academyClassList.push({ id: 'c3', serverId: 'c3', name: 'C Class', grade: '초등 6학년' });
  ctx.NanoLiteracyAdmin.syncClasses(ctx.academyClassList);
  assert.ok(el('litPickClass').innerHTML.includes('value="C Class"'));
  assert.ok(el('litClassFilter').innerHTML.includes('value="C Class"'));

  // 교사 계정 로그인 시 담당 학급(A Class)과 담당 원생만 표시
  isTeacher = true;
  el('litPickClass').value = 'ALL';
  ctx.NanoLiteracyAdmin.syncClasses(ctx.academyClassList);
  ctx.NanoLiteracyAdmin.renderPick();
  assert.ok(el('litPickClass').innerHTML.includes('전체 담당 학급'));
  assert.ok(!el('litPickClass').innerHTML.includes('value="B Class"'));
  assert.ok(!el('litPickClass').innerHTML.includes('value="미지정"'));
  assert.ok(el('litPickList').innerHTML.includes('김태환'));
  assert.ok(!el('litPickList').innerHTML.includes('김빵빵'));
});

test('학생단 문해력 진단 이력 및 완료 화면은 점수를 숨기고 응시 일자와 맞은/전체 문항 개수만 표시한다', async () => {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', textContent: '', style: {} });
    return elements.get(id);
  };
  let overlayEl = null;
  const ctx = vm.createContext({
    document: {
      getElementById: id => (id === 'ltEnhancedStyleV2' ? {} : el(id)),
      querySelector: () => null,
      head: { appendChild() {} },
      body: { style: {}, appendChild: node => { overlayEl = node; } },
      createElement: () => ({ id: '', innerHTML: '', style: {}, scrollTop: 0 }),
    },
    URLSearchParams,
    AbortSignal,
    history: { pushState() {} },
    performance: { now: () => 1000 },
    addEventListener() {},
    fetch: async (url) => {
      if (url.includes('action=my')) {
        return {
          ok: true,
          json: async () => ({
            active: [],
            history: [{ id: 'a1', date: '2026-12-22T01:00:00.000Z', correct: 28, total: 35, score: 80 }],
          }),
        };
      }
      if (url.includes('action=start')) {
        return {
          ok: true,
          json: async () => ({
            assignmentId: 'a2',
            items: [{ id: 'Q1', area: '어휘이해력', question: '질문', choices: ['1', '2', '3'] }],
            autoRead: false,
            big: false,
          }),
        };
      }
      if (url.includes('action=submit')) {
        return {
          ok: true,
          json: async () => ({ ok: true, correct: 1, total: 1, score: 100, finishedAt: '2026-12-22T01:30:00.000Z' }),
        };
      }
      return { ok: true, json: async () => ({}) };
    },
  });
  ctx.window = ctx;
  for (const file of ['literacy-common', 'literacy-student']) {
    vm.runInContext(read('public_html/js/literacy/' + file + '.js'), ctx);
  }

  // 1) 테스트 이력 카드 검증: 점수('80점') 제외, 일자 + '28 / 35문항'만 노출
  await ctx.NanoLiteracyStudent.renderPanel();
  const panelHtml = el('p-literacy').innerHTML;
  assert.ok(panelHtml.includes('2026. 12. 22.'));
  assert.ok(panelHtml.includes('28 / 35'));
  assert.ok(!panelHtml.includes('80점'));
  assert.ok(!panelHtml.includes('학부모 리포트 발송'));

  // 2) 테스트 제출 완료 화면 검증: 점수('100점')·등급 제외, 응시 일자 + '1 / 1문항'만 노출
  await ctx.NanoLiteracyStudent.start('a2');
  ctx.NanoLiteracyStudent.choose(0);
  ctx.NanoLiteracyStudent.next();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(overlayEl && overlayEl.innerHTML.includes('2026. 12. 22.'));
  assert.ok(overlayEl.innerHTML.includes('1 / 1'));
  assert.ok(!overlayEl.innerHTML.includes('100점'));
  assert.ok(!overlayEl.innerHTML.includes('1차 종합 진단 점수'));
  assert.ok(!overlayEl.innerHTML.includes('진단 단계 판정'));
});
