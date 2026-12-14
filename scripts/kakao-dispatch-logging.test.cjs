const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

function loadTs(relPath, deps = {}, extra = {}) {
  const exports = {};
  const src = fs.readFileSync(path.join(root, relPath), 'utf8');
  const code = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const fakeConsole = extra.console || console;
  vm.runInNewContext(code, {
    exports,
    require: name => deps[name] || require(name),
    Buffer,
    process: extra.process || { env: {} },
    console: fakeConsole,
    URL,
    URLSearchParams,
    AbortSignal,
    Date,
    ...extra,
  });
  return exports;
}

function need(cond, msg, status = 400) {
  if (!cond) {
    const err = new Error(msg);
    err.status = status;
    throw err;
  }
}

function createLogSpy() {
  const entries = [];
  const rec = level => (...args) => entries.push({ level, tag: String(args[0] || ''), payload: args[1] });
  return {
    entries,
    logger: { log: rec('log'), info: rec('info'), warn: rec('warn'), error: rec('error') },
  };
}

test('maskPhone은 전화번호 가운데 자리를 마스킹하고 reconcileDispatches는 24시간 이내 실패 사유를 즉시 기록·로깅한다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const rowState = {
    id: 'quiz_recent',
    academyId: 'acad_1',
    recipientName: '김학부모',
    recipientPhone: '01084349832',
    templateCode: 'UN_5524',
    status: 'ACCEPTED',
    providerId: '1503785807',
    resultCode: '0',
    resultMessage: '성공적으로 전송요청 하였습니다.',
    sentAt: new Date(Date.now() - 5 * 60 * 1000),
    checkedAt: null,
    fallbackId: null,
    debitAmount: 85,
    refundedAt: null,
  };
  let balance = 50000;
  const db = {
    academy: {
      updateMany: async ({ data }) => {
        balance += data.kakaoBalance.increment;
        return { count: 1 };
      },
    },
    kakaoLedger: { create: async () => ({}) },
    aligoDispatchLog: {
      findMany: async () => [rowState],
      findUnique: async () => rowState,
      update: async ({ data }) => Object.assign(rowState, data),
      updateMany: async ({ data }) => { Object.assign(rowState, data); return { count: 1 }; },
    },
    $executeRaw: async () => 1,
    $transaction: fn => fn(db),
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    undici: { ProxyAgent: class {} },
  }, {
    console: spy.logger,
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        code: 0,
        message: '성공',
        list: [{
          msgid: '1503785807_1',
          receiver: '01084349832',
          rslt: 'U',
          rslt_message: '메시지가 템플릿과 일치하지않음',
          rsltdate: '2026-11-13 14:34:41',
          smid: '0',
        }],
      }),
    }),
  });

  assert.equal(wallet.maskPhone('01084349832'), '010****9832');
  const checked = await wallet.reconcileDispatches('acad_1', { apikey: 'key', userid: 'uid' });
  assert.equal(checked, 1);
  // 환급은 24시간 이후로 보류되지만 실패 원인과 코드는 즉시 기록된다.
  assert.equal(rowState.status, 'ACCEPTED');
  assert.equal(balance, 50000);
  assert.equal(rowState.resultCode, 'U');
  assert.equal(rowState.resultMessage, '메시지가 템플릿과 일치하지않음');
  assert.ok(rowState.checkedAt instanceof Date);
  assert.ok(spy.entries.some(e => e.level === 'warn' && e.tag === '[Aligo] reconcile_detail' && e.payload.rsltMessage === '메시지가 템플릿과 일치하지않음'));
});

test('reconcileDispatches 예외는 삼키지 않고 Vercel 런타임 로그(error)로 남긴다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const rowState = {
    id: 'quiz_err',
    academyId: 'acad_1',
    recipientPhone: '01012345678',
    status: 'ACCEPTED',
    providerId: '999999',
    sentAt: new Date(Date.now() - 120000),
    checkedAt: null,
  };
  const db = {
    aligoDispatchLog: {
      findMany: async () => [rowState],
      update: async ({ data }) => Object.assign(rowState, data),
    },
  };
  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    undici: { ProxyAgent: class {} },
  }, {
    console: spy.logger,
    fetch: async () => ({ ok: false, status: 502, json: async () => ({}) }),
  });

  await wallet.reconcileDispatches('acad_1', { apikey: 'key', userid: 'uid' });
  assert.ok(spy.entries.some(e => e.level === 'error' && e.tag === '[Aligo] api_http_error'));
  assert.ok(spy.entries.some(e => e.level === 'error' && e.tag === '[Aligo] reconcile_exception'));
});

