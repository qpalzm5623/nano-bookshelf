const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'public_html/admin_preview.js'), 'utf8');
const ast = ts.createSourceFile('admin.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
function ui(names, extra = {}) {
  const ctx = vm.createContext({ NANO_FRIEND_IDS: ['nano', 'toto', 'booki', 'mir'], ...extra }); ctx.window = ctx;
  for (const name of names) {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name.text === name);
    vm.runInContext(node.getText(ast), ctx);
  }
  return ctx;
}
test('학생의 저장된 선택을 우선하고 이름·아이디로 캐릭터를 임의 배정하지 않는다', () => {
  const ctx = ui(['getStudentCharacterId'], { NanoPortal: { remote: true }, localStorage: { getItem: () => 'mir' } });
  assert.equal(ctx.getStudentCharacterId({ characterId: 'booki', username: 'look1' }), 'booki');
  assert.equal(ctx.getStudentCharacterId({ name: '박진호', username: 'look1' }), 'nano');
  assert.equal(ctx.getStudentCharacterId({ name: '다른 학생', username: 'different' }), 'nano');
  assert.equal(ctx.getStudentCharacterId({ characterId: 'invalid' }), 'nano');
  ctx.NanoPortal.remote = false;
  assert.equal(ctx.getStudentCharacterId({ username: 'local' }), 'mir');
});
test('학생 서버 ID로 최신 선택·성장 단계를 적용하고 늦은 이전 조회는 무시한다', async () => {
  const pending = [], status = {}, renders = [];
  const ctx = ui(['refreshAdminRankingCharacters'], {
    adminRankCharacterRequest: 0, currentAcademyInfo: { id: 'A' }, document: { getElementById: () => status },
    studentDataList: [{ serverId: 's1', name: '동명' }, { serverId: 's2', name: '동명' }],
    renderAdminRankingView: skip => renders.push(skip),
    NanoPortal: { api: () => new Promise(resolve => pending.push(resolve)) }
  });
  const first = ctx.refreshAdminRankingCharacters(), second = ctx.refreshAdminRankingCharacters();
  pending[1]({ items: [{ memberId: 's2', characterId: 'booki', stage: 2 }, { memberId: 's1', characterId: 'toto', stage: 3 }] }); await second;
  pending[0]({ items: [{ memberId: 's1', characterId: 'mir', stage: 1 }] }); await first;
  assert.equal(ctx.studentDataList[0].characterId, 'toto'); assert.equal(ctx.studentDataList[0].characterStage, 3);
  assert.equal(ctx.studentDataList[1].characterId, 'booki'); assert.deepEqual(renders, [true]);
});
test('학원을 전환한 뒤 도착한 캐릭터 응답은 현재 학생 목록에 적용하지 않는다', async () => {
  let resolve;
  const ctx = ui(['refreshAdminRankingCharacters'], {
    adminRankCharacterRequest: 0, currentAcademyInfo: { id: 'A' }, document: { getElementById: () => ({}) },
    studentDataList: [{ serverId: 's1', characterId: 'nano' }], renderAdminRankingView() { throw Error('stale render'); },
    NanoPortal: { api: () => new Promise(done => { resolve = done; }) }
  });
  const task = ctx.refreshAdminRankingCharacters(); ctx.currentAcademyInfo.id = 'B';
  resolve({ items: [{ memberId: 's1', characterId: 'mir', stage: 3 }] }); await task;
  assert.equal(ctx.studentDataList[0].characterId, 'nano');
});
test('TOP 3 카드는 1~2명도 표시하고 캐릭터 단계·왕관·문자 이스케이프를 유지한다', () => {
  const ctx = ui(['escapeRankingText', 'renderAdminRankingPodium'], { getCharacterSvg: (id, size, stage) => `<svg data-id="${id}" data-stage="${stage}"></svg>` });
  const students = ['nano', 'toto', 'booki'].map((charId, i) => ({ charId, stage: i + 1, name: '<학생>', grade: '초등 3학년', points: 100, books: 4 }));
  for (const count of [0, 1, 2, 3]) {
    const html = ctx.renderAdminRankingPodium(students.slice(0, count));
    assert.equal((html.match(/<article /g) || []).length, count);
    assert.equal((html.match(/class="champion-crown"/g) || []).length, count ? 1 : 0);
    assert.ok(!html.includes('<학생>'));
  }
  assert.match(ctx.renderAdminRankingPodium(students), /data-id="booki" data-stage="3"/);
});
test('랭킹은 월별 독서량으로 캐릭터 단계를 변경하지 않는다', () => {
  const ctx = ui(['getStudentCharacterId', 'buildAdminRankingRows'], {
    NanoPortal: { remote: true }, getLoadedLearningLogs: () => [{ studentId: 'u1', date: '2026-10-01', score: 90 }],
    studentDataList: [{ id: 'u1', name: '학생', characterId: 'booki', characterStage: 3, bookCount: 1, points: 10 }]
  });
  assert.equal(ctx.buildAdminRankingRows('2026-10')[0].stage, 3);
  assert.equal(ctx.buildAdminRankingRows('2026-09')[0].stage, 3);
});
test('지난달·지지난달 드롭다운 변경 시 선택 월이 초기화되지 않고 현행 포인트 적립 기준으로 정확히 합산한다', () => {
  const periodSel = { value: '2026-09', options: [{ value: '2026-11' }, { value: '2026-10' }, { value: '2026-09' }], innerHTML: '' };
  const classSel = { value: 'all', options: [{ value: 'all' }], innerHTML: '' };
  const ctx = ui(['getAdminRankMonthOptions', 'populateAdminRankFilters', 'getStudentCharacterId', 'buildAdminRankingRows'], {
    adminRankMode: 'MONTH', adminRankPeriod: '2026-11', adminRankClass: 'all', academyClassList: [],
    document: { getElementById: id => id === 'adminRankPeriodSelect' ? periodSel : (id === 'adminRankClassSelect' ? classSel : null) },
    getLoadedLearningLogs: () => [
      { id: '1', studentId: 'u1', bookId: 'B1', grade: '초등 4학년', date: '2026-09-10', submittedAt: '2026-09-10T05:00:00Z', score: 100, correctCount: 5, thoughtAnswer: '재미있었다' }, // (5*3*1.2=18) + (5*1.2=6) = 24P
      { id: '2', studentId: 'u1', bookId: 'B1', grade: '초등 4학년', date: '2026-09-12', submittedAt: '2026-09-12T05:00:00Z', score: 80, correctCount: 4, thoughtAnswer: '' },             // 2회차: round(4*3*1.2)=14P
      { id: '3', studentId: 'u1', bookId: 'B1', grade: '초등 4학년', date: '2026-09-15', submittedAt: '2026-09-15T05:00:00Z', score: 100, correctCount: 5, thoughtAnswer: '세번째' },        // 3회차 초과: 0P
      { id: '4', studentId: 'u1', bookId: 'B2', grade: '초등 2학년', date: '2026-09-20', submittedAt: '2026-09-20T05:00:00Z', score: 40, correctCount: 2, thoughtAnswer: '미통과' },         // 60점 미만: 0P
      { id: '5', studentId: 'u1', bookId: 'B3', grade: '초등 2학년', date: '2026-10-05', submittedAt: '2026-10-05T05:00:00Z', score: 80, correctCount: 4, thoughtAnswer: '생각' }            // 지난달(10월): 4*3 + 5 = 17P
    ],
    studentDataList: [{ id: 'u1', username: 'u1', name: '김나노', characterId: 'nano', characterStage: 2, grade: '초등 4학년', classGroup: 'A반' }]
  });
  ctx.populateAdminRankFilters();
  assert.equal(ctx.adminRankPeriod, '2026-09');
  assert.equal(periodSel.value, '2026-09');

  const sepRows = ctx.buildAdminRankingRows();
  assert.equal(sepRows[0].points, 38); // 24P + 14P + 0P + 0P = 38P
  assert.equal(sepRows[0].books, 1);   // 고유 인증 도서 B1 1권

  const octRows = ctx.buildAdminRankingRows('2026-10');
  assert.equal(octRows[0].points, 17); // 12P + 5P = 17P
  assert.equal(octRows[0].books, 1);   // 고유 인증 도서 B3 1권
});

