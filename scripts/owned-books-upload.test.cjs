const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

test('보유도서 등록 버튼이 엑셀 도서 등록과 엑셀 북퀴즈 등록 사이에 배치되고 안내 모달이 존재한다', () => {
  const html = fs.readFileSync(path.join(root, 'public_html/admin_preview.html'), 'utf8');
  const iBook = html.indexOf('엑셀 도서 등록');
  const iOwned = html.indexOf('보유도서 등록');
  const iQuiz = html.indexOf('엑셀 북퀴즈 등록');
  assert.ok(iBook > 0 && iOwned > iBook && iQuiz > iOwned, '버튼 순서: 엑셀 도서 등록 -> 보유도서 등록 -> 엑셀 북퀴즈 등록');
  assert.ok(html.includes('id="acadOwnedBookExcelModal"'));
  assert.ok(html.includes('기존 시스템에 저장된 보유 상태를 그대로 유지'));
});

test('도서 목록 CSV 다운로드 헤더에 등록일자 옆 보유 여부 컬럼이 포함된다', () => {
  const src = fs.readFileSync(path.join(root, 'public_html/js/admin_books.js'), 'utf8');
  assert.match(src, /"등록일자",\s*"보유 여부"/);
});

test('보유도서 CSV/엑셀 파서는 도서코드와 보유 여부(Y/N/빈칸)만 정확히 판별한다', () => {
  const src = fs.readFileSync(path.join(root, 'public_html/js/admin_books.js'), 'utf8');
  const start = src.indexOf('function parseOwnedCsvTextToMatrix');
  const end = src.indexOf('function processAcadOwnedBookFile');
  assert.ok(start > 0 && end > start);

  const ctx = vm.createContext({ Map, Set });
  vm.runInContext(src.slice(start, end), ctx);

  const csv = [
    '\uFEFF"도서코드(ID)","ISBN","도서명","등록일자","보유 여부"',
    '"FA000001","=""979118707""","책1","2026-11-26","Y"',
    '"FA000002","","책2","2026-11-26","n"',
    '"FA000003","","책3","2026-11-26",""',
    '"=""FA000004""","","책4","2026-11-26","X"',
  ].join('\r\n');

  const matrix = ctx.parseOwnedCsvTextToMatrix(csv);
  const parsed = ctx.parseOwnedBookMatrix(matrix);
  assert.equal(parsed.totalRows, 4);
  assert.equal(parsed.addCount, 1);
  assert.equal(parsed.removeCount, 1);
  assert.equal(parsed.keepCount, 1);
  assert.equal(parsed.invalidValues.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed.changeRows)), [
    { bookCode: 'FA000001', owned: 'Y' },
    { bookCode: 'FA000002', owned: 'N' },
  ]);
});

test('api/manage.ts가 오류 없이 트랜스파일되고 owned bulk 핸들러를 포함한다', () => {
  const src = fs.readFileSync(path.join(root, 'api/manage.ts'), 'utf8');
  const res = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  assert.equal((res.diagnostics || []).length, 0);
  assert.ok(src.includes("body.operation === 'bulk'"));
  assert.ok(src.includes("entity === 'owned' && body.operation === 'bulk'"));
});

function loadManageHandler(mockDb, mockFetch) {
  process.env.PORTAL_AUTH_SECRET = 'test-only-secret-with-more-than-32-characters';
  const directorUser = {
    id: 'dir-1',
    username: 'director1',
    name: '이정민 원장',
    role: 'DIRECTOR',
    status: 'APPROVED',
    academyId: 'acad-1',
    academy: { id: 'acad-1', code: 'A1', name: '테스트학원', status: 'ACTIVE', deletedAt: null },
    brand: 'NANO',
    brandPolicy: '',
    portalBrand: 'NANO',
  };
  const brand = require('./test-portal-brand.cjs')(mockDb);
  const http = {
    authenticate: async () => directorUser,
    staff: () => {},
    master: () => { throw Object.assign(new Error('master only'), { status: 403 }); },
    need: (cond, msg, status = 400) => {
      if (!cond) throw Object.assign(new Error(msg), { status });
    },
    text: (v, label, max = 500, reqd = false) => {
      const s = String(v ?? '').trim();
      if (reqd && !s) throw Object.assign(new Error(label + ' 입력이 필요합니다.'), { status: 400 });
      return s.slice(0, max);
    },
    failure: (res, err) => {
      const status = (err && err.status) || 500;
      return res.status(status).json({ error: (err && err.message) || '오류' });
    },
    academyScope: () => 'acad-1',
  };
  const deps = {
    '../lib/portal-brand': brand,
    '../lib/prisma': { prisma: mockDb },
    '../lib/portal-http': http,
    '../lib/portal-auth': { hashPassword: async s => s },
    '../lib/portal-learning': { monthWindow: () => ({}) },
    '../lib/portal-content': require('./test-portal-content.cjs')(http),
  };
  const code = ts.transpileModule(fs.readFileSync(path.join(root, 'api/manage.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: name => deps[name] || require(name),
    fetch: mockFetch || global.fetch,
    AbortSignal,
    Buffer,
    process,
    console,
    URL,
    Date,
  });
  return exports;
}

function makeRes() {
  return {
    code: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; },
    json(v) { this.data = v; return this; },
  };
}

