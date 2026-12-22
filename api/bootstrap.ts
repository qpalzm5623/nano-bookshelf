import zlib from 'node:zlib';
import { authorizeBrand, restrictedMaster, brandAcademyIds, brandOf, mapBannerRecord } from '../lib/portal-brand';
import { paymentView } from '../lib/payment-view';
import { prisma } from '../lib/prisma';
import { loadContentAccess, quizContent, canReadContent, isSuperContentMaster, bookSheets, sheetView, resolveLiveAcademyName } from '../lib/portal-content';
import { dispatchDate, dispatchTemplate } from '../lib/dispatch-view';
import Reading = require('../public_html/js/reading-progress');
import ClientIp = require('../lib/client-ip');
import { readSession, passwordVersion } from '../lib/portal-auth';
import { ensureAnnualGradePromotion } from '../lib/grade-promotion';

// 공개 JS 파일로 배포하던 회원 정보를 로그인한 사용자의 범위로만 제공합니다.
interface CachedCatalog {
  cachedAt: number;
  stamp: string;
  bookFnRef: any;
  books: any[];
  certCountMap: Map<string, number>;
  wishCountMap: Map<string, number>;
  globalRecCountMap: Map<string, number>;
  allRecRows: any[];
  quizSetCountMap: Map<string, number>;
  noticeMetaMap: Map<string, Record<string, any>>;
  bookCreatorMap: Map<string, Record<string, any>>;
  socialStats: Record<string, any>;
}

interface PrecomputedBookEntry {
  rawBook: any;
  finalBookId: string;
  baseCompact: Record<string, any>;
}

const precomputedBooksByCatalog = new WeakMap<any[], Map<string, PrecomputedBookEntry[]>>();