function load(file, deps) {
  const brand = require('./test-portal-brand.cjs')((deps['../lib/prisma'] || deps['./prisma'] || {}).prisma);
  deps = { '../lib/portal-brand': brand, './portal-brand': brand, ...deps };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: name => deps[name] || require(name), console });
  return exports;
}
test('캐릭터 API는 소속 학생의 선택만 조회하고 학생 화면과 같은 성장 규칙을 적용한다', async () => {
  const http = load('lib/portal-http.ts', { './prisma': {}, './portal-auth': {} });
  let user = { role: 'TEACHER', academyId: 'a1' }, lookups = 0;
  const db = {
    member: { findMany: async ({ where }) => { lookups++; assert.equal(where.academyId, 'a1'); assert.equal(where.status, 'APPROVED'); return [{ id: 's1' }, { id: 's2' }]; } },
    portalSetting: { findMany: async ({ where }) => { assert.deepEqual(Array.from(where.key.in), ['character:s1', 'character:s2']); return [{ key: 'character:s1', value: { characterId: 'booki' } }]; } }
  };
  const run = load('api/activity.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-http': { ...http, authenticate: async () => user, academyScope: async (u, code) => { if (code !== 'A') http.master(u); return u.academyId; } },
    '../lib/portal-learning': { readingProgress: async () => new Map([['s1', { natureRead: 100, totalRead: 100 }], ['s2', { totalRead: 30 }]]) }
  }).default;
  const response = () => ({ code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } });
  const req = { method: 'GET', query: { action: 'characters', academy: 'A' } }, res = response();
  await run(req, res);
  assert.equal(res.code, 200); assert.equal(res.data.items[0].characterId, 'booki'); assert.equal(res.data.items[0].stage, 2);
  assert.equal(res.data.items[1].characterId, 'nano'); assert.equal(res.data.items[1].stage, 2);
  const denied = response(); await run({ ...req, query: { ...req.query, academy: 'OTHER' } }, denied); assert.equal(denied.code, 403);
  user = { ...user, role: 'STUDENT' }; const student = response(); await run(req, student); assert.equal(student.code, 403); assert.equal(lookups, 1);
});

