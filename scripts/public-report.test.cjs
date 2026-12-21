const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { render } = require('../public_html/js/learning-report-public.js');

test('공개 학습 리포트는 정오답과 첨삭을 보여주고 외부 입력을 이스케이프한다', () => {
  const html = render({
    attempt: { score: 50 }, book: { title: '<script>bad()</script>', cover: 'javascript:bad()' },
    quizResults: [
      { qNum: 1, question: '문제 하나', isCorrect: true, userChoiceText: '정답 선택' },
      { qNum: 2, question: '문제 둘', isCorrect: false, userChoiceText: '오답 선택', correctChoiceText: '실제 답' },
    ],
    thoughtAnswer: '학생의 생각', comment: '교사 의견',
    worksheetAiResult: { summary: '분석 결과', nextStep: '다음 활동', parentGuide: '대화 주제' },
  });
  for (const text of ['정답 선택', '오답 선택', '실제 답', '학생의 생각', '교사 의견', '분석 결과', '다음 활동', '대화 주제', '정답률 50%']) assert.ok(html.includes(text));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('<script>'));
});

test('상세 답안이 없는 구형 학습 기록도 빈 상태를 표시한다', () => {
  assert.ok(render({ attempt: { score: 80 } }).includes('저장된 문항별 답안이 없습니다.'));
});

test('공개 포트폴리오는 미리보기 공용 문서를 편집 기능 없이 렌더링한다', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public_html/js/portfolio-renderer.js'), 'utf8'), context);
  const html = context.window.NanoPortfolioRenderer.buildPortfolioDocumentHtml({
    pfData: { name: '테스트 학생', school: '나노초등학교', grade: '5학년', issueDate: '2026-11-13 09:59', books: [] },
    allowTeacherNoteEdit: false, allowCoverZoom: false,
  });
  assert.ok(html.includes('독서 성장 포트폴리오'));
  assert.ok(html.includes('테스트 학생'));
  assert.ok(html.includes('2026-11-13 09:59'));
  assert.ok(!html.includes('textarea'));
  assert.ok(!html.includes('togglePfTeacherNoteEdit'));
});

test('문해력 공유 페이지는 정기진단만 렌더링한다', async () => {
  const html = fs.readFileSync(path.join(__dirname, '../public_html/literacy_report.html'), 'utf8');
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
  const box = { innerHTML: '' };
  const modes = [];
  await vm.runInNewContext(script, {
    document: { getElementById: () => box }, location: { search: '?r=test&t=token' }, URLSearchParams,
    NanoLiteracy: { api: async () => ({ record: { student: { name: '학생' } } }), esc: String,
      renderReport: (_rec, _history, mode) => { modes.push(mode); return '정기 결과'; } },
  });
  assert.deepEqual(modes, ['regular']);
  assert.ok(!box.innerHTML.includes('신규상담'));
  assert.ok(box.innerHTML.includes('정기 결과'));
});