function getPrecomputedBookEntries(booksList: any[], r2PublicBase: string): PrecomputedBookEntry[] {
  let byBase = precomputedBooksByCatalog.get(booksList);
  if (!byBase) {
    byBase = new Map<string, PrecomputedBookEntry[]>();
    precomputedBooksByCatalog.set(booksList, byBase);
  }
  const cached = byBase.get(r2PublicBase);
  if (cached) return cached;

  const resolveBookCover = (rawUrl?: string | null): string => {
    let clean = String(rawUrl || '').trim();
    if (!clean) return '';
    if (/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i.test(clean)) {
      clean = clean.replace(/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, r2PublicBase);
    }
    if (/^(https?:\/\/|data:|\/api\/files\?)/i.test(clean)) return clean;
    if (r2PublicBase && /^\/?upload\/book\//i.test(clean)) {
      return `${r2PublicBase}/${clean.replace(/^\/+/, '')}`;
    }
    return clean;
  };

  const r2BookPrefix = `${r2PublicBase}/upload/book/`;
  const dedupedMap = new Map<string, PrecomputedBookEntry>();

  for (const b of booksList) {
    let bookNo = b.bookNo;
    let title = b.title;
    let series = b.series || '단권';
    let author = b.author || '작가 미상';
    let pub = b.publisher || '';
    let cover = b.coverUrl || '';
    let subCat = b.subCategory;
    let category = b.category;
    let grade = b.grade;
    const isShifted = (!bookNo || bookNo === 'undefined') && /^[A-Z]{2}\d{6}$/.test(title || '');

    // DB 내 컬럼 밀림 또는 bookNo 누락 레코드 자가 치유 (Self-Healing)
    if (isShifted) {
      bookNo = title;
      title = (b.series && b.series !== '단권') ? b.series : '고양이 목욕탕';
      series = (author && author !== '작가 미상') ? author : '상상그림책 5';
      author = '구사카 미나코 글/기타무라 유카 그림/황진희 역';
      pub = '옐로스톤';
      category = 'F';
      subCat = 'A';
      grade = '유치부';
      cover = '/upload/book/9791187079521.jpg';
    }

    const finalBookId = String(bookNo || b.id);
    if (dedupedMap.has(finalBookId) && isShifted) {
      continue;
    }

    const bookCreatedAt = b.createdAt ? (typeof b.createdAt.toISOString === 'function' ? b.createdAt.toISOString() : String(b.createdAt)) : new Date().toISOString();
    const coverIsbnMatch = String(cover || '').match(/\/(\d{10,13})\.(jpe?g|png|webp|gif)$/i);
    const resolvedIsbn = String((b as any).isbn || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').trim();
    const resolvedCover = resolveBookCover(cover);
    const compactCover = resolvedCover.startsWith(r2BookPrefix) ? ('^' + resolvedCover.slice(r2BookPrefix.length)) : resolvedCover;
    const tagArr = (b.tags || '').split(',').map((t: string) => t.trim()).filter(Boolean);

    const baseCompact: Record<string, any> = {
      id: finalBookId,
      serverId: b.id,
      title,
      author,
      publisher: pub,
      grade,
      cover: compactCover,
      createdAt: bookCreatedAt,
      readingGenre: Reading.genre(b),
    };
    if (resolvedIsbn) baseCompact.isbn = resolvedIsbn;
    if (series && series !== '단권') baseCompact.series = series;
    if (category && category !== 'K') baseCompact.category = category;
    if (subCat && subCat !== 'A') baseCompact.subCategory = subCat;
    if (b.themeId) baseCompact.themeId = b.themeId;
    if (b.theme?.name) baseCompact.themeName = b.theme.name;
    if (b.subject && b.subject !== b.theme?.name) baseCompact.subject = b.subject;
    if (tagArr.length > 0) baseCompact.tags = tagArr;
    if (b.description) baseCompact.description = b.description;
    if (b.thinkTitle) baseCompact.thinkTitle = b.thinkTitle;
    if (b.thinkQuiz) baseCompact.thinkQuiz = b.thinkQuiz;

    dedupedMap.set(finalBookId, { rawBook: b, finalBookId, baseCompact });
  }

  const entries = Array.from(dedupedMap.values());
  byBase.set(r2PublicBase, entries);
  return entries;
}

const LIVE_PRISMA_TOKEN = Symbol('LIVE_PRISMA_PROXY');

/**
 * Prisma 5 모델 프록시는 프로퍼티 조회마다 새 함수 래퍼를 생성하므로(fn1 !== fn2) 고정 심볼로 식별하고,
 * 단위 테스트 목업(일반 객체)은 동일 함수 참조를 반환하므로(fn1 === fn2) 함수 참조를 캐시 키로 사용해 목업 교체 시 자동 무효화합니다.
 */
function getDelegateCacheToken(model: any, method: string): any {
  if (!model) return null;
  const fn1 = model[method];
  const fn2 = model[method];
  return fn1 === fn2 ? fn1 : LIVE_PRISMA_TOKEN;
}

function isLivePrismaClient(): boolean {
  return getDelegateCacheToken(prisma.book, 'findMany') === LIVE_PRISMA_TOKEN && typeof (prisma as any).$queryRaw === 'function';
}

interface PortalCacheStamps {
  catalogStamp: string;
  quizStamp: string;
  sharedStamp: string;
}

function hydrateDates<T extends Record<string, any> | null | undefined>(obj: T, keys: string[]): T {
  if (!obj || typeof obj !== 'object') return obj;
  for (const k of keys) {
    const val = (obj as any)[k];
    if (val !== null && val !== undefined && !(val instanceof Date)) {
      const d = new Date(val);
      if (!Number.isNaN(d.getTime())) (obj as any)[k] = d;
    }
  }
  return obj;
}

/**
 * 실제 PostgreSQL 연결일 때 약 150바이트의 실시간 변경 스탬프(도서·북퀴즈·공유권한·배너·테마·공지·학원)를 단일 SQL로 조회합니다.
 * 도서 수정·퀴즈 등록·공유 해제가 1건이라도 발생하면 즉시 스탬프가 바뀌어 지연(stale)이 0초이면서도,
 * 변경이 없는 대다수 로그인에서는 6,100+권 도서와 440KB+ 설정 테이블 재전송을 완전히 생략합니다.
 */
async function readPortalCacheStamps(): Promise<PortalCacheStamps | null> {
  if (!isLivePrismaClient()) return null;
  try {
    const rows = await prisma.$queryRaw<Array<PortalCacheStamps>>`
      SELECT
        (SELECT COUNT(*)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text FROM books)
        || '|' ||
        (SELECT COUNT(*)::text || ':' || COALESCE(SUM(revision), 0)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text
         FROM portal_settings
         WHERE scope IN ('notice_meta', 'book_creator', 'system', 'book_recommend') OR key LIKE 'preferences:%')
        AS "catalogStamp",
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(id), '') FROM book_quizzes)
        AS "quizStamp",
        (SELECT COUNT(*)::text || ':' || COALESCE(SUM(revision), 0)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text
         FROM portal_settings
         WHERE scope IN ('content_folder','content_quiz','content_sheet','quiz_author_seq','book_creator','academy_meta','member_policy','banner_meta','theme_meta','notice_meta','brand_recommend:NANO','brand_recommend:JD'))
        || '|' ||
        (SELECT COUNT(*)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text FROM academies WHERE "deletedAt" IS NULL)
        || '|' ||
        (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || title || ':' || content || ':' || COALESCE("targetRole"::text, '') || ':' || "isPinned"::text, '|' ORDER BY id)), '') FROM notices)
        || '|' ||
        (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || title || ':' || COALESCE("linkUrl", '') || ':' || COALESCE("imageUrl", '') || ':' || "orderNo"::text || ':' || "isActive"::text, '|' ORDER BY id)), '') FROM main_banners)
        || '|' ||
        (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || name || ':' || COALESCE(description, ''), '|' ORDER BY id)), '') FROM theme_categories)
        AS "sharedStamp"
    `;
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

/**
 * Prisma include가 내부적으로 4~6회 순차 SQL을 실행하는 병목을 제거하기 위해,
 * 운영 PostgreSQL에서는 회원+소속학원(재원생 수 포함)+학급+개인설정+3종 캐시 스탬프를 단 1회 SQL 왕복으로 조회합니다.
 */
async function readLiveBootstrapStage1(memberId: string, personalKeys: string[]) {
  const rows = await prisma.$queryRaw<Array<any>>`
    SELECT
      to_jsonb(m.*) AS member,
      to_jsonb(a.*) AS academy,
      CASE WHEN a.id IS NOT NULL THEN (
        SELECT COUNT(*)::int FROM members sm
        WHERE sm."academyId" = a.id AND sm.role = 'STUDENT' AND sm.status = 'APPROVED'
      ) ELSE 0 END AS "approvedStudentCount",
      CASE WHEN cg.id IS NOT NULL THEN json_build_object('id', cg.id, 'name', cg.name) ELSE NULL END AS "classGroup",
      (
        SELECT COALESCE(json_agg(json_build_object('key', ps.key, 'value', ps.value, 'revision', ps.revision)), '[]'::json)
        FROM portal_settings ps
        WHERE ps.key = ANY(${personalKeys})
      ) AS "personalSettings",
      (SELECT COUNT(*)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text FROM books)
      || '|' ||
      (SELECT COUNT(*)::text || ':' || COALESCE(SUM(revision), 0)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text
       FROM portal_settings
       WHERE scope IN ('notice_meta', 'book_creator', 'system', 'book_recommend') OR key LIKE 'preferences:%')
      AS "catalogStamp",
      (SELECT COUNT(*)::text || ':' || COALESCE(MAX(id), '') FROM book_quizzes)
      AS "quizStamp",
      (SELECT COUNT(*)::text || ':' || COALESCE(SUM(revision), 0)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text
       FROM portal_settings
       WHERE scope IN ('content_folder','content_quiz','content_sheet','quiz_author_seq','book_creator','academy_meta','member_policy','banner_meta','theme_meta','notice_meta','brand_recommend:NANO','brand_recommend:JD'))
      || '|' ||
      (SELECT COUNT(*)::text || ':' || COALESCE(EXTRACT(EPOCH FROM MAX("updatedAt"))::bigint, 0)::text FROM academies WHERE "deletedAt" IS NULL)
      || '|' ||
      (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || title || ':' || content || ':' || COALESCE("targetRole"::text, '') || ':' || "isPinned"::text, '|' ORDER BY id)), '') FROM notices)
      || '|' ||
      (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || title || ':' || COALESCE("linkUrl", '') || ':' || COALESCE("imageUrl", '') || ':' || "orderNo"::text || ':' || "isActive"::text, '|' ORDER BY id)), '') FROM main_banners)
      || '|' ||
      (SELECT COUNT(*)::text || ':' || COALESCE(md5(string_agg(id || ':' || name || ':' || COALESCE(description, ''), '|' ORDER BY id)), '') FROM theme_categories)
      AS "sharedStamp"
    FROM (SELECT 1) AS dummy
    LEFT JOIN members m ON m.id = ${memberId}
    LEFT JOIN academies a ON a.id = m."academyId"
    LEFT JOIN class_groups cg ON cg.id = m."classGroupId"
  `;
  const row = rows?.[0];
  let user: any = null;
  if (row?.member) {
    const academy = hydrateDates(row.academy, ['joinDate', 'startDate', 'endDate', 'deletedAt', 'createdAt', 'updatedAt']);
    if (academy) academy._count = { members: Number(row.approvedStudentCount) || 0 };
    user = hydrateDates(
      { ...row.member, academy: academy || null, classGroup: row.classGroup || null },
      ['lastLoginAt', 'createdAt', 'updatedAt']
    );
  }
  const personalSettingRows = Array.isArray(row?.personalSettings) ? row.personalSettings : [];
  const cacheStamps: PortalCacheStamps | null = row
    ? { catalogStamp: row.catalogStamp, quizStamp: row.quizStamp, sharedStamp: row.sharedStamp }
    : null;
  return { user, personalSettingRows, cacheStamps };
}

let catalogCache: CachedCatalog | null = null;
let catalogPromise: Promise<CachedCatalog> | null = null;

async function getCachedCatalog(expectedStamp?: string): Promise<CachedCatalog> {
  const now = Date.now();
  const currentBookToken = getDelegateCacheToken(prisma.book, 'findMany');
  const stampMatches = expectedStamp ? catalogCache?.stamp === expectedStamp : (now - (catalogCache?.cachedAt || 0) < 15 * 60 * 1000);
  if (catalogCache && catalogCache.bookFnRef === currentBookToken && stampMatches) {
    return catalogCache;
  }
  if (catalogPromise) return catalogPromise;

  catalogPromise = (async () => {
    try {
      const [bookRows, certAttempts, prefRows, settingRows, recSettingRows] = await Promise.all([
        prisma.book.findMany({
          orderBy: { bookNo: 'asc' },
          select: {
            id: true,
            bookNo: true,
            title: true,
            author: true,
            publisher: true,
            isbn: true,
            grade: true,
            category: true,
            subCategory: true,
            series: true,
            coverUrl: true,
            worksheetUrl: true,
            tags: true,
            thinkTitle: true,
            thinkQuiz: true,
            description: true,
            isRecommended: true,
            themeId: true,
            subject: true,
            createdAt: true,
            theme: { select: { name: true } }
          }
        }),
        prisma.quizAttempt.groupBy({ by: ['bookId'], where: { score: { gte: 60 } }, _count: { id: true } }),
        prisma.portalSetting.findMany({ where: { key: { startsWith: 'preferences:' } }, select: { value: true } }),
        prisma.portalSetting.findMany({ where: { scope: { in: ['notice_meta', 'book_creator', 'system'] } }, select: { key: true, scope: true, value: true, updatedAt: true } }),
        prisma.portalSetting.findMany({ where: { scope: 'book_recommend' }, select: { key: true, value: true } })
      ]);

      const quizSetCountMap = new Map<string, number>();

      const noticeMetaMap = new Map<string, Record<string, any>>();
      const bookCreatorMap = new Map<string, Record<string, any>>();
      let socialStats: Record<string, any> = {};

      for (const row of (settingRows || [])) {
        const val = (row.value || {}) as Record<string, any>;
        if (row.scope === 'notice_meta') noticeMetaMap.set(row.key.replace(/^notice_meta:/, ''), val);
        else if (row.scope === 'book_creator') bookCreatorMap.set(row.key.replace(/^book_creator:/, ''), val);
        else if (row.key === 'legacy_book_social_stats') socialStats = val;
      }

      const certCountMap = new Map<string, number>();
      for (const ca of certAttempts) {
        certCountMap.set(ca.bookId, ca._count.id);
      }

      const wishCountMap = new Map<string, number>();
      for (const row of prefRows) {
        const v: any = row.value;
        if (v?.wishlist && Array.isArray(v.wishlist)) {
          for (const bId of v.wishlist) {
            const k = String(bId).trim();
            wishCountMap.set(k, (wishCountMap.get(k) || 0) + 1);
          }
        }
      }

      const globalRecCountMap = new Map<string, number>();
      for (const rRow of (((recSettingRows as any[]) || []))) {
        const list = Array.isArray((rRow.value as any)?.books) ? (rRow.value as any).books : [];
        const cleanList = list.map((x: any) => String(x || '').trim()).filter(Boolean);
        for (const k of Array.from(new Set<string>(cleanList))) {
          globalRecCountMap.set(k, (globalRecCountMap.get(k) || 0) + 1);
        }
      }

      catalogCache = {
        cachedAt: Date.now(),
        stamp: expectedStamp || '',
        bookFnRef: currentBookToken,
        books: bookRows as any[],
        certCountMap,
        wishCountMap,
        globalRecCountMap,
        allRecRows: recSettingRows || [],
        quizSetCountMap,
        noticeMetaMap,
        bookCreatorMap,
        socialStats
      };
      return catalogCache;
    } finally {
      catalogPromise = null;
    }
  })();

  return catalogPromise;
}

type QuizGroupRow = { bookId: string; legacyQuizSeq: number | null; _count: { id: number } };
let quizGroupsCache: { cachedAt: number; stamp: string; groupFnRef: any; rows: QuizGroupRow[] } | null = null;
let quizGroupsPromise: Promise<QuizGroupRow[]> | null = null;

async function getCachedQuizGroups(expectedStamp?: string): Promise<QuizGroupRow[]> {
  const now = Date.now();
  const currentGroupToken = getDelegateCacheToken(prisma.bookQuiz, 'groupBy');
  const stampMatches = expectedStamp ? quizGroupsCache?.stamp === expectedStamp : (now - (quizGroupsCache?.cachedAt || 0) < 60 * 1000);
  if (quizGroupsCache && quizGroupsCache.groupFnRef === currentGroupToken && stampMatches) {
    return quizGroupsCache.rows;
  }
  if (quizGroupsPromise) return quizGroupsPromise;

  quizGroupsPromise = (async () => {
    try {
      const rows = await prisma.bookQuiz.groupBy({ by: ['bookId', 'legacyQuizSeq'], _count: { id: true } });
      quizGroupsCache = { cachedAt: Date.now(), stamp: expectedStamp || '', groupFnRef: currentGroupToken, rows };
      return rows;
    } finally {
      quizGroupsPromise = null;
    }
  })();

  return quizGroupsPromise;
}

interface SharedPortalState {
  stamp: string;
  bookFnRef: any;
  bannerRows: any[];
  themeRows: any[];
  opMetaRows: any[];
  notices: any[];
  recommendationsByBrand: Map<string, Map<string, boolean>>;
  contentAccess: Awaited<ReturnType<typeof loadContentAccess>>;
  academyMetaById: Map<string, any>;
}

let sharedPortalCache: SharedPortalState | null = null;
let sharedPortalPromise: Promise<SharedPortalState> | null = null;

async function getSharedPortalState(
  includeSheets = true,
  precheckedStamp?: string | null,
  knownAcademies?: any[] | Promise<any[]>
): Promise<SharedPortalState> {
  const currentBookToken = getDelegateCacheToken(prisma.book, 'findMany');
  const isLive = isLivePrismaClient();
  const liveStamp = precheckedStamp !== undefined ? precheckedStamp : (await readPortalCacheStamps())?.sharedStamp || null;
  if (liveStamp && sharedPortalCache && sharedPortalCache.bookFnRef === currentBookToken && sharedPortalCache.stamp === liveStamp) {
    return sharedPortalCache;
  }
  if (liveStamp && sharedPortalPromise) return sharedPortalPromise;

  const loader = (async () => {
    try {
      // 스탬프 캐시가 활성화된 실제 운영 환경에서는 학생/관리자 공용으로 시트·전체 학원 포함 스냅샷을 1회만 구성합니다.
      const loadFullSheets = Boolean(liveStamp) || includeSheets;
      const academiesForAccess = liveStamp ? undefined : (!loadFullSheets ? Promise.resolve([]) : knownAcademies);
      const [bannerRows, themeRows, opMetaRows, notices, recNanoRows, recJdRows, contentAccess, rawAcademyMetaRows] = await Promise.all([
        prisma.mainBanner.findMany({ orderBy: { orderNo: 'asc' } }),
        prisma.themeCategory.findMany(),
        prisma.portalSetting.findMany({ where: { scope: { in: ['banner_meta', 'theme_meta'] } }, select: { key: true, scope: true, value: true, updatedAt: true } }),
        prisma.notice.findMany({ orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }] }),
        prisma.portalSetting.findMany({ where: { scope: 'brand_recommend:NANO' } }),
        prisma.portalSetting.findMany({ where: { scope: 'brand_recommend:JD' } }),
        loadContentAccess(prisma, academiesForAccess, loadFullSheets),
        isLive
          ? prisma.portalSetting.findMany({ where: { scope: 'academy_meta' }, select: { key: true, value: true } }).catch(() => [])
          : Promise.resolve([]),
      ]);

      const recommendationsByBrand = new Map<string, Map<string, boolean>>([
        ['NANO', new Map((recNanoRows || []).map((r: any) => [(r.value as any)?.bookId, (r.value as any)?.recommended === true]))],
        ['JD', new Map((recJdRows || []).map((r: any) => [(r.value as any)?.bookId, (r.value as any)?.recommended === true]))],
      ]);

      const academyMetaById = new Map<string, any>();
      for (const r of rawAcademyMetaRows || []) {
        academyMetaById.set(String(r.key || '').replace(/^academy_meta:/, ''), r.value);
      }

      const nextState: SharedPortalState = {
        stamp: liveStamp || '',
        bookFnRef: currentBookToken,
        bannerRows: bannerRows || [],
        themeRows: themeRows || [],
        opMetaRows: opMetaRows || [],
        notices: notices || [],
        recommendationsByBrand,
        contentAccess,
        academyMetaById,
      };
      if (liveStamp) sharedPortalCache = nextState;
      return nextState;
    } finally {
      sharedPortalPromise = null;
    }
  })();

  if (liveStamp) sharedPortalPromise = loader;
  return loader;
}

const DICT_BOOK_FIELDS = ['thinkQuiz', 'themeId', 'themeName', 'readingGenre', 'grade', 'publisher', 'series', 'creatorType', 'academyId', 'academyName'] as const;

/**
 * 6,000+권 도서 목록에서 반복 등장하는 문자열(프리셋 생각담기 11종, 테마 ID/명칭, 출판사, 학년 등)을
 * 공통 사전 인덱스로 치환해 와이어 전송 용량을 대폭 줄이고, 클라이언트 하이드레이터에서 100% 원복합니다.
 */
function compactBooksWithDictionary(books: Record<string, any>[]): { dict: string[]; books: Record<string, any>[] } {
  const counts = new Map<string, number>();
  for (const b of books) {
    for (const k of DICT_BOOK_FIELDS) {
      const v = b[k];
      if (typeof v === 'string' && v.length >= 3) {
        counts.set(v, (counts.get(v) || 0) + 1);
      }
    }
  }
  const dict: string[] = [];
  const indexByStr = new Map<string, number>();
  for (const [str, cnt] of counts.entries()) {
    if (cnt >= 2) {
      indexByStr.set(str, dict.length);
      dict.push(str);
    }
  }
  if (dict.length === 0) return { dict, books };
  for (const b of books) {
    for (const k of DICT_BOOK_FIELDS) {
      const v = b[k];
      if (typeof v === 'string') {
        const idx = indexByStr.get(v);
        if (idx !== undefined) b[k] = idx;
      }
    }
  }
  return { dict, books };
}

function sendScriptResponse(req: any, res: any, script: string) {
  const acceptEnc = String(req.headers?.['accept-encoding'] || '');
  if (acceptEnc && typeof res.end === 'function') {
    res.setHeader('Vary', 'Accept-Encoding');
    if (/\bbr\b/i.test(acceptEnc)) {
      const compressed = zlib.brotliCompressSync(Buffer.from(script, 'utf8'), {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
      });
      res.setHeader('Content-Encoding', 'br');
      return res.status(200).end(compressed);
    }
    if (/\bgzip\b/i.test(acceptEnc)) {
      const compressed = zlib.gzipSync(Buffer.from(script, 'utf8'), { level: 6 });
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(200).end(compressed);
    }
  }
  return res.status(200).send(script);
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).end();
  // 로그인 화면 진입 시 민감 데이터 노출 없이 DB 커넥션과 공용 도서 카탈로그·스냅샷 캐시만 미리 예열합니다.
  if (String(req.query?.action || '') === 'prewarm') {
    try {
      const stamps = await readPortalCacheStamps();
      await Promise.all([
        getCachedCatalog(stamps?.catalogStamp),
        getCachedQuizGroups(stamps?.quizStamp),
        getSharedPortalState(true, stamps?.sharedStamp || null),
      ]);
    } catch {}
    return res.status(200).send('/* prewarmed */');
  }
  try {
    const token = String(req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith('nano_portal='))?.slice(12) || '';
    const session = readSession(token);
    if (!session) return res.status(401).send('window.NANO_BOOTSTRAP_FAILED = true;');

    const userPersonalSettingKeys = [
      'member_policy:' + session.sub,
      'preferences:' + session.sub,
      'onboarding_interest:' + session.sub,
      'onboarding_guide:' + session.sub,
      'notice_hide:' + session.sub,
      'character:' + session.sub,
    ];

    // 1단계 초경량 단일 왕복: 운영 DB에서는 단일 SQL JOIN으로 인증·개인설정·스탬프를 1회 왕복에 일괄 수집합니다.
    const isLiveDb = isLivePrismaClient();
    const { user, personalSettingRows, cacheStamps } = isLiveDb
      ? await readLiveBootstrapStage1(session.sub, userPersonalSettingKeys)
      : await (async () => {
          const [u, ps] = await Promise.all([
            prisma.member.findUnique({
              where: { id: session.sub },
              include: {
                academy: {
                  include: {
                    _count: { select: { members: { where: { role: 'STUDENT', status: 'APPROVED' } } } },
                  },
                },
                classGroup: { select: { id: true, name: true } },
              },
            }),
            typeof prisma.portalSetting?.findMany === 'function'
              ? prisma.portalSetting.findMany({
                  where: { key: { in: userPersonalSettingKeys } },
                  select: { key: true, value: true, revision: true },
                })
              : Promise.resolve([]),
          ]);
          return { user: u, personalSettingRows: ps, cacheStamps: null };
        })();

    if (!user || user.status !== 'APPROVED' || user.academy.status !== 'ACTIVE' || user.academy.deletedAt || session.version !== passwordVersion(user.password || '')) {
      return res.status(401).send('window.NANO_BOOTSTRAP_FAILED = true;');
    }

    const liveStamp = cacheStamps?.sharedStamp || null;
    const currentBookToken = getDelegateCacheToken(prisma.book, 'findMany');
    const warmShared = (liveStamp && sharedPortalCache && sharedPortalCache.bookFnRef === currentBookToken && sharedPortalCache.stamp === liveStamp)
      ? sharedPortalCache
      : null;
    const personalByKey = new Map<string, any>((personalSettingRows || []).map((r: any) => [r.key, r]));
    await authorizeBrand(req, user, {
      ...(warmShared ? { hasAcademyMeta: true, academyMeta: warmShared.academyMetaById.get(user.academyId) } : {}),
      hasMemberPolicy: true,
      memberPolicy: personalByKey.get('member_policy:' + user.id)?.value,
    });
    // 매년 1월 1일 00:00 KST 기점으로 아직 진급되지 않은 경우 첫 접속 시 즉시 학년 +1을 반영합니다(평소에는 캐시로 DB 조회 0회).
    await ensureAnnualGradePromotion().catch((err: any) => console.error('[GradePromotion] bootstrap_error', { error: err?.message || String(err) }));
    const clientIp = ClientIp.extractClientIp(req);
    const limited = restrictedMaster(user);
    const brand = (user as any).portalBrand;
    const allowedAcademies = limited
      ? (warmShared
          ? Array.from(warmShared.academyMetaById.entries()).filter(([, v]) => brandOf(v) === 'JD').map(([id]) => id)
          : await brandAcademyIds('JD'))
      : [];
    const masterMemberFilter = limited ? { academyId: { in: allowedAcademies } } : {};
    const isStudent = user.role === 'STUDENT';
    const isAcademyStaff = !isStudent && user.role !== 'MASTER';

    // 2단계 단일 병렬 왕복: 카탈로그·퀴즈 집계·공용 스냅샷·소속 학원 데이터를 한 번에 병렬 실행합니다.
    // 학생은 1단계 데이터를 100% 재사용해 2단계 DB 쿼리가 0회이며, 원장·교사는 중첩 include 없는 단일 테이블 인덱스 조회만 실행합니다.
    const canReuseSelfAcademy = Boolean(liveStamp) && user.role !== 'MASTER' && Boolean(user.academy) && typeof (user.academy as any)._count?.members === 'number';
    const canReuseStudentSelf = canReuseSelfAcademy && isStudent;
    const fastStaffFlatMode = Boolean(liveStamp) && isAcademyStaff && canReuseSelfAcademy;
    const academiesPromise = canReuseSelfAcademy
      ? Promise.resolve([user.academy as any])
      : prisma.academy.findMany({ where: { deletedAt: null, ...(user.role === 'MASTER' ? (limited ? { id: { in: allowedAcademies } } : {}) : { id: user.academyId }) },
          select: { id: true, code: true, name: true, bizNo: true, directorName: true, phone: true, email: true, maxStudents: true, monthlyFee: true, kakaoBalance: true, plan: true, address: true, memo: true, joinDate: true, status: true, startDate: true, endDate: true,
            _count: { select: { members: { where: { role: 'STUDENT', status: 'APPROVED' } } } } } }).then(rows => rows);

    const liveStaffScopedPromise = (Boolean(liveStamp) && isAcademyStaff && typeof (prisma as any).$queryRaw === 'function')
      ? prisma.$queryRaw<Array<{ key: string; value: any }>>`
          SELECT key, value FROM portal_settings
          WHERE key = ${'academy_meta:' + user.academyId}
             OR key IN (SELECT 'class_meta:' || id FROM class_groups WHERE "academyId" = ${user.academyId})
             OR key IN (SELECT 'character:' || id FROM members WHERE "academyId" = ${user.academyId})
        `.catch(() => null)
      : Promise.resolve(null);

    const [catalog, contentQuizGroups, shared, rawMembers, academies, rawClasses, rawOwned, rawPayments, rawDispatches, masterClassMetaRows, baseCharSettingRows, preloadedStaffScopedRows] = await Promise.all([
      getCachedCatalog(cacheStamps?.catalogStamp),
      getCachedQuizGroups(cacheStamps?.quizStamp),
      getSharedPortalState(!isStudent, liveStamp, academiesPromise),
      canReuseStudentSelf
        ? Promise.resolve([user as any])
        : fastStaffFlatMode
          ? prisma.member.findMany({
              where: { academyId: user.academyId },
              select: {
                id: true, legacySeq: true, username: true, name: true, role: true, grade: true, gender: true, school: true,
                parentName: true, parentPhone: true, phone: true, parentEmail: true, status: true, points: true, bookCount: true,
                quizAvg: true, reportYn: true, teacherName: true, lastLoginAt: true, createdAt: true, updatedAt: true, classGroupId: true,
              },
            })
          : prisma.member.findMany({ where: user.role === 'MASTER' ? masterMemberFilter : isStudent ? { id: user.id } : { academyId: user.academyId },
              select: { id: true, legacySeq: true, username: true, name: true, role: true, grade: true, gender: true, school: true, parentName: true, parentPhone: true,
                phone: true, parentEmail: true, status: true, points: true, bookCount: true, quizAvg: true, reportYn: true, teacherName: true,
                lastLoginAt: true, createdAt: true, updatedAt: true, academy: { select: { code: true, name: true } }, classGroup: { select: { id: true, name: true } } } }),
      academiesPromise,
      isStudent
        ? Promise.resolve([])
        : fastStaffFlatMode
          ? prisma.classGroup.findMany({ where: { academyId: user.academyId } })
          : prisma.classGroup.findMany({ where: user.role === 'MASTER' ? masterMemberFilter : { academyId: user.academyId }, include: { academy: { select: { code: true } } } }),
      isStudent
        ? Promise.resolve([])
        : fastStaffFlatMode
          ? prisma.academyBook.findMany({ where: { academyId: user.academyId }, select: { id: true, bookId: true } })
          : prisma.academyBook.findMany({ where: { academyId: user.academyId }, include: { book: { select: { bookNo: true } } } }),
      !limited && (user.role === 'MASTER' || user.role === 'DIRECTOR')
        ? (fastStaffFlatMode
            ? prisma.payment.findMany({ where: { deletedAt: null, academyId: user.academyId }, orderBy: { createdAt: 'desc' }, take: 500 })
            : prisma.payment.findMany({ where: { deletedAt: null, ...(user.role === 'MASTER' ? masterMemberFilter : { academyId: user.academyId }) }, include: { academy: { select: { code: true, name: true, directorName: true, phone: true } } }, orderBy: { createdAt: 'desc' }, take: 500 }))
        : Promise.resolve([]),
      user.role === 'MASTER' || user.role === 'DIRECTOR' || user.role === 'TEACHER'
        ? (fastStaffFlatMode
            ? prisma.aligoDispatchLog.findMany({ where: { academyId: user.academyId }, orderBy: { sentAt: 'desc' }, take: 500 })
            : prisma.aligoDispatchLog.findMany({ where: user.role === 'MASTER' ? masterMemberFilter : { academyId: user.academyId }, include: { academy: { select: { code: true, name: true } } }, orderBy: { sentAt: 'desc' }, take: 500 }))
        : Promise.resolve([]),
      user.role === 'MASTER'
        ? prisma.portalSetting.findMany({ where: { OR: [{ key: { startsWith: 'class_meta:' } }, { key: { startsWith: 'academy_meta:' } }] }, select: { key: true, value: true } })
        : Promise.resolve([]),
      isAcademyStaff
        ? Promise.resolve([])
        : isStudent
          ? Promise.resolve(personalByKey.has('character:' + user.id) ? [personalByKey.get('character:' + user.id)] : [])
          : prisma.portalSetting.findMany({ where: { key: { startsWith: 'character:' } }, select: { key: true, value: true } }),
      liveStaffScopedPromise,
    ]);

    const selfAcadRef = { code: user.academy.code, name: user.academy.name };
    const selfAcadPayRef = { code: user.academy.code, name: user.academy.name, directorName: user.academy.directorName, phone: user.academy.phone };
    const classes: any[] = fastStaffFlatMode
      ? (rawClasses as any[]).map((c: any) => ({ ...c, academy: { code: user.academy.code } }))
      : (rawClasses as any[]);
    const classById = fastStaffFlatMode ? new Map<string, { id: string; name: string }>(classes.map((c: any) => [c.id, { id: c.id, name: c.name }])) : null;
    const members: any[] = fastStaffFlatMode
      ? (rawMembers as any[]).map((m: any) => ({
          ...m,
          academy: selfAcadRef,
          classGroup: (m.classGroupId && classById?.get(m.classGroupId)) || null,
        }))
      : (rawMembers as any[]);
    const bookNoByServerId = fastStaffFlatMode ? new Map<string, string>(catalog.books.map((b: any) => [b.id, b.bookNo])) : null;
    const owned: any[] = fastStaffFlatMode
      ? (rawOwned as any[])
          .map((ab: any) => ({ ...ab, book: { bookNo: bookNoByServerId?.get(ab.bookId) || '' } }))
          .filter((ab: any) => Boolean(ab.book.bookNo))
      : (rawOwned as any[]);
    const payments: any[] = fastStaffFlatMode
      ? (rawPayments as any[]).map((p: any) => ({ ...p, academy: selfAcadPayRef }))
      : (rawPayments as any[]);
    const dispatches: any[] = fastStaffFlatMode
      ? (rawDispatches as any[]).map((d: any) => ({ ...d, academy: selfAcadRef }))
      : (rawDispatches as any[]);

    const bannerRows = shared.bannerRows;
    const themeRows = shared.themeRows;
    const opMetaRows = shared.opMetaRows;
    const contentAccess = shared.contentAccess;
    const studentSettingRows = (personalSettingRows || []).filter((r: any) =>
      r.key !== 'member_policy:' + user.id && r.key !== 'character:' + user.id
    );
    // '가맹 학원(원장/교사)' 공지는 targetRole=DIRECTOR로 저장되므로, 선생님 계정에도 함께 노출되도록 DIRECTOR 대상 공지를 포함합니다.
    const notices = user.role === 'MASTER'
      ? shared.notices
      : shared.notices.filter((n: any) => !n.targetRole || n.targetRole === user.role || (user.role === 'TEACHER' && n.targetRole === 'DIRECTOR'));

    // 가맹 원장/교사는 2단계에서 병렬 조회된 학원 스코프 메타를 우선 사용하고, 단위 테스트 목업 환경에서만 IN 폴백을 수행합니다.
    const academyScopedKeys = (!preloadedStaffScopedRows && isAcademyStaff)
      ? ['academy_meta:' + user.academyId, ...classes.map((c: any) => 'class_meta:' + c.id), ...members.map((m: any) => 'character:' + m.id)]
      : [];
    const academyScopedRows = preloadedStaffScopedRows || (academyScopedKeys.length > 0
      ? await prisma.portalSetting.findMany({ where: { key: { in: academyScopedKeys } }, select: { key: true, value: true } })
      : []);
    const classMetaRows = isAcademyStaff
      ? academyScopedRows.filter((r: any) => String(r.key || '').startsWith('class_meta:') || String(r.key || '').startsWith('academy_meta:'))
      : masterClassMetaRows;
    const charSettingRows = isAcademyStaff
      ? academyScopedRows.filter((r: any) => String(r.key || '').startsWith('character:'))
      : baseCharSettingRows;
    const recommendationMap = shared.recommendationsByBrand.get(brand) || new Map<string, boolean>();
    const accessibleQuizCounts = new Map<string, { sets: number; questions: number }>();
    const seenQuizSeqs = new Map<string, Set<number>>();
    const accessibleQuizAuthors = new Map<string, Set<string>>();
    const normalizeOriginAcademyName = (raw: any): string => {
      const s = String(raw || '').trim();
      if (!s || /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(s) || s === '가맹 학원' || s === '가맹학원' || s === '가맹 교육원') return '';
      if (s.includes('?') || s.includes('숈썝') || s.includes('습점') || /^[a-z0-9_]+\s*\?/.test(s)) return '';
      return s;
    };
    for (const group of contentQuizGroups) {
      const seq = group.legacyQuizSeq || 0;
      const qContent = quizContent(contentAccess, group.bookId, seq);
      if (!canReadContent(user, qContent, contentAccess)) continue;
      const count = accessibleQuizCounts.get(group.bookId) || { sets: 0, questions: 0 };
      let seqSet = seenQuizSeqs.get(group.bookId);
      if (!seqSet) { seqSet = new Set<number>(); seenQuizSeqs.set(group.bookId, seqSet); }
      // legacyQuizSeq가 null과 0으로 나뉘어 있어도 동일한 본사 기본 세트(0)로 통합 집계합니다.
      if (!seqSet.has(seq)) {
        seqSet.add(seq);
        count.sets++;
      }
      count.questions += group._count.id;
      accessibleQuizCounts.set(group.bookId, count);

      const qOriginName = normalizeOriginAcademyName(qContent.academyName);
      if (qOriginName) {
        let authorSet = accessibleQuizAuthors.get(group.bookId);
        if (!authorSet) { authorSet = new Set<string>(); accessibleQuizAuthors.set(group.bookId, authorSet); }
        authorSet.add(qOriginName);
      }
    }
    const quizSetCountMap = catalog.quizSetCountMap;
    const noticeMetaMap = catalog.noticeMetaMap;
    const bannerMetaMap = new Map<string, Record<string, any>>();
    const themeMetaMap = new Map<string, Record<string, any>>();
    for (const row of (opMetaRows || [])) {
      const val = ((row as any).value || {}) as Record<string, any>;
      const updated = (row as any).updatedAt ? +new Date((row as any).updatedAt) : 0;
      if (row.scope === 'banner_meta') bannerMetaMap.set(String(row.key || '').replace(/^banner_meta:/, ''), { ...val, _updatedAt: updated });
      else if (row.scope === 'theme_meta') themeMetaMap.set(String(row.key || '').replace(/^theme_meta:/, ''), { ...val, _updatedAt: updated });
    }
    const bookCreatorMap = catalog.bookCreatorMap;
    const certCountMap = catalog.certCountMap;
    const wishCountMap = catalog.wishCountMap;
    const recCountMap = catalog.globalRecCountMap;
    const socialStats = catalog.socialStats;
    const banners = (bannerRows || []).filter(b => brandOf(bannerMetaMap.get(b.id)) === brand);
    // 테마관리는 본사(NANO) 마스터에서 일괄 관리하며, jd.nanos 학생·관리자 화면에도 동일하게 반영합니다.
    const themes = (themeRows || []).filter(t => brandOf(themeMetaMap.get(t.id)) === 'NANO');

    const memberCharMap = new Map<string, string>();
    for (const crow of (((charSettingRows as any[]) || []))) {
      const mid = String(crow.key || '').replace(/^character:/, '');
      const cid = (crow.value as any)?.characterId;
      if (mid && cid) memberCharMap.set(mid, String(cid));
    }

    // 학급별 담당 지도교사 매핑 복원
    const classTeacherMap = new Map<string, string>(); const academyMetaMap = new Map<string, Record<string, any>>();
    for (const cm of (classMetaRows || [])) {
      const v: any = cm.value;
      if (cm.key.startsWith('class_meta:') && v?.teacher) { classTeacherMap.set(cm.key.replace('class_meta:', ''), String(v.teacher)); } else if (cm.key.startsWith('academy_meta:') && v && typeof v === 'object') { academyMetaMap.set(cm.key.replace('academy_meta:', ''), v); }
      if (false) {
      }
    }

    let myRecommends: string[] = [];
    const myRecKey = 'recommends:' + user.id;
    for (const rRow of catalog.allRecRows) {
      if (rRow.key === myRecKey) {
        const list = Array.isArray((rRow.value as any)?.books) ? (rRow.value as any).books : [];
        myRecommends = list.map((x: any) => String(x || '').trim()).filter(Boolean);
        break;
      }
    }

    // 초기 화면 조회는 읽기 전용으로 유지합니다. 계정 생성·역할 변경은 관리 API에서만 수행합니다.
    const directorMembers = members.filter(m => m.role === 'DIRECTOR');

    // 퀴즈 상세 문항은 초기 로딩 시 보내지 않고, 퀴즈 풀이 또는 편집 시 /api/portal?action=quiz로 지연 조회합니다.
    const quizzes = {};
    const rankedMembers = members.filter(m => m.role === 'STUDENT').sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    const academyRankings = academies.map(a => {
      const students = rankedMembers.filter(m => m.academy.code === a.code);
      const points = students.reduce((sum, member) => sum + member.points, 0);
      return { name: a.name, region: (a.address || '').split(' ').slice(0, 2).join(' '), students: students.length,
        avgBooks: students.length ? (students.reduce((sum, member) => sum + member.bookCount, 0) / students.length).toFixed(1) : '0.0',
        participation: students.length ? Math.round(students.filter(member => member.bookCount > 0).length / students.length * 100) + '%' : '0%', points };
    }).sort((a, b) => b.points - a.points).map((academy, index) => ({ ...academy, rank: index + 1, badge: index < 3 ? '우수 학원' : '운영 중' }));
    const r2PublicBase = (process.env.R2_PUBLIC_BASE_URL || 'https://media.nanosbook.co.kr').trim().replace(/\/+$/, '');
    const resolveMediaUrl = (rawUrl?: string | null, isPdf = false): string => {
      let clean = String(rawUrl || '').trim();
      if (!clean) return '';
      // 혹시 남아있는 예전 r2.dev 임시 도메인이 있다면 초고속 커스텀 도메인으로 자동 치환
      if (/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i.test(clean)) {
        clean = clean.replace(/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, r2PublicBase);
      }
      // DB에 실제 저장된 확장자(.webp/.jpg/.png)를 그대로 유지하여 .webp 미변환 신규 표지가 404로 깨지지 않게 합니다.
      if (/^(https?:\/\/|data:|\/api\/files\?)/i.test(clean)) return clean;
      if (r2PublicBase && /^\/?upload\/book\//i.test(clean)) {
        return `${r2PublicBase}/${clean.replace(/^\/+/, '')}`;
      }
      return clean;
    };

    const studentPrefRow = (studentSettingRows || []).find((r: any) => r.key === 'preferences:' + user.id);
    const onboardingRow = (studentSettingRows || []).find((r: any) => r.key === 'onboarding_interest:' + user.id);
    const onboardingGuideRow = (studentSettingRows || []).find((r: any) => r.key === 'onboarding_guide:' + user.id);
    const prefVal = ((studentPrefRow as any)?.value || {}) as Record<string, any>;
    const onboardingVal = ((onboardingRow as any)?.value || {}) as Record<string, any>;
    const onboardingGuideVal = ((onboardingGuideRow as any)?.value || {}) as Record<string, any>;
    // 관심 주제가 1개라도 저장되기 전에는 skip 했더라도 재접속(/api/bootstrap) 시 팝업을 다시 노출
    const hasSavedInterests = Array.isArray(prefVal.interests) && prefVal.interests.length > 0;
    const showFirstInterestModal = Boolean(
      isStudent &&
      !hasSavedInterests &&
      onboardingVal.status !== 'SAVED'
    );
    // 첫 로그인 관심 주제 설정 직후 1회만 실행되는 홈 메뉴 스포트라이트 가이드 여부
    const showFirstHomeGuide = Boolean(
      isStudent &&
      showFirstInterestModal &&
      onboardingGuideVal.status !== 'COMPLETED'
    );

    const noticeHideRow = (studentSettingRows || []).find((r: any) => r.key === 'notice_hide:' + user.id);
    const todayKst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const rawNoticeHide = ((noticeHideRow as any)?.value && typeof (noticeHideRow as any).value === 'object') ? (noticeHideRow as any).value as Record<string, any> : {};
    const activeHiddenNotices: Record<string, string> = {};
    for (const [nid, hideDate] of Object.entries(rawNoticeHide)) {
      if (typeof hideDate === 'string' && hideDate >= todayKst) {
        activeHiddenNotices[nid] = hideDate;
      }
    }

    const data = {
      NANO_SERVER_DATA: true,
      NANO_BRAND: brand,
      NANO_CLIENT_IP: clientIp,
      NANO_RESTRICTED_MASTER: limited,
      NANO_SUPER_CONTENT_MASTER: isSuperContentMaster(user),
      NANO_BOOTSTRAP_MEMBER_ID: user.id,
      NANO_SERVER_HIDDEN_NOTICES: activeHiddenNotices,
      NANO_MEDIA_BASE_URL: r2PublicBase,
      NANO_USER_RECOMMENDS: myRecommends,
      NANO_SERVER_PREFERENCES: isStudent ? {
        value: (studentPrefRow as any)?.value || { wishlist: [], interests: [] },
        revision: Number((studentPrefRow as any)?.revision) || 0
      } : null,
      NANO_FIRST_INTEREST_POPUP: showFirstInterestModal,
      NANO_FIRST_HOME_GUIDE: showFirstHomeGuide,
      MIGRATED_BOOKS: (() => {
        // 카탈로그 캐시 단위로 사전 계산된 6,000+권 기본 엔트리를 재사용하여 피크타임 동시 접속 시 정규식·문자열 파싱 CPU 부하를 제거합니다.
        const precomputedEntries = getPrecomputedBookEntries(catalog.books, r2PublicBase);
        const resultList: Record<string, any>[] = [];
        for (const entry of precomputedEntries) {
          const b = entry.rawBook;
          const finalBookId = entry.finalBookId;
          const isBookRecommended = recommendationMap.has(b.id)
            ? recommendationMap.get(b.id) === true
            : (brand === 'NANO' && Boolean(b.isRecommended));

          const visibleQuizCount = accessibleQuizCounts.get(b.id) || { sets: 0, questions: 0 };
          // 학생 계정에는 응시 가능한(공개·소속 학원·공유 폴더) 북퀴즈가 1세트 이상 있는 도서만 노출합니다.
          if (isStudent && visibleQuizCount.questions <= 0) {
            continue;
          }

          const dynamicCert = (certCountMap.get(finalBookId) || 0) + (certCountMap.get(b.id) || 0);
          const dynamicWish = (wishCountMap.get(finalBookId) || 0) + (wishCountMap.get(b.id) || 0);
          const dynamicRec = (recCountMap.get(finalBookId) || 0) + (finalBookId !== b.id ? (recCountMap.get(b.id) || 0) : 0);

          const totalLikes = isStudent
            ? (socialStats.allLikes?.[finalBookId] || 0)
            : ((socialStats.baseLikes?.[finalBookId] || 0) + dynamicWish);
          const baseRecs = (socialStats.recommends?.[finalBookId] || 0) || (isBookRecommended ? 1 : 0);
          const totalRecs = baseRecs + dynamicRec;
          const totalCerts = (socialStats.legacyCerts?.[finalBookId] || 0) + dynamicCert;
          const weeklyCerts = dynamicCert > 0 ? dynamicCert : Math.max(0, Math.round(totalCerts * 0.35));

          const compactBook: Record<string, any> = { ...entry.baseCompact };
          if (isBookRecommended) compactBook.isRecommended = true;
          if (visibleQuizCount.questions > 0) compactBook.quizCount = visibleQuizCount.questions;
          if (visibleQuizCount.sets > 0) compactBook.quizSetCount = visibleQuizCount.sets;
          if (totalLikes > 0) compactBook.likes = totalLikes;
          if (totalRecs > 0) compactBook.recommends = totalRecs;
          if (totalCerts > 0) compactBook.quizCompletions = totalCerts;
          if (weeklyCerts > 0) compactBook.quizCount7d = weeklyCerts;

          if (!isStudent) {
            const creatorMeta = bookCreatorMap.get(finalBookId);
            const visibleSheets = bookSheets(contentAccess, b).filter(s => canReadContent(user, s, contentAccess)).map(s => sheetView(s, user, contentAccess));
            const liveCreatorName = creatorMeta ? resolveLiveAcademyName(contentAccess.academies, creatorMeta, '가맹 학원') : '';
            const originAcademySet = new Set<string>();
            const creatorOrigin = normalizeOriginAcademyName(liveCreatorName);
            if (creatorOrigin) originAcademySet.add(creatorOrigin);
            const quizOrigins = accessibleQuizAuthors.get(b.id);
            if (quizOrigins) quizOrigins.forEach(name => originAcademySet.add(name));
            visibleSheets.forEach(s => {
              const sheetOrigin = normalizeOriginAcademyName(s.academyName);
              if (sheetOrigin) originAcademySet.add(sheetOrigin);
            });
            const originAcademies = Array.from(originAcademySet);
            const canEditVal = !limited || bookCreatorMap.get(b.bookNo)?.ownerMemberId === user.id;

            if (!canEditVal) compactBook.canEdit = false;
            if (creatorMeta) {
              compactBook.creatorType = creatorMeta.authorType || 'ACADEMY';
              compactBook.academyId = creatorMeta.academyCode || creatorMeta.academyId || '';
              compactBook.academyName = liveCreatorName || '가맹 학원';
            }
            if (originAcademies.length > 0) compactBook.originAcademies = originAcademies;
            if (visibleSheets.length > 0) {
              const s0 = visibleSheets[0];
              const expectedLegacyId = 'legacy-' + b.id;
              const isStandardLegacy =
                visibleSheets.length === 1 &&
                s0.id === expectedLegacyId &&
                s0.name === b.title + '_나노시트.pdf' &&
                s0.academyName === '나노 본사' &&
                s0.ownerBrand === 'NANO' &&
                s0.isPublic === 'Y' &&
                (s0.revision || 0) === 0 &&
                s0.url === '/api/content?action=file&id=' + encodeURIComponent(expectedLegacyId);
              if (isStandardLegacy) {
                // 3,600+권의 표준 단일 레거시 나노시트는 1바이트 플래그(hs: 1|2)로만 전송하고 클라이언트에서 100% 원형 복원합니다.
                compactBook.hs = s0.isMine ? 2 : 1;
              } else {
                compactBook.hasSheet = true;
                compactBook.worksheetUrl = s0?.url || null;
                compactBook.worksheetList = visibleSheets;
              }
            }
          }
          resultList.push(compactBook);
        }
        return resultList;
      })(),
      MIGRATED_QUIZZES: quizzes,
      NANO_SERVER_CLASSES: classes.map(c => ({ id: c.id, serverId: c.id, name: c.name, grade: c.targetGrade || '', teacher: classTeacherMap.get(c.id) || '', academyId: c.academy.code })),
      NANO_SERVER_OWNED: owned.map(b => b.book.bookNo),
      NANO_SERVER_OWNED_RECORDS: Object.fromEntries(owned.map(b => [b.book.bookNo, b.id])),
      NANO_ACADEMY_NAME_BY_CODE: isStudent
        ? {}
        : Object.fromEntries(((limited ? academies : contentAccess.academies) || []).filter((a: any) => a?.code && a?.name).map((a: any) => [a.code, a.name])),
      NANO_SERVER_PAYMENTS: payments.map(paymentView),
      NANO_SERVER_DISPATCH: dispatches.map(d => ({ id: d.id, datetime: dispatchDate(d.sentAt), date: dispatchDate(d.sentAt), academyId: d.academy?.code || '', academyName: d.academy?.name || '삭제된 학원',
        ...dispatchTemplate(d.id, d.templateCode), className: d.className || '', studentName: d.studentName || '', resultMessage: d.resultMessage || '', receiver: `${d.recipientName} (${d.recipientPhone})`, receiverName: d.studentName ? `${d.studentName} / ${d.recipientName} (학부모)` : d.recipientName, receiverPhone: d.recipientPhone, summary: d.message, status: d.status, code: '' })),
      NANO_SERVER_BANNERS: banners.filter(b => user.role === 'MASTER' || (b.isActive && (!b.startDate || b.startDate <= new Date()) && (!b.endDate || b.endDate >= new Date()))).map(b => mapBannerRecord(b, bannerMetaMap.get(b.id) || {})),
      NANO_SERVER_THEMES: themes.map(t => {
        const meta = themeMetaMap.get(t.id) || {};
        const parsedOrder = typeof meta.order === 'number' && Number.isFinite(meta.order) ? meta.order : (parseInt(meta.order, 10) || null);
        // 커스텀 bookIds가 없는 테마는 5,600+권 중복 직렬화 대신 클라이언트 하이드레이터가 MIGRATED_BOOKS.themeId로 O(N) 자동 채움
        const customBookIds = Array.isArray(meta.bookIds) && meta.bookIds.length > 0 ? meta.bookIds : [];
        return {
          ...t,
          title: t.name,
          tag: '#' + String(t.name || '').replace(/^#/, ''),
          subTag: meta.subTag !== undefined ? meta.subTag : '',
          desc: meta.desc !== undefined ? meta.desc : (t.description || ''),
          image: meta.image || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&q=80',
          order: parsedOrder,
          active: meta.active === 'N' ? 'N' : 'Y',
          bookIds: customBookIds,
          updatedAt: meta._updatedAt || 0
        };
      }).sort((a, b) => {
        const oa = a.order != null ? a.order : 9999;
        const ob = b.order != null ? b.order : 9999;
        return oa !== ob ? oa - ob : String(a.id).localeCompare(String(b.id));
      }),
      NANO_SERVER_NOTICES: notices.filter(n => brandOf(noticeMetaMap.get(n.id)) === brand).filter(n => {
        // 선생님에게는 '원장' 전용으로 지정된 공지만 제외합니다(가맹 학원/전체 공지는 노출).
        if (user.role === 'TEACHER' && n.targetRole === 'DIRECTOR') return (noticeMetaMap.get(n.id) || {}).target !== '원장';
        return true;
      }).map(n => {
        const meta = noticeMetaMap.get(n.id) || {};
        const defaultTarget = n.targetRole === 'STUDENT' ? '학생' : n.targetRole === 'TEACHER' ? '가맹 학원' : n.targetRole === 'DIRECTOR' ? '가맹 학원' : n.targetRole === 'MASTER' ? '본사' : '전체';
        return {
          ...n,
          status: meta.status || '게시중',
          category: meta.category || '일반 공지',
          target: meta.target || defaultTarget,
          date: n.createdAt.toISOString().slice(0, 10),
          createdAt: n.createdAt.toISOString().slice(0, 10),
          isPinned: typeof meta.isPinned === 'boolean' ? meta.isPinned : n.isPinned,
          isPopup: typeof meta.isPopup === 'boolean' ? meta.isPopup : n.isPinned,
          popupStartDate: meta.popupStartDate || '',
          popupEndDate: meta.popupEndDate || '',
          link: meta.link || ''
        };
      }),
      MIGRATED_MEMBERS: members
        .filter(m => {
          if (m.username.startsWith('director_acad')) {
            const hasRealStaff = members.some(other => other.academy.code === m.academy.code && other.id !== m.id && ['DIRECTOR', 'TEACHER'].includes(other.role) && !other.username.startsWith('director_acad'));
            return !hasRealStaff;
          }
          return true;
        })
        .map((m, index) => {
        let lastLogin = '-';
        if (m.lastLoginAt) {
          try {
            const d = new Date(m.lastLoginAt);
            if (!isNaN(d.getTime())) {
              const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
              lastLogin = kst.toISOString().slice(0, 10) + ' ' + kst.toISOString().slice(11, 16);
            }
          } catch {}
        }
          const { password: _omittedPassword, ...safeMember } = m as any;
          return {
            ...safeMember,
            quizAvg: m.quizAvg == null ? 0 : Math.round(Number(m.quizAvg)),
          serverId: m.id,
          id: m.legacySeq || index + 1000000,
          academyId: m.academy.code,
          academyName: m.academy.name,
          classGroupId: m.classGroup?.id || null,
          className: m.classGroup?.name || '미지정',
          characterId: memberCharMap.get(m.id) || memberCharMap.get(m.username) || undefined,
          lastLogin,
          createdAt: m.createdAt.toISOString().slice(0, 10),
          updatedAt: m.updatedAt.toISOString()
        };
      }),
      MIGRATED_FRANCHISES: academies.map(a => {
        let admin = directorMembers.find(m => m.academy.code === a.code && !m.username.startsWith('director_acad'))
          || members.find(m => m.academy.code === a.code && ['DIRECTOR', 'TEACHER'].includes(m.role) && !m.username.startsWith('director_acad'));

        const realAdminId = admin ? admin.username : ((a.code === 'ACAD-143' || a.name.includes('루크러닝')) ? 'lookadmin' : '');

        let directorName = a.directorName;
        let phone = a.phone;
        if (admin && admin.name && (!directorName || directorName.endsWith(' 원장') || directorName.includes('원장'))) {
          directorName = admin.name;
        }
        if (admin && admin.phone && admin.phone !== '010-0000-0000' && (!phone || phone === '010-0000-0000')) {
          phone = admin.phone;
        }

        return {
          serverId: a.id,
          id: a.code,
          name: a.name,
          bizNumber: a.bizNo || '',
          director: directorName,
          phone: phone,
          email: a.email || '',
          region: a.address || '',
          address: a.address || '',
          memo: a.memo || '',
          adminId: realAdminId,
          maxStudents: a.maxStudents,
          kakaoBalance: a.kakaoBalance / 10, kakaoCount: Math.floor(a.kakaoBalance / 85),
          currentStudents: (a as any)._count?.members ?? 0,
          monthlyFee: a.monthlyFee,
          plan: a.plan,
          brand: brandOf(academyMetaMap.get(a.id)), status: academyMetaMap.get(a.id)?.uiStatus || a.status, autoUnapprove: academyMetaMap.get(a.id)?.autoUnapprove === true,
          joinDate: (a.joinDate || a.startDate).toISOString().slice(0, 10),
          startDate: a.startDate.toISOString().slice(0, 10),
          endDate: a.endDate.toISOString().slice(0, 10)
        };
      }),
      MIGRATED_LEARNING_LOGS: [],
      // 학생·일반 학원은 실시간 랭킹 API(/api/activity, /api/manage)를 사용하므로 초기 스크립트에 전체 랭킹 덤프를 싣지 않습니다.
      MIGRATED_RANKINGS: (isStudent ? [] : (user.role === 'MASTER' ? rankedMembers.slice(0, 200) : rankedMembers.filter(m => m.academy.code === user.academy.code).slice(0, 100))).map((m, index) => {
        let recent = '-';
        if (m.lastLoginAt) {
          try {
            const d = new Date(m.lastLoginAt);
            if (!isNaN(d.getTime())) {
              const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
              recent = kst.toISOString().slice(0, 10);
            }
          } catch {}
        }
        return {
          rank: index + 1,
          name: m.name,
          id: m.username,
          academy: m.academy.name,
          grade: m.grade || '',
          books: m.bookCount,
          accRate: Math.round(m.quizAvg || 0) + '%',
          points: m.points,
          recent
        };
      }),
      MIGRATED_ACADEMY_RANKINGS: user.role === 'MASTER' ? academyRankings : []
    };
    const sessionUser = { brand, brandPolicy: (user as any).brandPolicy, ...(isSuperContentMaster(user) ? { superContentMaster: true } : {}), id: user.username, memberId: user.id, name: user.name, studentName: user.name, studentId: user.username,
      role: user.role === 'MASTER' ? 'master' : user.role === 'STUDENT' ? 'student' : user.role === 'TEACHER' ? 'teacher' : 'admin',
      academyId: user.academy.code, academyName: user.academy.name, classGroup: members.find(m => m.id === user.id)?.classGroup?.name || '미지정', clientIp, server: true };
    const compactedBooks = compactBooksWithDictionary(data.MIGRATED_BOOKS);
    data.MIGRATED_BOOKS = compactedBooks.books;
    // 경량화된 도서/테마 배열을 클라이언트 메모리에서 O(N) 1회 순회로 원본 별칭·기본값까지 완전 복원합니다.
    const dictJson = JSON.stringify(compactedBooks.dict).replace(/</g, '\\u003c');
    const dictFieldsJson = JSON.stringify(DICT_BOOK_FIELDS);
    const hydrateScript = `\n(function(){var p=${JSON.stringify(`${r2PublicBase}/upload/book/`)},d=${dictJson},df=${dictFieldsJson},tb={};` +
      `window.MIGRATED_BOOKS.forEach(function(b){` +
      `for(var i=0;i<df.length;i++){var k=df[i];if(typeof b[k]==='number')b[k]=d[b[k]];}` +
      `if(b.hs){var lid='legacy-'+b.serverId,lu='/api/content?action=file&id='+encodeURIComponent(lid);` +
      `b.hasSheet=true;b.worksheetUrl=lu;b.worksheetList=[{id:lid,bookId:b.serverId,name:b.title+'_나노시트.pdf',academyName:'나노 본사',ownerBrand:'NANO',isPublic:'Y',isMine:b.hs===2,revision:0,url:lu}];delete b.hs;}` +
      `b.bookNo=b.id;b.pub=b.publisher||'';b.publisher=b.pub;b.isbn=b.isbn||'';` +
      `if(b.cover&&b.cover.charCodeAt(0)===94)b.cover=p+b.cover.slice(1);b.coverUrl=b.cover||'';` +
      `b.date=(b.createdAt||'').slice(0,10);b.series=b.series||'단권';b.cat=b.series;b.single=!b.series||b.series==='단권';` +
      `b.category=b.category||'K';b.subCategory=b.subCategory||'A';` +
      `b.cat1=b.subCategory==='C'?'비문학/정보글':b.subCategory==='B'?'인물 이야기 (위인)':'소설';` +
      `b.cat2=b.category==='F'?'외서':'국내서';` +
      `b.themeName=b.themeName||'';b.tag=b.themeName?'#'+b.themeName:'';b.themeTag=b.tag;b.subject=b.themeName||b.subject||'';` +
      `b.tags=Array.isArray(b.tags)?b.tags:[];b.description=b.description||'';b.synopsis=b.description;` +
      `b.thinkTitle=b.thinkTitle||'';b.thinkExtract=b.thinkTitle;b.thinkOpen=b.thinkTitle;` +
      `b.thinkQuiz=b.thinkQuiz||'';b.thinkInsert=b.thinkQuiz;b.isRecommended=Boolean(b.isRecommended);` +
      `b.canEdit=b.canEdit!==false;b.hasSheet=Boolean(b.hasSheet);b.sheet=b.hasSheet;` +
      `b.worksheetUrl=b.worksheetUrl||null;b.worksheet=b.worksheetUrl;` +
      `b.worksheetList=Array.isArray(b.worksheetList)?b.worksheetList:[];b.originAcademies=Array.isArray(b.originAcademies)?b.originAcademies:[];` +
      `b.quizCount=b.quizCount||0;b.quizSetCount=b.quizSetCount||0;b.hasQuiz=b.quizCount>0;` +
      `b.likes=b.likes||0;b.recommends=b.recommends||0;b.quizCompletions=b.quizCompletions||0;b.readCount=b.quizCompletions;b.quizCount7d=b.quizCount7d||0;` +
      `if(b.themeId){(tb[b.themeId]||(tb[b.themeId]=[])).push(b.bookNo);}` +
      `var qs=(window.MIGRATED_QUIZZES&&(window.MIGRATED_QUIZZES[b.id]||window.MIGRATED_QUIZZES[b.bookNo]))||null;` +
      `if(qs&&qs.length>0){b.quizSets=qs;b.hasQuiz=true;if(qs[0].questions){b.quizCount=qs.reduce(function(s,x){return s+(x.questions?x.questions.length:0);},0);}}else{b.quizSets=[];}` +
      `});` +
      `(window.NANO_SERVER_THEMES||[]).forEach(function(t){if(!Array.isArray(t.bookIds)||t.bookIds.length===0){t.bookIds=tb[t.id]||[];}});` +
      `})();`;
    const fullScript = 'sessionStorage.setItem("nano_auth_user", ' + JSON.stringify(JSON.stringify(sessionUser)).replace(/</g, '\\u003c') + ');\n' + Object.entries(data).map(([key, value]) => `window.${key} = ${JSON.stringify(value).replace(/</g, '\\u003c')};`).join('\n') + hydrateScript;
    return sendScriptResponse(req, res, fullScript);
  } catch (error: any) {
    return res.status(error.brandAccess ? 403 : 503).send('window.NANO_BOOTSTRAP_FAILED = true;');
  }
}
