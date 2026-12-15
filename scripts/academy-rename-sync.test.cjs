const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

function loadTs(relPath, deps = {}) {
  const exports = {};
  const src = fs.readFileSync(path.join(root, relPath), 'utf8');
  const code = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: name => deps[name] || require(name),
    Buffer,
    process: { env: {} },
    console,
    URL,
    Date,
  });
  return exports;
}

function createContentModule() {
  const brand = { restrictedMaster: () => false };
  const http = { need: (cond, msg) => { if (!cond) throw new Error(msg); } };
  const authors = {};
  return loadTs('lib/portal-content.ts', {
    './portal-brand': brand,
    './portal-http': http,
    './quiz-authors.json': authors,
  });
}

test('학원명이 A에서 B로 변경되면 실시간 조회(도서·퀴즈·시트·공유폴더)가 모두 B로 해석되고 본사는 유지된다', async () => {
  const mod = createContentModule();
  const academies = [
    { id: 'acad-a', code: 'ACAD-010', name: 'B학원' }, // DB에는 이미 B학원으로 변경된 상태
    { id: 'acad-other', code: 'ACAD-099', name: '다른학원' },
  ];
  const settingRows = [
    { key: 'book_creator:KA100001', scope: 'book_creator', revision: 1, value: { academyId: 'acad-a', academyCode: 'ACAD-010', academyName: 'A학원', authorType: 'ACADEMY' } },
    { key: 'book_creator:KA100002', scope: 'book_creator', revision: 1, value: { authorType: 'HQ', academyName: '본사' } },
    { key: 'quiz_seq:-1', scope: 'quiz_author_seq', revision: 1, value: { academyId: 'acad-a', academyName: 'A학원', authorName: 'A학원', authorType: 'ACADEMY' } },
    { key: 'content_quiz:book-1:-1', scope: 'content_quiz', revision: 1, value: { bookId: 'book-1', seq: -1, isPublic: 'Y', academyName: 'A학원' } },
    { key: 'content_sheet:sheet-1', scope: 'content_sheet', revision: 1, value: { id: 'sheet-1', bookId: 'book-1', ownerAcademyId: 'acad-a', academyName: 'A학원', isPublic: 'Y', name: '활동지.pdf' } },
    { key: 'content_folder:fold-1', scope: 'content_folder', revision: 1, value: { id: 'fold-1', name: '공유폴더', ownerAcademyId: 'acad-a', ownerAcademyName: 'A학원', bookIds: ['book-1'], recipients: [{ academyId: 'acad-a', academyName: 'A학원' }, { academyId: 'acad-other', academyName: '다른학원' }] } },
  ];
  const db = {
    portalSetting: { findMany: async () => structuredClone(settingRows) },
    academy: { findMany: async () => structuredClone(academies) },
  };

  const access = await mod.loadContentAccess(db);
  // 1. 도서 등록처 해석
  assert.equal(mod.resolveLiveAcademyName(access.academies, access.byKey.get('book_creator:KA100001')), 'B학원');
  assert.equal(mod.resolveLiveAcademyName(access.academies, access.byKey.get('book_creator:KA100002')), '본사');

  // 2. 북퀴즈 출제처 해석 (content_quiz 스냅샷에 A학원이 남아 있어도 B학원으로 해석)
  const qMeta = mod.quizContent(access, 'book-1', -1);
  assert.equal(qMeta.academyName, 'B학원');

  // 3. 나노시트 출제처 해석 (저장된 시트 + 레거시 기본 시트 모두)
  assert.equal(access.sheets[0].academyName, 'B학원');
  const legacySheets = mod.bookSheets(access, { id: 'book-1', bookNo: 'KA100001', title: '테스트', worksheetUrl: '/test.pdf' });
  const legacySheet = legacySheets.find(s => s.id === 'legacy-book-1');
  assert.equal(legacySheet.academyName, 'B학원');

  // 4. 공유 폴더 소유자/수신자 학원명 해석
  assert.equal(access.folders[0].ownerAcademyName, 'B학원');
  assert.equal(access.folders[0].recipients[0].academyName, 'B학원');
  assert.equal(access.folders[0].recipients[1].academyName, '다른학원');
});

test('syncRenamedAcademyContentSettings는 학원명 변경(A → B) 시 관련 PortalSetting 스냅샷을 일괄 업데이트하고 본사·타학원은 건드리지 않는다', async () => {
  const mod = createContentModule();
  const store = new Map([
    ['book_creator:KA100001', { key: 'book_creator:KA100001', scope: 'book_creator', value: { academyId: 'acad-a', academyCode: 'ACAD-010', academyName: 'A학원', authorType: 'ACADEMY' } }],
    ['book_creator:KA100002', { key: 'book_creator:KA100002', scope: 'book_creator', value: { academyId: 'acad-hq', academyName: '본사', authorType: 'HQ' } }],
    ['quiz_seq:-5', { key: 'quiz_seq:-5', scope: 'quiz_author_seq', value: { academyId: 'acad-a', academyName: 'A학원', authorName: 'A학원', authorType: 'ACADEMY' } }],
    ['content_quiz:book-1:-5', { key: 'content_quiz:book-1:-5', scope: 'content_quiz', value: { academyId: 'acad-a', academyName: 'A학원' } }],
    ['content_sheet:sheet-1', { key: 'content_sheet:sheet-1', scope: 'content_sheet', value: { id: 'sheet-1', ownerAcademyId: 'acad-a', academyName: 'A학원' } }],
    ['content_folder:fold-1', { key: 'content_folder:fold-1', scope: 'content_folder', value: { id: 'fold-1', ownerAcademyId: 'acad-other', ownerAcademyName: '다른학원', recipients: [{ academyId: 'acad-a', academyName: 'A학원' }] } }],
  ]);

  const db = {
    portalSetting: {
      findMany: async () => [...store.values()].map(r => structuredClone(r)),
      update: async ({ where, data }) => {
        const cur = store.get(where.key);
        store.set(where.key, { ...cur, value: structuredClone(data.value) });
        return store.get(where.key);
      },
    },
  };

  const count = await mod.syncRenamedAcademyContentSettings(db, 'acad-a', 'ACAD-010', 'A학원', 'B학원');
  assert.equal(count, 5);
  assert.equal(store.get('book_creator:KA100001').value.academyName, 'B학원');
  assert.equal(store.get('quiz_seq:-5').value.academyName, 'B학원');
  assert.equal(store.get('quiz_seq:-5').value.authorName, 'B학원');
  assert.equal(store.get('content_quiz:book-1:-5').value.academyName, 'B학원');
  assert.equal(store.get('content_sheet:sheet-1').value.academyName, 'B학원');
  assert.equal(store.get('content_folder:fold-1').value.ownerAcademyName, '다른학원');
  assert.equal(store.get('content_folder:fold-1').value.recipients[0].academyName, 'B학원');
  assert.equal(store.get('book_creator:KA100002').value.academyName, '본사');
});

test('수정된 프런트엔드 JS 구문 무결성 확인', () => {
  for (const rel of [
    'public_html/js/admin_books.js',
    'public_html/admin_preview.js',
    'public_html/js/master/master-franchise.js',
  ]) {
    new vm.Script(fs.readFileSync(path.join(root, rel), 'utf8'));
  }
});
