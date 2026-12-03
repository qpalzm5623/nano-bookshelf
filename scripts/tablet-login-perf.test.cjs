const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const tmpOut = path.join(root, '.tmp-tablet-login-test');

function buildTs() {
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

test('태블릿 로그인 체감 속도 개선: 로딩 스피너·중복 폰트·불필요 스크립트 제거 검증', () => {
  const indexHtml = fs.readFileSync(path.join(root, 'public_html', 'index.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /Noto\+Sans\+KR/);
  assert.match(indexHtml, /로그인 중\.\.\./);
  assert.match(indexHtml, /인증 완료, 포털 불러오는 중\.\.\./);

  const studentHtml = fs.readFileSync(path.join(root, 'public_html', 'student_preview.html'), 'utf8');
  assert.doesNotMatch(studentHtml, /Noto\+Sans\+KR/);
  assert.doesNotMatch(studentHtml, /js\/available_sheets\.js/);
  assert.doesNotMatch(studentHtml, /js\/content-sharing\.js/);
  assert.doesNotMatch(studentHtml, /css\/content-sharing\.css/);

  const swJs = fs.readFileSync(path.join(root, 'public_html', 'service-worker.js'), 'utf8');
  assert.match(swJs, /isVersionedAsset/);
});

test('비동기 비밀번호 검증(verifyPasswordAsync) 및 경량 bootstrap 하이드레이션 검증', async (t) => {
  buildTs();
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const auth = require(path.join(tmpOut, 'lib', 'portal-auth.js'));
  const hash = auth.hashPassword('tablet-pass-1234');
  assert.equal(await auth.verifyPasswordAsync('tablet-pass-1234', hash), true);
  assert.equal(await auth.verifyPasswordAsync('wrong-pass', hash), false);
  assert.equal(await auth.verifyPasswordAsync('tablet-pass-1234', 'legacy-plain'), false);

  // bootstrap.ts 학생 응답이 경량 직렬화 후 클라이언트에서 모든 호환 필드를 100% 복원하는지 검증
  process.env.PORTAL_AUTH_SECRET = 'test-secret-for-tablet-login-optimization-32bytes';
  const prismaMod = require(path.join(tmpOut, 'lib', 'prisma.js'));
  const brandMod = require(path.join(tmpOut, 'lib', 'portal-brand.js'));
  const promoMod = require(path.join(tmpOut, 'lib', 'grade-promotion.js'));

  const origBrand = brandMod.authorizeBrand;
  const origPromo = promoMod.ensureAnnualGradePromotion;
  const origPrisma = { ...prismaMod.prisma };

  const studentMember = {
    id: 'stu_tab_1',
    username: 'tab_stu',
    name: '김태블릿',
    role: 'STUDENT',
    status: 'APPROVED',
    password: hash,
    academyId: 'acad_1',
    points: 30,
    bookCount: 2,
    quizAvg: 90,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    academy: { id: 'acad_1', code: 'AC01', name: '나노학원', status: 'ACTIVE', deletedAt: null, startDate: new Date('2026-01-01'), endDate: new Date('2027-01-01'), kakaoBalance: 0, maxStudents: 100, monthlyFee: 0, _count: { members: 1 } },
    classGroup: { id: 'cls_1', name: 'A반' },
  };

  let classGroupCalled = false;
  let academyBookCalled = false;

  brandMod.authorizeBrand = async (_req, u) => { u.portalBrand = 'NANO'; };
  promoMod.ensureAnnualGradePromotion = async () => {};

  Object.assign(prismaMod.prisma, {
    member: {
      findUnique: async () => studentMember,
      findMany: async () => [studentMember],
    },
    academy: {
      findMany: async () => [studentMember.academy],
    },
    book: {
      findMany: async () => [{
        id: 'b_1',
        bookNo: 'KA100001',
        title: '어린 왕자',
        author: '생텍쥐페리',
        publisher: '열린책들',
        isbn: '9788932902708',
        grade: '초등 4학년',
        category: 'F',
        subCategory: 'A',
        series: '단권',
        coverUrl: '/upload/book/9788932902708.webp',
        worksheetUrl: '/upload/book/9788932902708.pdf',
        tags: '우정,성장',
        thinkTitle: '소중한 별이 있다면?',
        thinkQuiz: '가장 기억에 남는 대사는?',
        description: '사막에서 만난 어린 왕자 이야기',
        isRecommended: true,
        themeId: 'th_story',
        subject: '이야기',
        createdAt: new Date('2026-10-01T00:00:00Z'),
        theme: { name: '이야기' },
      }],
    },
    quizAttempt: { groupBy: async () => [] },
    portalSetting: { findMany: async () => [] },
    mainBanner: { findMany: async () => [] },
    themeCategory: { findMany: async () => [{ id: 'th_story', name: '이야기', description: '이야기 테마' }] },
    classGroup: { findMany: async () => { classGroupCalled = true; return []; } },
    notice: { findMany: async () => [] },
    academyBook: { findMany: async () => { academyBookCalled = true; return []; } },
    payment: { findMany: async () => [] },
    aligoDispatchLog: { findMany: async () => [] },
    bookQuiz: { groupBy: async () => [{ bookId: 'b_1', legacyQuizSeq: 0, _count: { id: 5 } }] },
  });

  t.after(() => {
    brandMod.authorizeBrand = origBrand;
    promoMod.ensureAnnualGradePromotion = origPromo;
    Object.assign(prismaMod.prisma, origPrisma);
  });

  const bootstrapHandler = require(path.join(tmpOut, 'api', 'bootstrap.js')).default;
  const token = auth.signSession(studentMember.id, studentMember.password, Date.now());
  const res = {
    statusCode: 200,
    body: '',
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    send(s) { this.body = s; return this; },
    end() { return this; },
  };

  await bootstrapHandler(
    { method: 'GET', headers: { cookie: `nano_portal=${token}`, host: 'www.nanosbook.co.kr' }, socket: {} },
    res
  );

  assert.equal(res.statusCode, 200);
  // 학생 로그인 시 불필요한 학급 목록 / 보유도서 DB 조회 생략 검증
  assert.equal(classGroupCalled, false);
  assert.equal(academyBookCalled, false);
  // 와이어 JSON에 R2 도서 표지 URL이 '^' 토큰으로 압축되었는지 확인
  assert.match(res.body, /"\^9788932902708\.webp"/);

  // 반환된 JS를 실행했을 때 모든 별칭/기본값 및 테마 bookIds가 완벽 복원되는지 검증
  const sandbox = { window: {}, sessionStorage: { setItem() {} } };
  vm.runInNewContext(res.body, sandbox);
  const b = sandbox.window.MIGRATED_BOOKS[0];
  assert.equal(b.id, 'KA100001');
  assert.equal(b.bookNo, 'KA100001');
  assert.equal(b.pub, '열린책들');
  assert.equal(b.cover, 'https://media.nanosbook.co.kr/upload/book/9788932902708.webp');
  assert.equal(b.coverUrl, 'https://media.nanosbook.co.kr/upload/book/9788932902708.webp');
  assert.equal(b.synopsis, '사막에서 만난 어린 왕자 이야기');
  assert.equal(b.thinkExtract, '소중한 별이 있다면?');
  assert.equal(b.thinkInsert, '가장 기억에 남는 대사는?');
  assert.equal(b.themeTag, '#이야기');
  assert.equal(b.cat2, '외서');
  assert.equal(b.hasQuiz, true);
  assert.equal(b.quizCount, 5);
  assert.deepEqual(Array.from(sandbox.window.NANO_SERVER_THEMES[0].bookIds), ['KA100001']);
});
