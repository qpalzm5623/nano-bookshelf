const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const XLSX = require('xlsx');

const root = path.resolve(__dirname, '..');
const tmpOut = path.join(root, '.tmp-bulk-worksheets-test');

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

test('샘플 엑셀 양식 분리 검증: 도서 등록 나노시트 컬럼 삭제 및 나노시트 전용 양식 규격 확인', () => {
  const bookWb = XLSX.readFile(path.join(root, 'public_html', 'resources', '나노의책장_개편_책등록_양식_v1.xlsx'));
  const bookRows = XLSX.utils.sheet_to_json(bookWb.Sheets['입력'], { header: 1 });
  const bookHeaders = (bookRows[1] || []).map((v) => String(v || '').trim());
  assert.equal(bookHeaders.length, 12);
  assert.ok(!bookHeaders.some((h) => h.includes('나노시트')));

  const sheetWb = XLSX.readFile(path.join(root, 'public_html', 'resources', '나노의책장_나노시트_일괄등록_양식.xlsx'));
  const sheetRows = XLSX.utils.sheet_to_json(sheetWb.Sheets['입력'], { header: 1 });
  const sheetHeaders = (sheetRows[1] || []).map((v) => String(v || '').trim());
  assert.deepEqual(sheetHeaders, ['NO.', '도서 코드(필수)', '출제처(필수)', '나노시트(필수)']);
});

test('프런트엔드 UI 분리 검증: 엑셀 등록 / 엑셀 나노시트 등록 버튼 및 모달 구조', () => {
  const masterHtml = fs.readFileSync(path.join(root, 'public_html', 'master_preview.html'), 'utf8');
  assert.match(masterHtml, /onclick="openExcelUploadModal\(\)"[\s\S]*?엑셀 등록/);
  assert.match(masterHtml, /onclick="openSheetExcelUploadModal\(\)"[\s\S]*?엑셀 나노시트 등록/);

  const modalsHtml = fs.readFileSync(path.join(root, 'public_html', 'modals', 'master_modals.html'), 'utf8');
  const bookModalBlock = modalsHtml.slice(
    modalsHtml.indexOf('id="masterBookExcelModal"'),
    modalsHtml.indexOf('id="masterSheetExcelModal"')
  );
  assert.doesNotMatch(bookModalBlock, /7\.\s*나노시트/);
  assert.doesNotMatch(bookModalBlock, /8\.\s*나노시트/);
  assert.match(modalsHtml, /id="masterSheetExcelModal"/);
  assert.match(modalsHtml, /onclick="downloadSheetExcelTemplate\(\)"/);
  assert.match(modalsHtml, /onclick="handleMasterSheetExcelUpload\(\)"/);
});

