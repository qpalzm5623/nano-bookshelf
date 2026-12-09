const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const tmpOut = path.join(root, '.tmp-learning-delete-test');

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

test('프런트엔드 UI 검증: master00 전용 삭제 모달 및 카톡 삭제 리포트 alert 안내', () => {
  const masterHtml = fs.readFileSync(path.join(root, 'public_html', 'master_preview.html'), 'utf8');
  assert.match(masterHtml, /id="btnMasterDeleteLearningLog"/);
  assert.match(masterHtml, /id="masterLearningDeleteConfirmModal"/);
  assert.match(masterHtml, /id="masterLearningDeleteConfirmInput"/);

  const masterLearningJs = fs.readFileSync(path.join(root, 'public_html', 'js', 'master', 'master-learning.js'), 'utf8');
  assert.match(masterLearningJs, /uid === 'master00'/);
  assert.match(masterLearningJs, /\/api\/portal\?action=learning_delete/);

  const publicReportJs = fs.readFileSync(path.join(root, 'public_html', 'js', 'learning-report-public.js'), 'utf8');
  assert.match(publicReportJs, /window\.alert\(msg\)/);
});

test('deleteAttemptCascade: master00 권한 잠금 및 5대 연관 데이터(포인트·통계·캐릭터·배정도서·포트폴리오) 동기화 + 카톡 로그 유지', async (t) => {
  buildTs();
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const { deleteAttemptCascade } = require(path.join(tmpOut, 'lib', 'portal-learning.js'));

  // 1) master00 외 모든 계정은 403 차단
  for (const deniedActor of [
    { id: 'm1', role: 'MASTER', username: 'master' },
    { id: 'm2', role: 'MASTER', username: 'jdmaster' },
    { id: 'd1', role: 'DIRECTOR', username: 'master00' },
    { id: 's1', role: 'STUDENT', username: 'stu01' },
  ]) {
    await assert.rejects(
      () => deleteAttemptCascade({}, deniedActor, 'att_1'),
      (err) => err && err.status === 403
    );
  }

  // 2) master00 삭제 실행: 연관 5개 데이터 전부 정합성 동기화, 카톡 로그(aligoDispatchLog)는 미접촉
  const memberId = 'stu_1';
  const bookId = 'book_nature_1';
  const attemptId = 'att_del_1';
  const awardQuizId = 'award_' + createHash('sha256').update(JSON.stringify([memberId, bookId, 'QUIZ_PASS_1', attemptId])).digest('hex');
  const awardThoughtId = 'award_' + createHash('sha256').update(JSON.stringify([memberId, bookId, 'THOUGHT_1', attemptId])).digest('hex');

  let memberState = { id: memberId, username: 'kim01', name: '김학생', academyId: 'acad_1', points: 100, bookCount: 2, quizAvg: 90 };
  let attempts = [
    { id: attemptId, memberId, bookId, score: 100, answers: { earned: 20 } },
    { id: 'att_other', memberId, bookId: 'book_story_2', score: 80, answers: { earned: 17 } },
  ];
  let pointHistories = [
    { id: awardQuizId, memberId, amount: 15, pointType: 'QUIZ_PASS_1' },
    { id: awardThoughtId, memberId, amount: 5, pointType: 'THOUGHT_1' },
    { id: 'award_other', memberId, amount: 17, pointType: 'QUIZ_PASS_1' },
  ];
  let portalFiles = [
    { id: 'pf_file_1', attemptId },
    { id: 'pf_file_2', attemptId: 'att_other' },
  ];
  let assignments = [
    { id: 'asg_1', memberId, bookId, isCompleted: true, status: 'COMPLETED' },
  ];
  let settings = new Map([
    ['character:' + memberId, { key: 'character:' + memberId, scope: memberId, value: { characterId: 'booki' }, revision: 1 }],
    ['pf_test_1', {
      key: 'pf_test_1',
      scope: 'portfolio:acad_1',
      revision: 1,
      value: {
        memberId,
        name: '김학생',
        bookCount: 2,
        quizAvg: '90점',
        books: [
          { attemptId, bookId, bookNo: 'KA100001', title: '자연의 신비', score: 100 },
          { attemptId: 'att_other', bookId: 'book_story_2', bookNo: 'KA100002', title: '어린 왕자', score: 80 },
        ],
      },
    }],
  ]);
  let aligoTouched = false;

  const tx = {
    $queryRaw: async () => [],
    quizAttempt: {
      findUnique: async ({ where }) => {
        const a = attempts.find((x) => x.id === where.id);
        return a ? { ...a, member: { ...memberState } } : null;
      },
      delete: async ({ where }) => {
        attempts = attempts.filter((x) => x.id !== where.id);
        return { id: where.id };
      },
      findMany: async ({ where }) => {
        return attempts.filter((a) =>
          a.memberId === where.memberId &&
          (!where.score?.gte || a.score >= where.score.gte)
        );
      },
      count: async ({ where }) => {
        return attempts.filter((a) =>
          a.memberId === where.memberId &&
          where.bookId.in.includes(a.bookId) &&
          a.score >= where.score.gte
        ).length;
      },
      aggregate: async ({ where }) => {
        const mine = attempts.filter((a) => a.memberId === where.memberId);
        const avg = mine.length ? mine.reduce((s, a) => s + a.score, 0) / mine.length : null;
        return { _avg: { score: avg } };
      },
    },
    book: {
      findFirst: async () => ({ id: bookId, bookNo: 'KA100001', title: '자연의 신비' }),
      findMany: async () => [{ id: 'book_story_2', title: '어린 왕자', subject: '이야기', tags: '', theme: { name: '이야기' } }],
    },
    pointHistory: {
      findMany: async ({ where }) => pointHistories.filter((p) => p.memberId === where.memberId && where.id.in.includes(p.id)),
      deleteMany: async ({ where }) => {
        const before = pointHistories.length;
        pointHistories = pointHistories.filter((p) => !where.id.in.includes(p.id));
        return { count: before - pointHistories.length };
      },
    },
    portalFile: {
      deleteMany: async ({ where }) => {
        const before = portalFiles.length;
        portalFiles = portalFiles.filter((f) => f.attemptId !== where.attemptId);
        return { count: before - portalFiles.length };
      },
    },
    member: {
      findUnique: async () => ({ ...memberState }),
      update: async ({ data }) => { memberState = { ...memberState, ...data }; return memberState; },
    },
    bookAssignment: {
      updateMany: async ({ where, data }) => {
        let count = 0;
        assignments = assignments.map((a) => {
          if (a.memberId === where.memberId && where.bookId.in.includes(a.bookId) && a.isCompleted === true) {
            count++;
            return { ...a, ...data };
          }
          return a;
        });
        return { count };
      },
    },
    portalSetting: {
      findUnique: async ({ where }) => settings.get(where.key) || null,
      findMany: async ({ where }) => Array.from(settings.values()).filter((r) => r.scope === where.scope),
      upsert: async ({ where, create, update }) => {
        const prev = settings.get(where.key);
        const next = prev ? { ...prev, value: update.value, revision: prev.revision + 1 } : { ...create, revision: 1 };
        settings.set(where.key, next);
        return next;
      },
      update: async ({ where, data }) => {
        const prev = settings.get(where.key);
        const next = { ...prev, value: data.value, revision: prev.revision + 1 };
        settings.set(where.key, next);
        return next;
      },
      create: async ({ data }) => { settings.set(data.key, { ...data, revision: 1 }); return data; },
    },
    aligoDispatchLog: {
      deleteMany: async () => { aligoTouched = true; return { count: 0 }; },
    },
  };

  const fakeDb = { $transaction: async (fn) => fn(tx) };
  const result = await deleteAttemptCascade(fakeDb, { id: 'm00', role: 'MASTER', username: 'master00' }, attemptId);

  assert.equal(result.ok, true);
  // 1) 포인트 내역 삭제 및 Member 통계 재계산 검증
  assert.equal(result.deductedPoints, 20);
  assert.equal(result.deletedPointCount, 2);
  assert.equal(pointHistories.length, 1);
  assert.equal(memberState.points, 80);
  assert.equal(memberState.bookCount, 1);
  assert.equal(memberState.quizAvg, 80);
  // 2) 캐릭터 해금 조건 미달 시 기본 캐릭터(nano) 자동 초기화 검증
  assert.equal(result.characterReset, true);
  assert.equal(result.previousCharacterId, 'booki');
  assert.equal(settings.get('character:' + memberId).value.characterId, 'nano');
  // 3) 배정 도서 미완료 복구 검증
  assert.equal(result.reopenedAssignments, 1);
  assert.equal(assignments[0].isCompleted, false);
  assert.equal(assignments[0].status, 'ASSIGNED');
  // 4) 기존 포트폴리오 스냅샷에서 해당 도서 제거 및 평균 재계산 검증
  assert.equal(result.updatedPortfolios, 1);
  const updatedPf = settings.get('pf_test_1').value;
  assert.equal(updatedPf.books.length, 1);
  assert.equal(updatedPf.books[0].attemptId, 'att_other');
  assert.equal(updatedPf.bookCount, 1);
  assert.equal(updatedPf.quizAvg, '80점');
  // 5) 첨부파일 정리 + 감사 로그 생성 + 카톡 발송 내역 미접촉 검증
  assert.equal(portalFiles.length, 1);
  assert.equal(aligoTouched, false);
  assert.ok(Array.from(settings.keys()).some((k) => k.startsWith('audit_learning_delete:')));
});