test('services.ts 발송·중복차단·통계조회는 시크릿 없이 구조화 로그를 남기고 응답 메타를 반환한다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const dispatchView = loadTs('lib/dispatch-view.ts');
  const env = {
    ALIGO_ENABLED: 'true',
    ALIGO_API_KEY: 'secret-api-key',
    ALIGO_USER_ID: 'secret-user',
    ALIGO_SENDER_KEY: 'secret-sender-key',
    ALIGO_SENDER: '01000001111',
    ALIGO_TEMPLATE_CODE: 'UN_5524',
    PORTAL_AUTH_SECRET: 'test-only-secret-with-more-than-32-characters',
  };
  let record = null;
  let capturedCutoff = null;
  const db = {
    academy: {
      findUnique: async () => ({ id: 'a1', code: 'AC1', name: '루크러닝', kakaoBalance: 50000 }),
      updateMany: async () => ({ count: 1 }),
    },
    classGroup: { findUnique: async () => ({ name: 'A Class' }) },
    kakaoLedger: { create: async () => ({}) },
    quizAttempt: {
      findFirst: async () => ({
        id: 'attempt_1',
        completedAt: new Date('2026-11-13T05:00:00Z'),
        bookId: 'b1',
        member: { id: 'm1', name: '박진호', parentName: '김태환', parentPhone: '01084349832', reportYn: true, academyId: 'a1', classGroupId: 'c1' },
      }),
    },
    book: { findFirst: async () => ({ title: '긴긴밤' }) },
    aligoDispatchLog: {
      findMany: async q => {
        if (q?.where?.OR?.[1]?.checkedAt?.lt) capturedCutoff = q.where.OR[1].checkedAt.lt;
        return record ? [record] : [];
      },
      findUnique: async () => record,
      create: async ({ data }) => { record = { ...data, sentAt: new Date(), academy: { code: 'AC1', name: '루크러닝' } }; return record; },
      count: async () => (record ? 1 : 0),
      update: async ({ data }) => Object.assign(record, data),
      updateMany: async ({ data }) => { Object.assign(record, data); return { count: 1 }; },
    },
    $executeRaw: async () => 1,
    $transaction: fn => fn(db),
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    undici: { ProxyAgent: class {} },
  }, { console: spy.logger, fetch: async () => ({ ok: true, status: 200, json: async () => ({ code: 0, list: { ALT_CNT: 100 }, message: 'OK' }) }) });

  const handler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/dispatch-view': dispatchView,
    '../lib/billing-policy': policy,
    '../lib/kakao-wallet': wallet,
    '../lib/portal-http': {
      need,
      authenticate: async () => ({ id: 'u1', role: 'DIRECTOR', academyId: 'a1' }),
      staff: () => {},
      failure: (res, e) => res.status(e.status || 500).json({ error: e.message }),
    },
    undici: { ProxyAgent: class {} },
  }, {
    console: spy.logger,
    process: { env },
    fetch: async url => {
      if (String(url).includes('heartinfo')) {
        return { ok: true, status: 200, json: async () => ({ code: 0, message: '정상', list: { ALT_CNT: 99 } }) };
      }
      return { ok: true, status: 200, json: async () => ({ code: 0, message: '성공적으로 전송요청 하였습니다.', info: { mid: '1503785807' } }) };
    },
  }).default;

  const mkRes = () => ({ code: 200, setHeader() {}, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; } });

  const pvRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'preview', logId: 'attempt_1' } }, pvRes);
  assert.equal(pvRes.code, 200);

  const sendRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'send', logId: 'attempt_1', fingerprint: pvRes.body.fingerprint } }, sendRes);
  assert.equal(sendRes.code, 200);
  assert.equal(sendRes.body.status, 'ACCEPTED');
  assert.equal(sendRes.body.providerId, '1503785807');
  const nextPreview = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'preview', logId: 'attempt_1' } }, nextPreview);
  assert.equal(nextPreview.body.sentCount, 1);
  assert.equal(nextPreview.body.attemptNumber, 2);
  assert.notEqual(nextPreview.body.fingerprint, pvRes.body.fingerprint);


  const dupRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'send', logId: 'attempt_1', fingerprint: pvRes.body.fingerprint } }, dupRes);
  assert.equal(dupRes.body.duplicate, true);
  assert.equal(dupRes.body.providerId, '1503785807');

  const statsRes = mkRes();
  await handler({ method: 'GET', headers: { host: 'www.nanosbook.co.kr' }, query: { action: 'dispatch_stats', refresh: '1' } }, statsRes);
  assert.equal(statsRes.code, 200);
  assert.ok(Date.now() - capturedCutoff.getTime() < 10000);

  const dump = JSON.stringify(spy.entries);
  assert.equal(dump.includes('secret-api-key'), false);
  assert.equal(dump.includes('secret-sender-key'), false);
  assert.equal(dump.includes('01084349832'), false);
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] send_request'));
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] send_response'));
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] duplicate_skipped'));
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] dispatch_stats'));
});