test('북퀴즈 추천은 60점 이상에서 활성화되고 9종 고유 반응과 성장 외형을 보존한다', () => {
  const artCtx = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public_html/js/reading-progress.js'), 'utf8'), artCtx);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public_html/js/quiz-result-art.js'), 'utf8'), artCtx);
  const NanoQuizResult = artCtx.NanoQuizResult;
  const book = { id: 'FA000003', bookNo: 'FA000003', title: '오즈의 마법사', readingGenre: 'fiction' };

  // 1) 60점 미만(0, 40, 59점)에서는 비활성화(disabled)
  for (const lowScore of [0, 40, 59]) {
    const html = NanoQuizResult.render(lowScore, 'nano', book, { stage: 1 });
    assert.ok(html.includes('id="btnQuizRecommend"'), `${lowScore}점 추천 버튼 렌더링 확인`);
    assert.ok(html.includes('is-disabled') && html.includes('disabled aria-disabled="true"'), `${lowScore}점은 비활성화되어야 함`);
    assert.ok(!html.includes('onclick="handleQuizBookRecommend(this)"'), `${lowScore}점은 클릭 핸들러가 없어야 함`);
  }

  // 2) 60점 이상(60, 80, 100점)에서는 활성화
  for (const passScore of [60, 80, 100]) {
    const html = NanoQuizResult.render(passScore, 'nano', book, { stage: 2 });
    assert.ok(html.includes('id="btnQuizRecommend"'), `${passScore}점 추천 버튼 렌더링 확인`);
    assert.ok(!html.includes('disabled aria-disabled="true"'), `${passScore}점은 활성화되어야 함`);
    assert.ok(html.includes('onclick="handleQuizBookRecommend(this)"'), `${passScore}점은 클릭 핸들러가 있어야 함`);
  }

  // 3) 이미 추천 완료한 도서는 추천 완료 상태 표시
  const recHtml = NanoQuizResult.render(80, 'nano', book, { stage: 2, isRecommended: true });
  assert.ok(recHtml.includes('is-recommended') && recHtml.includes('추천 완료'));

  // 4) 기존 저장 ID와 27개 성장 외형을 유지하며 각 캐릭터가 고유한 추천 반응을 보여 줍니다.
  const allFriends = ['nano', 'toto', 'booki', 'pico', 'popo', 'chichi', 'lumi', 'mir', 'jelly'];
  assert.deepEqual(Object.keys(NanoQuizResult.characters), allFriends);
  const studentHtml = fs.readFileSync(path.join(root, 'public_html/student_preview.html'), 'utf8');
  const quizCss = fs.readFileSync(path.join(root, 'public_html/css/quiz-result.css'), 'utf8');
  assert.equal(NanoQuizResult.characters.lumi.name, '루나');
  assert.equal(NanoQuizResult.characters.jelly.name, '솜이');
  assert.equal(new Set([...quizCss.matchAll(/--friend-celebrate:\s*(\w+)/g)].map(match => match[1])).size, 9);
  assert.match(quizCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(quizCss, /animation: none !important/);
  assert.match(recHtml, /aria-pressed="true"/);
  assert.match(recHtml, /추천을 취소하려면 다시 눌러 주세요/);

  for (const fid of allFriends) {
    assert.ok(new RegExp(`\\b${fid}\\s*:`).test(studentHtml.split('CHAR_RECOMMEND_REACTIONS')[1]), `${fid} 추천 기쁨 대사 존재 확인`);
    assert.equal(new Set([1, 2, 3].map(stage => NanoQuizResult.avatar(fid, 100, stage))).size, 3);
    for (const stg of [1, 2, 3]) {
      const avatar = NanoQuizResult.avatar(fid, 100, stg);
      assert.ok(avatar.includes('role="img"') && avatar.includes('aria-label="' + NanoQuizResult.characters[fid].name + ' ' + stg + '단계"'));
      for (const score of [0, 60, 80, 100]) assert.ok(NanoQuizResult.render(score, fid, book, { stage: stg }).includes('data-stage="' + stg + '"'));
      const rendered = NanoQuizResult.render(80, fid, book, { stage: stg });
      assert.ok(rendered.includes(`data-friend="${fid}"`), `${fid} 캐릭터 식별자 확인`);
      assert.ok(rendered.includes('class="qr-eyes-joy"'), `${fid} ${stg}단계 반달 눈웃음 파츠 확인`);
      assert.ok(rendered.includes('class="qr-arms-joy"'), `${fid} ${stg}단계 고유 제스처 확인`);
      assert.ok(rendered.includes('class="qr-signature-effect qr-effect-' + fid + '"'), `${fid} ${stg}단계 고유 추천 효과 확인`);
      assert.ok(!rendered.includes('qr-joy-burst') && !rendered.includes('qr-joy-thumb-badge'), '공통 하트·따봉 폭죽을 사용하지 않음');
    }
  }
});

