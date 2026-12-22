const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(file, deps) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports, require: name => deps[name] || (name.endsWith('.json') ? JSON.parse(fs.readFileSync(path.resolve(root, path.dirname(file), name), 'utf8')) : require(name)), Buffer, console, URL, Date, process: { env: { DATABASE_URL: 'postgresql://test.invalid/test', PORTAL_AUTH_SECRET: 'test-only-content-sharing-secret-32-chars' } } });
  return exports;
}
function matches(row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some(w => matches(row, w));
    if (value && typeof value === 'object') {
      if ('in' in value) return value.in.includes(row[key]);
      return matches(row[key] || {}, value);
    }
    return row[key] === value;
  });
}
function setup() {
  const academies = ['a', 'b', 'c'].map(id => ({ id, code: id.toUpperCase(), name: id + '학원', status: 'ACTIVE', deletedAt: null }));
  const user = (id, academyId, role = 'DIRECTOR') => ({ id, academyId, role, username: id, name: id, status: 'APPROVED', password: 'fake', academy: academies.find(a => a.id === academyId) });
  let current = user('owner', 'a');
  let settings = [];
  let questions = [];
  const books = [{ id: 'book-1', bookNo: 'B1', title: '첫 번째 책' }, { id: 'book-2', bookNo: 'B2', title: '다른 책' }];
  let files = [];
  const directors = [user('director-b', 'b'), user('teacher-c', 'c', 'TEACHER')];
  const db = {
    academy: { findMany: async () => academies },
    member: { findUnique: async () => current, findMany: async ({ where }) => directors.filter(r => matches(r, where)) },
    book: { findFirst: async ({ where }) => { const b = books.find(r => matches(r, where)); return b && { ...b, quizzes: questions.filter(q => q.bookId === b.id) }; }, findUnique: async ({ where }) => books.find(r => matches(r, where)), findMany: async ({ where } = {}) => books.filter(r => matches(r, where)), update: async ({ where, data }) => { const b = books.find(r => matches(r, where)); if (b) Object.assign(b, data); return b; } },
    portalSetting: {
      findMany: async ({ where } = {}) => settings.filter(r => matches(r, where)),
      deleteMany: async ({ where }) => { settings = settings.filter(r => !matches(r, where)); },
      findUnique: async ({ where }) => settings.find(r => r.key === where.key) || null,
      create: async ({ data }) => { if (settings.some(r => r.key === data.key)) throw Object.assign(Error('duplicate'), { code: 'P2002' }); const row = { ...data, revision: 1 }; settings.push(row); return row; },
      updateMany: async ({ where, data }) => { const row = settings.find(r => matches(r, where)); if (!row) return { count: 0 }; row.value = data.value; row.revision++; return { count: 1 }; }
    },
    bookQuiz: {
      groupBy: async () => [...new Map(questions.map(q => [q.bookId + ':' + q.legacyQuizSeq, { bookId: q.bookId, legacyQuizSeq: q.legacyQuizSeq }])).values()],
      deleteMany: async ({ where }) => { questions = questions.filter(q => !matches(q, where)); },
      createMany: async ({ data }) => { questions.push(...data.map((q, i) => ({ ...q, id: 'q-' + q.legacyQuizSeq + '-' + i }))); }
    },
    portalFile: {
      create: async ({ data }) => { const f = { ...data, id: 'file-' + files.length }; files.push(f); return { id: f.id }; },
      findUnique: async ({ where }) => files.find(f => f.id === where.id),
      findMany: async ({ where }) => files.filter(f => matches(f, where)),
      updateMany: async ({ where, data }) => { let count = 0; files.forEach(f => { if (matches(f, where)) { Object.assign(f, data); count++; } }); return { count }; },
      deleteMany: async ({ where }) => { files = files.filter(f => !matches(f, where)); }
    },
    quizAttempt: { findUnique: async () => null },
    $queryRaw: async () => [],
    $transaction: async fn => { const oldSettings = structuredClone(settings), oldQuestions = structuredClone(questions); try { return await fn(db); } catch (err) { settings = oldSettings; questions = oldQuestions; throw err; } }
  };
  const brand = load('lib/portal-brand.ts', { './prisma': { prisma: db } });
  const http = load('lib/portal-http.ts', { './prisma': { prisma: db }, './portal-auth': {}, './portal-brand': brand });
  const content = load('lib/portal-content.ts', { './portal-http': http, './portal-brand': brand });
  const r2Mock = { isR2Configured: () => false, resolveR2NanoSheetUrls: async () => new Map() };
  const run = load('api/content.ts', { '../lib/prisma': { prisma: db }, '../lib/portal-http': { ...http, authenticate: async () => current }, '../lib/portal-brand': brand, '../lib/portal-content': content, '../lib/r2-storage': r2Mock }).default;
  const portal = load('api/portal.ts', { '../lib/prisma': { prisma: db }, '../lib/portal-http': http, '../lib/portal-brand': brand, '../lib/portal-content': content,
    '../lib/portal-auth': { readSession: () => ({ sub: current.id, version: 'v' }), passwordVersion: () => 'v' },
    '../lib/portal-learning': {
      saveAttempt: async (_db, _user, _book, attempt) => ({ attempt: { ...attempt, completedAt: new Date() }, isCertified: attempt.score >= 60, earned: 0, roundNum: 1 }),
      estimateAttemptPoints: () => 0
    } }).default;
  async function request(action, body, query = {}, handler = run) {
    const res = { code: 200, headers: {}, chunks: [], setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(data) { this.data = data; return this; }, write(data) { this.chunks.push(Buffer.from(data)); this.headersSent = true; }, end() {}, redirect(code, url) { this.code = code; this.url = url; } };
    await handler({ query: { action, ...query }, body, method: body === undefined ? 'GET' : 'POST', headers: { origin: 'https://test.example', host: 'test.example', 'content-type': 'application/json', cookie: 'nano_portal=test', ...query.headers } }, res);
    return res;
  }
  async function addQuiz(bookId = 'book-1', seq = -10, isPublic = 'N', ownerId = 'owner', academyId = 'a') {
    await db.portalSetting.create({ data: { key: `content_quiz:${bookId}:${seq}`, scope: 'content_quiz', value: { bookId, seq, ownerAcademyId: academyId, ownerMemberId: ownerId, academyName: academyId + '학원', authorType: 'ACADEMY', isPublic } } });
    questions.push({ id: 'q' + seq, bookId, legacyQuizSeq: seq, questionNo: 1, question: '질문' + seq, quizType: 'MULTIPLE_CHOICE', options: ['정답', '오답'], correctAnswer: '1' });
  }
  async function folder() { return request('folder', { name: '함께 읽기', bookIds: ['book-1'], directorUsernames: ['director-b'] }); }
  return { db, request, content, portal, user, addQuiz, folder, setUser: u => { current = u; }, settings: () => settings, questions: () => questions, files: () => files, books: () => books };
}

test('직접 등록한 콘텐츠만 폴더 후보로 제공하고 원장 ID를 학원 권한으로 변환한다', async () => {
  const f = setup(); await f.addQuiz(); await f.addQuiz('book-2', -11, 'Y', 'other-author');
  const catalog = await f.request('catalog');
  assert.deepEqual(Array.from(catalog.data.items, b => b.id), ['book-1']);
  const created = await f.folder(); assert.equal(created.code, 200);
  const value = f.settings().find(r => r.scope === 'content_folder').value;
  assert.equal(value.recipients[0].academyId, 'b'); assert.equal(value.ownerMemberId, 'owner');
  const denied = await f.request('folder', { name: '위조', ownerMemberId: 'other-author', bookIds: ['book-2'], directorUsernames: ['director-b'] });
  assert.equal(denied.code, 403);
});

test('없는 ID와 교사 ID를 공유받을 학원장으로 등록할 수 없다', async () => {
  const f = setup(); await f.addQuiz();
  for (const id of ['missing', 'teacher-c']) {
    assert.equal((await f.request('folder', { name: '폴더', bookIds: ['book-1'], directorUsernames: [id] })).code, 400);
  }
  assert.equal(f.settings().filter(r => r.scope === 'content_folder').length, 0);
});

