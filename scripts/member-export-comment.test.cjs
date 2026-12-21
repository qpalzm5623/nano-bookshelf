const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('회원 명단 다운로드: No. 컬럼, 연락처 xxx-xxxx-xxxx, 상태 승인/미승인', () => {
  const src = fs.readFileSync(path.join(root, 'public_html/js/master/master-members.js'), 'utf8');
  const start = src.lastIndexOf('// 엑셀에서 선행 0이 사라지거나');
  const end = src.indexOf('// CSV 다운로드 공통 헬퍼', start);
  assert.ok(start > 0 && end > start);

  let captured = null;
  const ctx = vm.createContext({
    memberList: [
      { id: 'x1', academyName: 'A', role: 'STUDENT', name: '학생1', username: 's1', phone: '1064326003', parentPhone: '010-1234-5678', status: 'APPROVED' },
      { id: 'x2', academyName: 'A', role: 'TEACHER', name: '교사', username: 't1', phone: '', parentPhone: '01012345678', status: 'PENDING' },
      { id: 'x3', academyName: 'A', role: 'STUDENT', name: '학생3', username: 's3', phone: '010 2222 3333', parentPhone: '-', status: 'WITHDRAWN' },
    ],
    downloadAsCSV: (name, headers, rows) => { captured = { name, headers, rows }; },
    showMasterToast: () => {},
  });
  vm.runInContext(src.slice(start, end), ctx);
  ctx.exportMemberExcel();

  assert.equal(captured.headers[0], 'No.');
  assert.ok(!captured.headers.includes('ID'));
  assert.deepEqual(captured.rows.map(r => r[0]), [1, 2, 3]);
  assert.equal(captured.rows[0][7], '010-6432-6003');
  assert.equal(captured.rows[0][8], '010-1234-5678');
  assert.equal(captured.rows[1][7], '');
  assert.equal(captured.rows[1][8], '010-1234-5678');
  assert.equal(captured.rows[2][7], '010-2222-3333');
  assert.equal(captured.rows[2][8], '');
  assert.deepEqual(captured.rows.map(r => r[12]), ['승인', '미승인', '미승인']);
});