test('추천 API는 60점 이상 인증 도서만 허용하며 기존 마스터 추천 수 위에 중복 없이 누적한다', async () => {
  const http = load('lib/portal-http.ts', { './prisma': {}, './portal-auth': {} });
  const user = { id: 'stu-1', role: 'STUDENT', academyId: 'a1' };
  const store = new Map([
    ['legacy_book_social_stats', { key: 'legacy_book_social_stats', scope: 'system', value: { recommends: { FA000003: 39, FA000001: 20 } } }]
  ]);
  let passAttempt = null;

  const db = {
    book: {
      findFirst: async ({ where }) => {
        const q = where.OR[0].bookNo;
        if (q === 'FA000003') return { id: 'book-uuid-3', bookNo: 'FA000003', isRecommended: false };
        return null;
      }
    },
    quizAttempt: {
      findFirst: async ({ where }) => {
        assert.equal(where.memberId, 'stu-1');
        assert.equal(where.score.gte, 60);
        return passAttempt;
      }
    },
    portalSetting: {
      findUnique: async ({ where }) => store.get(where.key) || null,
      findMany: async ({ where }) => Array.from(store.values()).filter(r => r.scope === where.scope),
      create: async ({ data }) => {
        if (store.has(data.key)) throw Object.assign(Error('Unique key'), { code: 'P2002' });
        const next = { ...data, revision: 1 };
        store.set(data.key, next);
        return next;
      },
      updateMany: async ({ where, data }) => {
        const prev = store.get(where.key);
        if (!prev || prev.revision !== where.revision) return { count: 0 };
        store.set(where.key, { ...prev, scope: data.scope, value: data.value, revision: prev.revision + data.revision.increment });
        return { count: 1 };
      }
    }
  };

  const run = load('api/activity.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-http': { ...http, authenticate: async () => user },
    '../lib/portal-learning': {}
  }).default;
  const response = () => ({ code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } });

  // 1) 60점 이상 인증 이력이 없는 경우(예: 40점) -> 403 차단 및 기존 추천 수(39) 변동 없음
  const denied = response();
  await run({ method: 'POST', query: { action: 'recommend' }, body: { bookId: 'FA000003' } }, denied);
  assert.equal(denied.code, 403);

  // 2) 60점 이상 인증 통과 후 추천 클릭 -> 기존 39 + 신규 1 = 40으로 누적!
  passAttempt = { id: 'att-pass-1' };
  const ok1 = response();
  await run({ method: 'POST', query: { action: 'recommend' }, body: { bookId: 'FA000003' } }, ok1);
  assert.equal(ok1.code, 200);
  assert.equal(ok1.data.alreadyRecommended, false);
  assert.equal(ok1.data.recommends, 40);
  assert.equal(store.get('legacy_book_social_stats').value.recommends.FA000003, 39); // 기존 마이그레이션 원본 훼손 없음

  // 3) 같은 학생이 또 눌러도 중복 증가 없이 40 유지
  const ok2 = response();
  await run({ method: 'POST', query: { action: 'recommend' }, body: { bookId: 'FA000003' } }, ok2);
  assert.equal(ok2.code, 200);
  assert.equal(ok2.data.alreadyRecommended, true);
  assert.equal(ok2.data.recommends, 40);
});