test('공개·자기 학원·공유 학원에 같은 읽기 정책을 적용하고 도서/수신 학원 해제를 즉시 반영한다', async () => {
  const f = setup(); await f.addQuiz(); await f.addQuiz('book-1', -20, 'Y', 'other', 'c');
  const created = await f.folder();
  for (const role of ['DIRECTOR', 'TEACHER', 'STUDENT']) {
    for (const academy of ['a', 'b', 'c']) {
      f.setUser(f.user('reader', academy, role));
      const r = await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal);
      assert.equal(r.code, 200); assert.equal(r.data.quizSets.length, academy === 'c' ? 1 : 2);
      if (role === 'STUDENT') assert.equal(r.data.quizSets[0].questions[0].ans, undefined);
    }
  }
  f.setUser(f.user('owner', 'a'));
  assert.equal((await f.request('folder', { id: created.data.id, revision: 1, name: '공유 해제', bookIds: [], directorUsernames: ['director-b'] })).code, 200);
  f.setUser(f.user('reader', 'b', 'STUDENT'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
  f.setUser(f.user('owner', 'a'));
  await f.request('folder', { id: created.data.id, revision: 2, name: '학원 해제', bookIds: ['book-1'], directorUsernames: [] });
  f.setUser(f.user('reader', 'b', 'TEACHER'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
});

test('공유받은 폴더 편집과 오래된 수정 요청을 거부한다', async () => {
  const f = setup(); await f.addQuiz(); const created = await f.folder();
  const payload = { id: created.data.id, revision: 1, name: '수정', bookIds: ['book-1'], directorUsernames: [] };
  f.setUser(f.user('director-b', 'b'));
  assert.equal((await f.request('folder', payload)).code, 403);
  f.setUser(f.user('owner', 'a'));
  assert.equal((await f.request('folder', payload)).code, 200);
  assert.equal((await f.request('folder', payload)).code, 409);
});

test('여러 학원의 시트를 필터링하며 공유 해제 후 PDF 직접 열기도 차단한다', async () => {
  const f = setup();
  const chunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n테스트').toString('base64') });
  const saved = await f.request('worksheet', { bookId: 'book-1', name: '원본.pdf', isPublic: 'N', fileIds: [chunk.data.id] });
  assert.equal(saved.code, 200);
  assert.equal(saved.data.item.revision, 1);
  const folder = await f.folder(); assert.equal(folder.code, 200);
  f.setUser(f.user('publisher', 'c'));
  const publicChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n공개 자료').toString('base64') });
  await f.request('worksheet', { bookId: 'book-1', name: '다른 학원.pdf', isPublic: 'Y', fileIds: [publicChunk.data.id] });
  f.setUser(f.user('reader', 'b', 'STUDENT'));
  const sheets = (await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items;
  assert.equal(sheets.length, 2);
  assert.deepEqual(Array.from(sheets, s => s.academyName), ['a학원', 'c학원']);
  const file = await f.request('file', undefined, { id: saved.data.item.id, headers: { range: 'bytes=0-4' } });
  assert.equal(file.code, 206); assert.equal(Buffer.concat(file.chunks).toString(), '%PDF-');
  assert.equal(file.headers['Cache-Control'], 'no-store');
  f.setUser(f.user('reader', 'c', 'TEACHER'));
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items.length, 1);
  assert.equal((await f.request('file', undefined, { id: saved.data.item.id })).code, 403);
  f.setUser(f.user('owner', 'a'));
  await f.request('folder', { id: folder.data.id, revision: 1, name: '해제', bookIds: ['book-1'], directorUsernames: [] });
  f.setUser(f.user('reader', 'b', 'STUDENT'));
  assert.equal((await f.request('file', undefined, { id: saved.data.item.id })).code, 403);
});

test('다른 사용자의 PDF 파일 ID를 재사용하거나 학생이 업로드할 수 없다', async () => {
  const f = setup();
  const chunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7').toString('base64') });
  f.setUser(f.user('other', 'b'));
  assert.equal((await f.request('worksheet', { bookId: 'book-1', name: '도용.pdf', isPublic: 'Y', fileIds: [chunk.data.id] })).code, 403);
  f.setUser(f.user('student', 'b', 'STUDENT'));
  assert.equal((await f.request('sheet-chunk', { base64: 'JVBERi0=' })).code, 403);
});

test('퀴즈 공개 범위 저장은 타 학원 세트를 보존하고 타 학원 수정은 거부한다', async () => {
  const f = setup(); await f.addQuiz(); await f.addQuiz('book-1', -20, 'Y', 'other', 'c');
  const payload = { bookId: 'book-1', seq: -10, revision: 1, isPublic: 'Y', questions: [{ question: '수정한 문제', type: 'CHOICE', options: ['가', '나'], answer: '2' }] };
  assert.equal((await f.request('quiz', payload)).code, 200);
  assert.ok(f.questions().some(q => q.legacyQuizSeq === -20));
  assert.equal((await f.request('quiz', payload)).code, 409);
  f.setUser(f.user('other', 'b'));
  assert.equal((await f.request('quiz', { ...payload, revision: 2 })).code, 403);
  const access = await f.content.loadContentAccess(f.db);
  assert.equal(f.content.quizContent(access, 'book-1', -10).isPublic, 'Y');
});

test('공유 해제된 비공개 퀴즈의 답안 제출도 서버에서 거부한다', async () => {
  const f = setup(); await f.addQuiz(); f.setUser(f.user('student', 'b', 'STUDENT'));
  const r = await f.request('learning', { id: 'L_attempt123', studentId: 'student', bookId: 'book-1', quizResults: [{ question: '질문-10', userChoiceText: '정답' }] }, {}, f.portal);
  assert.equal(r.code, 409);
});

test('문항 내용이 같은 세트도 선택한 세트의 정답으로 채점하고 권한 없는 세트 지정은 거부한다', async () => {
  const f = setup();
  await f.addQuiz('book-1', -10, 'Y');
  await f.addQuiz('book-1', -20, 'Y', 'other', 'c');
  await f.addQuiz('book-1', -30, 'N');
  f.questions()[1].question = f.questions()[0].question;
  f.questions()[1].correctAnswer = '2';
  f.setUser(f.user('student', 'b', 'STUDENT'));
  const payload = { id: 'L_selectedset', studentId: 'student', bookId: 'book-1', quizSetSeq: -20, quizResults: [{ question: '질문-10', userChoiceText: '오답' }] };
  const selected = await f.request('learning', payload, {}, f.portal);
  assert.equal(selected.code, 201); assert.equal(selected.data.score, 100);
  assert.equal((await f.request('learning', { ...payload, quizSetSeq: -10 }, {}, f.portal)).data.score, 0);
  assert.equal((await f.request('learning', { ...payload, quizSetSeq: -30 }, {}, f.portal)).code, 403);
});

test('나노시트 목록 조회는 업로드 권한(canUpload)과 기관별 소유권(isMine)을 분리해 반환한다', async () => {
  const f = setup();
  const hqUser = { ...f.user('master-hq', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const acadA = f.user('owner-a', 'a', 'DIRECTOR');
  const acadB = f.user('owner-b', 'b', 'DIRECTOR');
  const studentB = f.user('student-b', 'b', 'STUDENT');

  // 마스터 본사 시트 1건, 학원 A 공개 시트 1건 등록
  f.setUser(hqUser);
  const hqChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n본사').toString('base64') });
  const hqSaved = await f.request('worksheet', { bookId: 'book-1', name: '본사_공식.pdf', isPublic: 'Y', fileIds: [hqChunk.data.id] });
  assert.equal(hqSaved.code, 200);

  f.setUser(acadA);
  const aChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n학원A').toString('base64') });
  const aSaved = await f.request('worksheet', { bookId: 'book-1', name: '학원A_맞춤.pdf', isPublic: 'Y', fileIds: [aChunk.data.id] });
  assert.equal(aSaved.code, 200);

  // 마스터는 본사 시트만 isMine=true, 학원 등록 시트는 isMine=false
  f.setUser(hqUser);
  const hqRes = await f.request('worksheets', undefined, { bookId: 'book-1' });
  assert.equal(hqRes.data.canUpload, true);
  assert.equal(hqRes.data.items.find(s => s.id === hqSaved.data.item.id).isMine, true);
  assert.equal(hqRes.data.items.find(s => s.id === aSaved.data.item.id).isMine, false);

  // 학원 B는 둘 다 남의 시트이므로 isMine=false (단 canUpload=true)
  f.setUser(acadB);
  const bRes = await f.request('worksheets', undefined, { bookId: 'book-1' });
  assert.equal(bRes.data.canUpload, true);
  assert.equal(bRes.data.items.every(s => s.isMine === false), true);

  // 학생은 업로드 불가(canUpload=false) & 목록 선택 열람만 가능
  f.setUser(studentB);
  const sRes = await f.request('worksheets', undefined, { bookId: 'book-1' });
  assert.equal(sRes.data.canUpload, false);
  assert.equal(sRes.data.items.length, 2);
});

test('나노시트 공개/비공개 전환 및 본인 등록 시트만 삭제 가능하며 타인 시트 삭제는 차단한다', async () => {
  const f = setup();
  const hqUser = { ...f.user('master-hq', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const acadA = f.user('owner-a', 'a', 'DIRECTOR');
  const acadB = f.user('owner-b', 'b', 'DIRECTOR');

  f.setUser(acadA);
  const aChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n내시트').toString('base64') });
  const aSaved = await f.request('worksheet', { bookId: 'book-1', name: '내시트.pdf', isPublic: 'N', fileIds: [aChunk.data.id] });
  assert.equal(aSaved.code, 200);
  const sheetId = aSaved.data.item.id;

  // 공개로 전환
  const toggled = await f.request('worksheet', { bookId: 'book-1', id: sheetId, name: '내시트.pdf', isPublic: 'Y', revision: aSaved.data.item.revision });
  assert.equal(toggled.code, 200);
  assert.equal(toggled.data.item.isPublic, 'Y');

  // 타 학원 및 마스터는 학원 A가 올린 시트를 삭제할 수 없음 (403)
  f.setUser(acadB);
  assert.equal((await f.request('worksheet', { operation: 'delete', bookId: 'book-1', id: sheetId })).code, 403);
  f.setUser(hqUser);
  assert.equal((await f.request('worksheet', { operation: 'delete', bookId: 'book-1', id: sheetId })).code, 403);

  // 본인(학원 A)이 삭제하면 정상 삭제되고 파일 청크·목록에서도 제거됨
  f.setUser(acadA);
  const delRes = await f.request('worksheet', { operation: 'delete', bookId: 'book-1', id: sheetId });
  assert.equal(delRes.code, 200);
  assert.equal(delRes.data.deletedId, sheetId);
  assert.equal(f.files().length, 0);
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items.length, 0);
});

test('공유 후보(catalog)는 비공개 북퀴즈 또는 비공개 나노시트가 1개 이상 있는 본인 도서만 반환한다', async () => {
  const f = setup();
  // book-1: 공개 퀴즈 + 공개 시트만 있는 경우 -> 제외
  await f.addQuiz('book-1', -10, 'Y', 'owner', 'a');
  const pubChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n공개').toString('base64') });
  await f.request('worksheet', { bookId: 'book-1', name: '공개시트.pdf', isPublic: 'Y', fileIds: [pubChunk.data.id] });

  // book-2: 공개 퀴즈 + 비공개 시트 -> 비공개 시트가 1개 있으므로 포함
  await f.addQuiz('book-2', -20, 'Y', 'owner', 'a');
  const privChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n비공개').toString('base64') });
  await f.request('worksheet', { bookId: 'book-2', name: '비공개시트.pdf', isPublic: 'N', fileIds: [privChunk.data.id] });

  let cat = await f.request('catalog');
  assert.equal(cat.code, 200);
  assert.deepEqual(cat.data.items.map(b => b.id), ['book-2']);
  assert.equal(cat.data.items[0].hasPrivateQuiz, false);
  assert.equal(cat.data.items[0].hasPrivateSheet, true);

  // book-1에 비공개 퀴즈 추가 -> 비공개 퀴즈가 생겼으므로 포함
  await f.addQuiz('book-1', -30, 'N', 'owner', 'a');
  cat = await f.request('catalog');
  assert.deepEqual(cat.data.items.map(b => b.id).sort(), ['book-1', 'book-2']);
  assert.equal(cat.data.items.find(b => b.id === 'book-1').hasPrivateQuiz, true);
});

test('단계별 폴더 워크플로우: 폴더명만 생성 → 대상 설정·도서 수정 분리 및 공개 전환 도서 보존', async () => {
  const f = setup();
  await f.addQuiz('book-1', -10, 'N', 'owner', 'a');

  // 1단계: 폴더명만으로 빈 폴더 생성
  const created = await f.request('folder', { name: '1단계 폴더', bookIds: [], directorUsernames: [] });
  assert.equal(created.code, 200);
  let folders = await f.request('folders');
  assert.equal(folders.data.items.length, 1);
  assert.equal(folders.data.items[0].revision, 1);
  assert.deepEqual(Array.from(folders.data.items[0].bookIds), []);

  // 2단계(도서 수정): 비공개 도서 추가
  const addBooks = await f.request('folder', {
    id: created.data.id,
    revision: 1,
    name: '1단계 폴더',
    bookIds: ['book-1'],
    directorUsernames: []
  });
  assert.equal(addBooks.code, 200);
  folders = await f.request('folders');
  assert.equal(folders.data.items[0].revision, 2);

  // 2단계(공유 대상 설정): 기존 도서를 유지한 채 수신 학원 등록
  const addRecipients = await f.request('folder', {
    id: created.data.id,
    revision: 2,
    name: '1단계 폴더',
    bookIds: ['book-1'],
    directorUsernames: ['director-b']
  });
  assert.equal(addRecipients.code, 200);
  folders = await f.request('folders');
  assert.equal(folders.data.items[0].revision, 3);

  // 이후 book-1 퀴즈를 전체공개로 바꿔 catalog에서 빠져도, 기존 폴더 편집 시 보유 도서 유지 가능
  const pubRes = await f.request('quiz', {
    bookId: 'book-1',
    seq: -10,
    revision: 1,
    isPublic: 'Y',
    questions: [{ question: '질문', type: 'CHOICE', options: ['정답', '오답'], answer: '1' }]
  });
  assert.equal(pubRes.code, 200);
  assert.equal((await f.request('catalog')).data.items.length, 0);

  const preserveBook = await f.request('folder', {
    id: created.data.id,
    revision: 3,
    name: '1단계 폴더',
    bookIds: ['book-1'],
    directorUsernames: []
  });
  assert.equal(preserveBook.code, 200);
  const stored = f.settings().find(r => r.key === 'content_folder:' + created.data.id).value;
  assert.deepEqual(Array.from(stored.bookIds), ['book-1']);
  assert.deepEqual(Array.from(stored.recipients), []);
});

test('마스터(HQ)가 북퀴즈를 비공개로 저장하면 공유 후보(catalog)에 포함되고 본사 세트가 우선 정렬된다', async () => {
  const f = setup();
  const hq = { ...f.user('master-1', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  f.setUser(hq);

  // 1) 기존 본사 기본 세트(seq: 0)를 주관식 포함 구성 + 비공개('N')로 저장
  const saveZero = await f.request('quiz', {
    bookId: 'book-1',
    seq: 0,
    revision: 0,
    isPublic: 'N',
    questions: [
      { question: '주인공은 누구인가요?', type: 'CHOICE', options: ['어린 왕자', '여우', '장미'], answer: '1', hint: '제목 참고' },
      { question: '여우가 알려준 관계의 핵심 낱말은?', type: 'SUBJECTIVE', answer: '길들임', similarAns: '길들이기', hint: '세 글자' }
    ]
  });
  assert.equal(saveZero.code, 200);
  assert.equal(f.settings().find(r => r.key === 'content_quiz:book-1:0')?.value.isPublic, 'N');

  // 2) 본사 추가 세트(seq 생략 -> 음수 seq 발급) + 가맹 학원 세트가 함께 있어도 본사 세트가 먼저 정렬됨
  await f.addQuiz('book-2', -200, 'N', 'director-b', 'b');
  const saveNewHq = await f.request('quiz', {
    bookId: 'book-2',
    revision: 0,
    isPublic: 'N',
    questions: [
      { question: '신규 본사 퀴즈 문항', type: 'CHOICE', options: ['보기1', '보기2'], answer: '2' }
    ]
  });
  assert.equal(saveNewHq.code, 200);

  // 콘텐츠 공유 카탈로그 조회 시 비공개 북퀴즈를 저장한 book-1, book-2 모두 포함됨
  const cat = await f.request('catalog');
  assert.equal(cat.code, 200);
  assert.deepEqual(cat.data.items.map(b => b.id).sort(), ['book-1', 'book-2']);
  assert.equal(cat.data.items.find(b => b.id === 'book-1').hasPrivateQuiz, true);
  assert.equal(cat.data.items.find(b => b.id === 'book-2').hasPrivateQuiz, true);

  // /api/portal?action=quiz 조회 시 음수 seq 본사 세트가 학원 세트보다 앞(0번)에 정렬되고 isPublic='N' 유지
  const portalQuizRes = await f.request('quiz', undefined, { bookId: 'book-2' }, f.portal);
  assert.equal(portalQuizRes.code, 200);
  assert.equal(portalQuizRes.data.quizSets[0].authorType, 'HQ');
  assert.equal(portalQuizRes.data.quizSets[0].isPublic, 'N');
  assert.equal(portalQuizRes.data.quizSets[1].authorType, 'ACADEMY');
});

test('다른 본사 계정이나 시드가 등록한 HQ 비공개 북퀴즈도 마스터 공유 목록과 공유 폴더에서 정상 동작한다', async () => {
  const f = setup();
  // 다른 본사 계정/시드가 저장해 둔 비공개 본사 북퀴즈(seq: 0)
  await f.db.portalSetting.create({
    data: {
      key: 'content_quiz:book-1:0',
      scope: 'content_quiz',
      value: {
        bookId: 'book-1',
        seq: 0,
        ownerAcademyId: 'legacy-hq-academy',
        ownerMemberId: 'legacy-master',
        academyName: '본사',
        authorType: 'HQ',
        isPublic: 'N'
      }
    }
  });
  f.questions().push({
    id: 'q-hq-legacy-1',
    bookId: 'book-1',
    legacyQuizSeq: 0,
    questionNo: 1,
    question: '본사 비공개 기존 문항',
    quizType: 'MULTIPLE_CHOICE',
    options: ['보기1', '보기2'],
    correctAnswer: '1'
  });

  // 또 다른 본사 마스터 계정으로 조회
  const master2 = { ...f.user('master-2', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  f.setUser(master2);

  const cat = await f.request('catalog');
  assert.equal(cat.code, 200);
  assert.deepEqual(cat.data.items.map(b => b.id), ['book-1']);
  assert.equal(cat.data.items[0].hasPrivateQuiz, true);

  // 마스터2가 공유 폴더를 생성해 B학원에 공유하면(authorType HQ + folder.ownerRole MASTER) 즉시 열람 가능
  const created = await f.request('folder', { name: 'HQ 비공개 공유', bookIds: ['book-1'], directorUsernames: ['director-b'] });
  assert.equal(created.code, 200);
  const storedFolder = f.settings().find(r => r.key === 'content_folder:' + created.data.id).value;
  assert.equal(storedFolder.ownerRole, 'MASTER');

  // 타 가맹 학원(A) 폴더에 같은 도서가 있더라도 HQ 비공개 퀴즈를 무단 해제하지 않아야 함 (C학원은 차단)
  f.setUser(f.user('director-b', 'b'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
  f.setUser(f.user('teacher-c', 'c', 'TEACHER'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 0);

  // 마스터2가 해당 퀴즈를 다시 저장하면 현재 마스터 계정/기관 ID로 정규화되어 유지
  f.setUser(master2);
  const resaved = await f.request('quiz', {
    bookId: 'book-1',
    seq: 0,
    revision: 1,
    isPublic: 'N',
    questions: [{ question: '수정된 문항', type: 'CHOICE', options: ['A', 'B'], answer: '2' }]
  });
  assert.equal(resaved.code, 200);
  const storedQuiz = f.settings().find(r => r.key === 'content_quiz:book-1:0').value;
  assert.equal(storedQuiz.ownerAcademyId, 'hq');
  assert.equal(storedQuiz.ownerMemberId, 'master-2');
  assert.equal(storedQuiz.authorType, 'HQ');
  assert.equal(storedQuiz.isPublic, 'N');
});

test('my-contents 목록 조회는 본인 등록 북퀴즈·나노시트만 반환하고 필터·정렬·권한 차단을 정확히 수행한다', async () => {
  const f = setup();
  // 학원 A(owner): 퀴즈 1건(공개) + 시트 1건(비공개)
  await f.addQuiz('book-1', -10, 'Y', 'owner', 'a');
  const aChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\nA시트').toString('base64') });
  const aSheet = await f.request('worksheet', { bookId: 'book-2', name: 'A학원_활동지.pdf', isPublic: 'N', fileIds: [aChunk.data.id] });
  assert.equal(aSheet.code, 200);

  // 공유 폴더에 book-2 포함 (sharedFolderNames 확인용)
  const createdFolder = await f.request('folder', { name: '심화 활동지 모음', bookIds: ['book-2'], directorUsernames: ['director-b'] });
  assert.equal(createdFolder.code, 200);

  // 타 학원 C(other-c): 퀴즈 1건(비공개)
  await f.addQuiz('book-2', -20, 'N', 'other-c', 'c');

  // 마스터 HQ(seq=0 본사 퀴즈) + JD 마스터(jd-quiz)
  const hqUser = { ...f.user('master-hq', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const jdUser = { ...f.user('jdmaster', 'jd', 'MASTER'), brandPolicy: 'JD_MASTER', academy: { id: 'jd', code: 'JD', name: '정답 본사', status: 'ACTIVE', deletedAt: null } };
  f.setUser(hqUser);
  await f.request('quiz', { bookId: 'book-1', seq: 0, revision: 0, isPublic: 'Y', questions: [{ question: '본사문항', type: 'CHOICE', options: ['1', '2'], answer: '1' }] });
  f.setUser(jdUser);
  await f.request('quiz', { bookId: 'book-2', revision: 0, isPublic: 'N', questions: [{ question: 'JD문항', type: 'CHOICE', options: ['1', '2'], answer: '1' }] });

  // 1) 교사·학생은 my-contents 및 visibility 403 차단
  for (const deniedUser of [f.user('teacher-a', 'a', 'TEACHER'), f.user('student-a', 'a', 'STUDENT')]) {
    f.setUser(deniedUser);
    assert.equal((await f.request('my-contents')).code, 403);
    assert.equal((await f.request('visibility', { type: 'quiz', bookId: 'book-1', seq: -10, isPublic: 'N' })).code, 403);
  }

  // 2) 학원 A(owner): 본인 등록 퀴즈(book-1) + 시트(book-2) 2건만 노출, summary 및 필터 검증
  f.setUser(f.user('owner', 'a'));
  const allRes = await f.request('my-contents');
  assert.equal(allRes.code, 200);
  assert.equal(allRes.data.summary.total, 2);
  assert.equal(allRes.data.summary.quizTotal, 1);
  assert.equal(allRes.data.summary.sheetTotal, 1);
  assert.equal(allRes.data.summary.publicTotal, 1);
  assert.equal(allRes.data.summary.privateTotal, 1);
  const sheetRow = allRes.data.items.find(i => i.type === 'sheet');
  assert.deepEqual(Array.from(sheetRow.sharedFolderNames), ['심화 활동지 모음']);

  // 유형/공개여부/검색 필터 + 페이지네이션 검증
  const quizOnly = await f.request('my-contents', undefined, { type: 'quiz' });
  assert.equal(quizOnly.data.filteredTotal, 1);
  assert.equal(quizOnly.data.items[0].bookId, 'book-1');
  const privateOnly = await f.request('my-contents', undefined, { visibility: 'N', q: '활동지' });
  assert.equal(privateOnly.data.filteredTotal, 1);
  assert.equal(privateOnly.data.items[0].sheetId, aSheet.data.item.id);
  const paged = await f.request('my-contents', undefined, { page: 2, pageSize: 1, sort: 'TITLE' });
  assert.equal(paged.data.totalPages, 2);
  assert.equal(paged.data.items.length, 1);

  // 3) 일반 마스터: 나노 HQ 퀴즈만 노출되고 JD_MASTER·학원 등록분은 제외됨
  f.setUser(hqUser);
  const hqList = await f.request('my-contents');
  assert.equal(hqList.code, 200);
  assert.ok(hqList.data.items.some(i => i.type === 'quiz' && i.bookId === 'book-1' && i.seq === 0));
  assert.equal(hqList.data.items.some(i => i.bookId === 'book-1' && i.seq === -10), false);
  assert.equal(hqList.data.items.some(i => i.bookId === 'book-2'), false);

  // 4) JD 마스터: 본인이 등록한 항목(JD문항)만 노출됨
  f.setUser(jdUser);
  const jdList = await f.request('my-contents');
  assert.equal(jdList.code, 200);
  assert.equal(jdList.data.summary.total, 1);
  assert.equal(jdList.data.items[0].bookId, 'book-2');
});

test('visibility 전환 시 콘텐츠 관리·공유 폴더·학생(제한된 academies 포함)·타 가맹점에 즉시 반영된다', async () => {
  const f = setup();
  // 레거시 worksheetUrl이 있는 도서 상태 추가
  const book1 = (await f.db.book.findUnique({ where: { id: 'book-1' } }));
  book1.worksheetUrl = 'https://media.nanosbook.co.kr/upload/book/legacy_sheet.pdf';
  await f.db.portalSetting.create({
    data: {
      key: 'book_creator:B1',
      scope: 'book_creator',
      value: { academyId: 'a', academyCode: 'A', academyName: 'a학원', ownerMemberId: 'owner', authorType: 'ACADEMY' }
    }
  });

  // 학원 A가 북퀴즈(-10, 공개) + 신규 나노시트(공개) 등록
  await f.addQuiz('book-1', -10, 'Y', 'owner', 'a');
  const chunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n공개자료').toString('base64') });
  const savedSheet = await f.request('worksheet', { bookId: 'book-1', name: '수업자료.pdf', isPublic: 'Y', fileIds: [chunk.data.id] });
  assert.equal(savedSheet.code, 200);

  // 타 학원 B는 남의 콘텐츠 visibility 변경 불가 (403)
  f.setUser(f.user('director-b', 'b'));
  assert.equal((await f.request('visibility', { type: 'quiz', bookId: 'book-1', seq: -10, isPublic: 'N' })).code, 403);
  assert.equal((await f.request('visibility', { type: 'sheet', bookId: 'book-1', sheetId: savedSheet.data.item.id, isPublic: 'N' })).code, 403);

  // 학원 A(owner): 퀴즈 + 신규 시트 + 레거시 시트를 한 번에 비공개('N')로 전환
  f.setUser(f.user('owner', 'a'));
  const toPrivate = await f.request('visibility', {
    items: [
      { type: 'quiz', bookId: 'book-1', seq: -10, isPublic: 'N', revision: 1 },
      { type: 'sheet', bookId: 'book-1', sheetId: savedSheet.data.item.id, isPublic: 'N', revision: savedSheet.data.item.revision },
      { type: 'sheet', bookId: 'book-1', sheetId: 'legacy-book-1', isPublic: 'N', revision: 0 }
    ]
  });
  assert.equal(toPrivate.code, 200);
  assert.equal(toPrivate.data.updated.length, 3);

  // 구버전 revision 재전송 시 409 충돌 차단
  const conflict = await f.request('visibility', { type: 'quiz', bookId: 'book-1', seq: -10, isPublic: 'Y', revision: 1 });
  assert.equal(conflict.code, 409);

  // 1) 공유 후보(catalog)에 즉시 포함
  const cat = await f.request('catalog');
  assert.equal(cat.data.items.length, 1);
  assert.equal(cat.data.items[0].hasPrivateQuiz, true);
  assert.equal(cat.data.items[0].hasPrivateSheet, true);

  // 2) 우리 학원 콘텐츠 관리 & 우리 학원 학생은 정상 열람·응시 가능
  const ownQuizzes = await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal);
  assert.equal(ownQuizzes.data.quizSets[0].isPublic, 'N');
  f.setUser(f.user('student-a', 'a', 'STUDENT'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);

  // 3) 비공유 타 가맹점(C) 원장·교사 및 학생은 퀴즈·시트·PDF 다운로드 모두 차단
  f.setUser(f.user('teacher-c', 'c', 'TEACHER'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 0);
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items.length, 0);
  assert.equal((await f.request('file', undefined, { id: savedSheet.data.item.id })).code, 403);
  assert.equal((await f.request('file', undefined, { id: 'legacy-book-1' })).code, 403);

  f.setUser(f.user('student-c', 'c', 'STUDENT'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 0);
  assert.equal((await f.request('learning', { id: 'L_block_c', studentId: 'student-c', bookId: 'book-1', quizSetSeq: -10, quizResults: [{ question: '질문-10', userChoiceText: '정답' }] }, {}, f.portal)).code, 409);

  // 4) 학원 A가 B학원을 공유 폴더 대상으로 지정하면 B학원 및 B학생(academies 제한 컨텍스트 포함) 즉시 허용
  f.setUser(f.user('owner', 'a'));
  assert.equal((await f.folder()).code, 200);
  const studentB = f.user('student-b', 'b', 'STUDENT');
  f.setUser(studentB);
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
  // bootstrap.ts의 학생 모드처럼 academies 배열에 학생 본인 학원('b')만 있어도 canReadContent가 정상 허용되어야 함
  const limitedStudentAccess = await f.content.loadContentAccess(f.db, [studentB.academy], false);
  const sharedQuizMeta = f.content.quizContent(limitedStudentAccess, 'book-1', -10);
  assert.equal(f.content.canReadContent(studentB, sharedQuizMeta, limitedStudentAccess), true);

  // 5) 다시 공개('Y')로 전환하면 타 가맹점 C와 학생 C에게 즉시 공개되고 catalog에서는 제외됨
  f.setUser(f.user('owner', 'a'));
  const toPublic = await f.request('visibility', {
    items: [
      { type: 'quiz', bookId: 'book-1', seq: -10, isPublic: 'Y', revision: 2 },
      { type: 'sheet', bookId: 'book-1', sheetId: savedSheet.data.item.id, isPublic: 'Y', revision: toPrivate.data.updated[1].revision },
      { type: 'sheet', bookId: 'book-1', sheetId: 'legacy-book-1', isPublic: 'Y', revision: toPrivate.data.updated[2].revision }
    ]
  });
  assert.equal(toPublic.code, 200);
  assert.equal((await f.request('catalog')).data.items.length, 0);

  f.setUser(f.user('teacher-c', 'c', 'TEACHER'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items.length, 2);
  assert.equal((await f.request('file', undefined, { id: savedSheet.data.item.id })).code, 200);

  f.setUser(f.user('student-c', 'c', 'STUDENT'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 1);
  const submitPublic = await f.request('learning', { id: 'L_allow_c', studentId: 'student-c', bookId: 'book-1', quizSetSeq: -10, quizResults: [{ question: '질문-10', userChoiceText: '정답' }] }, {}, f.portal);
  assert.equal(submitPublic.code, 201);
});

test('나노 마스터와 정독 마스터가 각각 올린 북퀴즈·나노시트는 my-contents·catalog·visibility·편집·비공개 열람·공유폴더가 완전히 분리된다', async () => {
  const f = setup();
  // 실제 운영 DB와 동일하게 academy_meta(JD)와 member_policy(JD_MASTER) 메타 등록
  await f.db.portalSetting.create({ data: { key: 'academy_meta:jd', scope: 'academy_meta', value: { brand: 'JD', uiStatus: 'ACTIVE' } } });
  await f.db.portalSetting.create({ data: { key: 'member_policy:jdmaster', scope: 'member_policy', value: { kind: 'JD_MASTER' } } });

  const nanoHq = { ...f.user('master-hq', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const jdHq = { ...f.user('jdmaster', 'jd', 'MASTER'), brandPolicy: 'JD_MASTER', academy: { id: 'jd', code: 'JD-HQ', name: '정답이 있는 독서 본사', status: 'ACTIVE', deletedAt: null } };

  // 1) 나노 마스터: book-1에 비공개 퀴즈(seq=0) + 비공개 나노시트 등록
  f.setUser(nanoHq);
  const nQuiz = await f.request('quiz', { bookId: 'book-1', seq: 0, revision: 0, isPublic: 'N', questions: [{ question: '나노 본사 문항', type: 'CHOICE', options: ['1', '2'], answer: '1' }] });
  assert.equal(nQuiz.code, 200);
  const nChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n나노본사').toString('base64') });
  const nSheet = await f.request('worksheet', { bookId: 'book-1', name: '나노본사_시트.pdf', isPublic: 'N', fileIds: [nChunk.data.id] });
  assert.equal(nSheet.code, 200);

  // 2) 정독 마스터: book-2에 비공개 퀴즈 + 비공개 나노시트 + book-1에 공개 퀴즈 등록
  f.setUser(jdHq);
  const jPrivQuiz = await f.request('quiz', { bookId: 'book-2', revision: 0, isPublic: 'N', questions: [{ question: '정독 비공개 문항', type: 'CHOICE', options: ['가', '나'], answer: '1' }] });
  assert.equal(jPrivQuiz.code, 200);
  const jPubQuiz = await f.request('quiz', { bookId: 'book-1', revision: 0, isPublic: 'Y', questions: [{ question: '정독 공개 문항', type: 'CHOICE', options: ['다', '라'], answer: '2' }] });
  assert.equal(jPubQuiz.code, 200);
  const jChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n정독본사').toString('base64') });
  const jSheet = await f.request('worksheet', { bookId: 'book-2', name: '정독본사_시트.pdf', isPublic: 'N', fileIds: [jChunk.data.id] });
  assert.equal(jSheet.code, 200);

  // 3) 나노 마스터 관점 검증: 정독 마스터 콘텐츠가 내 목록·공유 후보에 섞이지 않아야 하며 수정·공개변경·비공개열람 모두 403 차단
  f.setUser(nanoHq);
  const nanoMy = await f.request('my-contents');
  assert.equal(nanoMy.data.summary.total, 2);
  assert.ok(nanoMy.data.items.every(i => i.bookId === 'book-1' && i.type === 'quiz' ? i.seq === 0 : i.sheetId === nSheet.data.item.id));

  const nanoCat = await f.request('catalog');
  assert.deepEqual(Array.from(nanoCat.data.items, b => b.id), ['book-1']);

  // 정독 마스터 퀴즈·시트에 대한 visibility / quiz / worksheet 수정·삭제 403 차단
  assert.equal((await f.request('visibility', { type: 'quiz', bookId: 'book-2', seq: jPrivQuiz.data.seq, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('visibility', { type: 'sheet', bookId: 'book-2', sheetId: jSheet.data.item.id, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('quiz', { bookId: 'book-2', seq: jPrivQuiz.data.seq, revision: 1, isPublic: 'Y', questions: [{ question: '탈취시도', type: 'CHOICE', options: ['a', 'b'], answer: '1' }] })).code, 403);
  assert.equal((await f.request('worksheet', { operation: 'delete', bookId: 'book-2', id: jSheet.data.item.id })).code, 403);

  // 정독 마스터 비공개 콘텐츠는 나노 마스터도 열람 불가, 정독 마스터 공개 퀴즈는 isMine=false(읽기전용)
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-2' }, f.portal)).data.quizSets.length, 0);
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-2' })).data.items.length, 0);
  assert.equal((await f.request('file', undefined, { id: jSheet.data.item.id })).code, 403);
  const book1FromNano = (await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets;
  assert.equal(book1FromNano.length, 2);
  assert.equal(book1FromNano.find(s => s.seq === 0).isMine, true);
  assert.equal(book1FromNano.find(s => s.seq === jPubQuiz.data.seq).isMine, false);

  // 나노 마스터가 정독 마스터 도서(book-2)를 폴더에 넣으려 해도 403 거부 + 레거시 빈 ownerAcademyId 폴더여도 JD 비공개 공유 불가
  assert.equal((await f.request('folder', { name: '혼입시도', bookIds: ['book-2'], directorUsernames: ['director-b'] })).code, 403);
  await f.db.portalSetting.create({
    data: {
      key: 'content_folder:nano-empty-hq-folder',
      scope: 'content_folder',
      value: { id: 'nano-empty-hq-folder', name: '나노폴더', ownerRole: 'MASTER', ownerBrand: 'NANO', ownerAcademyId: '', ownerAcademyName: '본사', ownerMemberId: 'master-hq', bookIds: ['book-2'], recipients: [{ academyId: 'b', username: 'director-b', academyName: 'b학원' }] }
    }
  });
  f.setUser(f.user('director-b', 'b'));
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-2' }, f.portal)).data.quizSets.length, 0);

  // 4) 정독 마스터 관점 검증: 나노 마스터 콘텐츠가 내 목록·공유 후보·수정·비공개열람에서 완전 분리됨
  f.setUser(jdHq);
  const jdMy = await f.request('my-contents');
  assert.equal(jdMy.data.summary.total, 3);
  assert.equal(jdMy.data.items.some(i => i.type === 'quiz' && i.seq === 0), false);
  assert.equal(jdMy.data.items.some(i => i.sheetId === nSheet.data.item.id), false);

  const jdCat = await f.request('catalog');
  assert.deepEqual(Array.from(jdCat.data.items, b => b.id), ['book-2']);

  assert.equal((await f.request('visibility', { type: 'quiz', bookId: 'book-1', seq: 0, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('visibility', { type: 'sheet', bookId: 'book-1', sheetId: nSheet.data.item.id, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('file', undefined, { id: nSheet.data.item.id })).code, 403);
  const jdBook1Res = await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal);
  // api/portal.ts는 authorizeBrand로 JD 호스트를 검사하므로 해당 브랜드를 명시해 조회합니다.
  const jdBook1Authed = await f.request('quiz', undefined, { bookId: 'book-1', headers: { host: 'jd.nanosbook.co.kr' } }, f.portal);
  assert.equal(jdBook1Res.code, 403);
  assert.equal(jdBook1Authed.code, 200);
  const book1FromJd = jdBook1Authed.data.quizSets;
  assert.deepEqual(Array.from(book1FromJd, s => s.seq), [jPubQuiz.data.seq]);
});

test('나노 본사·정독 본사 공개자료는 양쪽 모두 열람 가능하며 비공개 공유 및 출제처 명칭(나노 본사 vs 정답이 있는 독서 본사)이 명확히 구분된다', async () => {
  const f = setup();
  await f.db.portalSetting.create({ data: { key: 'academy_meta:jd', scope: 'academy_meta', value: { brand: 'JD', uiStatus: 'ACTIVE' } } });
  await f.db.portalSetting.create({ data: { key: 'member_policy:jdmaster', scope: 'member_policy', value: { kind: 'JD_MASTER' } } });

  const nanoHq = { ...f.user('master-hq', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const jdHq = { ...f.user('jdmaster', 'jd', 'MASTER'), brandPolicy: 'JD_MASTER', academy: { id: 'jd', code: 'JD-HQ', name: '정답이 있는 독서 본사', status: 'ACTIVE', deletedAt: null } };

  // 나노 본사: book-1 공개 퀴즈 + 공개 시트 + 비공개 시트
  f.setUser(nanoHq);
  await f.request('quiz', { bookId: 'book-1', seq: 0, revision: 0, isPublic: 'Y', questions: [{ question: '나노 공개 문항', type: 'CHOICE', options: ['1', '2'], answer: '1' }] });
  const nPubChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n나노공개시트').toString('base64') });
  const nPubSheet = await f.request('worksheet', { bookId: 'book-1', name: '나노_공개시트.pdf', isPublic: 'Y', fileIds: [nPubChunk.data.id] });
  const nPrivChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n나노비공개시트').toString('base64') });
  await f.request('worksheet', { bookId: 'book-2', name: '나노_비공개시트.pdf', isPublic: 'N', fileIds: [nPrivChunk.data.id] });
  await f.request('folder', { name: '나노 비공개 배포폴더', bookIds: ['book-2'], directorUsernames: ['director-b'] });

  // 정독 본사: book-1 공개 퀴즈 + 공개 시트 + book-2 비공개 시트
  f.setUser(jdHq);
  const jPubQuiz = await f.request('quiz', { bookId: 'book-1', revision: 0, isPublic: 'Y', questions: [{ question: '정독 공개 문항', type: 'CHOICE', options: ['가', '나'], answer: '2' }] });
  const jPubChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n정독공개시트').toString('base64') });
  const jPubSheet = await f.request('worksheet', { bookId: 'book-1', name: '정독_공개시트.pdf', isPublic: 'Y', fileIds: [jPubChunk.data.id] });
  const jPrivChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n정독비공개시트').toString('base64') });
  await f.request('worksheet', { bookId: 'book-2', name: '정독_비공개시트.pdf', isPublic: 'N', fileIds: [jPrivChunk.data.id] });
  await f.request('folder', { name: '정독 비공개 배포폴더', bookIds: ['book-2'], directorUsernames: ['director-b'] });

  // 1) 일반 학원/학생 화면에서 공개 퀴즈 및 시트 조회 시 두 본사의 출제처 명칭과 ownerBrand가 명확히 구분되어야 함
  f.setUser(f.user('director-b', 'b'));
  const quizRes = await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal);
  assert.equal(quizRes.code, 200);
  const nanoSet = quizRes.data.quizSets.find(s => s.seq === 0);
  const jdSet = quizRes.data.quizSets.find(s => s.seq === jPubQuiz.data.seq);
  assert.equal(nanoSet.ownerBrand, 'NANO');
  assert.equal(nanoSet.authorName, '나노 본사');
  assert.equal(nanoSet.academyName, '나노의 책장 본사');
  assert.equal(jdSet.ownerBrand, 'JD');
  assert.equal(jdSet.authorName, '정답이 있는 독서 본사');
  assert.equal(jdSet.academyName, '정답이 있는 독서 본사');

  const sheetRes = await f.request('worksheets', undefined, { bookId: 'book-1' });
  const nanoSheetView = sheetRes.data.items.find(s => s.id === nPubSheet.data.item.id);
  const jdSheetView = sheetRes.data.items.find(s => s.id === jPubSheet.data.item.id);
  assert.equal(nanoSheetView.ownerBrand, 'NANO');
  assert.equal(nanoSheetView.academyName, '나노 본사');
  assert.equal(jdSheetView.ownerBrand, 'JD');
  assert.equal(jdSheetView.academyName, '정답이 있는 독서 본사');

  // 2) 비공개 공유폴더 수신 학원(B)에서 양쪽 공유받은 폴더의 제공처가 '나노 본사' vs '정답이 있는 독서 본사'로 구분 표시되고 둘 다 열람 가능
  const foldersRes = await f.request('folders');
  assert.equal(foldersRes.data.received.length, 2);
  const recNano = foldersRes.data.received.find(x => x.name === '나노 비공개 배포폴더');
  const recJd = foldersRes.data.received.find(x => x.name === '정독 비공개 배포폴더');
  assert.equal(recNano.ownerBrand, 'NANO');
  assert.equal(recNano.ownerAcademyName, '나노 본사');
  assert.equal(recJd.ownerBrand, 'JD');
  assert.equal(recJd.ownerAcademyName, '정답이 있는 독서 본사');

  const sharedSheets = (await f.request('worksheets', undefined, { bookId: 'book-2' })).data.items;
  assert.equal(sharedSheets.length, 2);
  assert.deepEqual(Array.from(sharedSheets, s => s.academyName).sort(), ['나노 본사', '정답이 있는 독서 본사']);
});

test('깨진 레거시 나노시트 URL(/.pdf, 빈 값, 이미지)은 시트 목록에서 제외되고, 시트 없는 도서는 버튼을 숨긴다', async () => {
  const f = setup();
  // 깨진 레거시 URL(/.pdf, .jpg)과 정상 PDF URL 도서 및 깨진 content_sheet 레코드 주입
  f.books().push(
    { id: 'book-broken-dotpdf', bookNo: 'KC100101', title: '집 앞까지 열 걸음', worksheetUrl: 'https://media.nanosbook.co.kr/upload/book/.pdf' },
    { id: 'book-broken-jpg', bookNo: 'KC100102', title: '이미지 오등록 도서', worksheetUrl: 'https://media.nanosbook.co.kr/upload/book/wrong.jpg' },
    { id: 'book-broken-empty', bookNo: 'KC100104', title: '빈 문자열 도서', worksheetUrl: '' },
    { id: 'book-valid-pdf', bookNo: 'KC100103', title: '정상 시트 도서', worksheetUrl: 'https://media.nanosbook.co.kr/upload/book/9788927186915.pdf' }
  );
  f.settings().push({
    key: 'content_sheet:legacy-book-broken-dotpdf',
    scope: 'content_sheet',
    value: {
      id: 'legacy-book-broken-dotpdf',
      bookId: 'book-broken-dotpdf',
      name: '집 앞까지 열 걸음_나노시트.pdf',
      isPublic: 'Y',
      fileIds: [],
      legacyUrl: 'https://media.nanosbook.co.kr/upload/book/.pdf',
      authorType: 'HQ',
      academyName: '본사'
    },
    revision: 1
  });

  f.setUser(f.user('master-a', 'a', 'MASTER'));
  const dotPdfRes = await f.request('worksheets', undefined, { bookId: 'book-broken-dotpdf' });
  assert.equal(dotPdfRes.code, 200);
  assert.equal(dotPdfRes.data.items.length, 0);

  const jpgRes = await f.request('worksheets', undefined, { bookId: 'book-broken-jpg' });
  assert.equal(jpgRes.code, 200);
  assert.equal(jpgRes.data.items.length, 0);

  const emptyRes = await f.request('worksheets', undefined, { bookId: 'book-broken-empty' });
  assert.equal(emptyRes.code, 200);
  assert.equal(emptyRes.data.items.length, 0);

  const validRes = await f.request('worksheets', undefined, { bookId: 'book-valid-pdf' });
  assert.equal(validRes.code, 200);
  assert.equal(validRes.data.items.length, 1);

  // 마스터/학원 프론트엔드에서 나노시트 없는 도서에 비활성 '시트 없음' 버튼 대신 '-'만 출력하는지 확인
  const masterSrc = fs.readFileSync(path.join(root, 'public_html/js/master/master-contents.js'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(root, 'public_html/js/admin_books.js'), 'utf8');
  assert.ok(masterSrc.includes('function hasMasterBookSheet('));
  assert.ok(!masterSrc.includes('</i>시트 없음'));
  assert.ok(adminSrc.includes('function isValidAcadSheetUrl('));
  assert.ok(!adminSrc.includes('</i>시트 없음'));
});

test('나노 최고 마스터(master00)는 타 학원이 출제한 북퀴즈·나노시트의 열람·수정·삭제·공개전환이 모두 가능하며 수정 후에도 기존 출제자가 유지된다', async () => {
  const f = setup();
  const acadA = f.user('owner', 'a', 'DIRECTOR');
  const otherMaster = { ...f.user('master-staff', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '본사', status: 'ACTIVE', deletedAt: null } };
  const superMaster = { ...f.user('master00', 'hq', 'MASTER'), academy: { id: 'hq', code: 'HQ', name: '나노의책장 본사', status: 'ACTIVE', deletedAt: null } };

  // 1) 학원 A(a학원)가 비공개 북퀴즈(seq: -55) 및 비공개 나노시트 등록
  f.setUser(acadA);
  await f.addQuiz('book-1', -55, 'N', 'owner', 'a');
  const origChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n원본A학원시트').toString('base64') });
  const origSheetRes = await f.request('worksheet', {
    bookId: 'book-1',
    name: 'a학원_원본시트.pdf',
    isPublic: 'N',
    fileIds: [origChunk.data.id]
  });
  assert.equal(origSheetRes.code, 200);
  const sheetId = origSheetRes.data.item.id;

  // 일반 마스터 스태프(master-staff)는 타 학원 콘텐츠의 visibility 변경이나 시트 수정·삭제가 차단됨(403)
  f.setUser(otherMaster);
  assert.equal((await f.request('visibility', { type: 'quiz', bookId: 'book-1', seq: -55, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('visibility', { type: 'sheet', bookId: 'book-1', sheetId, isPublic: 'Y' })).code, 403);
  assert.equal((await f.request('worksheet', { operation: 'delete', bookId: 'book-1', id: sheetId })).code, 403);

  // 2) master00은 통합 목록(my-contents)에서 출제처('a학원')로 검색 가능하며 공개/비공개 전환 시 출제자가 유지됨
  f.setUser(superMaster);
  const mySearch = await f.request('my-contents', undefined, { q: 'a학원' });
  assert.equal(mySearch.code, 200);
  assert.equal(mySearch.data.filteredTotal, 2);

  const visToggle = await f.request('visibility', {
    items: [
      { type: 'quiz', bookId: 'book-1', seq: -55, isPublic: 'Y', revision: 1 },
      { type: 'sheet', bookId: 'book-1', sheetId, isPublic: 'Y', revision: origSheetRes.data.item.revision }
    ]
  });
  assert.equal(visToggle.code, 200);

  // 공개 전환 후에도 소유자·출제처 메타데이터는 master00이 아닌 원래 학원 A('a', 'owner', 'a학원', 'ACADEMY')로 보존됨
  const quizSettingAfterVis = f.settings().find(r => r.key === 'content_quiz:book-1:-55').value;
  assert.equal(quizSettingAfterVis.ownerAcademyId, 'a');
  assert.equal(quizSettingAfterVis.ownerMemberId, 'owner');
  assert.equal(quizSettingAfterVis.academyName, 'a학원');
  assert.equal(quizSettingAfterVis.authorType, 'ACADEMY');
  assert.equal(quizSettingAfterVis.ownerBrand, undefined);
  assert.equal(quizSettingAfterVis.isPublic, 'Y');

  // 3) master00이 타 학원 북퀴즈 문항을 수정하고 다시 비공개('N')로 바꿔도 원래 출제자('a학원')가 100% 유지됨
  const editQuizRes = await f.request('quiz', {
    bookId: 'book-1',
    seq: -55,
    revision: visToggle.data.updated[0].revision,
    isPublic: 'N',
    questions: [
      { question: 'master00이 오타를 교정한 질문', type: 'CHOICE', options: ['보기1', '보기2', '보기3'], answer: '2', hint: '교정 해설' }
    ]
  });
  assert.equal(editQuizRes.code, 200);

  const quizViewForMaster00 = await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal);
  assert.equal(quizViewForMaster00.code, 200);
  assert.equal(quizViewForMaster00.data.quizSets.length, 1);
  assert.equal(quizViewForMaster00.data.quizSets[0].authorType, 'ACADEMY');
  assert.equal(quizViewForMaster00.data.quizSets[0].authorName, 'a학원');
  assert.equal(quizViewForMaster00.data.quizSets[0].academyName, 'a학원');
  assert.equal(quizViewForMaster00.data.quizSets[0].isMine, true);
  assert.equal(quizViewForMaster00.data.quizSets[0].isPublic, 'N');
  assert.equal(quizViewForMaster00.data.quizSets[0].questions[0].question, 'master00이 오타를 교정한 질문');

  // 원래 출제 학원장(acadA)이 접속했을 때도 여전히 본인 콘텐츠(my-contents, 공유 후보 catalog) 소유권이 그대로 유지됨
  f.setUser(acadA);
  assert.equal((await f.request('my-contents')).data.summary.total, 2);
  assert.equal((await f.request('catalog')).data.items.length, 1);

  // 4) master00이 타 학원 나노시트의 제목 및 PDF 파일을 교체 수정해도 원래 출제처('a학원')가 유지되고 파일 열람(200)이 정상 동작함
  f.setUser(superMaster);
  const newChunk = await f.request('sheet-chunk', { base64: Buffer.from('%PDF-1.7\n교정된PDF본문').toString('base64') });
  const currentSheet = (await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items[0];
  assert.equal(currentSheet.isMine, true);
  assert.equal(currentSheet.isExternalManaged, true);
  assert.equal(currentSheet.academyName, 'a학원');

  const editedSheetRes = await f.request('worksheet', {
    id: sheetId,
    revision: currentSheet.revision,
    bookId: 'book-1',
    name: 'a학원_교정본시트.pdf',
    isPublic: 'Y',
    fileIds: [newChunk.data.id]
  });
  assert.equal(editedSheetRes.code, 200);
  assert.equal(editedSheetRes.data.item.name, 'a학원_교정본시트.pdf');
  assert.equal(editedSheetRes.data.item.academyName, 'a학원');

  const sheetSettingAfterEdit = f.settings().find(r => r.key === 'content_sheet:' + sheetId).value;
  assert.equal(sheetSettingAfterEdit.ownerAcademyId, 'a');
  assert.equal(sheetSettingAfterEdit.ownerMemberId, 'owner');
  assert.equal(sheetSettingAfterEdit.academyName, 'a학원');
  assert.equal(sheetSettingAfterEdit.authorType, 'ACADEMY');
  assert.equal(sheetSettingAfterEdit.ownerBrand, undefined);
  // 교체된 이전 청크는 삭제되고 새 청크만 남아 정상 스트리밍 다운로드(200) 가능
  assert.deepEqual(Array.from(f.files(), x => x.id), [newChunk.data.id]);
  const downloadRes = await f.request('file', undefined, { id: sheetId });
  assert.equal(downloadRes.code, 200);
  assert.ok(Buffer.concat(downloadRes.chunks).toString('utf8').includes('교정된PDF본문'));

  // 5) master00은 타 학원 북퀴즈 세트와 나노시트를 완전히 삭제할 수 있음
  const delQuizRes = await f.request('quiz', { operation: 'delete', bookId: 'book-1', seq: -55 });
  assert.equal(delQuizRes.code, 200);
  assert.equal(delQuizRes.data.deletedSeq, -55);
  assert.equal((await f.request('quiz', undefined, { bookId: 'book-1' }, f.portal)).data.quizSets.length, 0);

  const delSheetRes = await f.request('worksheet', { operation: 'delete', bookId: 'book-1', id: sheetId });
  assert.equal(delSheetRes.code, 200);
  assert.equal((await f.request('worksheets', undefined, { bookId: 'book-1' })).data.items.length, 0);
  assert.equal(f.files().length, 0);
});