test('프론트엔드 알림톡 피드백·대기실패 표시·HTML 무결성이 정상 동작한다', () => {
  const adminJs = fs.readFileSync(path.join(root, 'public_html/admin_preview.js'), 'utf8');
  const start = adminJs.indexOf('function buildKakaoDispatchFeedback');
  const end = adminJs.indexOf('async function sendLearningReportKakao');
  assert.ok(start > -1 && end > start);
  const ctx = {};
  vm.runInNewContext(adminJs.slice(start, end), ctx);

  assert.match(ctx.buildKakaoDispatchFeedback({ status: 'ACCEPTED' }, '북퀴즈 결과'), /알리고에 접수/);
  assert.match(ctx.buildKakaoDispatchFeedback({ status: 'ACCEPTED', duplicate: true }, '북퀴즈 결과'), /이미 발송 접수된/);
  assert.match(ctx.buildKakaoDispatchFeedback({ status: 'FAILED', duplicate: true, resultMessage: '템플릿 불일치' }, '북퀴즈 결과'), /템플릿 불일치/);
  assert.match(ctx.buildKakaoDispatchFeedback({ status: 'FAILED', resultMessage: '발신번호 미등록' }, '북퀴즈 결과'), /발신번호 미등록/);

  const adminHtml = fs.readFileSync(path.join(root, 'public_html/admin_preview.html'), 'utf8');
  assert.equal(adminHtml.includes('truncated for diff preview'), false);
  assert.match(adminHtml, /<\/html>\s*$/);
  assert.match(adminHtml, /billing-ui\.js\?v=20261116_dispatch/);
  assert.match(adminHtml, /admin_preview\.js\?v=20261116_dispatch/);
  const masterHtml = fs.readFileSync(path.join(root, 'public_html/master_preview.html'), 'utf8');
  assert.match(masterHtml, /billing-ui\.js\?v=20261116_dispatch/);
  assert.match(masterHtml, /master-dispatch\.js\?v=20261116_dispatch/);
  const billingUiJs = fs.readFileSync(path.join(root, 'public_html/js/billing-ui.js'), 'utf8');
  assert.match(billingUiJs, /scheduleDispatchPoll/);
  assert.match(fs.readFileSync(path.join(root, 'public_html/js/master/master-dispatch.js'), 'utf8'), /log\.statusDetail/);
  assert.match(adminJs, /l\.statusDetail/);
});

test('이전에 FAILED 또는 실패 사유(U)로 끝난 동일 퀴즈 알림톡은 재전송 시 duplicate_skipped로 막지 않고 재발송한다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const dispatchView = loadTs('lib/dispatch-view.ts');
  const env = {
    ALIGO_ENABLED: 'true',
    ALIGO_API_KEY: 'secret-api-key',
    ALIGO_USER_ID: 'secret-user',
    ALIGO_SENDER_KEY: 'secret-sender-key',
    ALIGO_SENDER: '01000001111',
    ALIGO_TEMPLATE_CODE: 'TT_4291',
  };
  let balance = 50000;
  let ledgerIds = new Set();
  let aligoCallCount = 0;
  let record = null;

  const db = {
    academy: {
      findUnique: async () => ({ id: 'a1', code: 'AC1', name: '루크러닝', kakaoBalance: balance }),
      updateMany: async ({ data }) => {
        balance += data.kakaoBalance.increment;
        return { count: 1 };
      },
    },
    classGroup: { findUnique: async () => ({ name: 'A Class' }) },
    kakaoLedger: {
      create: async ({ data }) => {
        assert.equal(ledgerIds.has(data.id), false, `중복 원장 ID: ${data.id}`);
        ledgerIds.add(data.id);
        return data;
      },
    },
    quizAttempt: {
      findFirst: async () => ({
        id: 'attempt_failed_1',
        completedAt: new Date('2026-11-13T05:00:00Z'),
        bookId: 'b1',
        member: { id: 'm1', name: '박진호', parentName: '김태환', parentPhone: '01084349832', reportYn: true, academyId: 'a1', classGroupId: 'c1' },
      }),
    },
    book: { findFirst: async () => ({ title: '긴긴밤' }) },
    aligoDispatchLog: {
      findMany: async () => record ? [record] : [],
      findUnique: async ({ where }) => (record && record.id === where.id ? record : null),
      create: async ({ data }) => { record = { ...data, sentAt: new Date() }; return record; },
      update: async ({ data }) => { Object.assign(record, data); return record; },
      updateMany: async ({ data }) => { Object.assign(record, data); return { count: 1 }; },
    },
    $executeRaw: async () => 1,
    $transaction: fn => fn(db),
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    undici: { ProxyAgent: class {} },
  }, { console: spy.logger, process: { env } });

  const handler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/dispatch-view': dispatchView,
    '../lib/billing-policy': policy,
    '../lib/kakao-wallet': wallet,
    '../lib/portal-http': {
      need,
      authenticate: async () => ({ id: 'u1', role: 'DIRECTOR', academyId: 'a1' }),
      staff: () => {},
      failure: (res, e) => res.status(e.status || 500).json({ error: e.message }),
    },
    undici: { ProxyAgent: class {} },
  }, {
    console: spy.logger,
    process: { env },
    fetch: async () => {
      aligoCallCount++;
      return {
        ok: true,
        status: 200,
        json: async () => ({ code: 0, message: '성공적으로 전송요청 하였습니다.', info: { mid: '1999999999' } }),
      };
    },
  }).default;

  const mkRes = () => ({ code: 200, setHeader() {}, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; } });

  const pvRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'preview', logId: 'attempt_failed_1' } }, pvRes);
  assert.equal(pvRes.code, 200);

  // 1) 과거 템플릿 불일치로 FAILED 상태였던 기존 로그 시뮬레이션
  const { createHash } = require('node:crypto');
  const logId = 'quiz_' + createHash('sha256')
    .update(JSON.stringify(['attempt_failed_1', '01084349832', pvRes.body.message, 'TT_4291']))
    .digest('hex');
  record = {
    id: logId,
    academyId: 'a1',
    status: 'FAILED',
    providerId: '1503785807',
    resultCode: 'U',
    resultMessage: '메시지가 템플릿과 일치하지않음',
    debitAmount: 85,
    refundedAt: new Date(),
  };

  // 2) 템플릿 수정 후 재발송 시 duplicate_skipped로 막히지 않고 알리고 호출 후 ACCEPTED + 새 providerId 반환
  const resendRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'send', logId: 'attempt_failed_1', fingerprint: pvRes.body.fingerprint } }, resendRes);
  assert.equal(resendRes.code, 200);
  assert.equal(aligoCallCount, 1);
  assert.equal(resendRes.body.status, 'ACCEPTED');
  assert.equal(resendRes.body.duplicate, undefined);
  assert.equal(resendRes.body.providerId, '1999999999');
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] retry_failed_dispatch' && e.payload.logId === logId));

  // 3) 실패 사유 없이 정상 접수(ACCEPTED)된 건을 다시 발송하면 기존처럼 duplicate_skipped로 차단
  const dupRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'send', logId: 'attempt_failed_1', fingerprint: pvRes.body.fingerprint } }, dupRes);
  assert.equal(dupRes.body.duplicate, true);
  assert.equal(dupRes.body.status, 'ACCEPTED');
  assert.equal(aligoCallCount, 1);
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] duplicate_skipped' && e.payload.logId === logId));
});