test('학생 랭킹 목록은 독서왕 딱지 없이 범위별 이름·아이디 규칙과 0점 제외를 적용해 표시하고 전국 랭킹에서만 이름 위에 학원명을 노출한다', () => {
  const html = fs.readFileSync(path.join(root, 'public_html/student_preview.html'), 'utf8');
  const scriptMatch = html.match(/function renderRank\(\) \{[\s\S]*?\n\}/);
  assert.ok(scriptMatch, 'student_preview.html에 renderRank 함수가 있어야 합니다');
  const escapeMatch = html.match(/function escapeStudentQuizText\([\s\S]*?\n\}/);
  assert.ok(escapeMatch, 'student_preview.html에 escapeStudentQuizText 함수가 있어야 합니다');

  const elements = {
    rankList: { innerHTML: '', textContent: '' },
    podiumAvatar1: { innerHTML: '' }, podiumName1: { innerText: '' }, podiumPoints1: { innerText: '' },
    podiumAvatar2: { innerHTML: '' }, podiumName2: { innerText: '' }, podiumPoints2: { innerText: '' },
    podiumAvatar3: { innerHTML: '' }, podiumName3: { innerText: '' }, podiumPoints3: { innerText: '' }
  };
  const rowsData = [
    { rank: 1, name: '박진호', username: 'look1', className: 'A Class', academyName: '주식회사 루크러닝', pt: 83, books: 4, me: true, charId: 'nano', stage: 1 },
    { rank: 2, name: '남궁민수', username: 'minsu99', className: 'B Class', academyName: '행복학원', pt: 40, books: 2, me: false, charId: 'nano', stage: 1 },
    { rank: 3, name: '<김빵빵>', username: 'bbang<1>', className: '', academyName: '행복학원', pt: 12, books: 1, me: false, charId: 'nano', stage: 1 },
    { rank: 4, name: '김철', username: 'chul02', className: 'C Class', academyName: '별빛학원', pt: 5, books: 0, me: false, charId: 'nano', stage: 1 },
    { rank: 5, name: '영점학생', username: 'zero01', className: 'A Class', academyName: '주식회사 루크러닝', pt: 0, books: 0, me: false, charId: 'nano', stage: 1 }
  ];
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: id => elements[id] || null },
    currentRankScope: 'academy',
    currentRankPeriod: 'month',
    fullRankDatabase: {
      class: { month: rowsData.map(r => ({ ...r })) },
      academy: { month: rowsData.map(r => ({ ...r })) },
      national: { month: rowsData.map(r => ({ ...r })) }
    },
    checkAcademyClassMode() {},
    updateAllCharacterAvatars() {},
    updateRankingHeaderTexts() {},
    clearRankPodium() {},
    getUserCharacterId: () => 'nano',
    getCharacterSvg: () => '<svg></svg>'
  });
  vm.runInContext(escapeMatch[0] + '\n' + scriptMatch[0], ctx);

  // 1) 학원 전체 랭킹: 이름은 전체 표기, 아이디는 앞 두 글자 + 나머지 * 처리, 0P 학생 제외, 본인 행은 목록 내 강조 배너(my-rank-banner)로 표시
  ctx.renderRank();
  const academyHtml = elements.rankList.innerHTML;
  assert.equal(academyHtml.includes('독서왕'), false, '랭킹 목록 카드에 독서왕 딱지가 남아있으면 안 됩니다');
  assert.equal(academyHtml.includes('rank-card-academy'), false, '학원 전체 랭킹에서는 이름 위에 학원명을 표시하지 않습니다');
  assert.equal(academyHtml.includes('영점학생'), false, '포인트가 0인 학생은 랭킹 목록에 표시되지 않아야 합니다');
  assert.equal(elements.podiumName1.innerText, '박진호');
  assert.match(academyHtml, /class="rank-card me my-rank-banner"[\s\S]*rank-hero-avatar/);
  assert.match(academyHtml, /<span>박진호<\/span><span class="rank-card-id">\(lo\*\*\*\)<\/span><span class="rank-card-class">A Class<\/span><span class="rank-card-self-badges"><span class="rank-card-me">나<\/span><span class="rank-hero-pct">상위 \d+%<\/span>/);
  assert.doesNotMatch(academyHtml, /포인트 순위/);
  assert.match(academyHtml, /rank-card-info[\s\S]*?rank-card-summary/);
  assert.match(academyHtml, /<span>남궁민수<\/span><span class="rank-card-id">\(mi\*\*\*\*\*\)<\/span>/);
  assert.match(academyHtml, /<span class="rank-card-id">\(bb\*\*\*\*\*\*\)<\/span><span class="rank-card-class">학급 미지정<\/span>/);
  assert.match(academyHtml, /83<span class="rank-card-pt-unit">P<\/span><\/span>[\s\S]*?<span class="rank-card-books">\(완독 4권\)<\/span>/);
  assert.equal(academyHtml.includes('<김빵빵>') || academyHtml.includes('<1>'), false, 'XSS 위험 문자는 이스케이프되어야 합니다');
  assert.equal(/id="p-ranking"[\s\S]{0,400}class="my-rank-banner"/.test(html), false, '상단 고정 my-rank-banner는 제거되고 전체 순위 목록 내부에만 강조 박스가 표시되어야 합니다');

  // 2) 우리 반 랭킹: 이름 전체 표기, 아이디 앞 두 글자 + 나머지 * 처리, 0P 제외
  ctx.currentRankScope = 'class';
  ctx.renderRank();
  const classHtml = elements.rankList.innerHTML;
  assert.equal(classHtml.includes('영점학생'), false);
  assert.match(classHtml, /<span>박진호<\/span><span class="rank-card-id">\(lo\*\*\*\)<\/span>/);

  // 3) 전국 랭킹: 학원명 위에 표시 + 이름 가운데 글자만 * 처리 + 아이디 앞 두 글자 + 나머지 * 처리 + 0P 제외
  ctx.currentRankScope = 'national';
  ctx.renderRank();
  const nationalHtml = elements.rankList.innerHTML;
  const acadIdx = nationalHtml.indexOf('rank-card-academy');
  const titleIdx = nationalHtml.indexOf('rank-card-title');
  assert.ok(acadIdx !== -1 && acadIdx < titleIdx, '전국 랭킹에서는 학원명이 이름보다 먼저(위에) 렌더링되어야 합니다');
  assert.ok(nationalHtml.includes('주식회사 루크러닝'), '전국 랭킹에 학원명이 표시되어야 합니다');
  assert.equal(nationalHtml.includes('영점학생'), false, '전국 랭킹에서도 포인트가 0인 학생은 제외되어야 합니다');
  assert.equal(elements.podiumName1.innerText, '박*호');
  assert.equal(elements.podiumName2.innerText, '남**수');
  assert.match(nationalHtml, /<span>박\*호<\/span><span class="rank-card-id">\(lo\*\*\*\)<\/span>/);
  assert.match(nationalHtml, /<span>남\*\*수<\/span><span class="rank-card-id">\(mi\*\*\*\*\*\)<\/span>/);
  assert.match(nationalHtml, /<span>김\*<\/span><span class="rank-card-id">\(ch\*\*\*\*\)<\/span>/);
  assert.equal(nationalHtml.includes('독서왕'), false);
});

