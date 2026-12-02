const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

// 테스트용으로 서버 TypeScript 모듈을 임시 컴파일하여 실행 검증
const tmpOut = path.join(root, '.tmp-thought-photo-test');

function buildTsModules() {
  fs.rmSync(tmpOut, { recursive: true, force: true });
  const tscBin = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  execFileSync(
    process.execPath,
    [
      tscBin,
      '-p', path.join(root, 'tsconfig.portal.json'),
      '--noEmit', 'false',
      '--module', 'commonjs',
      '--moduleResolution', 'node',
      '--outDir', tmpOut,
    ],
    { cwd: root, stdio: 'pipe' }
  );
}

test('생각 담기 사진 업로드 기능: 프런트엔드 UI 및 WebP 변환 코드 존재 검증', () => {
  const studentHtml = fs.readFileSync(path.join(root, 'public_html', 'student_preview.html'), 'utf8');
  assert.match(studentHtml, /id="btnThoughtModeTyping"[\s\S]*?타이핑 하기/);
  assert.match(studentHtml, /id="btnThoughtModePhoto"[\s\S]*?사진 업로드/);
  assert.match(studentHtml, /id="qThoughtPhotoGalleryInput"[^>]*accept="image\/\*"/);
  assert.match(studentHtml, /id="qThoughtPhotoCameraInput"[^>]*accept="image\/\*"[^>]*capture="environment"/);
  assert.match(studentHtml, /사진 보관함에서 선택/);
  assert.match(studentHtml, /바로 찍어서 업로드/);
  assert.match(studentHtml, /canvas\.toDataURL\('image\/webp'/);
  assert.match(studentHtml, /scope:\s*'thought-photo'/);

  const adminHtml = fs.readFileSync(path.join(root, 'public_html', 'admin_preview.html'), 'utf8');
  assert.match(adminHtml, /id="learnModalThoughtAnswerWrap"/);
  assert.match(adminHtml, /id="learnModalThoughtPhotoWrap"/);
  assert.match(adminHtml, /id="learnModalThoughtPhotoBox"/);

  const masterHtml = fs.readFileSync(path.join(root, 'public_html', 'master_preview.html'), 'utf8');
  assert.match(masterHtml, /id="masterReportThoughtPhotoWrap"/);
});

test('카톡 공개 학습 리포트: 사진 업로드/타이핑 분기 및 XSS 방어 검증', () => {
  const publicReport = require(path.join(root, 'public_html', 'js', 'learning-report-public.js'));

  const photoHtml = publicReport.render({
    attempt: { score: 80, completedDate: '2026-12-02 15:00' },
    book: { title: '어린 왕자', publisher: '열린책들', author: '생텍쥐페리', grade: '초등 4학년' },
    student: { name: '박진호', academyName: '나노학원' },
    quizResults: [{ qNum: 1, question: '질문1', userChoiceText: '정답', correctChoiceText: '정답', isCorrect: true }],
    thoughtQuestion: '가장 기억에 남는 장면을 표현해 보세요.',
    thoughtAnswer: '',
    thoughtPhoto: 'https://media.nanosbook.co.kr/upload/thought/demo_123.webp',
    comment: '그림과 글을 아주 잘 표현했어요!'
  });

  assert.match(photoHtml, /가장 기억에 남는 장면을 표현해 보세요\./);
  assert.match(photoHtml, /class="worksheet-photo"[^>]*href="https:\/\/media\.nanosbook\.co\.kr\/upload\/thought\/demo_123\.webp"/);
  assert.match(photoHtml, /아이가 작성한 생각 담기 · 눌러서 크게 보기/);
  assert.match(photoHtml, /그림과 글을 아주 잘 표현했어요!/);
  assert.doesNotMatch(photoHtml, /<h3>학생 답안<\/h3>/);

  // DB 폴백 URL(/api/files?mediaId=...) 허용 및 악성 URL 차단 검증
  const fallbackHtml = publicReport.render({
    attempt: { score: 100, completedDate: '2026-12-02 15:10' },
    book: { title: '도서' },
    student: { name: '학생' },
    quizResults: [],
    thoughtQuestion: '질문',
    thoughtPhoto: '/api/files?mediaId=thought_abcdef123456',
    comment: ''
  });
  assert.match(fallbackHtml, /href="\/api\/files\?mediaId=thought_abcdef123456"/);

  const xssHtml = publicReport.render({
    attempt: { score: 100, completedDate: '2026-12-02 15:10' },
    book: { title: '도서' },
    student: { name: '학생' },
    quizResults: [],
    thoughtQuestion: '질문',
    thoughtPhoto: 'javascript:alert(1)',
    comment: ''
  });
  assert.doesNotMatch(xssHtml, /javascript:alert/);
  assert.doesNotMatch(xssHtml, /class="worksheet-photo"/);
});

test('백엔드 포인트 산출 및 WebP 검증 로직 테스트', async (t) => {
  buildTsModules();
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const { estimateAttemptPoints, saveAttempt } = require(path.join(tmpOut, 'lib', 'portal-learning.js'));

  // 1) 사진 업로드만으로 제출(thinkReply 빈 문자열)해도 생각담기 5P가 추정·지급되어야 함
  const pts = estimateAttemptPoints(
    {
      score: 100,
      correctCount: 5,
      questionCount: 5,
      thinkReply: '',
      answers: { thoughtPhoto: 'https://media.nanosbook.co.kr/upload/thought/a.webp' }
    },
    { grade: '초등 2학년' }
  );
  assert.equal(pts, 20); // 5*3 + 5 = 20P

  const createdPoints = [];
  const fakeDb = {
    $transaction: async (fn) => fn({
      $queryRaw: async () => [],
      quizAttempt: {
        findUnique: async () => null,
        findMany: async () => [],
        create: async ({ data }) => ({ ...data, completedAt: new Date() }),
        aggregate: async () => ({ _avg: { score: 100 } }),
      },
      pointHistory: {
        findUnique: async () => null,
        create: async ({ data }) => { createdPoints.push(data); return data; },
      },
      member: {
        update: async () => ({}),
      },
      bookAssignment: {
        updateMany: async () => ({ count: 0 }),
      }
    })
  };

  const saved = await saveAttempt(
    fakeDb,
    { id: 'stu_1' },
    { id: 'book_1', title: '테스트 도서', grade: '초등 2학년' },
    {
      id: 'att_photo_1',
      memberId: 'stu_1',
      bookId: 'book_1',
      score: 100,
      correctCount: 5,
      questionCount: 5,
      thinkReply: '',
      answers: {
        thoughtMode: 'photo',
        thoughtPhoto: 'https://media.nanosbook.co.kr/upload/thought/a.webp',
        quizResults: []
      }
    }
  );
  assert.equal(saved.earned, 20);
  assert.ok(createdPoints.some((p) => p.pointType === 'THOUGHT_1' && p.amount === 5));

  // 2) api/files.ts 생각 담기 사진 업로드: 학생 계정 WebP 허용 & 원본 JPEG/PNG 차단 검증
  const prismaMod = require(path.join(tmpOut, 'lib', 'prisma.js'));
  const httpMod = require(path.join(tmpOut, 'lib', 'portal-http.js'));
  const r2Mod = require(path.join(tmpOut, 'lib', 'r2-storage.js'));
  const origAuth = httpMod.authenticate;
  const origR2Configured = r2Mod.isR2Configured;
  const savedFiles = new Map();
  const origPortalFile = prismaMod.prisma.portalFile;

  httpMod.authenticate = async () => ({ id: 'stu_1', role: 'STUDENT', academyId: 'AC01' });
  r2Mod.isR2Configured = () => false;
  prismaMod.prisma.portalFile = {
    findUnique: async ({ where }) => savedFiles.get(where.id) || null,
    create: async ({ data }) => { savedFiles.set(data.id, data); return data; },
  };

  t.after(() => {
    httpMod.authenticate = origAuth;
    r2Mod.isR2Configured = origR2Configured;
    prismaMod.prisma.portalFile = origPortalFile;
  });

  const filesHandler = require(path.join(tmpOut, 'api', 'files.js')).default;
  function makeRes() {
    return {
      headers: {},
      statusCode: 200,
      payload: null,
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(obj) { this.payload = obj; return this; },
      send(buf) { this.payload = buf; return this; },
    };
  }

  // 유효한 최소 WebP 헤더(RIFF....WEBP) 업로드 -> 201 + DB 폴백 URL 반환
  const validWebpBuf = Buffer.from('524946461800000057454250565038200c00000000000000', 'hex');
  const okRes = makeRes();
  await filesHandler(
    { method: 'POST', query: {}, body: { scope: 'thought-photo', base64: 'data:image/webp;base64,' + validWebpBuf.toString('base64') } },
    okRes
  );
  assert.equal(okRes.statusCode, 201);
  assert.equal(okRes.payload.mime, 'image/webp');
  assert.match(okRes.payload.publicUrl, /^\/api\/files\?mediaId=thought_/);

  // 비로그인 공개 GET /api/files?mediaId=thought_... 서빙 검증 (카톡 링크용)
  const mediaId = okRes.payload.objectKey;
  const getRes = makeRes();
  await filesHandler({ method: 'GET', query: { mediaId } }, getRes);
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.headers['Content-Type'], 'image/webp');
  assert.deepEqual(getRes.payload, validWebpBuf);

  // 원본 JPEG 업로드 시도 -> 반드시 400 차단
  const jpegBuf = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70]);
  const badRes = makeRes();
  await filesHandler(
    { method: 'POST', query: {}, body: { scope: 'thought-photo', base64: jpegBuf.toString('base64') } },
    badRes
  );
  assert.equal(badRes.statusCode, 400);
  assert.match(badRes.payload.error, /WebP/);
});