test('POST /api/content?action=bulk-worksheets: 다중 출제처 중복 등록 · 행별 오류 검증 · 권한 차단', async (t) => {
  buildTs();
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const prismaMod = require(path.join(tmpOut, 'lib', 'prisma.js'));
  const httpMod = require(path.join(tmpOut, 'lib', 'portal-http.js'));
  const r2Mod = require(path.join(tmpOut, 'lib', 'r2-storage.js'));

  const origAuth = httpMod.authenticate;
  const origR2Cfg = r2Mod.isR2Configured;
  const origResolveR2 = r2Mod.resolveR2NanoSheetUrls;
  const origPrisma = {
    portalSetting: prismaMod.prisma.portalSetting,
    academy: prismaMod.prisma.academy,
    book: prismaMod.prisma.book,
    member: prismaMod.prisma.member,
    portalFile: prismaMod.prisma.portalFile,
    $transaction: prismaMod.prisma.$transaction,
  };

  let currentUser = {
    id: 'master_1',
    role: 'MASTER',
    academyId: 'acad_hq',
    portalBrand: 'NANO',
    academy: { id: 'acad_hq', code: 'HQ', name: '나노 본사' },
  };

  const settingRows = [];

  httpMod.authenticate = async () => currentUser;
  r2Mod.isR2Configured = () => true;
  r2Mod.resolveR2NanoSheetUrls = async (names) => {
    const out = {};
    for (const n of names) {
      if (n === 'sheet_a.pdf' || n === 'sheet_hq.pdf') {
        out[n] = { exists: true, objectKey: 'upload/book/' + n, publicUrl: 'https://media.nanosbook.co.kr/upload/book/' + n };
      } else {
        out[n] = { exists: false, objectKey: '', publicUrl: '' };
      }
    }
    return out;
  };

  const txMock = {
    portalSetting: {
      create: async ({ data }) => { settingRows.push({ ...data, revision: 1 }); return data; },
      update: async ({ where, data }) => {
        const idx = settingRows.findIndex((r) => r.key === where.key);
        if (idx >= 0) settingRows[idx] = { ...settingRows[idx], ...data };
        return data;
      },
    },
  };

  prismaMod.prisma.portalSetting = {
    findMany: async () => settingRows,
  };
  prismaMod.prisma.academy = {
    findMany: async () => [
      { id: 'acad_hq', code: 'HQ', name: '나노 본사' },
      { id: 'acad_gn', code: 'AC01', name: '강남나노학원' },
    ],
  };
  prismaMod.prisma.book = {
    findMany: async () => [{ id: 'book_1', bookNo: 'KA100001', title: '어린 왕자', worksheetUrl: null }],
  };
  prismaMod.prisma.member = {
    findMany: async () => [
      {
        id: 'dir_1',
        username: 'gn_director',
        name: '김원장',
        role: 'DIRECTOR',
        status: 'APPROVED',
        academyId: 'acad_gn',
        academy: { id: 'acad_gn', code: 'AC01', name: '강남나노학원', status: 'ACTIVE', deletedAt: null },
      },
      {
        id: 'stu_1',
        username: 'student01',
        name: '박학생',
        role: 'STUDENT',
        status: 'APPROVED',
        academyId: 'acad_gn',
        academy: { id: 'acad_gn', code: 'AC01', name: '강남나노학원', status: 'ACTIVE', deletedAt: null },
      },
    ],
  };
  prismaMod.prisma.portalFile = {
    findFirst: async () => null,
  };
  prismaMod.prisma.$transaction = async (fn) => fn(txMock);

  t.after(() => {
    httpMod.authenticate = origAuth;
    r2Mod.isR2Configured = origR2Cfg;
    r2Mod.resolveR2NanoSheetUrls = origResolveR2;
    Object.assign(prismaMod.prisma, origPrisma);
  });

  const handler = require(path.join(tmpOut, 'api', 'content.js')).default;
  const makeRes = () => ({
    statusCode: 200,
    payload: null,
    headers: {},
    headersSent: false,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(p) { this.payload = p; this.headersSent = true; return this; },
  });

  // 1) 정상 업로드: 동일 도서(KA100001)에 강남나노학원(학원장 아이디) + 본사 중복 등록
  const okRes = makeRes();
  await handler(
    {
      method: 'POST',
      query: { action: 'bulk-worksheets' },
      body: {
        rows: [
          { rowNum: 3, bookCode: 'KA100001', authorId: 'gn_director', fileName: 'sheet_a.pdf' },
          { rowNum: 4, bookCode: 'KA100001', authorId: '본사', fileName: 'sheet_hq.pdf' },
        ],
      },
    },
    okRes
  );
  assert.equal(okRes.statusCode, 201);
  assert.equal(okRes.payload.createdCount, 2);
  assert.equal(settingRows.length, 2);
  assert.equal(settingRows[0].value.academyName, '강남나노학원');
  assert.equal(settingRows[0].value.authorType, 'ACADEMY');
  assert.equal(settingRows[0].value.ownerAcademyId, 'acad_gn');
  assert.equal(settingRows[1].value.academyName, '나노 본사');
  assert.equal(settingRows[1].value.authorType, 'HQ');

  // 2) 오류 행 다중 검증 (미등록 도서, 없는 원장 ID, 서버에 없는 파일명, 일반 학생 계정) -> All-or-Nothing
  const errRes = makeRes();
  await handler(
    {
      method: 'POST',
      query: { action: 'bulk-worksheets' },
      body: {
        rows: [
          { rowNum: 3, bookCode: 'NO_SUCH_BOOK', authorId: 'gn_director', fileName: 'sheet_a.pdf' },
          { rowNum: 4, bookCode: 'KA100001', authorId: 'unknown_id', fileName: 'sheet_a.pdf' },
          { rowNum: 5, bookCode: 'KA100001', authorId: 'gn_director', fileName: 'missing_on_r2.pdf' },
          { rowNum: 6, bookCode: 'KA100001', authorId: 'student01', fileName: 'sheet_a.pdf' },
        ],
      },
    },
    errRes
  );
  assert.equal(errRes.statusCode, 400);
  assert.equal(errRes.payload.errors.length, 4);
  assert.match(errRes.payload.error, /\[3행\].*NO_SUCH_BOOK/);
  assert.match(errRes.payload.error, /\[4행\].*unknown_id/);
  assert.match(errRes.payload.error, /\[5행\].*missing_on_r2\.pdf/);
  assert.match(errRes.payload.error, /\[6행\].*학원장 계정이 아닙니다/);
  assert.equal(settingRows.length, 2); // 오류 시 추가 저장되지 않음

  // 3) 원장 계정(DIRECTOR)은 bulk-worksheets 호출 차단
  currentUser = { id: 'dir_1', role: 'DIRECTOR', academyId: 'acad_gn', portalBrand: 'NANO' };
  const forbidRes = makeRes();
  await handler(
    { method: 'POST', query: { action: 'bulk-worksheets' }, body: { rows: [{ rowNum: 3, bookCode: 'KA100001', authorId: 'gn_director', fileName: 'sheet_a.pdf' }] } },
    forbidRes
  );
  assert.equal(forbidRes.statusCode, 403);
});