test('공개 포트폴리오 API는 학생 teacherName이 비어 있으면 학급 메타 담당 교사명을 반환한다', async () => {
  const ts = require('typescript');
  const { createHmac } = require('node:crypto');
  process.env.PORTAL_AUTH_SECRET = 'test-only-secret-with-more-than-32-characters';

  const pfId = 'pf_teacher_test';
  const token = createHmac('sha256', process.env.PORTAL_AUTH_SECRET).update(pfId).digest('hex').slice(0, 24);
  const mockDb = {
    portalSetting: {
      findUnique: async ({ where }) => {
        if (where.key === pfId) {
          return { key: pfId, updatedAt: new Date(), value: { memberId: 'std-1', name: '김학생', books: [], comment: '총평' } };
        }
        if (where.key === 'class_meta:cls-1') {
          return { key: 'class_meta:cls-1', value: { teacher: '강파파' } };
        }
        return null;
      },
    },
    member: {
      findUnique: async () => ({
        school: '나노초', grade: '초등 3학년', teacherName: null, classGroupId: 'cls-1',
        classGroup: { name: '해바라기반' }, academy: { name: '테스트학원' },
      }),
    },
  };
  const brand = require('./test-portal-brand.cjs')(mockDb);
  const deps = {
    '../lib/portal-brand': brand,
    '../lib/dispatch-view': { dispatchDate: () => '', dispatchTemplate: () => '' },
    '../lib/prisma': { prisma: mockDb },
    '../lib/kakao-wallet': { normalizeAligoTemplate: s => s, resolveAligoTemplate: () => ({ hasButtons: false }) },
    '../lib/billing-policy': { KAKAO_UNIT: 10 },
    '../lib/portal-http': {
      authenticate: async () => null,
      staff: () => {},
      need: (c, m, s = 400) => { if (!c) throw Object.assign(new Error(m), { status: s }); },
      failure: (res, err) => res.status((err && err.status) || 500).json({ error: err && err.message }),
    },
    'undici': { ProxyAgent: function() {}, fetch: global.fetch },
  };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../api/services.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: n => deps[n] || require(n), fetch: global.fetch, Buffer, process, console, URL, Date });

  const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(v) { this.data = v; return this; } };
  await exports.default({ method: 'GET', query: { action: 'public_portfolio', pf: pfId, t: token }, headers: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.portfolio.teacher, '강파파');
  assert.equal(res.data.portfolio.classGroup, '해바라기반');
});