test('학생 랭킹 API는 전국에서 이름 가운데 글자만 * 처리하고 전 범위에서 아이디 앞 2글자+나머지 *·0점 학생 제외를 적용한다', async () => {
  const http = load('lib/portal-http.ts', { './prisma': {}, './portal-auth': {} });
  const user = {
    id: 'stu-me',
    role: 'STUDENT',
    academyId: 'acad-1',
    classGroupId: 'class-1',
    points: 117,
    academy: { name: '주식회사 루크러닝' },
    classGroup: { name: 'A Class' }
  };
  let capturedSql = '';
  let mockRankedRows = [
    { id: 'stu-me', name: '박진호', username: 'look1', points: 244, academyName: '주식회사 루크러닝', className: 'A Class', amount: 117, books: 5, rank: 1, participants: 3 },
    { id: 'stu-2', name: '남궁민수', username: 'st5956', points: 100, academyName: '나노책장학원', className: '소리반', amount: 88, books: 3, rank: 2, participants: 3 },
    { id: 'stu-3', name: '이산', username: 'lee99', points: 40, academyName: '나노책장학원', className: '하늘반', amount: 15, books: 1, rank: 3, participants: 3 },
    { id: 'stu-zero', name: '영점학생', username: 'zero88', points: 0, academyName: '주식회사 루크러닝', className: 'A Class', amount: 0, books: 0, rank: 4, participants: 3 }
  ];
  const db = {
    $queryRaw: async (strings, ..._values) => {
      capturedSql = Array.isArray(strings) ? strings.join(' ? ') : String(strings);
      return mockRankedRows;
    },
    portalSetting: { findMany: async () => [] },
    quizAttempt: { findMany: async () => [] },
    readingDiary: { findMany: async () => [] }
  };
  const learning = load('lib/portal-learning.ts', {});
  const run = load('api/activity.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-http': { ...http, authenticate: async () => user },
    '../lib/portal-learning': { ...learning, readingProgress: async (_db, ids) => new Map(ids.map(id => [id, { totalRead: id === 'stu-me' ? 5 : 1 }])) }
  }).default;
  const response = () => ({ code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } });

  // 1) 전국 랭킹
  const natRes = response();
  await run({ method: 'GET', query: { action: 'rankings', scope: 'national', period: 'month' } }, natRes);
  assert.equal(natRes.code, 200);
  assert.match(capturedSql, /HAVING SUM\(p\.amount\) > 0/, 'DB 쿼리 단계에서 0포인트 학생을 제외해야 합니다');
  assert.match(capturedSql, /FROM eligible e JOIN points p ON p\."memberId" = e\.id/, '포인트 보유 학생만 INNER JOIN 해야 합니다');
  assert.deepEqual(natRes.data.rows.map(r => ({ name: r.name, username: r.username, pt: r.pt })), [
    { name: '박*호', username: 'lo***', pt: 117 },
    { name: '남**수', username: 'st****', pt: 88 },
    { name: '이*', username: 'le***', pt: 15 }
  ]);
  assert.equal(natRes.data.myRank, 1);

  // 2) 우리 반 / 우리 학원 랭킹: 이름 전체, 아이디 앞 2글자 + 나머지 * 처리
  for (const scope of ['class', 'academy']) {
    const res = response();
    await run({ method: 'GET', query: { action: 'rankings', scope, period: 'month' } }, res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.data.rows.map(r => ({ name: r.name, username: r.username })), [
      { name: '박진호', username: 'lo***' },
      { name: '남궁민수', username: 'st****' },
      { name: '이산', username: 'le***' }
    ]);
  }

  // 3) 본인이 0점인 경우: rows에서 제외되고 myRank는 null, myPoints는 0
  mockRankedRows = [{ id: 'stu-2', name: '남궁민수', username: 'st5956', points: 100, academyName: '주식회사 루크러닝', className: 'A Class', amount: 50, books: 2, rank: 1, participants: 1 }];
  const zeroMeRes = response();
  await run({ method: 'GET', query: { action: 'rankings', scope: 'academy', period: 'month' } }, zeroMeRes);
  assert.equal(zeroMeRes.code, 200);
  assert.equal(zeroMeRes.data.myRank, null);
  assert.equal(zeroMeRes.data.myPoints, 0);
  assert.equal(zeroMeRes.data.myBooks, 5);
  assert.deepEqual(zeroMeRes.data.rows.map(r => r.username), ['st****']);
});