test('ALIGO_SYNC_TEMPLATE=true 시 알리고 승인 템플릿(template/list/) 본문·버튼명을 조회해 발송한다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const dispatchView = loadTs('lib/dispatch-view.ts');
  const env = {
    ALIGO_ENABLED: 'true',
    ALIGO_SYNC_TEMPLATE: 'true',
    ALIGO_API_KEY: 'secret-api-key',
    ALIGO_USER_ID: 'secret-user',
    ALIGO_SENDER_KEY: 'secret-sender-key',
    ALIGO_SENDER: '01000001111',
    ALIGO_TEMPLATE_CODE: 'TT_4291',
  };
  let record = null;
  let capturedSendBody = null;
  const db = {
    academy: {
      findUnique: async () => ({ id: 'a1', code: 'AC1', name: '루크러닝', kakaoBalance: 50000 }),
      updateMany: async () => ({ count: 1 }),
    },
    classGroup: { findUnique: async () => ({ name: 'A Class' }) },
    kakaoLedger: { create: async () => ({}) },
    quizAttempt: {
      findFirst: async () => ({
        id: 'attempt_sync_1',
        completedAt: new Date('2026-11-13T05:00:00Z'),
        bookId: 'b1',
        member: { id: 'm1', name: '박진호', parentName: '김태환', parentPhone: '01084349832', reportYn: true, academyId: 'a1', classGroupId: 'c1' },
      }),
    },
    book: { findFirst: async () => ({ title: '긴긴밤' }) },
    aligoDispatchLog: {
      findMany: async () => record ? [record] : [],
      findUnique: async () => record,
      create: async ({ data }) => { record = { ...data, sentAt: new Date() }; return record; },
      update: async ({ data }) => Object.assign(record, data),
      updateMany: async ({ data }) => { Object.assign(record, data); return { count: 1 }; },
    },
    $executeRaw: async () => 1,
    $transaction: fn => fn(db),
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    undici: { ProxyAgent: class {} },
  }, { console: spy.logger, process: { env } });

  const handler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/dispatch-view': dispatchView,
    '../lib/billing-policy': policy,
    '../lib/kakao-wallet': wallet,
    '../lib/portal-http': {
      need,
      authenticate: async () => ({ id: 'u1', role: 'DIRECTOR', academyId: 'a1' }),
      staff: () => {},
      failure: (res, e) => res.status(e.status || 500).json({ error: e.message }),
    },
    undici: { ProxyAgent: class {} },
  }, {
    console: spy.logger,
    process: { env },
    fetch: async (url, options) => {
      if (String(url).includes('template/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 0,
            list: [{
              templtCode: 'TT_4291',
              templtContent: '#{학생명} 학생이\n#{활동일}에 \'#{도서명}\'을 읽고\n북퀴즈를 완료했어요!\n\n우리 아이의 독서 이해도를 확인해보세요~',
              buttons: [{ name: '북퀴즈결과 확인' }],
            }],
          }),
        };
      }
      capturedSendBody = new URLSearchParams(options.body.toString());
      return {
        ok: true,
        status: 200,
        json: async () => ({ code: 0, message: '성공적으로 전송요청 하였습니다.', info: { mid: '2000000001' } }),
      };
    },
  }).default;

  const mkRes = () => ({ code: 200, setHeader() {}, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; } });

  const pvRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'preview', logId: 'attempt_sync_1' } }, pvRes);
  assert.equal(pvRes.code, 200);
  assert.equal(pvRes.body.message.endsWith('우리 아이의 독서 이해도를 확인해보세요~'), true);

  const sendRes = mkRes();
  await handler({ method: 'POST', headers: { host: 'www.nanosbook.co.kr' }, query: {}, body: { type: 'quiz', action: 'send', logId: 'attempt_sync_1', fingerprint: pvRes.body.fingerprint } }, sendRes);
  assert.equal(sendRes.code, 200);
  assert.equal(sendRes.body.status, 'ACCEPTED');
  assert.equal(capturedSendBody.get('message_1'), pvRes.body.message);
  assert.equal(JSON.parse(capturedSendBody.get('button_1')).button[0].name, '북퀴즈결과 확인');
});

