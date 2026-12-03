const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
process.env.PORTAL_AUTH_SECRET = 'test-only-secret-with-more-than-32-characters';
process.env.DATABASE_URL = 'postgresql://test.invalid/test';
function load(file, dependencies = {}) {
  if (/^api\/(portal|bootstrap|manage)\.ts$/.test(file)) dependencies = { '../lib/portal-content': require('./test-portal-content.cjs')(dependencies['../lib/portal-http']), ...dependencies };
  if (file === 'api/bootstrap.ts') {
    dependencies = { '../lib/grade-promotion': { ensureAnnualGradePromotion: async () => ({ promoted: false }) }, ...dependencies };
    const dispatchView = load('lib/dispatch-view.ts');
    dependencies = { '../lib/dispatch-view': dispatchView, '../lib/payment-view': load('lib/payment-view.ts', { './dispatch-view': dispatchView, './billing-policy': load('lib/billing-policy.ts') }), ...dependencies };
  }
  const brand = require('./test-portal-brand.cjs')((dependencies['../lib/prisma'] || dependencies['./prisma'] || {}).prisma);
  dependencies = { '../lib/portal-brand': brand, './portal-brand': brand, ...dependencies };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: name => dependencies[name] || require(name), Buffer, process, console, URL, Date });
  return exports;
}
const auth = load('lib/portal-auth.ts');
const hash = auth.hashPassword('correct-password-for-tests');
function member(role = 'STUDENT') {
  return { id: 'member-a', username: 'student-a', name: '검증 학생', role, status: 'APPROVED', password: hash,
    academyId: 'academy-a', academy: { code: 'A', name: '검증 학원', status: 'ACTIVE', deletedAt: null }, classGroup: { name: '검증반' } };
}
function request(action, body, token) {
  return { query: { action }, method: body === undefined ? 'GET' : 'POST', body,
    headers: { origin: 'https://test.example', host: 'test.example', 'content-type': 'application/json', cookie: token ? 'nano_portal=' + token : '' } };
}
function response() {
  return { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(value) { this.data = value; return this; } };
}
function handler(user, extra = {}) {
  const db = { member: { findUnique: async () => user, update: async () => user }, portalFile: {findMany: async()=>[]}, ...extra };
  const http = load('lib/portal-http.ts', {'./prisma':{prisma:db}, './portal-auth':auth});
  const saveAttempt = async (_db, current, book, data) => { await db.quizAttempt.create({data}); return {attempt:{...data,completedAt:new Date()},earned:0,isCertified:data.score>=60}; };
  return load('api/portal.ts', { '../lib/prisma': { prisma: db }, '../lib/portal-auth': auth, '../lib/portal-http': http, '../lib/portal-learning': {...load('lib/portal-learning.ts'),saveAttempt} }).default;
}
test('비밀번호 해시 검증, 세션 변조 및 만료를 거부한다', () => {
  assert.equal(auth.verifyPassword('correct-password-for-tests', hash), true);
  assert.equal(auth.verifyPassword('wrong', hash), false);
  assert.equal(auth.verifyPassword('legacy', 'legacy'), false);
  const token = auth.signSession('member-a', hash, 1000);
  assert.equal(auth.readSession(token, 2000).sub, 'member-a');
  assert.equal(auth.readSession(token + 'x', 2000), null);
  assert.equal(auth.readSession(token, 1000 + 8 * 3600000), null);
});
test('로그인 성공에만 HttpOnly 쿠키를 발급하고 평문 비밀번호는 반환하지 않는다', async () => {
  const run = handler(member());
  const res = response();
  await run(request('login', { username: 'student-a', password: 'correct-password-for-tests' }), res);
  assert.equal(res.code, 200); assert.match(res.headers['Set-Cookie'], /HttpOnly/);
  assert.equal(res.data.user.password, undefined);
  const denied = response(); await run(request('login', { username: 'student-a', password: 'wrong' }), denied);
  assert.equal(denied.code, 401); assert.equal(denied.headers['Set-Cookie'], undefined);
});
test('로그인하지 않은 요청과 다른 출처의 변경 요청을 거부한다', async () => {
  const run = handler(member()); const res = response();
  await run(request('learning'), res); assert.equal(res.code, 401);
  const req = request('password', {}, auth.signSession('member-a', hash)); req.headers.origin = 'https://other.example';
  const denied = response(); await run(req, denied); assert.equal(denied.code, 403);
});
test('학습 기록 조회는 학생 본인과 세션의 학원 조건을 강제한다', async () => {
  let where;
  const run = handler(member(), { quizAttempt: { findMany: async query => { where = query.where; return []; } }, book: { findMany: async () => [] } });
  const req = request('learning', undefined, auth.signSession('member-a', hash)); req.query.academyId = 'other';
  const res = response(); await run(req, res);
  assert.equal(res.code, 200); assert.equal(where.memberId, 'member-a'); assert.equal(where.member.academyId, 'academy-a');
});
test('학부모·교사 화면에서 학생 답안을 위조하여 제출하지 못한다', async () => {
  const res = response(); await handler(member('TEACHER'))(request('learning', {}, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 403);
});
test('서버 문항으로 채점하며 제출자가 보낸 점수·회원 ID를 신뢰하지 않는다', async () => {
  let saved;
  const run = handler(member(), { quizAttempt: { findUnique: async () => null, create: async ({ data }) => { saved = data; } },
    book: { findFirst: async () => ({ id: 'book-id', thinkQuiz: '생각', quizzes: [{ questionNo: 1, question: '문제', quizType: 'MULTIPLE_CHOICE', options: ['정답', '오답'], correctAnswer: '1' }] }) } });
  const res = response(); await run(request('learning', { id: 'L_attempt123', studentId: 'student-a', bookId: 'BOOK1', score: 100, memberId: 'other', quizResults: [{ question: '문제', userChoiceText: '오답' }] }, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 201); assert.equal(saved.score, 0); assert.equal(saved.memberId, 'member-a');
});
test('완료된 제출 ID로 재시도해도 중복 저장하지 않는다', async () => {
  const run = handler(member(), { book:{findUnique:async()=>({id:'book-id',bookNo:'BOOK1'})}, quizAttempt: { findUnique: async () => ({ id:'L_attempt123',bookId:'book-id',memberId: 'member-a', score: 80, answers: {earned:17},completedAt:new Date('2026-10-29T01:00:00Z') }), create: async () => assert.fail('중복 저장') } });
  const res = response(); await run(request('learning', { id: 'L_attempt123', studentId: 'student-a', bookId: 'BOOK1', quizResults: [] }, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 200); assert.equal(res.data.score, 80); assert.equal(res.data.earned,17); assert.equal(res.data.log.bookId,'BOOK1');
});
test('비밀번호를 변경한 뒤 이전 세션을 거부한다', async () => {
  const token = auth.signSession('member-a', hash);
  const changed = { ...member(), password: auth.hashPassword('changed-password-for-tests') };
  const res = response(); await handler(changed)(request('session', undefined, token), res);
  assert.equal(res.code, 401);
});

test('다른 탭에서 로그인 계정이 바뀌면 진행 중인 학생 답안 제출을 거부한다', async () => {
  const res = response();
  await handler(member())(request('learning', { studentId: 'another-student' }, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 409);
});

test('학생은 선택한 도서의 퀴즈 문항만 지연 조회한다', async () => {
  let where;
  const run = handler(member(), { book: { findFirst: async query => {
    where = query.where;
    return { id: 'book-id', bookNo: 'B001', quizzes: [{ id: 'q1', question: '선택 문항', options: ['가', '나'], correctAnswer: '2', questionNo: 1 }] };
  } } });
  const res = response();
  const req = request('quiz', undefined, auth.signSession('member-a', hash));
  req.query.bookId = 'B001';
  await run(req, res);
  assert.equal(res.code, 200);
  assert.equal(where.OR[0].id, 'B001');
  assert.equal(res.data.bookId, 'B001');
  assert.equal(res.data.quizSets[0].questions[0].question, '선택 문항');
  assert.equal(res.data.quizSets[0].questions[0].ans, undefined);
});

test('첨삭은 소속 학원으로 제한하고 동시 수정 충돌을 덮어쓰지 않는다', async () => {
  let where;
  const run = handler(member('TEACHER'), { quizAttempt: { findFirst: async query => { where = query.where; return { id: 'L_attempt123', answers: { reviewRevision: 'newer' } }; }, updateMany: async () => assert.fail('충돌 덮어쓰기') } });
  const res = response();
  await run(request('review', { id: 'L_attempt123', comment: '검토', sheet: '작성 완료', reviewed: '첨삭 완료', thoughtHidden: false, reviewRevision: 'older' }, auth.signSession('member-a', hash)), res);
  assert.equal(where.member.academyId, 'academy-a'); assert.equal(res.code, 409);
});

test('AI 첨삭 편집·삭제는 퀴즈와 원본 사진을 보존하고 잘못된 입력을 거부한다', async () => {
  let answers = { quizResults: [{ isCorrect: true }], worksheetPhotos: [{ dataUrl: 'original' }], reviewRevision: '' };
  let updates = 0;
  const run = handler(member('TEACHER'), { quizAttempt: {
    findFirst: async () => ({ id: 'L_attempt123', answers }),
    updateMany: async ({ data }) => { answers = data.answers; updates++; return { count: 1 }; }
  } });
  const body = { id: 'L_attempt123', comment: '', sheet: '작성 완료', reviewed: '첨삭 완료', thoughtHidden: false, reviewRevision: '' };
  const edited = { summary: '수정한 관찰', actualQuotes: [{ quote: '표현', criteria: '관찰', comment: '수정' }], drawingObservation: '', languageHandwritingNote: '표현 방식', nextStep: '구체적인 활동', parentGuide: '열린 질문' };
  let res = response();
  await run(request('review', { ...body, worksheetAiResult: edited }, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 200);
  assert.equal(answers.worksheetAiResult.nextStep, edited.nextStep);
  const revision = answers.reviewRevision;
  for (const invalid of [[], { summary: 123 }, { actualQuotes: [null] }, { parentGuide: 'x'.repeat(10001) }]) {
    res = response();
    await run(request('review', { ...body, reviewRevision: revision, worksheetAiResult: invalid }, auth.signSession('member-a', hash)), res);
    assert.equal(res.code, 400);
  }
  assert.equal(updates, 1);
  res = response();
  await run(request('review', { ...body, reviewed: '첨삭 전', reviewRevision: revision, worksheetAiResult: null }, auth.signSession('member-a', hash)), res);
  assert.equal(res.code, 200);
  assert.equal(answers.worksheetAiResult, null);
  assert.equal(answers.worksheetPhotos[0].dataUrl, 'original');
  assert.equal(answers.quizResults[0].isCorrect, true);
});

test('초기 데이터 조회를 병렬화해도 사용자 범위와 기존 퀴즈 구조를 유지한다', async () => {
  for (const role of ['MASTER', 'DIRECTOR', 'TEACHER', 'STUDENT']) {
    const user = member(role);
    const queries = {}, pending = [];
    const date = new Date('2026-10-01T00:00:00Z');
    const rows = {
      member: [{ ...user, createdAt: date, updatedAt: date }],
      academy: [{ ...user.academy, id: user.academyId, joinDate: date, startDate: date, endDate: date, _count: { members: 1 } }],
      book: [{ id: 'book-id', bookNo: 'B001', title: '검증 도서', quizzes: [{ id: 'q1', question: '고유문항<검증>', options: ['가', '나'], correctAnswer: '1', questionNo: 1 }], _count: { quizzes: 1 }, theme: null }]
    };
    const db = {};
    for (const name of ['member', 'academy', 'book', 'classGroup', 'mainBanner', 'themeCategory', 'notice', 'academyBook', 'payment', 'aligoDispatchLog']) {
      db[name] = { findMany: query => {
        queries[name] = query;
        return new Promise(resolve => pending.push(() => resolve(rows[name] || [])));
      } };
    }
    db.member.findUnique = async () => user;
    db.quizAttempt = { groupBy: async () => [] };
    db.bookQuiz = { groupBy: async query => { queries.bookQuiz = query; return [{ bookId: 'book-id', legacyQuizSeq: 0, _count: { id: 1 } }]; } };
    db.portalSetting = { findMany: async query => {
      if (query.where?.scope?.in?.includes('content_folder')) queries.contentAccess = query;
      return [];
    } };
    const run = load('api/bootstrap.ts', { '../lib/prisma': { prisma: db }, '../lib/portal-auth': auth }).default;
    const res = { ...response(), send(value) { this.data = value; return this; } };
    const completion = run(request('bootstrap', undefined, auth.signSession(user.id, hash)), res);
    await new Promise(setImmediate);
    // 학생은 전체 학급 목록(classGroup)과 보유도서(academyBook) 조회까지 생략하여 6개 독립 조회만 병렬 실행
    const expectedPending = role === 'STUDENT' ? 6 : role === 'TEACHER' ? 9 : 10;
    assert.equal(pending.length, expectedPending, '역할에 필요한 독립 조회만 함께 시작한다');
    assert.ok(queries.bookQuiz, '도서 조회가 끝나기 전에 퀴즈 집계를 시작한다');
    assert.ok(queries.contentAccess, '학원 조회가 끝나기 전에 콘텐츠 설정 조회도 시작한다');
    pending.forEach(resolve => resolve());
    await completion;
    assert.equal(res.code, 200);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.deepEqual(JSON.parse(JSON.stringify(queries.member.where)), role === 'MASTER' ? {} : role === 'STUDENT' ? { id: user.id } : { academyId: user.academyId });
    assert.equal(queries.academy.where.deletedAt, null);
    if (role !== 'MASTER') assert.equal(queries.academy.where.id, user.academyId);
    const context = { window: {}, sessionStorage: { setItem() {} } };
    vm.runInNewContext(res.data, context);
    const data = context.window;
    // 모든 역할(학생·교사·원장·마스터)에서 초기 부트스트랩 응답 크기를 줄이기 위해 문항 본문은 지연 조회(/api/portal?action=quiz)합니다.
    assert.equal(res.data.includes('고유문항'), false);
    assert.deepEqual(JSON.parse(JSON.stringify(data.MIGRATED_QUIZZES)), {});
    assert.equal(data.MIGRATED_BOOKS[0].hasQuiz, true);
    assert.equal(data.MIGRATED_BOOKS[0].quizSets.length, 0);
  }
});

test('인증 실패 시 초기 데이터 목록을 조회하지 않는다', async () => {
  const run = load('api/bootstrap.ts', {
    '../lib/prisma': { prisma: { member: { findUnique: async () => assert.fail('인증 전 DB 접근') } } },
    '../lib/portal-auth': auth
  }).default;
  const res = { ...response(), send(value) { this.data = value; return this; } };
  await run(request('bootstrap'), res);
  assert.equal(res.code, 401);
  assert.equal(res.data, 'window.NANO_BOOTSTRAP_FAILED = true;');
});


test('학생 이관 플래그와 과거 날짜로 응시 정책을 우회하지 못한다', async () => {
  const run = handler(member(), {quizAttempt:{findUnique:async()=>null},book:{findFirst:async()=>assert.fail('이관 제출이 채점 단계로 진입함')}});
  for (const extra of [{importing:true,sourceDate:'2020-01-01'},{sourceDate:'2020-01-01'}]) {
    const res=response(); await run(request('learning',{id:'L_block123',studentId:'student-a',bookId:'BOOK1',quizResults:[],...extra},auth.signSession('member-a',hash)),res);
    assert.equal(res.code,403);
  }
});


test('인증 실패 답안은 학생 조회에서 제외하고 교사 조회에는 유지한다',async()=>{
  for(const role of ['STUDENT','TEACHER']) {
    const user=member(role), row={id:'L_fail123',bookId:'b1',score:40,completedAt:new Date('2026-10-29T00:00:00Z'),member:user,answers:{quizResults:[{question:'문제',correctChoiceText:'정답',isCorrect:false}]}};
    const run=handler(user,{quizAttempt:{findMany:async()=>[row]},book:{findMany:async()=>[{id:'b1',bookNo:'B1'}]}});
    const res=response();await run(request('learning',undefined,auth.signSession('member-a',hash)),res);
    assert.equal(res.code,200);assert.equal(res.data.logs[0].quizResults.length,role==='STUDENT'?0:1);
  }
});
test('문항 편집 권한의 교사에게는 정답 번호를 제공한다',async()=>{
  const run=handler(member('TEACHER'),{book:{findFirst:async()=>({id:'b1',bookNo:'B1',quizzes:[{id:'q1',question:'문제',options:['가','나'],correctAnswer:'2',questionNo:1}]})}});
  const req=request('quiz',undefined,auth.signSession('member-a',hash));req.query.bookId='B1';const res=response();await run(req,res);
  assert.equal(res.data.quizSets[0].questions[0].ans,2);
});

test('도서별 시트 인덱스는 다른 도서와 섞이지 않고 반복 조회에도 기본 시트를 중복 추가하지 않는다', async () => {
  const content = require('./test-portal-content.cjs')();
  const rows = [];
  const db = { portalSetting: { findMany: async () => rows, create: async ({ data }) => rows.push(data) } };
  const f = { content, db };
  for (const bookId of ['book-1', 'book-2']) {
    await f.db.portalSetting.create({ data: { key: 'sheet:' + bookId, scope: 'content_sheet', value: { id: 'sheet-' + bookId, bookId, isPublic: 'Y' } } });
  }
  const access = await f.content.loadContentAccess(f.db, Promise.resolve([]));
  // 인덱스를 만든 뒤에는 전체 시트 순회를 하지 않습니다.
  access.sheets.filter = () => { throw Error('Unexpected full scan'); };
  const book = { id: 'book-1', bookNo: 'B1', title: '책', worksheetUrl: '/sheet.pdf' };
  for (let i = 0; i < 2; i++) {
    const sheets = f.content.bookSheets(access, book);
    assert.equal(sheets.length, 2);
    assert.ok(sheets.every(s => s.bookId === book.id));
    assert.equal(sheets[0].id, 'legacy-book-1');
  }
  assert.equal(access.sheetsByBook.get(book.id).length, 1);
});

test('엑셀 대량 등록 API는 나노시트 공개/비공개(Y/N)를 저장하고 북퀴즈 동일 도서코드 공개 불일치를 거부한다', async () => {
  const masterUser = member('MASTER');
  const upserts = [];
  const books = [{ id: 'book-1', bookNo: 'FA000001', title: '어린왕자', worksheetUrl: 'https://media.nanosbook.co.kr/upload/book/test.pdf' }];
  const tx = {
    book: {
      findFirst: async () => null,
      create: async ({ data }) => ({ id: 'book-new', ...data }),
      update: async ({ where, data }) => ({ id: where.id, ...data }),
    },
    academy: {
      findUnique: async () => ({ id: 'academy-a', code: 'HQ', name: '본사' }),
      findMany: async () => [{ id: 'academy-a', code: 'HQ', name: '본사' }],
    },
    portalSetting: {
      findUnique: async () => null,
      findMany: async () => [],
      upsert: async (args) => { upserts.push(args); return args.create; },
    },
    bookQuiz: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }) => ({ count: data.length }),
    },
    $queryRaw: async () => [],
  };
  const db = {
    member: { findUnique: async () => masterUser },
    academy: tx.academy,
    book: {
      findFirst: async () => null,
      findUnique: async () => null,
      findMany: async () => books,
    },
    bookQuiz: { ...tx.bookQuiz, groupBy: async () => [] },
    portalSetting: tx.portalSetting,
    $transaction: async (fn) => fn(tx),
  };
  const http = load('lib/portal-http.ts', { './prisma': { prisma: db }, './portal-auth': auth });
  const manage = load('api/manage.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-auth': auth,
    '../lib/portal-http': http,
    '../lib/portal-learning': load('lib/portal-learning.ts'),
  }).default;
  const token = auth.signSession(masterUser.id, hash);
  const manageReq = (entity, body) => ({
    query: { entity },
    method: 'POST',
    body,
    headers: { origin: 'https://test.example', host: 'test.example', 'content-type': 'application/json', cookie: 'nano_portal=' + token },
  });

  // 1) 도서 등록 시 worksheetIsPublic='N' 전달 -> content_sheet:legacy-book-new에 비공개 저장
  const bookRes = response();
  await manage(manageReq('books', {
    operation: 'save',
    data: {
      title: '테스트 도서',
      author: '테스트 저자',
      publisher: '출판사',
      isbn: '9788932902708',
      grade: '초등 3학년',
      category: '이야기',
      worksheetUrl: 'https://media.nanosbook.co.kr/upload/book/9788932902708.pdf',
      worksheetIsPublic: 'N',
    },
  }), bookRes);
  assert.equal(bookRes.code, 200, `도서 저장 실패: ${JSON.stringify(bookRes.data)}`);
  const sheetUpsert = upserts.find(u => u.where.key === 'content_sheet:legacy-book-new');
  assert.ok(sheetUpsert, 'content_sheet:legacy-book-new 메타가 생성되어야 합니다.');
  assert.equal(sheetUpsert.create.value.isPublic, 'N', '나노시트 비공개(N)가 저장되어야 합니다.');

  // 2) 북퀴즈 대량 등록 시 동일 도서코드 내 Y/N 혼용 -> 400 거부
  const mixedRes = response();
  await manage(manageReq('quizzes', {
    operation: 'bulk_import',
    rows: [
      { bookNo: 'FA000001', questionNo: 1, question: '질문1', quizType: 'SHORT_ANSWER', correctAnswer: '답1', isPublic: 'Y' },
      { bookNo: 'FA000001', questionNo: 2, question: '질문2', quizType: 'SHORT_ANSWER', correctAnswer: '답2', isPublic: 'N' },
      { bookNo: 'FA000001', questionNo: 3, question: '질문3', quizType: 'SHORT_ANSWER', correctAnswer: '답3', isPublic: 'Y' },
    ],
  }), mixedRes);
  assert.equal(mixedRes.code, 400, '동일 도서코드 내 공개/비공개 혼용은 400으로 거부되어야 합니다.');
  assert.match(String(mixedRes.data?.error || ''), /동일 도서코드/);

  // 3) 북퀴즈 대량 등록 시 동일 도서코드 전체 N 일치 -> 정상 저장 및 content_quiz isPublic='N' 반영
  const okQuizRes = response();
  await manage(manageReq('quizzes', {
    operation: 'bulk_import',
    items: [{
      bookNo: 'FA000001',
      isPublic: 'N',
      questions: [
        { questionNo: 1, question: '질문1', quizType: 'SHORT_ANSWER', correctAnswer: '답1' },
        { questionNo: 2, question: '질문2', quizType: 'SHORT_ANSWER', correctAnswer: '답2' },
        { questionNo: 3, question: '질문3', quizType: 'SHORT_ANSWER', correctAnswer: '답3' },
      ],
    }],
  }), okQuizRes);
  assert.equal(okQuizRes.code, 200, `북퀴즈 대량 저장 실패: ${JSON.stringify(okQuizRes.data)}`);
  const quizUpsert = upserts.find(u => u.where.key === 'content_quiz:book-1:0');
  assert.ok(quizUpsert, 'content_quiz:book-1:0 메타가 생성되어야 합니다.');
  assert.equal(quizUpsert.create.value.isPublic, 'N', '북퀴즈 비공개(N)가 저장되어야 합니다.');
});