test('A4 명예의 전당 포스터는 왕관 잘림을 방지하고 상단 배지·격려문·원장명 대신 강조 타이틀과 친필 서명을 렌더링한다', () => {
  const adminCss = fs.readFileSync(path.join(root, 'public_html/css/admin_preview.css'), 'utf8');
  assert.match(adminCss, /\.poster-podium-col\s*\{[^}]*overflow:\s*visible;/, '포디움 컬럼은 왕관 잘림 방지를 위해 overflow: visible이어야 합니다');
  assert.match(adminCss, /body\.is-printing-poster\s+\.poster-podium-col\s*\{[^}]*overflow:\s*visible\s*!important;/, '인쇄 시에도 포디움 컬럼 overflow: visible이 유지되어야 합니다');

  const container = { innerHTML: '' };
  const ctx = ui(['renderAdminRankingPoster'], {
    adminRankMode: 'ALL',
    adminRankClass: 'A Class',
    adminRankPeriod: '2026-12',
    currentAcademyInfo: { name: '주식회사 루크러닝', director: '이정민 원장' },
    getFilteredAdminRankingList: () => [
      { displayRank: 1, charId: 'nano', stage: 2, name: '박진호', grade: '초등 5학년 (A Class)', books: 12, quizRate: '58.2%', points: 299, badge: '골드 독서왕 🏅' },
      { displayRank: 2, charId: 'nano', stage: 1, name: '최유윤', grade: '초등 1학년 (A Class)', books: 1, quizRate: '80.0%', points: 17, badge: '실버리더 🥈' },
    ],
    getAdminRankMonthOptions: () => [],
    getCharacterSvg: (id, size) => `<svg data-char="${id}" width="${size}"></svg>`,
  });
  ctx.renderAdminRankingPoster(container);
  const html = container.innerHTML;

  assert.ok(html.includes('poster-crown-wrap') && html.includes('posterCrownGold'), '1위 왕관 SVG 래퍼가 포함되어야 합니다');
  assert.ok(!html.includes('공식 인증 독서 리더'), '최상단 공식 인증 독서 리더 배지가 삭제되어야 합니다');
  assert.ok(html.includes('poster-title-kicker') && html.includes('poster-title-accent') && html.includes('전체 누적 독서 명예의 전당'), '메인 타이틀 강조 마크업이 적용되어야 합니다');
  assert.ok(!html.includes('축하 및 격려의 글'), '하단 축하 및 격려의 글이 삭제되어야 합니다');
  assert.ok(!html.includes('원 장') && !html.includes('이정민'), '우측 하단 원장 이름 텍스트가 제거되어야 합니다');
  assert.ok(html.includes('poster-signature-block') && html.includes('poster-signature-stroke') && html.includes('AUTHORIZED SIGNATURE'), '우측 하단 친필 캘리그라피 서명 블록이 렌더링되어야 합니다');
});
