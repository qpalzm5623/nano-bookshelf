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

test('학생 학습리포트는 나노시트 첨삭 comment 대신 지도교사 코멘트(thoughtTeacherComment)를 표시한다', () => {
  const html = fs.readFileSync(path.join(root, 'public_html/student_preview.html'), 'utf8');
  assert.ok(html.includes('지도교사 코멘트</div>'));
  assert.ok(!html.includes('선생님 첨삭 코멘트'));
  assert.match(html, /var commentText = log\.thoughtHidden \? '' : String\(\s*log\.thoughtTeacherComment/);
});