test('학생 학습리포트는 나노시트 첨삭 comment 대신 지도교사 코멘트(thoughtTeacherComment)를 표시하고 commentHidden을 독립 반영한다', () => {
  const html = fs.readFileSync(path.join(root, 'public_html/student_preview.html'), 'utf8');
  assert.ok(html.includes('지도교사 코멘트</div>'));
  assert.ok(!html.includes('선생님 첨삭 코멘트'));
  assert.match(html, /var isCommentHidden = \(typeof log\.commentHidden === 'boolean'\) \? log\.commentHidden : \(log\.thoughtHidden === true\);/);
  assert.match(html, /var commentText = isCommentHidden \? '' : String\(\s*log\.thoughtTeacherComment/);
});

test('북퀴즈 모달의 4지선다 객관식 문구가 객관식으로 변경되었다', () => {
  const masterModal = fs.readFileSync(path.join(root, 'public_html/modals/master_modals.html'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(root, 'public_html/admin_preview.html'), 'utf8');
  assert.ok(!masterModal.includes('4지선다 객관식'));
  assert.ok(!adminHtml.includes('4지선다 객관식'));
  assert.ok(masterModal.includes('객관식 (1개당 3P)'));
  assert.ok(adminHtml.includes('객관식 (1개당 3P)'));
});

test('삭제된 원생(WITHDRAWN)은 새로고침 시 명단·슬롯에서 제외되고 삭제 보관함 중복이 제거되며 복구 시 슬롯을 검증한다', async () => {
  const src = fs.readFileSync(path.join(root, 'public_html/js/admin_members.js'), 'utf8');
  const store = {};
  const toasts = [];
  const savedCalls = [];
  const todayIso = new Date().toISOString();

  const ctx = {
    window: {
      NANO_SERVER_DATA: true,
      MIGRATED_MEMBERS: [
        { serverId: 'm1', username: 'std1', name: '재원생1', role: 'STUDENT', status: 'APPROVED', academyId: 'A1', className: 'A반', updatedAt: todayIso },
        { serverId: 'm2', username: 'test5956', name: '김학생', role: 'STUDENT', status: 'WITHDRAWN', academyId: 'A1', className: '미지정', updatedAt: todayIso },
      ],
      NanoPortal: {
        remote: true,
        saveMember: async (item) => {
          savedCalls.push({ id: item.id, status: item.status, classGroup: item.classGroup });
          return { id: item.serverId, classGroupId: null, updatedAt: todayIso };
        },
      },
    },
    NanoPreviewData: {
      belongsToAcademy: (m, acad) => m.academyId === acad.id,
    },
    currentAcademyInfo: { id: 'A1', name: '테스트학원', maxStudents: 1 },
    STORAGE_KEY_STUDENTS: 'k_students',
    STORAGE_KEY_DELETED_STUDENTS: 'k_deleted',
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
    },
    document: { getElementById: () => null },
    console,
    Date,
    Set,
    Array,
    Object,
    String,
    Number,
    Math,
    JSON,
    isNaN,
    parseInt,
    guardTeacherMemberMutation: () => false,
    findAcademyClassIdByName: () => null,
    showAcademyToast: msg => toasts.push(msg),
    updateAllStudentCounts: () => {},
    filterStudents: () => {},
    renderDeletedStudentList: () => {},
    updateDeletedStudentBadge: () => {},
    syncFranchiseStudentCount: () => {},
    studentDataList: [],
    deletedStudentList: [],
  };
  ctx.NanoPortal = ctx.window.NanoPortal;

  // 이미 로컬스토리지에 김학생이 2번 중복 저장된 상태 시뮬레이션
  store.k_deleted = JSON.stringify([
    { id: 'test5956', serverId: 'm2', username: 'test5956', name: '김학생', originalClass: 'A Class', deletedAt: '2026-12-01', expireAt: '2099-12-08' },
    { id: 'test5956', serverId: 'm2', username: 'test5956', name: '김학생', originalClass: 'A Class', deletedAt: '2026-12-01', expireAt: '2099-12-08' },
  ]);

  const extractFn = (name) => {
    const idx = src.indexOf('function ' + name);
    const asyncIdx = src.indexOf('async function ' + name);
    const start = (asyncIdx !== -1 && (idx === -1 || asyncIdx < idx)) ? asyncIdx : idx;
    assert.ok(start !== -1, name + ' 함수를 찾을 수 있어야 합니다');
    let depth = 0, i = src.indexOf('{', start);
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) break; }
    }
    return src.slice(start, i + 1);
  };

  const snippet = [
    extractFn('syncStudentInMigratedMembers'),
    extractFn('loadStudentsFromStorage'),
    extractFn('saveStudentsToStorage'),
    extractFn('getDeletedStudentDedupKey'),
    extractFn('deduplicateDeletedStudents'),
    extractFn('loadDeletedStudentsFromStorage'),
    extractFn('saveDeletedStudentsToStorage'),
    extractFn('restoreDeletedStudent'),
  ].join('\n\n');

  vm.runInNewContext(snippet, ctx);

  // 1) 새로고침 시 WITHDRAWN 원생(김학생)은 명단에서 제외되어 재원생 1명만 로드됨 (슬롯 차감 유지)
  ctx.studentDataList = ctx.loadStudentsFromStorage();
  assert.equal(ctx.studentDataList.length, 1);
  assert.equal(ctx.studentDataList[0].id, 'std1');

  // 2) 삭제 보관함은 중복이 제거되어 김학생 1건만 유지되고 원래 학급(A Class)도 보존됨
  ctx.deletedStudentList = ctx.loadDeletedStudentsFromStorage();
  assert.equal(ctx.deletedStudentList.length, 1);
  assert.equal(ctx.deletedStudentList[0].id, 'test5956');
  assert.equal(ctx.deletedStudentList[0].originalClass, 'A Class');

  // 3) 계약 정원(1명)이 가득 찬 상태에서 복구 시도 -> 차단되어야 함
  await ctx.restoreDeletedStudent(0);
  assert.equal(savedCalls.length, 0);
  assert.equal(ctx.studentDataList.length, 1);
  assert.match(toasts[0], /계약 정원\(1명\)이 가득 차서/);

  // 4) 정원이 2명으로 늘어나면 복구 성공: status '승인'으로 저장되고 명단 2명(슬롯 +1)
  ctx.currentAcademyInfo.maxStudents = 2;
  await ctx.restoreDeletedStudent(0);
  assert.equal(savedCalls.length, 1);
  assert.equal(savedCalls[0].status, '승인');
  assert.equal(savedCalls[0].classGroup, 'A Class');
  assert.equal(ctx.studentDataList.length, 2);
  assert.equal(ctx.deletedStudentList.length, 0);
});

test('본사·학원 도서 수정 모달은 DB 생각담기(thinkInsert)가 비어있으면 없음(none)으로 표시하고 프리셋 일치 시 해당 번호를 선택한다', () => {
  const masterSrc = fs.readFileSync(path.join(root, 'public_html/js/master/master-contents.js'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(root, 'public_html/js/admin_books.js'), 'utf8');
  assert.ok(masterSrc.includes('else if (book) {'));
  assert.ok(masterSrc.includes('switchThinkMode("none");'));
  assert.ok(masterSrc.includes('presetSel.value = matchedPresetVal;'));
  assert.ok(adminSrc.includes('else if (!isNew && book) {'));
  assert.ok(adminSrc.includes("switchAcadThinkMode('none');"));
  assert.ok(adminSrc.includes('acadPresetSel.value = matchedAcadPreset;'));
});
