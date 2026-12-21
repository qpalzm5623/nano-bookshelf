import { restrictedMaster, brandAcademyIds, academyBrand } from '../lib/portal-brand';
import { dispatchDate, dispatchTemplate } from '../lib/dispatch-view';
import { prisma } from '../lib/prisma';
import {
  reserveDispatch,
  reportDispatchHistory,
  settleDispatch,
  reconcileDispatches,
  maskPhone,
  isTerminalFailedDispatch,
  normalizeAligoTemplate,
  resolveAligoTemplate,
  buildWebLinkButtonJson,
  classifyAligoSendResponse,
  formatAligoFetchError,
  type ResolvedAligoTemplate,
} from '../lib/kakao-wallet';
import { KAKAO_UNIT } from '../lib/billing-policy';
import { authenticate, staff, need, failure } from '../lib/portal-http';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ProxyAgent, fetch as undiciFetch } from 'undici';

const fixieUrl = process.env.FIXIE_URL;
const proxyDispatcher = fixieUrl ? new ProxyAgent(fixieUrl) : undefined;
const aligoFetch: typeof fetch = proxyDispatcher && typeof undiciFetch === 'function' ? (undiciFetch as unknown as typeof fetch) : fetch;

function describeAligoError(err: any): string {
  if (typeof formatAligoFetchError === 'function') return formatAligoFetchError(err);
  return String(err?.cause?.cause?.message || err?.cause?.message || err?.message || '알리고 API 통신 실패').slice(0, 180);
}

// 알리고 heartinfo 연동 상태/잔여 캐시 (DB 영속 캐시 + 마스터 수동 새로고침 위주 조회로 Fixie 프록시 소모 최소화)
const HEARTINFO_CACHE_KEY = 'aligo_heartinfo_cache';
const HEARTINFO_DB_SUCCESS_TTL_MS = 6 * 60 * 60 * 1000; // 정상 캐시 6시간
const HEARTINFO_DB_ERROR_TTL_MS = 10 * 60 * 1000; // 오류 캐시 10분
const HEARTINFO_MANUAL_COOLDOWN_MS = 15 * 1000; // 수동 새로고침 연타 방지 15초
type HeartInfoSnapshot = { connected: boolean; remainingCount: number | null; aligoMessage: string; fetchedAt: number };
let heartInfoCache: HeartInfoSnapshot | null = null;

async function readHeartInfoDbCache(): Promise<HeartInfoSnapshot | null> {
  try {
    if (typeof (prisma as any)?.portalSetting?.findUnique !== 'function') return null;
    const row = await prisma.portalSetting.findUnique({ where: { key: HEARTINFO_CACHE_KEY } });
    const v = row?.value as any;
    if (!v || !Number(v.fetchedAt)) return null;
    return {
      connected: Boolean(v.connected),
      remainingCount: v.remainingCount == null ? null : Number(v.remainingCount),
      aligoMessage: String(v.aligoMessage || ''),
      fetchedAt: Number(v.fetchedAt),
    };
  } catch {
    return null;
  }
}

async function writeHeartInfoDbCache(snapshot: HeartInfoSnapshot) {
  try {
    if (typeof (prisma as any)?.portalSetting?.upsert !== 'function') return;
    await prisma.portalSetting.upsert({
      where: { key: HEARTINFO_CACHE_KEY },
      update: { value: snapshot as any },
      create: { key: HEARTINFO_CACHE_KEY, scope: 'aligo_cache', value: snapshot as any },
    });
  } catch { /* DB 캐시 저장 실패 무시 */ }
}

// 운영 보안: 알리고 인증 정보는 하드코딩하지 않고 환경변수(Vercel Env/.env)에서만 주입합니다.
const ALIGO_API_KEY = process.env.ALIGO_API_KEY || '';
const ALIGO_USER_ID = process.env.ALIGO_USER_ID || '';
const ALIGO_SENDER_KEY = process.env.ALIGO_SENDER_KEY || '';
const ALIGO_SENDER = process.env.ALIGO_SENDER || '';
const ALIGO_CREDENTIALS = { apikey: ALIGO_API_KEY, userid: ALIGO_USER_ID, senderkey: ALIGO_SENDER_KEY };

function resolveTemplateWithCreds(tplCode: string, fallbackMessage: string, fallbackButtonName: string) {
  return resolveAligoTemplate(tplCode, fallbackMessage, fallbackButtonName, ALIGO_CREDENTIALS);
}