test('reconcileDispatches는 큐 대기(msgid Q...)·목록폴백(history/list)·배치실패(fcnt>0)를 상세 로깅하고 diagnosticsOut 요약을 채운다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const queueLog = {
    id: 'quiz_queue_1',
    providerId: '1505756651',
    recipientPhone: '01084349832',
    templateCode: 'UN_5524',
    status: 'ACCEPTED',
    resultCode: '',
    resultMessage: '',
    sentAt: new Date(Date.now() - 5000),
    checkedAt: null,
  };
  const missingBatchLog = {
    id: 'quiz_batch_fail_1',
    providerId: '1505756999',
    recipientPhone: '01099998888',
    templateCode: 'UN_5524',
    status: 'ACCEPTED',
    resultCode: '',
    resultMessage: '',
    sentAt: new Date(Date.now() - 5000),
    checkedAt: null,
  };
  const updates = [];
  const fakePrisma = {
    aligoDispatchLog: {
      findMany: async () => [queueLog, missingBatchLog],
      update: async ({ where, data }) => {
        updates.push({ id: where.id, data });
        return data;
      },
    },
  };
  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: fakePrisma },
    './portal-http': { need },
    './billing-policy': policy,
    'undici': { ProxyAgent: function () {}, fetch: null },
  }, {
    console: spy.logger,
    fetch: async (url, opts) => {
      const body = opts?.body?.toString() || '';
      if (String(url).includes('history/detail')) {
        if (body.includes('1505756651')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              code: 0,
              list: [{
                msgid: 'Q1505756651_1',
                status: '2',
                type: 'AT',
                phone: '821084349832',
                tpl_code: 'UN_5524',
                reqdate: '2026-11-16 10:07:59',
                sentdate: null,
                rslt: null,
                rslt_message: null,
                rsltdate: null,
                smid: null,
              }],
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ code: 0, list: [] }) };
      }
      if (String(url).includes('history/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 0,
            list: [
              { mid: '1505756651', reserve_state: '전송중', scnt: 1, fcnt: 0 },
              { mid: '1505756999', reserve_state: '전송완료', scnt: 0, fcnt: 1, fail_cnt: 1 },
            ],
          }),
        };
      }
      throw new Error('Unexpected URL: ' + url);
    },
  });

  const diagnostics = {};
  const checked = await wallet.reconcileDispatches('acad_1', { apikey: 'key', userid: 'uid' }, undefined, diagnostics);
  assert.equal(checked, 2);
  assert.match(diagnostics.quiz_queue_1, /큐 대기/);
  assert.match(diagnostics.quiz_batch_fail_1, /알리고 발송 실패/);
  const queueLogEntry = spy.entries.find(e => e.tag === '[Aligo] reconcile_detail' && e.payload.logId === 'quiz_queue_1');
  assert.ok(queueLogEntry);
  assert.equal(queueLogEntry.payload.msgid, 'Q1505756651_1');
  assert.equal(queueLogEntry.payload.aligoStatus, '2');
  assert.equal(queueLogEntry.payload.reserveState, '전송중');
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] reconcile_summary' && e.payload.pendingCount >= 1));
  const failUpdate = updates.find(u => u.id === 'quiz_batch_fail_1' && u.data.resultCode === 'FCNT');
  assert.ok(failUpdate);
});

