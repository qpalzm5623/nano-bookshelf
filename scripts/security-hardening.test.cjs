const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHmac } = require('node:crypto');

const root = path.resolve(__dirname, '..');
process.env.PORTAL_AUTH_SECRET = 'security-hardening-test-secret-over-32-chars!!';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/nanobook_test';
// 단위 테스트 실행 중 실제 운영 Cloudflare R2 버킷에 테스트 객체가 업로드되지 않도록 격리
process.env.R2_ACCOUNT_ID = '';
process.env.R2_ACCESS_KEY_ID = '';
process.env.R2_SECRET_ACCESS_KEY = '';

function makeRes() {
  return {
    code: 200,
    headers: {},
    data: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; },
    json(v) { this.data = v; return this; },
    send(v) { this.data = v; return this; },
    end() { return this; },
  };
}

test('1. 정적 배포(dist)는 문해력 341문항 정답과 가맹 학원 명단을 제거하고 에셋 해시(?v=)를 일관되게 동기화한다', () => {
  const distSeed = fs.readFileSync(path.join(root, 'dist/js/literacy/literacy-bank-data.js'), 'utf8');
  assert.match(distSeed, /NANO_LITERACY_SEED_BANK\s*=\s*null/);
  assert.doesNotMatch(distSeed, /"answer"\s*:/);
  assert.doesNotMatch(distSeed, /B0-VOC-01/);

  const distCreators = fs.readFileSync(path.join(root, 'dist/js/book_creators.js'), 'utf8');
  assert.match(distCreators, /NANO_ACADEMY_BOOK_CREATORS\s*=\s*\{\}/);
  assert.doesNotMatch(distCreators, /비아에듀|토론하는아이들/);

  const adminHtml = fs.readFileSync(path.join(root, 'dist/admin_preview.html'), 'utf8');
  const studentHtml = fs.readFileSync(path.join(root, 'dist/student_preview.html'), 'utf8');
  const adminVer = (adminHtml.match(/js\/portal-client\.js\?v=([a-f0-9]{10})/) || [])[1];
  const studentVer = (studentHtml.match(/js\/portal-client\.js\?v=([a-f0-9]{10})/) || [])[1];
  assert.ok(adminVer && adminVer.length === 10, 'dist admin_preview.html에 10자리 해시 버전이 주입되어야 합니다');
  assert.equal(adminVer, studentVer, '모든 포털 HTML이 동일한 최신 에셋 해시를 바라봐야 합니다');
});