// 알리고 발송 로그 payload(buttonJson) 또는 메시지 본문에서 학부모 공개 리포트 URL을 추출합니다.
function extractDispatchReportUrl(payload: any, message?: string): string {
  try {
    const buttons = JSON.parse(payload?.buttonJson || '{}').button || [];
    for (const button of buttons) {
      for (const raw of [button?.linkM, button?.linkP, button?.linkMo, button?.linkPc]) {
        const href = String(raw || '').trim();
        if (/^https?:\/\//i.test(href)) return href;
      }
    }
  } catch (_) { /* 구형 버튼 JSON 파싱 실패 시 본문 URL fallback 사용 */ }
  const match = String(message || '').match(/https?:\/\/[^\s"'<>]+\/(?:quiz_result|portfolio_report|literacy_report)(?:\.html)?\?[^\s"'<>]+/i);
  return match ? match[0] : '';
}

async function ensureSufficientKakaoBalance(academyId: string) {
  const wallet = await prisma.academy.findUnique({ where: { id: academyId }, select: { kakaoBalance: true } });
  need((wallet?.kakaoBalance || 0) >= KAKAO_UNIT, '알리고 잔여 캐시를 확인해주세요.', 409);
}

function buildResolvedButtonJson(resolvedTpl: ResolvedAligoTemplate, targetUrl: string): string {
  return resolvedTpl.hasButtons
    ? buildWebLinkButtonJson(resolvedTpl.buttonName, targetUrl, resolvedTpl.linkType, resolvedTpl.linkTypeName)
    : '';
}

function buildPendingStatusDetail(row: any, diagnostics: Record<string, string>): string {
  if (!['ACCEPTED', 'UNKNOWN', 'SENDING'].includes(row.status)) return '';
  if (row.resultCode && row.resultCode !== '0' && row.resultMessage) return '';
  if (diagnostics[row.id]) return diagnostics[row.id];
  if (row.status === 'SENDING') return '알리고 발송 API 요청 처리 중';
  const ageMs = row.sentAt ? Date.now() - new Date(row.sentAt).getTime() : 0;
  return ageMs < 5 * 60000
    ? '알리고 결과 수신 대기 중 · 잠시 후 자동 확인'
    : '알리고 최종 결과 반영 대기 중 · 전송 결과 새로고침을 눌러 주세요';
}

// 1. 북퀴즈 이력/결과 알림톡 템플릿 코드 & 기본 템플릿 (버튼 라벨은 button_1로 전달)
const ALIGO_QUIZ_TEMPLATE_CODE = process.env.ALIGO_TEMPLATE_CODE || 'TT_4291';
const ALIGO_QUIZ_TEMPLATE = normalizeAligoTemplate(process.env.ALIGO_REPORT_TEMPLATE ||
  '#{학생명} 학생이\n#{활동일}에 \'#{도서명}\'을 읽고\n북퀴즈를 완료했어요!\n\n우리 아이의 독서 이해도를 확인해보세요~');

// 2. 독서 포트폴리오 알림톡 템플릿 코드 & 기본 템플릿
const ALIGO_PORTFOLIO_TEMPLATE_CODE = process.env.ALIGO_PORTFOLIO_TEMPLATE_CODE || 'TT_4290';
const ALIGO_PORTFOLIO_TEMPLATE = normalizeAligoTemplate(process.env.ALIGO_PORTFOLIO_TEMPLATE ||
  '#{학생명} 학생이\n#{시작일}부터 #{종료일}까지\n총 #{도서수}권의 책을 읽고 독서 활동을 완료했어요!\n\n차곡차곡 쌓인 우리 아이의 독서 성장 기록을 확인해보세요~');

// 3. 문해력 진단 결과 알림톡 템플릿 코드 & 기본 템플릿
const ALIGO_LITERACY_TEMPLATE_CODE = process.env.ALIGO_LITERACY_TEMPLATE_CODE || 'TT_4292';
const ALIGO_LITERACY_TEMPLATE = normalizeAligoTemplate(process.env.ALIGO_LITERACY_TEMPLATE ||
  '#{학생명} 학생이\n#{진단일}에 문해력 진단을 완료했어요!\n\n우리 아이의 글 읽기와 이해 능력은 어느 정도일까요?\n진단 결과를 확인해보세요~');

// 학부모 비로그인 열람용 HMAC 서명 토큰 생성 & 검증 (신규 발송분 180일 만료제 + 기존 카톡 발송 링크 하위 호환)
const PUBLIC_REPORT_TTL_DAYS = 180;

function getPublicReportSecret(): string {
  const secret = process.env.PORTAL_AUTH_SECRET || '';
  need(secret.length >= 32, '운영 서버 설정이 필요합니다.', 503);
  return secret;
}

function computeKstExpirySeconds(nowMs = Date.now(), ttlDays = PUBLIC_REPORT_TTL_DAYS): number {
  const kstDayIndex = Math.floor((nowMs + 9 * 3600000) / 86400000);
  return (kstDayIndex + ttlDays + 1) * 86400 - 9 * 3600;
}

function generatePublicToken(id: string, nowMs = Date.now()): string {
  const expB36 = computeKstExpirySeconds(nowMs).toString(36);
  const sig = createHmac('sha256', getPublicReportSecret()).update(`${id}:${expB36}`).digest('hex').slice(0, 24);
  return `${expB36}.${sig}`;
}

function verifyPublicToken(id: string, token: string, nowMs = Date.now()): boolean {
  try {
    const raw = String(token || '').trim();
    if (!raw) return false;
    const secret = getPublicReportSecret();
    if (raw.includes('.')) {
      const [expB36, sig, extra] = raw.split('.');
      if (extra || !expB36 || !sig || !/^[0-9a-z]{4,12}$/.test(expB36)) return false;
      const expSec = parseInt(expB36, 36);
      if (!Number.isFinite(expSec) || nowMs > expSec * 1000) return false;
      const expected = createHmac('sha256', secret).update(`${id}:${expB36}`).digest('hex').slice(0, 24);
      const a = Buffer.from(expected);
      const b = Buffer.from(sig);
      return a.length === b.length && timingSafeEqual(a, b);
    }
    // 기존에 카카오톡으로 이미 발송된 구형 24자 토큰도 끊김 없이 열람되도록 하위 호환 허용
    const legacyExpected = createHmac('sha256', secret).update(id).digest('hex').slice(0, 24);
    const a = Buffer.from(legacyExpected);
    const b = Buffer.from(raw);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// 24시간 형식 날짜시간 포맷터: "2026년 11월 09일 14:30"
function formatKstDateTime24(dateInput: any): string {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const kst = new Date(d.getTime() + 9 * 3600000);
  const yyyy = kst.getUTCFullYear();
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}년 ${mm}월 ${dd}일 ${hh}:${min}`;
}

function getBaseHost(req: any): string {
  const host = String(req.headers.host || '').trim();
  // 실운영 도메인이거나 Vercel 환경일 때 nanosbook.co.kr 기본 보장
  if (host.toLowerCase() === 'jd.nanosbook.co.kr') return 'https://jd.nanosbook.co.kr';
  if (host.includes('nanosbook.co.kr') || host.includes('vercel.app')) {
    return 'https://nanosbook.co.kr';
  }
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  return `${proto}://${host || 'nanosbook.co.kr'}`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const action = String(req.query.action || '');

  try {
    // -------------------------------------------------------------
    // 비로그인 학부모 전용 공개 리포트 열람 API
    // -------------------------------------------------------------
    if (action === 'public_quiz_result') {
      const id = String(req.query.id || '');
      const token = String(req.query.t || '');
      need(id && verifyPublicToken(id, token), '유효하지 않거나 만료된 리포트 링크입니다.', 403);

      const log = await prisma.quizAttempt.findUnique({
        where: { id },
        include: {
          member: { select: { id: true, name: true, school: true, grade: true, classGroup: { select: { name: true } }, academy: { select: { name: true } } } },
        },
      });
      need(log, '삭제되었거나 유효하지 않은 학습 리포트입니다.', 404);

      const book = await prisma.book.findFirst({
        where: { OR: [{ id: log.bookId }, { bookNo: log.bookId }] },
      });

      const details: any = log.answers || {};
      need(details.publicDisabled !== true && details.sharedYn !== false, '외부 공유가 종료된 학습 리포트입니다.', 403);
      const charSetting = await prisma.portalSetting.findUnique({ where: { key: 'character:' + log.memberId } });
      const charId = (charSetting?.value as any)?.characterId || 'nano';

      return res.json({
        attempt: {
          id: log.id,
          score: log.score,
          correctCount: log.correctCount || 0,
          totalQuestions: details.totalQuestions || (Array.isArray(details.quizResults) ? details.quizResults.length : 5),
          earnedPoints: log.score >= 60 ? Number((details && details.earnedPoints) || 0) : 0,
          completedDate: formatKstDateTime24(log.completedAt),
          characterId: charId,
          characterStage: 1,
        },
        book: {
          id: book?.bookNo || log.bookId,
          title: book?.title || '선택 도서',
          cover: book?.coverUrl || '',
          readingGenre: book?.subCategory === 'C' ? '비문학/정보글' : book?.subCategory === 'B' ? '인물 이야기' : '문학/이야기',
          grade: book?.grade || '',
          publisher: book?.publisher || '',
          author: book?.author || '',
        },
        student: {
          name: log.member.name,
          school: log.member.school || '',
          grade: log.member.grade || '',
          classGroup: log.member.classGroup?.name || '',
          academyName: log.member.academy?.name || '나노의책장',
        },
        quizResults: Array.isArray(details.quizResults) ? details.quizResults : [],
        worksheetAiResult: details.worksheetAiResult || null,
        // 첨삭이 삭제되어 '첨삭 전'으로 되돌아간 기록의 잔존 사진이 학부모 카톡 리포트에 노출되지 않도록 차단합니다.
        worksheetPhotos: (details.worksheetAiResult || String(details.reviewed || '').includes('완료')) && Array.isArray(details.worksheetPhotos)
          ? details.worksheetPhotos
          : [],
        thoughtQuestion: details.thoughtHidden ? '' : (details.thoughtQuestion || ''),
        thoughtAnswer: details.thoughtHidden ? '' : (log.thinkReply || ''),
        thoughtPhoto: details.thoughtHidden ? '' : (typeof details.thoughtPhoto === 'string' ? details.thoughtPhoto : ''),
        thoughtMode: details.thoughtPhoto ? 'photo' : 'typing',
        // 생각 담기(thoughtHidden)와 지도 코멘트(commentHidden)를 독립 제어합니다.
        // 구형 기록(commentHidden 미저장)은 기존 정책대로 thoughtHidden 값을 따릅니다.
        comment: (typeof details.commentHidden === 'boolean' ? details.commentHidden : details.thoughtHidden === true)
          ? ''
          : (details.thoughtTeacherComment || (!details.worksheetAiResult && !(Array.isArray(details.worksheetPhotos) && details.worksheetPhotos.length > 0) ? (details.comment || '') : '')),
      });
    }

    if (action === 'public_portfolio') {
      const pfId = String(req.query.pf || '');
      const token = String(req.query.t || '');
      need(pfId && verifyPublicToken(pfId, token), '유효하지 않거나 만료된 포트폴리오 링크입니다.', 403);

      const row = await prisma.portalSetting.findUnique({ where: { key: pfId } });
      need(row, '포트폴리오를 찾을 수 없습니다.', 404);
      const val = row.value as any;
      need(val?.publicDisabled !== true && val?.sharedYn !== false, '외부 공유가 종료된 포트폴리오입니다.', 403);

      const member = val.memberId
        ? await prisma.member.findUnique({ where: { id: val.memberId }, select: { school: true, grade: true, teacherName: true, classGroupId: true, classGroup: { select: { name: true } }, academy: { select: { name: true } } } })
        : null;

      // 학생 개별 teacherName이 비어 있거나 '미지정'이면 소속 학급 메타(class_meta:<classGroupId>)의 담당 교사로 보강
      const pickValidTeacher = (raw: any): string => {
        const s = typeof raw === 'string' ? raw.trim() : '';
        return s && s !== '미지정' && s !== '-' ? s : '';
      };
      let resolvedTeacher = pickValidTeacher(member?.teacherName);
      if (!resolvedTeacher && member?.classGroupId) {
        const classMeta = await prisma.portalSetting.findUnique({ where: { key: 'class_meta:' + member.classGroupId } });
        resolvedTeacher = pickValidTeacher((classMeta?.value as any)?.teacher);
      }
      if (!resolvedTeacher) {
        resolvedTeacher = pickValidTeacher(val.teacher);
      }

      return res.json({
        portfolio: {
          id: row.key,
          name: val.name,
          academyName: member?.academy?.name || '나노의책장',
          school: member?.school || val.school || '',
          grade: member?.grade || val.grade || '',
          classGroup: member?.classGroup?.name || val.classGroup || '',
          teacher: resolvedTeacher,
          issueDate: val.issueDate || formatKstDateTime24(val.createdAt || row.updatedAt),
          period: val.period || '',
          from: val.from || '',
          to: val.to || '',
          bookCount: Array.isArray(val.books) ? val.books.length : (val.bookCount || 0),
          quizAvg: val.quizAvg ?? null,
          books: val.books || [],
          aiInsights: val.aiInsights || val.insights || [],
          aiComments: val.aiComments || [],
          teacherNote: val.teacherNote || '',
          aiTeacherNote: val.aiTeacherNote || '',
          commentSource: val.commentSource || '',
          comment: val.comment || val.aiTeacherNote || val.teacherNote || '',
        },
      });
    }

    // -------------------------------------------------------------
    // 관리자/교사 전용: 알림톡 발송 및 미리보기 API
    // -------------------------------------------------------------
    const user = await authenticate(req);
    staff(user);

    const aligoReady = process.env.ALIGO_ENABLED !== 'false' && Boolean(ALIGO_API_KEY && ALIGO_USER_ID && ALIGO_SENDER_KEY && ALIGO_SENDER);
    if (req.method === 'GET') {
      if (action === 'dispatch_stats') {
        const isAutoPoll = String(req.query.auto || '') === '1';
        const isManualRefresh = String(req.query.refresh || '') === '1' && !isAutoPoll;
        // 일반 화면 진입은 최근 10분 이내 확인된 미확정 건을 재조회하지 않고, 수동/1회 자동 폴링만 10초 쿨다운으로 확인합니다.
        const refreshCutoff = (isAutoPoll || isManualRefresh)
          ? new Date(Date.now() - 10 * 1000)
          : new Date(Date.now() - 10 * 60 * 1000);
        const pendingDiagnostics: Record<string, string> = {};
        const checkAligoHeartInfo = async (includeRemaining: boolean) => {
          const now = Date.now();
          let cached = heartInfoCache || await readHeartInfoDbCache();
          if (cached) {
            heartInfoCache = cached;
            const age = now - cached.fetchedAt;
            const ttl = cached.connected ? HEARTINFO_DB_SUCCESS_TTL_MS : HEARTINFO_DB_ERROR_TTL_MS;
            const allowManualBypass = includeRemaining && isManualRefresh && age >= HEARTINFO_MANUAL_COOLDOWN_MS;
            // 자동 폴링이거나 원장/JD조회(잔여건수 불필요)인 경우 캐시가 있으면 Fixie를 호출하지 않습니다.
            const passiveReuse = isAutoPoll || !includeRemaining;
            if (!allowManualBypass && (passiveReuse || age < ttl)) {
              return {
                connected: cached.connected,
                remainingCount: includeRemaining ? cached.remainingCount : null,
                aligoMessage: cached.aligoMessage,
              };
            }
          }
          let connected = false;
          let rawRemainingCount: number | null = null;
          let aligoMessage = '';
          if (!ALIGO_API_KEY || !ALIGO_USER_ID) {
            aligoMessage = '알리고 환경변수 미설정';
          } else {
            try {
              const options: any = { method: 'POST', body: new URLSearchParams({ apikey: ALIGO_API_KEY, userid: ALIGO_USER_ID }), signal: AbortSignal.timeout(8000) };
              if (proxyDispatcher) options.dispatcher = proxyDispatcher;
              const response = await aligoFetch('https://kakaoapi.aligo.in/akv10/heartinfo/', options);
              const result: any = await response.json();
              connected = response.ok && Number(result.code ?? result.result_code ?? -1) >= 0;
              aligoMessage = String(result.message || '').trim();
              const raw = result.list?.ALT_CNT ?? result.ALT_CNT;
              if (connected && raw != null && Number.isSafeInteger(Number(raw)) && Number(raw) >= 0) {
                rawRemainingCount = Number(raw);
              }
            } catch (err: any) {
              /* 조회 실패 시 임의의 잔액을 표시하지 않고 실제 프록시/네트워크 오류 사유만 기록합니다. */
              aligoMessage = describeAligoError(err);
              console.error('[Aligo] heartinfo_error', { error: aligoMessage, hasProxy: Boolean(proxyDispatcher) });
            }
          }
          const snapshot: HeartInfoSnapshot = { connected, remainingCount: rawRemainingCount, aligoMessage, fetchedAt: Date.now() };
          heartInfoCache = snapshot;
          await writeHeartInfoDbCache(snapshot);
          return { connected, remainingCount: includeRemaining ? rawRemainingCount : null, aligoMessage };
        };

        if (restrictedMaster(user)) {
          const ids = await brandAcademyIds('JD');
          // JD 전용 마스터도 JD 소속 학원 발송 건의 실시간 결과 동기화 및 실제 알리고 연동 상태를 확인합니다(본사 잔액은 비노출).
          const [reconciledCount, aligoStatus] = await Promise.all([
            ALIGO_API_KEY && ALIGO_USER_ID && ids.length > 0
              ? reconcileDispatches(ids, { apikey: ALIGO_API_KEY, userid: ALIGO_USER_ID }, refreshCutoff, pendingDiagnostics)
              : Promise.resolve(0),
            checkAligoHeartInfo(false),
          ]);
          const where = { academyId: { in: ids } };
          const month = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);
          const [total, monthly, success, failed, logs] = ids.length > 0
            ? await Promise.all([
                prisma.aligoDispatchLog.count({ where }),
                prisma.aligoDispatchLog.count({ where: { ...where, sentAt: { gte: new Date(month + '-01T00:00:00+09:00') } } }),
                prisma.aligoDispatchLog.count({ where: { ...where, status: { in: ['SUCCESS', 'SMS_FALLBACK'] } } }),
                prisma.aligoDispatchLog.count({ where: { ...where, status: 'FAILED' } }),
                prisma.aligoDispatchLog.findMany({ where, include: { academy: { select: { code: true, name: true } } }, orderBy: { sentAt: 'desc' }, take: 1000 }),
              ])
            : [0, 0, 0, 0, [] as any[]];
          const items = logs.map(d => ({ id: d.id, datetime: dispatchDate(d.sentAt), date: dispatchDate(d.sentAt), sentAtIso: d.sentAt ? new Date(d.sentAt).toISOString() : '', academyId: d.academy?.code || '', academyName: d.academy?.name || '삭제된 학원', ...dispatchTemplate(d.id, d.templateCode), className: d.className || '', studentName: d.studentName || '', receiverName: d.studentName ? `${d.studentName} / ${d.recipientName} (학부모)` : d.recipientName, receiverPhone: d.recipientPhone, receiver: d.recipientName, summary: d.message, reportUrl: extractDispatchReportUrl(d.payload, d.message), status: d.status, providerId: d.providerId || '', code: d.resultCode || '', resultMessage: d.resultMessage || '', statusDetail: buildPendingStatusDetail(d, pendingDiagnostics), canRetry: false }));
          console[aligoStatus.connected ? 'info' : 'warn']('[Aligo] dispatch_stats', { role: 'JD_MASTER', academyCount: ids.length, reconciledCount, total, success, failed, connected: aligoStatus.connected, aligoMessage: aligoStatus.aligoMessage });
          return res.json({ items, total, monthly, success, failed, pending: total - success - failed, connected: aligoStatus.connected, aligoMessage: aligoStatus.aligoMessage, cashManagedByHq: true, readOnly: true });
        }

        const reconciledCount = ALIGO_API_KEY && ALIGO_USER_ID
          ? await reconcileDispatches(
              user.role === 'MASTER' ? undefined : user.academyId,
              { apikey: ALIGO_API_KEY, userid: ALIGO_USER_ID },
              refreshCutoff,
              pendingDiagnostics
            )
          : 0;
        const wallet = await prisma.academy.findUnique({ where: { id: user.academyId } });
        const where = user.role === 'MASTER' ? {} : { academyId: user.academyId };
        const month = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);
        const [total, monthly, success, failed] = await Promise.all([
          prisma.aligoDispatchLog.count({ where }),
          prisma.aligoDispatchLog.count({ where: { ...where, sentAt: { gte: new Date(month + '-01T00:00:00+09:00') } } }),
          prisma.aligoDispatchLog.count({ where: { ...where, status: { in: ['SUCCESS', 'SMS_FALLBACK'] } } }),
          prisma.aligoDispatchLog.count({ where: { ...where, status: 'FAILED' } }),
        ]);
        // 전체 집계 KPI는 위 count 쿼리로 정확히 유지하고, 목록 행은 최신 1,000건으로 제한해 피크 시 응답 크기를 보호합니다.
        const logs = await prisma.aligoDispatchLog.findMany({ where, include: { academy: { select: { code: true, name: true } } }, orderBy: { sentAt: 'desc' }, take: 1000 });
        const items = logs.map(d => ({ id: d.id, datetime: dispatchDate(d.sentAt), date: dispatchDate(d.sentAt), sentAtIso: d.sentAt ? new Date(d.sentAt).toISOString() : '', academyId: d.academy?.code || '', academyName: d.academy?.name || '삭제된 학원', ...dispatchTemplate(d.id, d.templateCode), className: d.className || '', studentName: d.studentName || '', receiverName: d.studentName ? `${d.studentName} / ${d.recipientName} (학부모)` : d.recipientName, receiverPhone: d.recipientPhone, receiver: d.recipientName, summary: d.message, reportUrl: extractDispatchReportUrl(d.payload, d.message), status: d.status, providerId: d.providerId || '', code: d.resultCode || '', resultMessage: d.resultMessage || '', statusDetail: buildPendingStatusDetail(d, pendingDiagnostics), canRetry: d.status === 'FAILED' && !!d.payload && !!d.memberId }));
        const { connected, remainingCount, aligoMessage } = await checkAligoHeartInfo(user.role === 'MASTER');
        console[connected ? 'info' : 'warn']('[Aligo] dispatch_stats', { role: user.role, academyId: user.academyId, reconciledCount, total, success, failed, connected, aligoMessage, remainingCount });
        return res.json({ items, total, monthly, success, failed, pending: total - success - failed, connected, aligoMessage, balance: (wallet?.kakaoBalance || 0) / 10, walletCount: Math.floor((wallet?.kakaoBalance || 0) / KAKAO_UNIT),
          ...(user.role === 'MASTER' ? { remainingCount, estimatedCash: remainingCount == null ? null : remainingCount * 6.5, unitCost: 6.5 } : {}) });
      }
      return res.json({ aligoReady });
    }

    need(aligoReady, '알림톡 운영 설정(API Key, 발신번호 등)이 완료되지 않았습니다.', 503);
    const body = req.body || {};
    console.info('[Aligo] request', { action: body.action || action, type: body.type || 'quiz', userId: user.id, academyId: user.academyId, role: user.role });
    if (body.action === 'retry') {
      const previous = await prisma.aligoDispatchLog.findFirst({ where: { id: String(body.id || ''), ...(user.role === 'MASTER' ? {} : { academyId: user.academyId }) } });
      need(previous && isTerminalFailedDispatch(previous) && previous.memberId && previous.payload, '재발송 가능한 실패 이력이 아닙니다.', 409);
      await ensureSufficientKakaoBalance(previous.academyId!);
      const member = await prisma.member.findFirst({ where: { id: previous.memberId, academyId: previous.academyId!, status: 'APPROVED' } });
      need(member && member.reportYn && member.parentPhone?.replace(/\D/g, '') === previous.recipientPhone.replace(/\D/g, ''), '현재 보호자 연락처와 발송 동의를 확인해 주세요.');
      const payload = previous.payload as any;
      const syncedTpl = await resolveTemplateWithCreds(previous.templateCode, previous.message, '');
      let retryMessage = previous.message;
      // 과거 템플릿 불일치 실패 건에서 본문 하단에 버튼 라벨("[...]")이 잘못 섞인 경우 자동 정리합니다.
      if (syncedTpl.source === 'aligo_sync' && syncedTpl.buttonName) {
        const trailingBtnSuffix = `\n\n[${syncedTpl.buttonName}]`;
        if (retryMessage.endsWith(trailingBtnSuffix) && !syncedTpl.content.trimEnd().endsWith(`[${syncedTpl.buttonName}]`)) {
          retryMessage = retryMessage.slice(0, -trailingBtnSuffix.length);
        }
      }
      const id = 'retry_' + createHash('sha256').update(previous.id).digest('hex');
      const reserved = await reserveDispatch({ id, academyId: previous.academyId, recipientName: previous.recipientName, recipientPhone: previous.recipientPhone, templateCode: previous.templateCode, message: retryMessage }, member, payload, previous.id);
      if (reserved.duplicate) return duplicateResponse(res, reserved.log, 'retry');
      return dispatchAligo(id, previous.recipientPhone, member.name, payload.subject, retryMessage, previous.templateCode, payload.buttonJson, res, { emtitle: payload.emtitle || syncedTpl.emtitle || '', templateSource: syncedTpl.source });
    }
    const type = String(body.type || 'quiz'); // 'quiz' | 'portfolio' | 'literacy'

    const baseHost = getBaseHost(req);

    // =============================================================
    // 1. 북퀴즈 이력/결과 알림톡
    // =============================================================
    if (type === 'quiz') {
      const log = await prisma.quizAttempt.findFirst({
        where: { id: body.logId || '', ...(user.role === 'MASTER' ? {} : { member: { academyId: user.academyId } }) },
        include: { member: true },
      });
      need(log, '학습 기록을 찾을 수 없습니다.', 404);
      await ensureSufficientKakaoBalance(log.member.academyId);
      need(log.member.reportYn && log.member.parentPhone, '학부모 연락처와 리포트 발송 동의를 확인해 주세요.');

      const book = await prisma.book.findFirst({
        where: { OR: [{ id: log.bookId }, { bookNo: log.bookId }] },
      });

      const phone = log.member.parentPhone!.replace(/\D/g, '');
      need(/^0\d{8,10}$/.test(phone), '학부모 연락처 형식을 확인해 주세요.');

      const token = generatePublicToken(log.id);
      const targetUrl = `${await academyBrand(log.member.academyId) === 'JD' ? 'https://jd.nanosbook.co.kr' : baseHost === 'https://jd.nanosbook.co.kr' ? 'https://nanosbook.co.kr' : baseHost}/quiz_result.html?id=${encodeURIComponent(log.id)}&t=${token}`;
      const activityDate = formatKstDateTime24(log.completedAt);

      const resolvedTpl = await resolveTemplateWithCreds(ALIGO_QUIZ_TEMPLATE_CODE, ALIGO_QUIZ_TEMPLATE, '북퀴즈결과 확인');
      const substitutions: Record<string, string> = {
        '학생명': log.member.name,
        '원생명': log.member.name,
        '이름': log.member.name,
        '활동일': activityDate,
        '완료일': activityDate,
        '도서명': book?.title || '선택 도서',
        '점수': String(log.score ?? ''),
        '링크': targetUrl,
      };

      const message = resolvedTpl.content.replace(/#\{([^}]+)\}/g, (_, key) => substitutions[key] ?? '');
      const buttonJson = buildResolvedButtonJson(resolvedTpl, targetUrl);

      const reportKey = 'quiz:' + log.id;
      const history = await reportDispatchHistory(log.member.academyId, log.member.id, reportKey);
      const attemptNumber = body.action === 'preview' ? history.attemptNumber : Number(body.attemptNumber || 1);
      const fingerprintParts = [log.id, phone, message, ALIGO_QUIZ_TEMPLATE_CODE];
      if (attemptNumber > 1) fingerprintParts.push(String(attemptNumber));
      const fingerprint = createHash('sha256').update(JSON.stringify(fingerprintParts)).digest('hex');

      if (body.action === 'preview') {
        console.info('[Aligo] preview', { type: 'quiz', refId: log.id, tplCode: ALIGO_QUIZ_TEMPLATE_CODE, recipient: maskPhone(phone), messageLength: message.length });
        return res.json({
          message,
          recipient: phone,
          name: log.member.parentName || (log.member.name + ' 보호자'),
          targetUrl,
          fingerprint,
          ...history,
        });
      }

      need(Number.isInteger(attemptNumber) && attemptNumber >= 1 && attemptNumber <= 3, '동일 리포트는 최대 3회까지 발송할 수 있습니다.', 409);
      need(body.action === 'send' && body.fingerprint === fingerprint, '발송 전 최신 리포트 내용을 확인해 주세요.', 409);
      const id = 'quiz_' + fingerprint;
      const existing = await prisma.aligoDispatchLog.findUnique({ where: { id } });
      if (existing && !isTerminalFailedDispatch(existing)) return duplicateResponse(res, existing, 'quiz');
      if (existing) {
        console.info('[Aligo] retry_failed_dispatch', { type: 'quiz', logId: id, previousProviderId: existing.providerId || null, previousResultCode: existing.resultCode || null });
      }

      const reserved = await reserveDispatch({ id, academyId: log.member.academyId, recipientName: log.member.parentName || log.member.name, recipientPhone: phone, templateCode: ALIGO_QUIZ_TEMPLATE_CODE, message }, log.member, { buttonJson, reportKey, attemptNumber, emtitle: resolvedTpl.emtitle, subject: '북퀴즈 결과 리포트' });
      if (reserved.duplicate) return duplicateResponse(res, reserved.log, 'quiz');

      return await dispatchAligo(id, phone, log.member.name, '북퀴즈 결과 리포트', message, ALIGO_QUIZ_TEMPLATE_CODE, buttonJson, res, { emtitle: resolvedTpl.emtitle, templateSource: resolvedTpl.source });
    }

    // =============================================================
    // 2. 독서 포트폴리오 알림톡
    // =============================================================
    if (type === 'portfolio') {
      const pfId = String(body.pfId || '').trim();
      need(pfId, '포트폴리오 ID를 확인해 주세요.');

      const row = await prisma.portalSetting.findUnique({ where: { key: pfId } });
      need(row, '포트폴리오 정보를 찾을 수 없습니다.', 404);
      const pfData = row.value as any;

      const student = await prisma.member.findFirst({
        where: { id: pfData.memberId, ...(user.role === 'MASTER' ? {} : { academyId: user.academyId }) },
      });
      need(student, '원생 정보를 찾을 수 없습니다.', 404);
      await ensureSufficientKakaoBalance(student.academyId);
      need(student.reportYn && student.parentPhone, '학부모 연락처와 포트폴리오 발송 동의를 확인해 주세요.');

      const phone = student.parentPhone!.replace(/\D/g, '');
      need(/^0\d{8,10}$/.test(phone), '학부모 연락처 형식을 확인해 주세요.');

      const token = generatePublicToken(pfId);
      const targetUrl = `${await academyBrand(student.academyId) === 'JD' ? 'https://jd.nanosbook.co.kr' : baseHost === 'https://jd.nanosbook.co.kr' ? 'https://nanosbook.co.kr' : baseHost}/portfolio_report.html?pf=${encodeURIComponent(pfId)}&t=${token}`;
      const bookCount = Array.isArray(pfData.books) ? pfData.books.length : (pfData.bookCount || 0);

      const resolvedTpl = await resolveTemplateWithCreds(ALIGO_PORTFOLIO_TEMPLATE_CODE, ALIGO_PORTFOLIO_TEMPLATE, '포트폴리오 확인');
      const substitutions: Record<string, string> = {
        '학생명': student.name,
        '원생명': student.name,
        '시작일': pfData.from || '기간 시작일',
        '종료일': pfData.to || '기간 종료일',
        '도서수': String(bookCount),
        '권수': String(bookCount),
        '링크': targetUrl,
      };

      const message = resolvedTpl.content.replace(/#\{([^}]+)\}/g, (_, key) => substitutions[key] ?? '');
      const buttonJson = buildResolvedButtonJson(resolvedTpl, targetUrl);

      const reportKey = 'portfolio:' + pfId;
      const history = await reportDispatchHistory(student.academyId, student.id, reportKey);
      const attemptNumber = body.action === 'preview' ? history.attemptNumber : Number(body.attemptNumber || 1);
      const fingerprintParts = [pfId, phone, message, ALIGO_PORTFOLIO_TEMPLATE_CODE];
      if (attemptNumber > 1) fingerprintParts.push(String(attemptNumber));
      const fingerprint = createHash('sha256').update(JSON.stringify(fingerprintParts)).digest('hex');

      if (body.action === 'preview') {
        console.info('[Aligo] preview', { type: 'portfolio', refId: pfId, tplCode: ALIGO_PORTFOLIO_TEMPLATE_CODE, recipient: maskPhone(phone), messageLength: message.length });
        return res.json({
          message,
          recipient: phone,
          name: student.parentName || (student.name + ' 보호자'),
          targetUrl,
          fingerprint,
          ...history,
        });
      }

      need(Number.isInteger(attemptNumber) && attemptNumber >= 1 && attemptNumber <= 3, '동일 리포트는 최대 3회까지 발송할 수 있습니다.', 409);
      need(body.action === 'send' && body.fingerprint === fingerprint, '발송 전 최신 포트폴리오 내용을 확인해 주세요.', 409);
      const id = 'pf_' + fingerprint;
      const existing = await prisma.aligoDispatchLog.findUnique({ where: { id } });
      if (existing && !isTerminalFailedDispatch(existing)) return duplicateResponse(res, existing, 'portfolio');
      if (existing) {
        console.info('[Aligo] retry_failed_dispatch', { type: 'portfolio', logId: id, previousProviderId: existing.providerId || null, previousResultCode: existing.resultCode || null });
      }

      const reserved = await reserveDispatch({ id, academyId: student.academyId, recipientName: student.parentName || student.name, recipientPhone: phone, templateCode: ALIGO_PORTFOLIO_TEMPLATE_CODE, message }, student, { buttonJson, reportKey, attemptNumber, emtitle: resolvedTpl.emtitle, subject: '독서 성장 포트폴리오' });
      if (reserved.duplicate) return duplicateResponse(res, reserved.log, 'portfolio');

      return await dispatchAligo(id, phone, student.name, '독서 성장 포트폴리오', message, ALIGO_PORTFOLIO_TEMPLATE_CODE, buttonJson, res, { emtitle: resolvedTpl.emtitle, templateSource: resolvedTpl.source });
    }

    // =============================================================
    // 3. 문해력 진단 결과 알림톡
    // =============================================================
    if (type === 'literacy') {
      const recordId = String(body.recordId || '').trim();
      need(recordId, '문해력 진단 ID를 확인해 주세요.');

      const recordRow = await prisma.portalSetting.findUnique({ where: { key: 'literacy_result:' + recordId } });
      need(recordRow, '문해력 결과지를 찾을 수 없습니다.', 404);
      const record = recordRow.value as any;

      const member = await prisma.member.findFirst({
        where: { id: record.memberId, ...(user.role === 'MASTER' ? {} : { academyId: user.academyId }) },
      });
      need(member, '원생 정보를 찾을 수 없습니다.', 404);
      await ensureSufficientKakaoBalance(member.academyId);
      need(member.reportYn && member.parentPhone, '학부모 연락처와 진단 결과 발송 동의를 확인해 주세요.');

      const phone = member.parentPhone!.replace(/\D/g, '');
      need(/^0\d{8,10}$/.test(phone), '학부모 연락처 형식을 확인해 주세요.');

      const token = generatePublicToken(recordId);
      const targetUrl = `${await academyBrand(member.academyId) === 'JD' ? 'https://jd.nanosbook.co.kr' : baseHost === 'https://jd.nanosbook.co.kr' ? 'https://nanosbook.co.kr' : baseHost}/literacy_report.html?r=${encodeURIComponent(recordId)}&t=${token}`;
      const diagDate = formatKstDateTime24(record.finishedAt);

      const resolvedTpl = await resolveTemplateWithCreds(ALIGO_LITERACY_TEMPLATE_CODE, ALIGO_LITERACY_TEMPLATE, '진단 결과 확인');
      const substitutions: Record<string, string> = {
        '학생명': member.name,
        '원생명': member.name,
        '진단일': diagDate,
        '링크': targetUrl,
      };

      const message = resolvedTpl.content.replace(/#\{([^}]+)\}/g, (_, key) => substitutions[key] ?? '');
      const buttonJson = buildResolvedButtonJson(resolvedTpl, targetUrl);

      const reportKey = 'literacy:' + recordId;
      const history = await reportDispatchHistory(member.academyId, member.id, reportKey);
      const attemptNumber = body.action === 'preview' ? history.attemptNumber : Number(body.attemptNumber || 1);
      const fingerprintParts = [recordId, phone, message, ALIGO_LITERACY_TEMPLATE_CODE];
      if (attemptNumber > 1) fingerprintParts.push(String(attemptNumber));
      const fingerprint = createHash('sha256').update(JSON.stringify(fingerprintParts)).digest('hex');

      if (body.action === 'preview') {
        console.info('[Aligo] preview', { type: 'literacy', refId: recordId, tplCode: ALIGO_LITERACY_TEMPLATE_CODE, recipient: maskPhone(phone), messageLength: message.length });
        return res.json({
          message,
          recipient: phone,
          name: member.parentName || (member.name + ' 보호자'),
          targetUrl,
          fingerprint,
          ...history,
        });
      }

      need(Number.isInteger(attemptNumber) && attemptNumber >= 1 && attemptNumber <= 3, '동일 리포트는 최대 3회까지 발송할 수 있습니다.', 409);
      need(body.action === 'send' && body.fingerprint === fingerprint, '발송 전 최신 진단 결과 내용을 확인해 주세요.', 409);
      const id = 'lit_' + fingerprint;
      const existing = await prisma.aligoDispatchLog.findUnique({ where: { id } });
      if (existing && !isTerminalFailedDispatch(existing)) return duplicateResponse(res, existing, 'literacy');
      if (existing) {
        console.info('[Aligo] retry_failed_dispatch', { type: 'literacy', logId: id, previousProviderId: existing.providerId || null, previousResultCode: existing.resultCode || null });
      }

      const reserved = await reserveDispatch({ id, academyId: member.academyId, recipientName: member.parentName || member.name, recipientPhone: phone, templateCode: ALIGO_LITERACY_TEMPLATE_CODE, message }, member, { buttonJson, reportKey, attemptNumber, emtitle: resolvedTpl.emtitle, subject: '문해력 진단 결과지' });
      if (reserved.duplicate) return duplicateResponse(res, reserved.log, 'literacy');

      return await dispatchAligo(id, phone, member.name, '문해력 진단 결과지', message, ALIGO_LITERACY_TEMPLATE_CODE, buttonJson, res, { emtitle: resolvedTpl.emtitle, templateSource: resolvedTpl.source });
    }

    throw new Error('지원하지 않는 알림톡 유형입니다.');
  } catch (error: any) {
    if (error && typeof error === 'object' && 'status' in error) {
      console.warn('[Services] request_rejected', { action: String(req.query?.action || req.body?.action || ''), status: error.status, message: error.message });
    }
    return failure(res, error);
  }
}

function duplicateResponse(res: any, existing: any, type: string) {
  console.warn('[Aligo] duplicate_skipped', {
    type,
    logId: existing.id,
    status: existing.status,
    providerId: existing.providerId || null,
    resultCode: existing.resultCode || null,
    resultMessage: existing.resultMessage || null,
  });
  return res.json({
    status: existing.status,
    duplicate: true,
    providerId: existing.providerId || null,
    resultCode: existing.resultCode || null,
    resultMessage: existing.resultMessage || null,
  });
}

async function dispatchAligo(
  logId: string,
  phone: string,
  recvName: string,
  subject: string,
  message: string,
  tplCode: string,
  buttonJson: string,
  res: any,
  meta?: { emtitle?: string; templateSource?: string }
) {
  try {
    const rawFields: Record<string, string> = {
      apikey: ALIGO_API_KEY,
      userid: ALIGO_USER_ID,
      senderkey: ALIGO_SENDER_KEY,
      tpl_code: tplCode,
      sender: ALIGO_SENDER,
      receiver_1: phone,
      recvname_1: recvName,
      subject_1: subject,
      message_1: message,
    };
    if (buttonJson) rawFields.button_1 = buttonJson;
    if (meta?.emtitle) rawFields.emtitle_1 = meta.emtitle;
    const fields = new URLSearchParams(rawFields);

    const fetchOptions: any = { method: 'POST', body: fields, signal: AbortSignal.timeout(12000) };
    if (proxyDispatcher) fetchOptions.dispatcher = proxyDispatcher;

    console.info('[Aligo] send_request', {
      logId,
      tplCode,
      templateSource: meta?.templateSource || 'unknown',
      recipient: maskPhone(phone),
      hasProxy: Boolean(proxyDispatcher),
      messageLength: message.length,
      lineCount: message.split('\n').length,
      endsWithBracket: /\n\[[^\]]+\]\s*$/.test(message),
      hasButton: Boolean(buttonJson),
      hasEmtitle: Boolean(meta?.emtitle),
    });

    const response = await aligoFetch('https://kakaoapi.aligo.in/akv10/alimtalk/send/', fetchOptions);
    const result: any = await response.json();
    const { status, providerId, resultCode, resultMessage } = classifyAligoSendResponse(response.ok, result);

    console[status === 'ACCEPTED' ? 'info' : 'warn']('[Aligo] send_response', {
      logId,
      tplCode,
      httpStatus: response.status,
      ok: response.ok,
      status,
      code: resultCode,
      message: resultMessage,
      providerId,
      infoType: result?.info?.type ?? null,
      scnt: result?.info?.scnt ?? null,
      fcnt: result?.info?.fcnt ?? null,
    });

    await settleDispatch(logId, status, { providerId, resultCode, resultMessage });
    return res.json({ status, providerId, resultCode, resultMessage });
  } catch (err: any) {
    console.error('[Aligo] send_exception', {
      logId,
      tplCode,
      recipient: maskPhone(phone),
      error: describeAligoError(err),
    });
    await prisma.aligoDispatchLog.updateMany({ where: { id: logId, status: 'SENDING' }, data: { status: 'UNKNOWN' } });
    return res.status(502).json({
      error: '발송 결과를 확인하지 못했습니다. 중복 발송을 막기 위해 재전송하지 않았습니다. 알리고 관리자 화면에서 확인해 주세요.',
    });
  }
}