test('classifyAligoSendResponse는 code=0이라도 fcnt>0·scnt=0이면 FAILED(FCNT)로 처리하고 resolveAligoTemplate은 불일치 시 list[0]을 쓰지 않는다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: {} },
    './portal-http': { need },
    './billing-policy': policy,
    'undici': { ProxyAgent: function () {}, fetch: null },
  }, {
    console: spy.logger,
    process: { env: { ALIGO_SYNC_TEMPLATE: 'true', ALIGO_API_KEY: 'k', ALIGO_USER_ID: 'u', ALIGO_SENDER_KEY: 's' } },
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        code: '0',
        list: [{ templtCode: 'OTHER_999', templtContent: '잘못된 템플릿', buttons: [{ name: '다른버튼' }] }],
      }),
    }),
  });

  const classified = wallet.classifyAligoSendResponse(true, {
    code: 0,
    message: '성공적으로 전송요청 하였습니다.',
    info: { mid: '150999', scnt: 0, fcnt: 1 },
  });
  assert.equal(classified.status, 'FAILED');
  assert.equal(classified.resultCode, 'FCNT');
  assert.equal(classified.providerId, null);

  const resolved = await wallet.resolveAligoTemplate('UN_5524', '안전한 기본 템플릿', '북퀴즈결과 확인');
  assert.equal(resolved.source, 'config_fallback');
  assert.equal(resolved.content, '안전한 기본 템플릿');
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] template_list_miss' && e.payload.tplCode === 'UN_5524'));
});

test('formatAligoFetchError는 중첩된 프록시 원인을 추출하고, ProxyAgent 싱글턴 재사용 및 heartinfo 캐시가 동작한다', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  let proxyConstructCount = 0;
  function FakeProxyAgent(url) {
    proxyConstructCount += 1;
    this.url = url;
  }
  let fetchCount = 0;
  let shouldFailHeartinfo = false;
  let heartinfoCallCount = 0;

  const envObj = {
    env: {
      FIXIE_URL: 'http://user:pass@velodrome.usefixie.com:80',
      ALIGO_ENABLED: 'true',
      ALIGO_API_KEY: 'test-key',
      ALIGO_USER_ID: 'test-user',
      ALIGO_SENDER_KEY: 'test-sender-key',
      ALIGO_SENDER: '01000000000',
    },
  };

  const fakeUndiciFetch = async (url) => {
    fetchCount += 1;
    if (String(url).includes('heartinfo')) {
      heartinfoCallCount += 1;
      if (shouldFailHeartinfo) {
        const inner = new Error('Proxy response (402) !== 200 when HTTP Tunneling');
        const mid = Object.assign(new Error('Request was cancelled.'), { cause: inner });
        throw Object.assign(new TypeError('fetch failed'), { cause: mid });
      }
      return { ok: true, status: 200, json: async () => ({ code: 0, message: '정상', list: { ALT_CNT: 123 } }) };
    }
    return { ok: true, status: 200, json: async () => ({ code: 0, list: [] }) };
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: {} },
    './portal-http': { need },
    './billing-policy': policy,
    'undici': { ProxyAgent: FakeProxyAgent, fetch: fakeUndiciFetch },
  }, { console: spy.logger, process: envObj, fetch: fakeUndiciFetch });

  // 1. ProxyAgent 싱글턴 재사용 검증
  await wallet.aligoRequest('history/list', { startdate: '20261214', enddate: '20261214' });
  await wallet.aligoRequest('history/list', { startdate: '20261214', enddate: '20261214' });
  assert.equal(fetchCount, 2);
  assert.equal(proxyConstructCount, 1);

  // 2. undici 2단계 중첩 에러 원인 추출 검증
  const nested402 = Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('Request was cancelled.'), {
      cause: new Error('Proxy response (402) !== 200 when HTTP Tunneling'),
    }),
  });
  const msg402 = wallet.formatAligoFetchError(nested402);
  assert.match(msg402, /Proxy response \(402\)/);
  assert.match(msg402, /Fixie/);

  const nested407 = Object.assign(new TypeError('fetch failed'), {
    cause: new Error('Proxy response (407) !== 200 when HTTP Tunneling'),
  });
  assert.match(wallet.formatAligoFetchError(nested407), /인증 정보/);

  // 3. dispatch_stats heartinfo 캐시 및 auto=1 폴링 절감 검증
  const db = {
    academy: { findUnique: async () => ({ id: 'acad-1', kakaoBalance: 8500 }) },
    aligoDispatchLog: { count: async () => 0, findMany: async () => [] },
  };
  let role = 'DIRECTOR';
  const dispatchView = loadTs('lib/dispatch-view.ts');
  const brand = loadTs('lib/portal-brand.ts', { './prisma': { prisma: db } });
  const handler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-brand': brand,
    '../lib/dispatch-view': dispatchView,
    '../lib/kakao-wallet': { ...wallet, reconcileDispatches: async () => 0 },
    '../lib/billing-policy': policy,
    '../lib/portal-http': {
      authenticate: async () => ({ id: 'u1', role, academyId: 'acad-1' }),
      staff: () => {},
      need,
      failure: (res, err) => res.status(err.status || 400).json({ error: err.message }),
    },
    'undici': { ProxyAgent: FakeProxyAgent, fetch: fakeUndiciFetch },
  }, { console: spy.logger, process: envObj, fetch: fakeUndiciFetch }).default;

  const callStats = async (params = {}) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    await handler({ method: 'GET', headers: { host: 'www.nanosbook.co.kr' }, query: { action: 'dispatch_stats', ...params } }, res);
    return res;
  };

  const r1 = await callStats();
  assert.equal(r1.data.connected, true);
  assert.equal(r1.data.remainingCount, undefined); // 원장은 remainingCount 비노출
  assert.equal(heartinfoCallCount, 1);

  // auto=1 폴링 및 MASTER 재조회 모두 캐시 히트(외부 호출 1회 유지), MASTER는 remainingCount 수신
  role = 'MASTER';
  const r2 = await callStats({ refresh: '1', auto: '1' });
  const r3 = await callStats();
  assert.equal(r2.data.remainingCount, 123);
  assert.equal(r3.data.remainingCount, 123);
  assert.equal(heartinfoCallCount, 1);

  // 별도 에러 상태에서 진짜 프록시 오류 메시지가 heartinfo_error와 aligoMessage에 남는지 확인
  shouldFailHeartinfo = true;
  const errHandler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-brand': brand,
    '../lib/dispatch-view': dispatchView,
    '../lib/kakao-wallet': { ...wallet, reconcileDispatches: async () => 0 },
    '../lib/billing-policy': policy,
    '../lib/portal-http': {
      authenticate: async () => ({ id: 'u2', role: 'MASTER', academyId: 'acad-1' }),
      staff: () => {},
      need,
      failure: (res, err) => res.status(err.status || 400).json({ error: err.message }),
    },
    'undici': { ProxyAgent: FakeProxyAgent, fetch: fakeUndiciFetch },
  }, { console: spy.logger, process: envObj, fetch: fakeUndiciFetch }).default;
  const errRes = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
  await errHandler({ method: 'GET', headers: { host: 'www.nanosbook.co.kr' }, query: { action: 'dispatch_stats' } }, errRes);
  assert.equal(errRes.data.connected, false);
  assert.match(errRes.data.aligoMessage, /Proxy response \(402\)/);
  assert.ok(spy.entries.some(e => e.tag === '[Aligo] heartinfo_error' && /Proxy response \(402\)/.test(e.payload.error)));
});