test('POST /api/manage?entity=owned bulk 실행 시 408 차단 없이 보유 등록/해제가 반영된다', async () => {
  const created = [];
  const deleted = [];
  const mockDb = {
    $transaction: async (fn, opts) => {
      assert.equal(opts && opts.timeout, 30000);
      return fn(mockDb);
    },
    book: {
      findMany: async () => [
        { id: 'book-uuid-1', bookNo: 'KA300001' },
        { id: 'book-uuid-2', bookNo: 'KA300002' },
      ],
    },
    academyBook: {
      createMany: async args => { created.push(args); return { count: args.data.length }; },
      deleteMany: async args => { deleted.push(args); return { count: args.where.bookId.in.length }; },
      findMany: async () => [{ id: 'owned-1', bookId: 'book-uuid-1', book: { bookNo: 'KA300001' } }],
    },
    portalSetting: { findUnique: async () => null, findMany: async () => [] },
  };
  const mod = loadManageHandler(mockDb);
  const res = makeRes();
  await mod.default({
    method: 'POST',
    query: { entity: 'owned', academy: 'acad-1' },
    headers: { host: 'nanosbook.co.kr' },
    body: {
      operation: 'bulk',
      data: {
        rows: [
          { bookCode: 'KA300001', owned: 'Y' },
          { bookCode: 'KA300002', owned: 'N' },
          { bookCode: 'UNKNOWN9', owned: 'Y' },
        ],
      },
    },
  }, res);

  assert.equal(res.code, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.addedCount, 1);
  assert.equal(res.data.removedCount, 1);
  assert.deepEqual(Array.from(res.data.notFoundCodes), ['UNKNOWN9']);
  assert.equal(created[0].data[0].bookId, 'book-uuid-1');
  assert.deepEqual(Array.from(deleted[0].where.bookId.in), ['book-uuid-2']);
});

test('보유도서 일괄 등록 오류 및 미지원 작업 시 구체적인 실패 이유를 반환한다', async () => {
  const mockDb = {
    book: { findMany: async () => [] },
    portalSetting: { findUnique: async () => null, findMany: async () => [] },
  };
  const mod = loadManageHandler(mockDb);

  const resUnsupported = makeRes();
  await mod.default({
    method: 'POST',
    query: { entity: 'owned', academy: 'acad-1' },
    headers: { host: 'nanosbook.co.kr' },
    body: { operation: 'unknown_op', data: {} },
  }, resUnsupported);
  assert.equal(resUnsupported.code, 400);
  assert.match(resUnsupported.data.error, /지원하지 않는 요청 작업/);
  assert.match(resUnsupported.data.error, /owned/);

  const resUnmatched = makeRes();
  await mod.default({
    method: 'POST',
    query: { entity: 'owned', academy: 'acad-1' },
    headers: { host: 'nanosbook.co.kr' },
    body: { operation: 'bulk', data: { rows: [{ bookCode: 'NOPE0001', owned: 'Y' }] } },
  }, resUnmatched);
  assert.equal(resUnmatched.code, 400);
  assert.match(resUnmatched.data.error, /일치하지 않아 반영할 수 없습니다/);
  assert.match(resUnmatched.data.error, /NOPE0001/);

  const tooManyRows = Array.from({ length: 10001 }, (_, i) => ({ bookCode: 'B' + i, owned: 'Y' }));
  const resLimit = makeRes();
  await mod.default({
    method: 'POST',
    query: { entity: 'owned', academy: 'acad-1' },
    headers: { host: 'nanosbook.co.kr' },
    body: { operation: 'bulk', data: { rows: tooManyRows } },
  }, resLimit);
  assert.equal(resLimit.code, 400);
  assert.match(resLimit.data.error, /10,001건/);
});

test('GET /api/manage?entity=books&lookupIsbnAuthor 는 카카오 저자 누락 신간을 Yes24 HTML에서 추출한다', async () => {
  const sampleYes24Html = '<span class="authPub info_auth" onclick="wiseLogV2();"> <a href="/product/search?author=이지은">이지은</a> 글그림 </span><span class="authPub info_pub">웅진주니어</span>';
  const mockDb = { portalSetting: { findUnique: async () => null, findMany: async () => [] } };
  const mod = loadManageHandler(mockDb, async () => ({ ok: true, text: async () => sampleYes24Html }));
  const res = makeRes();
  await mod.default({
    method: 'GET',
    query: { entity: 'books', academy: 'acad-1', lookupIsbnAuthor: '9788901301129' },
    headers: { host: 'nanosbook.co.kr' },
  }, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.author, '이지은 글그림');
  assert.equal(res.data.source, 'yes24');
});