test('2. api/files.ts는 악성 SVG 신규 업로드를 차단하고 과거 저장된 SVG 조회 시 sandbox·attachment를 강제한다', async () => {
  const filesMod = require('../api/files.ts');
  const authMod = require('../lib/portal-auth.ts');
  const prismaMod = require('../lib/prisma.ts');

  const origMember = prismaMod.prisma.member;
  const origSetting = prismaMod.prisma.portalSetting;
  const origPortalFile = prismaMod.prisma.portalFile;

  try {
    const pwHash = authMod.hashPassword('director2026');
    const dirMember = {
      id: 'dir-1',
      username: 'dir1',
      name: '원장',
      role: 'DIRECTOR',
      status: 'APPROVED',
      password: pwHash,
      academyId: 'acad-1',
      academy: { id: 'acad-1', code: 'A1', name: '테스트학원', status: 'ACTIVE', deletedAt: null },
      classGroup: null,
    };
    const token = authMod.signSession('dir-1', pwHash);
    const storedMedia = new Map([
      ['legacy_svg', { id: 'legacy_svg', attemptId: 'BOOK_MEDIA', mime: 'image/svg+xml', name: 'xss.svg', data: Buffer.from('<svg onload="alert(1)"></svg>') }],
      ['safe_webp', { id: 'safe_webp', attemptId: 'WORKSHEET_MEDIA', mime: 'image/webp', name: 'sheet.webp', data: Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ') }],
    ]);
    prismaMod.prisma.member = { findUnique: async () => dirMember };
    prismaMod.prisma.portalSetting = { findMany: async () => [], findUnique: async () => null };
    prismaMod.prisma.portalFile = {
      findUnique: async ({ where }) => storedMedia.get(where.id) || null,
      create: async ({ data }) => { storedMedia.set(data.id, data); return data; },
    };

    // 1) 신규 SVG 업로드(onload XSS 페이로드) 거부 (400)
    const uploadRes = makeRes();
    await filesMod.default({
      method: 'POST',
      url: '/api/files',
      query: {},
      headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', cookie: 'nano_portal=' + token },
      body: {
        scope: 'media',
        category: 'banner',
        fileName: 'evil.svg',
        base64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(document.domain)"></svg>').toString('base64'),
      },
    }, uploadRes);
    assert.equal(uploadRes.code, 400);

    // 2) 과거 DB에 저장된 레거시 SVG 조회 시 attachment + CSP sandbox 강제
    const svgGetRes = makeRes();
    await filesMod.default({ method: 'GET', url: '/api/files', query: { mediaId: 'legacy_svg' }, headers: {} }, svgGetRes);
    assert.equal(svgGetRes.code, 200);
    assert.match(svgGetRes.headers['Content-Disposition'], /^attachment;/);
    assert.match(svgGetRes.headers['Content-Security-Policy'], /sandbox/);

    // 3) 래스터 이미지(WORKSHEET_MEDIA 포함)는 기존처럼 inline 정상 서빙
    const webpGetRes = makeRes();
    await filesMod.default({ method: 'GET', url: '/api/files', query: { mediaId: 'safe_webp' }, headers: {} }, webpGetRes);
    assert.equal(webpGetRes.code, 200);
    assert.match(webpGetRes.headers['Content-Disposition'], /^inline;/);
  } finally {
    prismaMod.prisma.member = origMember;
    prismaMod.prisma.portalSetting = origSetting;
    prismaMod.prisma.portalFile = origPortalFile;
  }
});

test('3. portal-client.js saveMember는 409 동시 수정 충돌 시 관리자 확인 없이 강제 덮어쓰지 않는다', async () => {
  const calls = [];
  let confirmResult = false;
  const win = {
    location: { protocol: 'https:', hostname: 'nanosbook.co.kr', pathname: '/admin_preview.html', search: '', hash: '', replace() {} },
    document: { documentElement: { style: {} }, addEventListener() {}, querySelectorAll: () => [], getElementById: () => null },
    addEventListener() {},
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {}, clear() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    NANO_SERVER_CLASSES: [],
    AbortSignal,
    URLSearchParams,
    nanoConfirm: async () => confirmResult,
    fetch: async (url, opts = {}) => {
      if (String(url).includes('/api/portal')) {
        return { ok: true, status: 200, json: async () => ({ user: { id: 'dir1', role: 'admin', academyId: 'ACAD-1' } }) };
      }
      const body = opts.body ? JSON.parse(opts.body) : undefined;
      calls.push({ url, body });
      if (body && body.data && body.data.force === true) {
        return { ok: true, status: 200, json: async () => ({ items: [{ id: 'm1', updatedAt: '2026-12-15T06:00:00.000Z', classGroupId: null }] }) };
      }
      return { ok: false, status: 409, json: async () => ({ error: '다른 관리자가 수정한 회원입니다. 새로고침 후 다시 저장해 주세요.' }) };
    },
  };
  win.window = win;
  win.globalThis = win;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public_html/js/portal-client.js'), 'utf8'), win);

  // 1) 관리자가 덮어쓰기를 거부(취소)한 경우 -> force 재요청 없이 409 에러 유지
  await assert.rejects(() => win.NanoPortal.saveMember({ serverId: 'm1', username: 'stu1', name: '학생1' }, 'ACAD-1'), /다른 관리자가 수정한 회원/);
  assert.equal(calls.length, 1);

  // 2) 관리자가 덮어쓰기에 동의한 경우 -> 초기 요청 후 force: true 재요청으로 정상 저장 (누적 3회)
  confirmResult = true;
  const saved = await win.NanoPortal.saveMember({ serverId: 'm1', username: 'stu1', name: '학생1' }, 'ACAD-1');
  assert.equal(calls.length, 3);
  assert.equal(calls[2].body.data.force, true);
  assert.equal(saved.id, 'm1');
});

test('4. Gemini API 키 AES-256-GCM 암호화·평문 하위호환(Dual-Read) 및 학원별 일일 AI 호출 쿼터 검증', async () => {
  const gemini = require('../lib/portal-gemini.ts');
  const plainKey = 'AIzaSyTestKeyForEncryption123456789';

  // 1) 암호화 저장 후 복호화 일치 & 기존 평문 키도 무중단 그대로 복호화 반환
  const encrypted = gemini.encryptGeminiApiKey(plainKey);
  assert.ok(encrypted.startsWith('enc:v1:'), '암호화된 접두어(enc:v1:)로 저장되어야 합니다');
  assert.ok(!encrypted.includes('AIzaSy'), 'DB 저장 문자열에 평문 키가 노출되면 안 됩니다');
  assert.equal(gemini.decryptGeminiApiKey(encrypted), plainKey);
  assert.equal(gemini.decryptGeminiApiKey(plainKey), plainKey, '기존 DB에 저장된 평문 키도 끊김 없이 읽혀야 합니다');

  // 2) 학원 일일 쿼터 초과 시 429 차단, 마스터는 무제한 통과
  const store = new Map();
  const mockDb = {
    portalSetting: {
      findUnique: async ({ where }) => store.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const next = store.has(where.key) ? { key: where.key, value: update.value } : { key: where.key, value: create.value };
        store.set(where.key, next);
        return next;
      },
    },
  };
  const teacher = { id: 't1', role: 'TEACHER', academyId: 'acad-quota' };
  await gemini.consumeAcademyAiQuota(mockDb, teacher, 2);
  await gemini.consumeAcademyAiQuota(mockDb, teacher, 2);
  await assert.rejects(() => gemini.consumeAcademyAiQuota(mockDb, teacher, 2), err => err.status === 429);

  // 본사 마스터는 한도와 무관하게 통과
  await gemini.consumeAcademyAiQuota(mockDb, { id: 'm1', role: 'MASTER', academyId: 'hq' }, 2);
});

test('5. 학부모 공개 리포트는 신규 180일 만료 토큰과 기존 발송된 구형 카톡 링크를 모두 지원하며 공유 종료 시 차단한다', async () => {
  const servicesMod = require('../api/services.ts');
  const prismaMod = require('../lib/prisma.ts');

  const origQuizAttempt = prismaMod.prisma.quizAttempt;
  const origBook = prismaMod.prisma.book;
  const origSetting = prismaMod.prisma.portalSetting;

  try {
    let sharedYn = true;
    prismaMod.prisma.quizAttempt = {
      findUnique: async ({ where }) => where.id === 'att_1' ? ({
        id: 'att_1',
        memberId: 'stu_1',
        bookId: 'b_1',
        score: 100,
        correctCount: 5,
        completedAt: new Date('2026-12-15T01:00:00Z'),
        answers: { sharedYn, quizResults: [] },
        member: { id: 'stu_1', name: '김나노', school: '나노초', grade: '초3', classGroup: { name: 'A반' }, academy: { name: '나노학원' } },
      }) : null,
    };
    prismaMod.prisma.book = { findFirst: async () => ({ id: 'b_1', bookNo: 'KA100001', title: '어린 왕자' }) };
    prismaMod.prisma.portalSetting = { findUnique: async () => null };

    // 1) 기존 카톡으로 이미 발송된 구형 24자 HMAC 토큰 -> 끊김 없이 200 열람 가능!
    const legacyToken = createHmac('sha256', process.env.PORTAL_AUTH_SECRET).update('att_1').digest('hex').slice(0, 24);
    const legacyRes = makeRes();
    await servicesMod.default({ method: 'GET', query: { action: 'public_quiz_result', id: 'att_1', t: legacyToken }, headers: {} }, legacyRes);
    assert.equal(legacyRes.code, 200);

    // 2) 유효한 신형 만료 포함 토큰 -> 200 열람 가능
    const futureExpB36 = (Math.floor(Date.now() / 1000) + 86400 * 30).toString(36);
    const validSig = createHmac('sha256', process.env.PORTAL_AUTH_SECRET).update(`att_1:${futureExpB36}`).digest('hex').slice(0, 24);
    const validNewRes = makeRes();
    await servicesMod.default({ method: 'GET', query: { action: 'public_quiz_result', id: 'att_1', t: `${futureExpB36}.${validSig}` }, headers: {} }, validNewRes);
    assert.equal(validNewRes.code, 200);

    // 3) 기한이 만료된 신형 토큰 -> 403 차단
    const pastExpB36 = (Math.floor(Date.now() / 1000) - 3600).toString(36);
    const pastSig = createHmac('sha256', process.env.PORTAL_AUTH_SECRET).update(`att_1:${pastExpB36}`).digest('hex').slice(0, 24);
    const expiredRes = makeRes();
    await servicesMod.default({ method: 'GET', query: { action: 'public_quiz_result', id: 'att_1', t: `${pastExpB36}.${pastSig}` }, headers: {} }, expiredRes);
    assert.equal(expiredRes.code, 403);

    // 4) 학원에서 외부 공유를 비활성화(sharedYn = false)하면 구형 토큰도 즉시 403 차단
    sharedYn = false;
    const revokedRes = makeRes();
    await servicesMod.default({ method: 'GET', query: { action: 'public_quiz_result', id: 'att_1', t: legacyToken }, headers: {} }, revokedRes);
    assert.equal(revokedRes.code, 403);
  } finally {
    prismaMod.prisma.quizAttempt = origQuizAttempt;
    prismaMod.prisma.book = origBook;
    prismaMod.prisma.portalSetting = origSetting;
  }
});

test('6. 기존 6자리 비밀번호 원장 로그인은 유지하되 비번 변경 시 강화 정책을 적용하고, 첨삭 사진 Base64는 파일 스토리지로 자동 분리한다', async () => {
  const portalMod = require('../api/portal.ts');
  const authMod = require('../lib/portal-auth.ts');
  const prismaMod = require('../lib/prisma.ts');
  const brandMod = require('../lib/portal-brand.ts');

  const origMember = prismaMod.prisma.member;
  const origSetting = prismaMod.prisma.portalSetting;
  const origFile = prismaMod.prisma.portalFile;
  const origAttempt = prismaMod.prisma.quizAttempt;
  const origAuthorize = brandMod.authorizeBrand;

  try {
    // 기존 6자리 비밀번호('123456')를 쓰던 원장 계정
    let directorPwHash = authMod.hashPassword('123456');
    const directorUser = {
      id: 'dir-legacy',
      username: 'dir_legacy',
      name: '기존원장',
      role: 'DIRECTOR',
      status: 'APPROVED',
      get password() { return directorPwHash; },
      academyId: 'acad-1',
      academy: { id: 'acad-1', code: 'A1', name: '나노학원', status: 'ACTIVE', deletedAt: null },
      classGroup: null,
    };

    const settings = new Map();
    const files = new Map();
    let savedAnswers = null;

    brandMod.authorizeBrand = async (_req, u) => u;
    prismaMod.prisma.member = {
      findUnique: async ({ where }) => (where.username === 'dir_legacy' || where.id === 'dir-legacy') ? directorUser : null,
      update: async ({ data }) => { if (data.password) directorPwHash = data.password; return directorUser; },
    };
    prismaMod.prisma.portalSetting = {
      findUnique: async ({ where }) => settings.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const row = settings.has(where.key) ? { key: where.key, value: update.value } : { key: where.key, value: create.value };
        settings.set(where.key, row);
        return row;
      },
      deleteMany: async ({ where }) => { settings.delete(where.key); return { count: 1 }; },
    };
    prismaMod.prisma.portalFile = {
      findUnique: async ({ where }) => files.get(where.id) || null,
      create: async ({ data }) => { files.set(data.id, data); return data; },
    };
    prismaMod.prisma.quizAttempt = {
      findFirst: async () => ({ id: 'att_photo_1', answers: { reviewRevision: '' } }),
      updateMany: async ({ data }) => { savedAnswers = data.answers; return { count: 1 }; },
    };

    // 1) 기존 6자리 비밀번호 원장 계정 로그인 -> 무중단 200 성공!
    const loginRes = makeRes();
    await portalMod.default({
      method: 'POST',
      query: { action: 'login' },
      headers: { host: 'nanosbook.co.kr', origin: 'https://nanosbook.co.kr', 'content-type': 'application/json' },
      body: { username: 'dir_legacy', password: '123456' },
    }, loginRes);
    assert.equal(loginRes.code, 200);
    const cookieToken = loginRes.headers['Set-Cookie'].split(';')[0].replace('nano_portal=', '');

    // 2) 원장이 새 비밀번호를 다시 단순 6자리('654321')로 변경 시도 -> 400 거부
    const weakPwRes = makeRes();
    await portalMod.default({
      method: 'POST',
      query: { action: 'password' },
      headers: { host: 'nanosbook.co.kr', origin: 'https://nanosbook.co.kr', 'content-type': 'application/json', cookie: 'nano_portal=' + cookieToken },
      body: { currentPassword: '123456', newPassword: '654321' },
    }, weakPwRes);
    assert.equal(weakPwRes.code, 400);

    // 3) 영문+숫자 8자 이상('director2026')으로 변경 -> 200 성공
    const strongPwRes = makeRes();
    await portalMod.default({
      method: 'POST',
      query: { action: 'password' },
      headers: { host: 'nanosbook.co.kr', origin: 'https://nanosbook.co.kr', 'content-type': 'application/json', cookie: 'nano_portal=' + cookieToken },
      body: { currentPassword: '123456', newPassword: 'director2026' },
    }, strongPwRes);
    assert.equal(strongPwRes.code, 200);
    const newCookieToken = strongPwRes.headers['Set-Cookie'].split(';')[0].replace('nano_portal=', '');

    // 4) 나노시트 첨삭 사진(Base64 PNG) 저장 시 quiz_attempts.answers에는 경량 미디어 URL만 저장되고 바이너리는 파일 테이블로 분리됨
    const onePixelPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
    const reviewRes = makeRes();
    await portalMod.default({
      method: 'POST',
      query: { action: 'review' },
      headers: { host: 'nanosbook.co.kr', origin: 'https://nanosbook.co.kr', 'content-type': 'application/json', cookie: 'nano_portal=' + newCookieToken },
      body: {
        id: 'att_photo_1',
        comment: '꼼꼼한 작성 칭찬합니다.',
        reviewed: '첨삭 완료',
        sheet: '작성 완료',
        thoughtHidden: false,
        reviewRevision: '',
        worksheetPhotos: [{ dataUrl: onePixelPng, name: 'page1.png' }],
      },
    }, reviewRes);
    assert.equal(reviewRes.code, 200);
    assert.match(savedAnswers.worksheetPhotos[0].dataUrl, /^\/api\/files\?mediaId=ws_[a-f0-9]{40}$/);
    assert.equal(savedAnswers.worksheetPhotos[0].name, 'page1.png');
    assert.equal(files.size, 1);
  } finally {
    prismaMod.prisma.member = origMember;
    prismaMod.prisma.portalSetting = origSetting;
    prismaMod.prisma.portalFile = origFile;
    prismaMod.prisma.quizAttempt = origAttempt;
    brandMod.authorizeBrand = origAuthorize;
  }
});