test('Fixie 90% 절감: 템플릿/heartinfo DB 캐시 히트 시 외부 호출 0회, 24시간 실패 유예 건 재조회 스킵', async () => {
  const spy = createLogSpy();
  const policy = loadTs('lib/billing-policy.ts');
  const settings = new Map();
  const envObj = {
    env: {
      FIXIE_URL: 'http://user:pass@velodrome.usefixie.com:80',
      ALIGO_ENABLED: 'true',
      ALIGO_API_KEY: 'test-key',
      ALIGO_USER_ID: 'test-user',
      ALIGO_SENDER_KEY: 'test-sender-key',
      ALIGO_SENDER: '01000000000',
    },
  };

  let templateFetchCalls = 0;
  let heartinfoFetchCalls = 0;
  let detailFetchCalls = 0;
  const recentGraceSentAt = new Date(Date.now() - 2 * 3600 * 1000);
  const expiredGraceSentAt = new Date(Date.now() - 25 * 3600 * 1000);

  const logRows = [
    {
      id: 'log_grace_recent',
      academyId: 'acad-1',
      status: 'ACCEPTED',
      providerId: '1001',
      recipientPhone: '01012345678',
      resultCode: 'N',
      resultMessage: '카카오톡 미사용자',
      fallbackId: null,
      debitAmount: 85,
      refundedAt: null,
      sentAt: recentGraceSentAt,
      checkedAt: new Date(Date.now() - 30 * 60 * 1000),
    },
    {
      id: 'log_grace_expired',
      academyId: 'acad-1',
      status: 'ACCEPTED',
      providerId: '1002',
      recipientPhone: '01099998888',
      resultCode: 'N',
      resultMessage: '카카오톡 미사용자',
      fallbackId: null,
      debitAmount: 85,
      refundedAt: null,
      sentAt: expiredGraceSentAt,
      checkedAt: new Date(Date.now() - 30 * 60 * 1000),
    },
  ];
  const updatedLogs = [];

  const db = {
    academy: {
      findUnique: async () => ({ id: 'acad-1', kakaoBalance: 8500 }),
      updateMany: async () => ({ count: 1 }),
    },
    kakaoLedger: { create: async () => ({}) },
    aligoDispatchLog: {
      count: async () => 0,
      findMany: async () => logRows,
      findUnique: async ({ where }) => logRows.find(r => r.id === where.id) || null,
      updateMany: async ({ where, data }) => {
        updatedLogs.push({ id: where.id, data });
        return { count: 1 };
      },
      update: async ({ where, data }) => {
        updatedLogs.push({ id: where.id, data });
        return {};
      },
    },
    portalSetting: {
      findUnique: async ({ where }) => settings.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const next = settings.has(where.key) ? { ...settings.get(where.key), ...update } : { ...create };
        settings.set(where.key, next);
        return next;
      },
    },
    $transaction: async fn => fn(db),
  };

  // DB에 2일 전 템플릿 및 1분 전 heartinfo 캐시가 이미 저장돼 있는 콜드스타트 시뮬레이션
  settings.set('aligo_template:TT_4291', {
    key: 'aligo_template:TT_4291',
    value: {
      content: 'DB 캐시 템플릿 본문',
      buttonName: '리포트 보기',
      emtitle: '',
      hasButtons: true,
      linkType: 'WL',
      linkTypeName: '웹링크',
      fetchedAt: Date.now() - 2 * 86400 * 1000,
    },
  });
  settings.set('aligo_heartinfo_cache', {
    key: 'aligo_heartinfo_cache',
    value: {
      connected: true,
      remainingCount: 777,
      aligoMessage: '정상',
      fetchedAt: Date.now() - 60 * 1000,
    },
  });

  const fakeFetch = async (url) => {
    const s = String(url);
    if (s.includes('template/list')) {
      templateFetchCalls += 1;
      return { ok: true, status: 200, json: async () => ({ code: 0, list: [] }) };
    }
    if (s.includes('heartinfo')) {
      heartinfoFetchCalls += 1;
      return { ok: true, status: 200, json: async () => ({ code: 0, message: '정상', list: { ALT_CNT: 888 } }) };
    }
    if (s.includes('history/detail')) {
      detailFetchCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: 0,
          list: [{ phone: '01099998888', msgid: 'M2', rslt: 'N', rslt_message: '카카오톡 미사용자', rsltdate: '2026-12-13 10:00:00', smid: '0' }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ code: 0, list: [] }) };
  };

  const wallet = loadTs('lib/kakao-wallet.ts', {
    './prisma': { prisma: db },
    './portal-http': { need },
    './billing-policy': policy,
    'undici': { ProxyAgent: function () {}, fetch: fakeFetch },
  }, { console: spy.logger, process: envObj, fetch: fakeFetch });

  // 1. 콜드스타트에서도 DB 템플릿 캐시 히트로 template/list 외부 호출 0회
  const tpl = await wallet.resolveAligoTemplate('TT_4291', 'fallback', '확인');
  assert.equal(tpl.content, 'DB 캐시 템플릿 본문');
  assert.equal(tpl.source, 'aligo_sync');
  assert.equal(templateFetchCalls, 0);

  // 2. reconcileDispatches는 24시간 이내 실패 유예 건(1001)을 건너뛰고 24시간 경과 건(1002)만 1회 조회
  const checked = await wallet.reconcileDispatches('acad-1', { apikey: 'k', userid: 'u' }, new Date());
  assert.equal(checked, 1);
  assert.equal(detailFetchCalls, 1);
  assert.ok(updatedLogs.some(u => u.id === 'log_grace_expired' && u.data.status === 'FAILED'));

  // 3. dispatch_stats 콜드스타트 시 DB heartinfo 캐시 히트로 heartinfo 호출 0회 -> MASTER 수동 refresh=1 때만 1회 호출
  const dispatchView = loadTs('lib/dispatch-view.ts');
  const brand = loadTs('lib/portal-brand.ts', { './prisma': { prisma: db } });
  const handler = loadTs('api/services.ts', {
    '../lib/prisma': { prisma: db },
    '../lib/portal-brand': brand,
    '../lib/dispatch-view': dispatchView,
    '../lib/kakao-wallet': { ...wallet, reconcileDispatches: async () => 0 },
    '../lib/billing-policy': policy,
    '../lib/portal-http': {
      authenticate: async () => ({ id: 'm1', role: 'MASTER', academyId: 'acad-1' }),
      staff: () => {},
      need,
      failure: (res, err) => res.status(err.status || 400).json({ error: err.message }),
    },
    'undici': { ProxyAgent: function () {}, fetch: fakeFetch },
  }, { console: spy.logger, process: envObj, fetch: fakeFetch }).default;

  const callStats = async (params = {}) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    await handler({ method: 'GET', headers: { host: 'www.nanosbook.co.kr' }, query: { action: 'dispatch_stats', ...params } }, res);
    return res;
  };

  const s1 = await callStats();
  assert.equal(s1.data.remainingCount, 777);
  assert.equal(heartinfoFetchCalls, 0);

  const s2 = await callStats({ refresh: '1' });
  assert.equal(s2.data.remainingCount, 888);
  assert.equal(heartinfoFetchCalls, 1);
});