test('공개 학습 리포트 API 및 렌더러는 생각 담기(thoughtHidden)와 지도 코멘트(commentHidden)를 독립 제어하고 구형 기록을 호환한다', async () => {
  const ts = require('typescript');
  const { createHmac } = require('node:crypto');
  process.env.PORTAL_AUTH_SECRET = 'test-only-secret-with-more-than-32-characters';

  const makeServices = (attemptRow) => {
    const mockDb = {
      quizAttempt: { findUnique: async () => attemptRow },
      book: { findFirst: async () => ({ id: 'b1', bookNo: 'B001', title: '테스트 도서', author: '저자', publisher: '출판사', grade: '초3', subCategory: 'A', coverUrl: '' }) },
      portalSetting: { findUnique: async () => null },
    };
    const brand = require('./test-portal-brand.cjs')(mockDb);
    const deps = {
      '../lib/portal-brand': brand,
      '../lib/dispatch-view': { dispatchDate: () => '', dispatchTemplate: () => '' },
      '../lib/prisma': { prisma: mockDb },
      '../lib/kakao-wallet': { normalizeAligoTemplate: s => s, resolveAligoTemplate: () => ({ hasButtons: false }) },
      '../lib/billing-policy': { KAKAO_UNIT: 10 },
      '../lib/portal-http': {
        authenticate: async () => null,
        staff: () => {},
        need: (c, m, s = 400) => { if (!c) throw Object.assign(new Error(m), { status: s }); },
        failure: (res, err) => res.status((err && err.status) || 500).json({ error: err && err.message }),
      },
      'undici': { ProxyAgent: function() {}, fetch: global.fetch },
    };
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../api/services.ts'), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, { exports, require: n => deps[n] || require(n), fetch: global.fetch, Buffer, process, console, URL, Date });
    return exports.default;
  };

  const baseAttempt = (answers) => ({
    id: 'L_split_test', bookId: 'b1', score: 100, correctCount: 5, completedAt: new Date(),
    thinkReply: '학생 생각 답안입니다',
    answers: { thoughtQuestion: '주인공에게 하고 싶은 말은?', thoughtTeacherComment: '맞춤법 지도를 함께 했어요.', ...answers },
    member: { id: 'm1', name: '김원생', school: '나노초', grade: '초3', classGroup: { name: 'A반' }, academy: { name: '별별독서' } },
  });
  const token = createHmac('sha256', process.env.PORTAL_AUTH_SECRET).update('L_split_test').digest('hex').slice(0, 24);
  const runCase = async (answers) => {
    const handler = makeServices(baseAttempt(answers));
    const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(v) { this.data = v; return this; } };
    await handler({ method: 'GET', query: { action: 'public_quiz_result', id: 'L_split_test', t: token }, headers: {} }, res);
    return res;
  };

  // 1) 생각 담기만 숨김 + 지도 코멘트 보이기
  const r1 = await runCase({ thoughtHidden: true, commentHidden: false });
  assert.equal(r1.code, 200);
  assert.equal(r1.data.thoughtQuestion, '');
  assert.equal(r1.data.thoughtAnswer, '');
  assert.equal(r1.data.comment, '맞춤법 지도를 함께 했어요.');
  const html1 = render(r1.data);
  assert.ok(html1.includes('선생님의 지도 코멘트'));
  assert.ok(html1.includes('맞춤법 지도를 함께 했어요.'));
  assert.ok(!html1.includes('학생 생각 답안입니다'));

  // 2) 지도 코멘트만 숨김 + 생각 담기 보이기
  const r2 = await runCase({ thoughtHidden: false, commentHidden: true });
  assert.equal(r2.code, 200);
  assert.equal(r2.data.thoughtQuestion, '주인공에게 하고 싶은 말은?');
  assert.equal(r2.data.thoughtAnswer, '학생 생각 답안입니다');
  assert.equal(r2.data.comment, '');

  // 3) 구형 기록 하위 호환: commentHidden 없이 thoughtHidden=true면 둘 다 숨김
  const r3 = await runCase({ thoughtHidden: true });
  assert.equal(r3.code, 200);
  assert.equal(r3.data.thoughtAnswer, '');
  assert.equal(r3.data.comment, '');

  // 4) 나노시트 첨삭 삭제 후 '첨삭 전' 상태에 잔존한 사진은 학부모 공개 리포트에 노출되지 않음
  const r4 = await runCase({
    reviewed: '첨삭 전',
    worksheetAiResult: null,
    worksheetPhotos: [{ name: 'wrong.jpg', dataUrl: 'https://media.nanosbook.co.kr/upload/worksheet/wrong.jpg' }],
  });
  assert.equal(r4.code, 200);
  assert.equal(r4.data.worksheetPhotos.length, 0);
  const html4 = render(r4.data);
  assert.ok(!html4.includes('나노시트 첨삭 리포트'));

  // 5) 첨삭 완료 상태의 나노시트 사진은 정상 노출
  const r5 = await runCase({
    reviewed: '첨삭 완료',
    worksheetAiResult: { summary: '잘했어요', nextStep: '다음', parentGuide: '대화' },
    worksheetPhotos: [{ name: 'ok.jpg', dataUrl: 'https://media.nanosbook.co.kr/upload/worksheet/ok.jpg' }],
  });
  assert.equal(r5.code, 200);
  assert.equal(r5.data.worksheetPhotos.length, 1);

  // 6) 학원 관리자 삭제 함수가 사진 배열·카운트·시트 상태·로컬 캐시를 모두 초기화하는지 확인
  const adminJs = fs.readFileSync(path.join(__dirname, '../public_html/admin_preview.js'), 'utf8');
  const delStart = adminJs.indexOf('async function deleteCorrectionFromModal()');
  const delEnd = adminJs.indexOf('function uploadCorrectionSheet(', delStart);
  const delSrc = adminJs.slice(delStart, delEnd);
  assert.ok(delSrc.includes('log.worksheetPhotos = []'));
  assert.ok(delSrc.includes('log.worksheetPhotoCount = 0'));
  assert.ok(delSrc.includes('log.photosLoaded = true'));
  assert.ok(delSrc.includes("log.sheet = '작성 전'"));
  assert.ok(delSrc.includes('saveWorksheetStore(log.id, null, [])'));
});
