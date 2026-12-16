import { restrictedMaster, brandAcademyIds, brandOf, operationInBrand, mapBannerRecord } from '../lib/portal-brand';
import { prisma } from '../lib/prisma';
import { authenticate, staff, master, need, text, failure, academyScope } from '../lib/portal-http';
import { hashPassword } from '../lib/portal-auth';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { monthWindow } from '../lib/portal-learning';
import { loadContentAccess, quizContent, canReadContent, ownsContent, bookSheets, sheetView, resolveLiveAcademyName, syncRenamedAcademyContentSettings } from '../lib/portal-content';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const EXCLUDED_GEMINI_MODEL_PATTERN = /(embedding|aqa|imagen|veo|-tts\b|-image\b|-image-preview\b|-transcribe\b|native-audio|robotics|computer-use|deep-research|customtools)/i;

function encryptManageGeminiKey(plainKey: string): string {
  const trimmed = String(plainKey || '').trim();
  if (!trimmed || trimmed.startsWith('enc:v1:')) return trimmed;
  const secret = (process.env.PORTAL_AUTH_SECRET || '').trim();
  if (secret.length < 32) return trimmed;
  const key = createHash('sha256').update('nano-gemini-key-v1:' + secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptManageGeminiKey(stored?: unknown): string {
  const trimmed = typeof stored === 'string' ? stored.trim() : '';
  if (!trimmed) return '';
  if (!trimmed.startsWith('enc:v1:')) return trimmed;
  const parts = trimmed.split(':');
  const secret = (process.env.PORTAL_AUTH_SECRET || '').trim();
  if (parts.length !== 5 || secret.length < 32) return '';
  try {
    const key = createHash('sha256').update('nano-gemini-key-v1:' + secret).digest();
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[2], 'hex'));
    decipher.setAuthTag(Buffer.from(parts[3], 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(parts[4], 'hex')), decipher.final()]).toString('utf8').trim();
  } catch {
    return '';
  }
}

function assertPasswordPolicyForRole(rawPw: string, role: string) {
  if (role === 'STUDENT') {
    need(rawPw.length >= 6 && rawPw.length <= 128, '학생 비밀번호는 6~128자로 입력해 주세요.');
    return;
  }
  need(rawPw.length >= 8 && rawPw.length <= 128 && /[A-Za-z]/.test(rawPw) && /\d/.test(rawPw), '관리자(원장·교사·본사) 비밀번호는 영문과 숫자를 포함해 8~128자로 입력해 주세요.');
}

/** 도서 분류(category/subCategory)와 권장 학년으로 [Cat2][Cat1][Grade] 3자리 접두어를 산출합니다. */
function bookCodePrefixFor(category?: string | null, subCategory?: string | null, grade?: string | null): string {
  const c2Raw = String(category || '').trim();
  let c2Code = 'K';
  if (c2Raw.includes('외서') || c2Raw.toUpperCase() === 'F') c2Code = 'F';
  else if (c2Raw.includes('구분') || c2Raw.toUpperCase() === 'N') c2Code = 'N';

  const c1Raw = String(subCategory || '').trim();
  let c1Code = 'A';
  if (c1Raw.includes('인물') || c1Raw.includes('위인') || c1Raw.toUpperCase() === 'B') c1Code = 'B';
  else if (c1Raw.includes('비문학') || c1Raw.includes('정보') || c1Raw.toUpperCase() === 'C') c1Code = 'C';

  const gStr = String(grade || '').trim();
  let gCode = '3';
  if (gStr.includes('유치') || gStr.includes('유아') || gStr.includes('미취학') || gStr === '0') gCode = '0';
  else if (gStr.includes('중등 1') || gStr.includes('중1') || gStr === '7') gCode = '7';
  else if (gStr.includes('중등 2') || gStr.includes('중2') || gStr === '8') gCode = '8';
  else if (gStr.includes('중등 3') || gStr.includes('중3') || gStr === '9') gCode = '9';
  else if (gStr.includes('1학년') && !gStr.includes('중등')) gCode = '1';
  else if (gStr.includes('2학년') && !gStr.includes('중등')) gCode = '2';
  else if (gStr.includes('3학년') && !gStr.includes('중등')) gCode = '3';
  else if (gStr.includes('4학년')) gCode = '4';
  else if (gStr.includes('5학년')) gCode = '5';
  else if (gStr.includes('6학년')) gCode = '6';
  else {
    const gm = gStr.match(/\d/);
    if (gm) gCode = gm[0];
  }
  return `${c2Code}${c1Code}${gCode}`;
}

/** DB에 저장된 동일 접두어 도서 중 가장 큰 순번 다음 번호([prefix][5자리순번])를 발급합니다. */
async function allocateServerBookNo(tx: any, prefix: string): Promise<string> {
  let maxSeq = 0;
  if (tx?.book && typeof tx.book.findMany === 'function') {
    const existing = await tx.book.findMany({
      where: { bookNo: { startsWith: prefix } },
      select: { bookNo: true }
    });
    const pattern = new RegExp(`^${prefix}(\\d+)$`);
    for (const row of existing || []) {
      const m = String(row?.bookNo || '').match(pattern);
      if (m) {
        const num = parseInt(m[1], 10);
        if (!isNaN(num) && num < 1000000 && num > maxSeq) maxSeq = num;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

function normalizeManageGeminiModel(rawModel?: unknown): string {
  const trimmed = typeof rawModel === 'string' ? rawModel.trim().replace(/^models\//i, '') : '';
  if (!trimmed) return DEFAULT_GEMINI_MODEL;
  return /^[a-zA-Z0-9._-]+$/.test(trimmed) ? trimmed : DEFAULT_GEMINI_MODEL;
}

function compareManageGeminiModel(aId: string, bId: string): number {
  const parseNums = (id: string) => {
    const m = id.match(/^gemini-(\d+)(?:\.(\d+))?/i);
    if (!m) return [0, 0];
    return [parseInt(m[1], 10) || 0, parseInt(m[2] || '0', 10) || 0];
  };
  const [aMaj, aMin] = parseNums(aId);
  const [bMaj, bMin] = parseNums(bId);
  if (bMaj !== aMaj) return bMaj - aMaj;
  if (bMin !== aMin) return bMin - aMin;
  const rankVariant = (id: string) => {
    const lower = id.toLowerCase();
    if (lower.endsWith('-flash')) return 0;
    if (lower.includes('-flash') && !lower.includes('lite')) return 1;
    if (lower.endsWith('-pro')) return 2;
    if (lower.includes('-pro')) return 3;
    if (lower.includes('flash-lite')) return 4;
    return 5;
  };
  const vr = rankVariant(aId) - rankVariant(bId);
  return vr !== 0 ? vr : aId.localeCompare(bId);
}

async function fetchManageGoogleAiStudioModels(apiKey: string): Promise<Array<{ id: string; displayName: string; description: string }>> {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey || cleanKey.startsWith('sk-')) return [];
  const collected: Array<{ id: string; displayName: string; description: string }> = [];
  const seen = new Set<string>();
  let pageToken = '';

  for (let page = 0; page < 5; page++) {
    const queryStr = pageToken ? `pageSize=100&pageToken=${encodeURIComponent(pageToken)}` : 'pageSize=100';
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?${queryStr}`, {
      method: 'GET',
      headers: { 'x-goog-api-key': cleanKey },
      signal: AbortSignal.timeout(7000)
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`Google AI Studio 모델 조회 실패 (HTTP ${resp.status}): ${errText.slice(0, 200)}`);
    }
    const payload: any = await resp.json();
    const rows = Array.isArray(payload?.models) ? payload.models : [];
    for (const m of rows) {
      const id = String(m?.name || '').trim().replace(/^models\//i, '');
      if (!/^gemini-/i.test(id) || EXCLUDED_GEMINI_MODEL_PATTERN.test(id)) continue;
      const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (!methods.includes('generateContent') || seen.has(id)) continue;
      seen.add(id);
      collected.push({
        id,
        displayName: String(m?.displayName || id).trim(),
        description: String(m?.description || '').trim()
      });
    }
    pageToken = typeof payload?.nextPageToken === 'string' ? payload.nextPageToken.trim() : '';
    if (!pageToken) break;
  }

  return collected.sort((a, b) => compareManageGeminiModel(a.id, b.id));
}

let quizAuthorMap: Record<string, any> = {};
try { quizAuthorMap = require('../lib/quiz-authors.json'); } catch {}

// 학원 고유 ID를 음수 정수(legacyQuizSeq)로 결정론적 변환하여 본사/레거시 양수 시퀀스와 충돌 없이 학원별 출제 세트를 격리
function computeAcademyQuizSeq(acadKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < acadKey.length; i++) {
    hash ^= acadKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = Math.abs(hash | 0) % 1800000000;
  return -(100000 + positive);
}

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

function decodeHtmlEntities(raw: string): string {
  return String(raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function cleanAuthorChunk(raw: string): string {
  return decodeHtmlEntities(String(raw || '').replace(/<[^>]+>/g, ' '))
    .replace(/정보\s*더\s*보기|정보\s*감추기|외\s*\d+명/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+저$/g, '')
    .trim()
    .slice(0, 100);
}

/** Yes24 도서 검색 HTML에서 첫 번째 도서의 저자명을 추출합니다. */
export function parseYes24Author(html: string): string {
  const m = String(html || '').match(/<span[^>]*class="[^"]*info_auth[^"]*"[^>]*>([\s\S]*?)(?=<span[^>]*class="[^"]*info_pub|<\/div>|$)/i);
  if (!m) return '';
  const withoutMoreBtn = m[1].replace(/<a[^>]*class="[^"]*btn_more[^"]*"[^>]*>[\s\S]*?<\/a>/gi, ' ');
  return cleanAuthorChunk(withoutMoreBtn);
}

/** 알라딘 도서 검색 HTML에서 첫 번째 도서의 저자명을 추출합니다. */
export function parseAladinAuthor(html: string): string {
  const m = String(html || '').match(/<li[^>]*>[\s\S]{0,1200}?AuthorSearch=[\s\S]*?<\/li>/i);
  if (!m) return '';
  const beforePub = m[0].split(/\|(?![^<]*>)/)[0] || m[0];
  return cleanAuthorChunk(beforePub.replace(/\((?:지은이|원작)\)/g, ''));
}

/** 카카오 도서 API에서 저자가 누락된 신간 등을 위해 Yes24 → 알라딘 순으로 보조 조회합니다. */
export async function lookupAuthorByIsbn(isbn: string): Promise<{ author: string; source: string }> {
  const cleanIsbn = String(isbn || '').replace(/[^0-9xX]/g, '').trim();
  if (!cleanIsbn) return { author: '', source: '' };

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
  };

  try {
    const yesRes = await fetch(`https://www.yes24.com/Product/Search?domain=ALL&query=${encodeURIComponent(cleanIsbn)}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (yesRes.ok) {
      const author = parseYes24Author(await yesRes.text());
      if (author) return { author, source: 'yes24' };
    }
  } catch { /* Yes24 네트워크 오류 시 다음 보조 소스 시도 */ }

  try {
    const aladinRes = await fetch(`https://www.aladin.co.kr/search/wsearchresult.aspx?SearchTarget=Book&SearchWord=${encodeURIComponent(cleanIsbn)}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (aladinRes.ok) {
      const author = parseAladinAuthor(await aladinRes.text());
      if (author) return { author, source: 'aladin' };
    }
  } catch { /* 알라딘 네트워크 오류 무시 */ }

  return { author: '', source: '' };
}

const memberFields = { id: true, username: true, name: true, role: true, status: true, grade: true, school: true, gender: true, phone: true,
  parentName: true, parentPhone: true, parentEmail: true, reportYn: true, classGroupId: true, points: true, bookCount: true, quizAvg: true, updatedAt: true } as const;
function enumValue(value: any, values: string[], label: string) { need(values.includes(value), label + ' 값을 확인해 주세요.'); return value; }
function date(value: any, label: string) { const result = new Date(value); need(Number.isFinite(+result), label + ' 날짜를 입력해 주세요.'); return result; }
// 마스터(전국/특정 가맹점) 및 학원 관리자 포트폴리오 조회·보강 헬퍼
async function queryPortfolios(academyId: string, isMasterAll: boolean, query: any, allowedIds?: string[]) {
  const targetId = typeof query?.id === 'string' ? query.id.trim() : '';
  const where: any = isMasterAll
    ? { scope: allowedIds ? { in: allowedIds.map(id => 'portfolio:' + id) } : { startsWith: 'portfolio:' }, ...(targetId ? { key: targetId } : {}) }
    : { scope: 'portfolio:' + academyId, ...(targetId ? { key: targetId } : {}) };

  const rows = await prisma.portalSetting.findMany({
    where,
    orderBy: { updatedAt: 'desc' }
  });

  const academyIds = [...new Set(rows.map((r: any) => String(r.scope || '').replace(/^portfolio:/, '')).filter(Boolean))];
  const memberIds = [...new Set(rows.map((r: any) => (r.value as any)?.memberId).filter(Boolean).map(String))];

  const [academies, members] = await Promise.all([
    academyIds.length && typeof prisma.academy?.findMany === 'function'
      ? prisma.academy.findMany({
          where: { id: { in: academyIds }, deletedAt: null },
          select: { id: true, code: true, name: true }
        })
      : Promise.resolve([]),
    memberIds.length && typeof prisma.member?.findMany === 'function'
      ? prisma.member.findMany({
          where: { id: { in: memberIds } },
          select: {
            id: true,
            username: true,
            name: true,
            school: true,
            grade: true,
            teacherName: true,
            classGroupId: true,
            classGroup: { select: { id: true, name: true } }
          }
        })
      : Promise.resolve([])
  ]);

  const academyMap = new Map(academies.map((a: any) => [a.id, a]));
  const memberMap = new Map(members.map((m: any) => [m.id, m]));
  const hasAcademyFilter = isMasterAll && academyIds.length > 0 && typeof prisma.academy?.findMany === 'function';

  // 학원 포트폴리오와 동일한 도서 카테고리·태그(나의 독서 취향) 및 교사·첨삭 코멘트 보강 데이터 조회
  const allBookKeys = new Set<string>();
  const allBookTitles = new Set<string>();
  for (const r of rows) {
    const valBooks = Array.isArray((r.value as any)?.books) ? (r.value as any).books : [];
    for (const b of valBooks) {
      if (!b || typeof b !== 'object') continue;
      if (b.bookId) allBookKeys.add(String(b.bookId).trim());
      if (b.bookNo) allBookKeys.add(String(b.bookNo).trim());
      if (b.title) allBookTitles.add(String(b.title).trim());
    }
  }

  let catalogBooks: any[] = [];
  if ((allBookKeys.size > 0 || allBookTitles.size > 0) && typeof (prisma as any).book?.findMany === 'function') {
    const keysArr = [...allBookKeys];
    const titlesArr = [...allBookTitles];
    const orConds: any[] = [];
    if (keysArr.length > 0) {
      orConds.push({ id: { in: keysArr } }, { bookNo: { in: keysArr } });
    }
    if (titlesArr.length > 0) {
      orConds.push({ title: { in: titlesArr } });
    }
    if (orConds.length > 0) {
      catalogBooks = await prisma.book.findMany({
        where: { OR: orConds },
        select: { id: true, bookNo: true, title: true, author: true, publisher: true, coverUrl: true, category: true, subCategory: true, subject: true, tags: true }
      });
    }
  }

  // 단건 상세 조회 시 지도교사(class_meta)와 나노시트 첨삭·생각담기 코멘트(quiz_attempts) 추가 조회
  const classTeacherMap = new Map<string, string>();
  const attemptById = new Map<string, any>();
  const attemptByBook = new Map<string, any>();
  if (targetId && rows.length > 0) {
    const firstStu = memberMap.get(String((rows[0].value as any)?.memberId || ''));
    const classId = firstStu?.classGroupId || firstStu?.classGroup?.id;
    if (classId && !firstStu?.teacherName && typeof (prisma as any).portalSetting?.findUnique === 'function') {
      const metaRow = await prisma.portalSetting.findUnique({ where: { key: 'class_meta:' + classId } }).catch(() => null);
      const tName = (metaRow?.value as any)?.teacher;
      if (tName) classTeacherMap.set(String(classId), String(tName).trim());
    }
    if (firstStu?.id && typeof (prisma as any).quizAttempt?.findMany === 'function') {
      const attempts = await prisma.quizAttempt.findMany({
        where: { memberId: firstStu.id, score: { gte: 60 } },
        orderBy: { completedAt: 'desc' },
        select: { id: true, bookId: true, answers: true }
      });
      for (const a of attempts) {
        attemptById.set(String(a.id), a);
        if (!attemptByBook.has(String(a.bookId))) {
          attemptByBook.set(String(a.bookId), a);
        }
      }
    }
  }

  const enriched = rows
    .map((p: any) => {
      const rowAcadId = String(p.scope || '').replace(/^portfolio:/, '');
      const acad: any = academyMap.get(rowAcadId);
      if (hasAcademyFilter && !acad) return null;

      const val = (p.value || {}) as any;
      const stu: any = memberMap.get(String(val.memberId || ''));
      const rawBooksArr = Array.isArray(val.books) ? val.books : [];
      const booksArr = rawBooksArr.map((b: any) => {
        if (!b || typeof b !== 'object') return b;
        const bIdStr = String(b.bookId || b.bookNo || '').trim();
        const bCleanTitle = String(b.title || '').replace(/\s+/g, '').toLowerCase();
        const matched = catalogBooks.find(cb =>
          (bIdStr && (cb.id === bIdStr || cb.bookNo === bIdStr)) ||
          (bCleanTitle && String(cb.title || '').replace(/\s+/g, '').toLowerCase() === bCleanTitle)
        );
        const rawTags = Array.isArray(b.tags) && b.tags.length > 0
          ? b.tags
          : (matched?.tags ? String(matched.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : []);
        const att = (b.attemptId ? attemptById.get(String(b.attemptId)) : null) ||
          (b.bookId ? attemptByBook.get(String(b.bookId)) : null) ||
          (matched?.id ? attemptByBook.get(String(matched.id)) : null);
        const attDetails = (att?.answers && !Array.isArray(att.answers) && typeof att.answers === 'object' ? att.answers : {}) as any;

        return {
          ...b,
          bookNo: b.bookNo || matched?.bookNo || '',
          subCategory: b.subCategory || matched?.subCategory || '',
          category: b.category || matched?.category || '',
          subject: b.subject || matched?.subject || '',
          tags: rawTags,
          pub: b.pub || b.publisher || matched?.publisher || '',
          author: b.author || matched?.author || '',
          cover: b.cover || matched?.coverUrl || '',
          ...(attDetails.thoughtTeacherComment && !b.thoughtTeacherComment ? { thoughtTeacherComment: attDetails.thoughtTeacherComment } : {}),
          ...(attDetails.worksheetAiResult && !b.worksheetAiResult ? { worksheetAiResult: attDetails.worksheetAiResult } : {})
        };
      });

      const resolvedTeacher = String(
        stu?.teacherName ||
        (stu?.classGroupId ? classTeacherMap.get(String(stu.classGroupId)) : '') ||
        val.teacher ||
        ''
      ).trim();

      const scores = booksArr
        .map((b: any) => (b?.score == null || b?.score === '' ? NaN : Number(String(b.score).replace(/[^0-9.]/g, ''))))
        .filter(Number.isFinite);

      const fallbackQuizAvg = val.quizAvg != null && val.quizAvg !== '' ? Number(String(val.quizAvg).replace(/[^0-9.]/g, '')) : NaN;
      const quizAvgNum = scores.length
        ? Math.round((scores.reduce((sum: number, n: number) => sum + n, 0) / scores.length) * 10) / 10
        : (Number.isFinite(fallbackQuizAvg) ? fallbackQuizAvg : null);

      const rawDate = val.createdAt || p.updatedAt || p.createdAt;
      const parsedDate = rawDate ? new Date(rawDate) : new Date();
      const kstIso = Number.isFinite(+parsedDate) ? new Date(+parsedDate + 9 * 3600000).toISOString() : '';
      const kstDate = kstIso ? kstIso.slice(0, 10) : '';
      const issueDate = kstIso ? `${kstIso.slice(0, 10)} ${kstIso.slice(11, 16)}` : '';

      return {
        ...val,
        id: p.key,
        revision: p.revision,
        academyId: acad?.code || val.academyId || '',
        academyName: acad?.name || val.academyName || '',
        studentId: stu?.username || val.studentId || '',
        studentName: stu?.name || val.name || val.studentName || '학생',
        school: stu?.school || val.school || '',
        grade: stu?.grade || val.grade || '',
        classGroup: stu?.classGroup?.name || val.classGroup || '미지정',
        teacher: resolvedTeacher || val.teacher || '',
        period: val.period || (val.from && val.to ? `${val.from} ~ ${val.to}` : ''),
        books: booksArr,
        bookCount: booksArr.length,
        quizAvgNum,
        quizAvg: quizAvgNum !== null ? `${quizAvgNum}점` : (val.quizAvg || '-'),
        issueDate,
        kstDate,
        createdAt: val.createdAt || (Number.isFinite(+parsedDate) ? parsedDate.toISOString() : '')
      };
    })
    .filter(Boolean) as any[];

  const curKstYm = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);
  const scoredItems = enriched.filter(item => typeof item.quizAvgNum === 'number' && Number.isFinite(item.quizAvgNum));
  const totalBookCount = enriched.reduce((sum, item) => sum + (Number(item.bookCount) || 0), 0);
  const stats = {
    totalIssuedCount: enriched.length,
    monthIssuedCount: enriched.filter(item => String(item.kstDate || '').slice(0, 7) === curKstYm).length,
    totalBookCount,
    avgBookCount: enriched.length ? Math.round((totalBookCount / enriched.length) * 10) / 10 : 0,
    avgQuizScore: scoredItems.length
      ? Math.round((scoredItems.reduce((sum, item) => sum + item.quizAvgNum, 0) / scoredItems.length) * 10) / 10
      : 0
  };

  if (targetId) {
    return { items: enriched, stats };
  }

  const classGroup = typeof query?.classGroup === 'string' ? query.classGroup.trim() : '';
  const startDate = typeof query?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.startDate) ? query.startDate : '';
  const endDate = typeof query?.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.endDate) ? query.endDate : '';
  const search = typeof query?.search === 'string' ? query.search.trim().slice(0, 100).toLowerCase() : '';

  const filtered = enriched.filter(item => {
    if (classGroup && classGroup.toUpperCase() !== 'ALL' && item.classGroup !== classGroup) return false;
    if (startDate && (!item.kstDate || item.kstDate < startDate)) return false;
    if (endDate && (!item.kstDate || item.kstDate > endDate)) return false;
    if (search) {
      const hay = [item.studentName, item.studentId, item.title, item.academyName, item.school, item.id, item.period]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => String(b.createdAt || b.issueDate || '').localeCompare(String(a.createdAt || a.issueDate || '')));
  return { items: filtered, stats };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await authenticate(req); staff(user);
    const entity = String(req.query.entity || 'members');
    // 학원 자체의 생성·수정은 아직 존재하지 않는 코드도 받을 수 있으므로 세션 학원을 기준으로 권한만 확인합니다.
    const isMasterAllPortfolios = entity === 'portfolios' && req.method === 'GET' && user.role === 'MASTER' && (!req.query.academy || String(req.query.academy).trim().toUpperCase() === 'ALL');
    const academyId = (entity === 'academies' || isMasterAllPortfolios) ? user.academyId : await academyScope(user, req.query.academy);
    const body = req.body || {}; const input = body.data || body;
    const operationScope = ({ notices: 'notice_meta', themes: 'theme_meta', banners: 'banner_meta' } as Record<string, string>)[entity];
    if (entity === 'recommendations') {
      master(user);
      const scope = 'brand_recommend:' + user.portalBrand;
      if (req.method === 'GET') return res.json({ items: await prisma.portalSetting.findMany({ where: { scope } }) });
      const book = await prisma.book.findUnique({ where: { id: String(input.bookId || '') } });
      need(book && typeof input.recommended === 'boolean', '추천 도서와 상태를 확인해 주세요.');
      const value = { recommended: input.recommended, bookId: book.id };
      const key = scope + ':' + book.id;
      await prisma.portalSetting.upsert({ where: { key }, create: { key, scope, value }, update: { value } });
      return res.json({ ok: true });
    }
    if (req.method === 'POST' && operationScope) {
      const effectiveOpBrand = entity === 'themes' ? 'NANO' : user.portalBrand;
      if (input.id) await operationInBrand(operationScope, String(input.id), effectiveOpBrand);
      if (body.operation === 'reorder' && Array.isArray(input.orders)) {
        for (const entry of input.orders) await operationInBrand(operationScope, String(entry.id), effectiveOpBrand);
      }
    }
    if (req.method === 'POST') {
      need(['save','delete','import','restore'].includes(body.operation) || (entity === 'themes' && body.operation === 'reorder') || (entity === 'owned' && body.operation === 'bulk') || (entity === 'quizzes' && (body.operation === 'replace' || body.operation === 'bulk_import')) || entity === 'summarize_synopsis', `지원하지 않는 요청 작업입니다. (대상: ${entity}, 작업: ${body.operation || '미지정'})`);
      if (body.operation === 'restore') need(entity === 'academies', '복구할 수 없는 항목입니다.');
      if (body.operation === 'delete' || body.operation === 'restore') {
        const hasBatchIds = body.operation === 'delete' && entity === 'assignments' && Array.isArray(input.ids) && input.ids.length > 0;
        need((typeof input.id === 'string' && input.id.length > 0) || hasBatchIds, '대상 항목을 선택해 주세요.');
      }
    }
    if (req.method === 'GET') {
      if (entity === 'rankings') {
        const mode = req.query.mode ? String(req.query.mode).toUpperCase() : '';
        if (!mode) {
          const totals = await prisma.pointHistory.groupBy({ by: ['memberId'], where: { createdAt: monthWindow(String(req.query.period)), member: { academyId, role: 'STUDENT', status: 'APPROVED' } }, _sum: { amount: true } });
          totals.sort((a,b) => (b._sum.amount || 0) - (a._sum.amount || 0) || a.memberId.localeCompare(b.memberId));
          const members = await prisma.member.findMany({ where: { id: { in: totals.map(t => t.memberId) } }, select: { id: true, name: true, username: true } });
          return res.json({ items: totals.map((t,index) => ({ id: t.memberId, rank: index + 1, name: members.find(m => m.id === t.memberId)?.name || '', username: members.find(m => m.id === t.memberId)?.username, points: t._sum.amount || 0 })) });
        }

        // 확장 랭킹 조회 (MONTH / RANGE / ALL) - 학원 관리자 및 본사 마스터 전국 랭킹 실데이터 엔진
        need(['MONTH', 'RANGE', 'ALL'].includes(mode), '랭킹 조회 모드를 확인해 주세요.');
        const isGlobal = String(req.query.scope || '') === 'global';
        if (isGlobal) master(user);

        let gteDate: Date | null = null;
        let ltDate: Date | null = null;
        if (mode === 'MONTH') {
          const mw = monthWindow(String(req.query.month || req.query.period || 'month'));
          gteDate = mw.gte;
          ltDate = mw.lt;
        } else if (mode === 'RANGE') {
          const sMatch = String(req.query.startDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
          const eMatch = String(req.query.endDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
          if (sMatch) gteDate = new Date(Date.UTC(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3])) - 9 * 3600000);
          if (eMatch) ltDate = new Date(Date.UTC(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]) + 1) - 9 * 3600000);
          if (gteDate && ltDate) need(ltDate > gteDate, '조회 시작일과 종료일을 확인해 주세요.');
        }

        const hasLower = gteDate !== null;
        const hasUpper = ltDate !== null;
        const lowerBound = gteDate || new Date(0);
        const upperBound = ltDate || new Date('2100-01-01T00:00:00Z');

        // 전국 랭킹 시스템은 나노(NANO)와 정답이 있는 독서(JD) 전체 가맹점·학생을 브랜드 구분 없이 공유 집계합니다.
        const studentRows = await prisma.$queryRaw<Array<any>>`
          WITH eligible AS (
            SELECT m.id, m.username, m.name, m.grade, m."academyId",
                   a.code AS "academyCode", a.name AS "academyName", a.address AS "academyRegion",
                   c.name AS "className"
            FROM members m
            JOIN academies a ON a.id = m."academyId"
            LEFT JOIN class_groups c ON c.id = m."classGroupId"
            WHERE m.role = 'STUDENT' AND m.status = 'APPROVED'
              AND a.status = 'ACTIVE' AND a."deletedAt" IS NULL
              AND (${isGlobal} OR m."academyId" = ${academyId})
          ),
          pt_agg AS (
            SELECT p."memberId", GREATEST(0, COALESCE(SUM(p.amount), 0))::int AS points
            FROM point_histories p
            JOIN eligible e ON e.id = p."memberId"
            WHERE (${!hasLower} OR p."createdAt" >= ${lowerBound})
              AND (${!hasUpper} OR p."createdAt" < ${upperBound})
              AND (${!isGlobal} OR COALESCE(p."pointType", '') NOT LIKE 'MANUAL%')
            GROUP BY p."memberId"
          ),
          qa_agg AS (
            SELECT q."memberId",
                   COUNT(DISTINCT CASE WHEN q.score >= 60 THEN q."bookId" END)::int AS books,
                   ROUND(AVG(q.score)::numeric, 1)::float AS "quizAvg",
                   MAX(q."completedAt") AS "lastCompletedAt"
            FROM quiz_attempts q
            JOIN eligible e ON e.id = q."memberId"
            WHERE (${!hasLower} OR q."completedAt" >= ${lowerBound})
              AND (${!hasUpper} OR q."completedAt" < ${upperBound})
            GROUP BY q."memberId"
          )
          SELECT e.id, e.username, e.name, e.grade, e."academyCode", e."academyName", e."academyRegion", e."className",
                 COALESCE(p.points, 0)::int AS points,
                 COALESCE(qa.books, 0)::int AS books,
                 qa."quizAvg",
                 qa."lastCompletedAt"
          FROM eligible e
          LEFT JOIN pt_agg p ON p."memberId" = e.id
          LEFT JOIN qa_agg qa ON qa."memberId" = e.id
          ORDER BY COALESCE(p.points, 0) DESC, COALESCE(qa.books, 0) DESC, e.name ASC, e.id ASC
        `;

        const monthsRows = await prisma.$queryRaw<Array<{ month: string }>>`
          SELECT DISTINCT to_char(p."createdAt" + interval '9 hours', 'YYYY-MM') AS month
          FROM point_histories p
          JOIN members m ON m.id = p."memberId"
          WHERE m.role = 'STUDENT' AND (${isGlobal} OR m."academyId" = ${academyId})
          ORDER BY month DESC
          LIMIT 24
        `;

        let academyItems: any[] = [];
        if (isGlobal) {
          const acadMap = new Map<string, { code: string; name: string; region: string; students: number; activeStudents: number; points: number; books: number }>();
          for (const r of studentRows) {
            if (r.academyCode === 'ACAD-HQ') continue;
            const key = r.academyCode || r.academyName;
            const cur = acadMap.get(key) || {
              code: r.academyCode || '',
              name: r.academyName || '소속 미상',
              region: String(r.academyRegion || '').split(' ').slice(0, 2).join(' ') || '전국',
              students: 0,
              activeStudents: 0,
              points: 0,
              books: 0,
            };
            cur.students += 1;
            const pts = Number(r.points) || 0;
            const bks = Number(r.books) || 0;
            if (pts > 0 || bks > 0) cur.activeStudents += 1;
            cur.points += pts;
            cur.books += bks;
            acadMap.set(key, cur);
          }
          academyItems = Array.from(acadMap.values())
            .filter((ac) => ac.points > 0 || mode === 'ALL')
            .sort((a, b) => b.points - a.points || b.books - a.books || a.name.localeCompare(b.name, 'ko'))
            .map((ac, idx) => ({
              rank: idx + 1,
              code: ac.code,
              name: ac.name,
              region: ac.region,
              students: ac.students,
              avgBooks: (ac.students > 0 ? (ac.books / ac.students).toFixed(1) : '0.0') + '권',
              participation: (ac.students > 0 ? Math.min(100, Math.round((ac.activeStudents / ac.students) * 100)) : 0) + '%',
              points: ac.points,
              badge: idx === 0 ? '최우수 가맹점' : idx < 3 ? '우수 가맹점' : '일반 가맹점',
            }));
        }

        const activeStudents = studentRows.filter((r) => Number(r.points) > 0);
        // 500명 상위 절단을 제거하여 학원 필터/검색 시 501위 이하 학생도 누락 없이 조회되도록 전체 반환합니다.
        const topStudents = activeStudents.map((r, idx) => ({
          id: r.username,
          serverId: r.id,
          username: r.username,
          rank: idx + 1,
          name: r.name,
          academy: r.academyName,
          academyCode: r.academyCode,
          className: r.className || '미지정',
          grade: r.grade || '미등록',
          books: Number(r.books) || 0,
          quizAvg: r.quizAvg != null ? Number(r.quizAvg) : null,
          accRate: r.quizAvg != null ? `${Math.round(Number(r.quizAvg))}%` : '-',
          points: Number(r.points) || 0,
          lastCompletedAt: r.lastCompletedAt ? new Date(r.lastCompletedAt).toISOString() : null,
        }));

        return res.json({
          mode,
          months: monthsRows.map((m) => m.month).filter(Boolean),
          items: topStudents,
          academyItems,
        });
      }
      if (entity === 'point_logs') {
        const targetKey = String(req.query.memberId || req.query.username || '').trim();
        need(targetKey.length > 0, '조회할 원생을 선택해 주세요.');
        const student = await prisma.member.findFirst({
          where: {
            role: 'STUDENT',
            ...(user.role === 'MASTER' ? {} : { academyId }),
            OR: [{ id: targetKey }, { username: targetKey }],
          },
          select: { id: true, username: true, name: true, points: true },
        });
        need(student, '해당 원생 정보를 찾을 수 없습니다.', 404);
        const logs = await prisma.pointHistory.findMany({
          where: { memberId: student!.id },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 100,
        });
        return res.json({ student, items: logs });
      }
      if (entity === 'members') return res.json({ items: await prisma.member.findMany({ where: { academyId }, select: memberFields, orderBy: { name: 'asc' } }) });
      if (entity === 'classes') return res.json({ items: await prisma.classGroup.findMany({ where: { academyId }, orderBy: { name: 'asc' } }) });
      if (entity === 'academies') {
        master(user);
        const rows = await prisma.academy.findMany({ where: { deletedAt: null, ...(restrictedMaster(user) ? { id: { in: await brandAcademyIds('JD') } } : {}) }, orderBy: { name: 'asc' } });
        const metadata = await prisma.portalSetting.findMany({ where: { scope: 'academy_meta' } });
        const brands = new Map(metadata.map(row => [row.key.slice('academy_meta:'.length), brandOf(row.value)]));
        return res.json({ items: rows.map(row => ({ ...row, brand: brands.get(row.id) || 'NANO' })) });
      }
      if (entity === 'books') {
        if (req.query.lookupIsbnAuthor) {
          const cleanIsbn = String(req.query.lookupIsbnAuthor || '').replace(/[^0-9xX]/g, '').trim();
          need(cleanIsbn.length === 10 || cleanIsbn.length === 13, 'ISBN 10자리 또는 13자리 번호를 확인해 주세요.');
          const fallback = await lookupAuthorByIsbn(cleanIsbn);
          return res.json({ ok: true, isbn: cleanIsbn, author: fallback.author, source: fallback.source });
        }
        const access = await loadContentAccess(prisma);
        const books = await prisma.book.findMany({ orderBy: { bookNo: 'asc' }, take: 1000, where: req.query.search ? { title: { contains: String(req.query.search), mode: 'insensitive' } } : {} });
        const recRows = await prisma.portalSetting.findMany({ where: { scope: 'brand_recommend:' + user.portalBrand } });
        const recommendations = new Map(recRows.map(row => [(row.value as any).bookId, (row.value as any).recommended === true]));
        return res.json({ items: books.map(book => {
          const sheets = bookSheets(access, book).filter(sheet => canReadContent(user, sheet, access)).map(sheet => sheetView(sheet, user, access));
          const creator = access.byKey.get('book_creator:' + book.bookNo);
          const creatorFields = creator ? { creatorType: creator.authorType || 'ACADEMY', academyId: creator.academyCode || creator.academyId || '', academyName: resolveLiveAcademyName(access.academies, creator, '가맹 학원') } : {};
          return { ...book, ...creatorFields, canEdit: !restrictedMaster(user) || creator?.ownerMemberId === user.id, isRecommended: recommendations.has(book.id) ? recommendations.get(book.id) : user.portalBrand === 'NANO' && book.isRecommended, worksheetUrl: sheets[0]?.url || null, worksheetList: sheets, hasSheet: sheets.length > 0 };
        }) });
      }
      if (entity === 'owned') return res.json({ items: await prisma.academyBook.findMany({ where: { academyId }, include: { book: { select: { bookNo: true, title: true } } } }) });
      if (entity === 'assignments') return res.json({ items: await prisma.bookAssignment.findMany({ where: { academyId }, include: { book: { select: { title: true, bookNo: true } }, member: { select: { name: true, username: true } } }, orderBy: { createdAt: 'desc' } }) });
      if (entity === 'payments') return res.json({ items: await prisma.payment.findMany({ where: { academyId, deletedAt: null }, orderBy: { createdAt: 'desc' } }) });
      if (entity === 'notices') {
        const [noticeRows, metaRows] = await Promise.all([
          prisma.notice.findMany({ orderBy: { createdAt: 'desc' } }),
          prisma.portalSetting.findMany({ where: { scope: 'notice_meta' } })
        ]);
        const metaMap = new Map(metaRows.map(m => [m.key.replace(/^notice_meta:/, ''), (m.value || {}) as Record<string, any>]));
        return res.json({ items: noticeRows.filter(n => brandOf(metaMap.get(n.id)) === user.portalBrand).map(n => ({ ...n, ...(metaMap.get(n.id) || {}) })) });
      }
      if (entity === 'themes') {
        const [themeRows, metaRows] = await Promise.all([
          prisma.themeCategory.findMany({ orderBy: { name: 'asc' } }),
          prisma.portalSetting.findMany({ where: { scope: 'theme_meta' } })
        ]);
        const metaMap = new Map(metaRows.map(m => [m.key.replace(/^theme_meta:/, ''), (m.value || {}) as Record<string, any>]));
        const items = themeRows.filter(t => brandOf(metaMap.get(t.id)) === 'NANO').map(t => {
          const meta = metaMap.get(t.id) || {};
          const parsedOrder = typeof meta.order === 'number' && Number.isFinite(meta.order) ? meta.order : (parseInt(meta.order, 10) || null);
          return { ...t, ...meta, order: parsedOrder };
        }).sort((a, b) => {
          const oa = a.order != null ? a.order : 9999;
          const ob = b.order != null ? b.order : 9999;
          return oa !== ob ? oa - ob : String(a.id).localeCompare(String(b.id));
        });
        return res.json({ items });
      }
      if (entity === 'banners') {
        const [bannerRows, metaRows] = await Promise.all([
          prisma.mainBanner.findMany({ orderBy: { orderNo: 'asc' } }),
          prisma.portalSetting.findMany({ where: { scope: 'banner_meta' } })
        ]);
        const metaMap = new Map(metaRows.map((m: any) => [m.key.replace(/^banner_meta:/, ''), { ...((m.value || {}) as Record<string, any>), _updatedAt: m.updatedAt ? +new Date(m.updatedAt) : 0 }]));
        return res.json({
          items: bannerRows.filter(b => brandOf(metaMap.get(b.id)) === user.portalBrand).map(b => ({
            ...mapBannerRecord(b, metaMap.get(b.id) || {})
          }))
        });
      }
      if (entity === 'quizzes') {
        need(req.query.bookId, '도서를 선택해 주세요.');
        const access = await loadContentAccess(prisma);
        const items = await prisma.bookQuiz.findMany({ where: { bookId: String(req.query.bookId) }, orderBy: { questionNo: 'asc' } });
        return res.json({ items: items.filter(q => canReadContent(user, quizContent(access, q.bookId, q.legacyQuizSeq || 0), access)) });
      }
      if (entity === 'dispatch') return res.json({ items: await prisma.aligoDispatchLog.findMany({ where: { academyId }, orderBy: { sentAt: 'desc' }, take: 200 }) });
      if (entity === 'portfolios') return res.json(await queryPortfolios(academyId, isMasterAllPortfolios, req.query, restrictedMaster(user) ? await brandAcademyIds('JD') : undefined));
      if (entity === 'ai_config') {
        master(user);
        const row = await prisma.portalSetting.findUnique({ where: { key: 'gemini_api_config' } });
        const val = ((row?.value as any) || {}) as Record<string, any>;
        const rawKey = decryptManageGeminiKey(val.apiKey);
        const effectiveKey = rawKey || (process.env.GEMINI_API_KEY || '').trim();
        let models: Array<{ id: string; displayName: string; description: string }> = [];
        let modelsError = '';
        let modelsSyncedAt = '';
        if (effectiveKey) {
          try {
            models = await fetchManageGoogleAiStudioModels(effectiveKey);
            modelsSyncedAt = new Date().toISOString();
          } catch (err: any) {
            modelsError = err?.message || 'Google AI Studio 모델 목록 조회 실패';
          }
        }
        return res.json({
          hasKey: Boolean(rawKey),
          maskedKey: rawKey ? (rawKey.slice(0, 6) + '...' + rawKey.slice(-4)) : '',
          model: normalizeManageGeminiModel(val.model || DEFAULT_GEMINI_MODEL),
          updatedAt: val.updatedAt || '',
          models,
          modelsSyncedAt,
          modelsError
        });
      }
      if (entity === 'ai_models') {
        master(user);
        const row = await prisma.portalSetting.findUnique({ where: { key: 'gemini_api_config' } });
        const val = ((row?.value as any) || {}) as Record<string, any>;
        const effectiveKey = decryptManageGeminiKey(val.apiKey) || (process.env.GEMINI_API_KEY || '').trim();
        need(effectiveKey, 'Google Gemini API 키가 등록되지 않았습니다.', 400);
        const models = await fetchManageGoogleAiStudioModels(effectiveKey);
        return res.json({ ok: true, models, syncedAt: new Date().toISOString() });
      }
      throw new Error('Unknown collection');
    }
    need(JSON.stringify(body).length < 500000, '한 번에 등록할 수 있는 데이터 크기를 초과했습니다.', 413);
    if (entity === 'portfolios') {
      const scope = 'portfolio:' + academyId;
      if (body.operation === 'delete') { await prisma.portalSetting.deleteMany({ where: { key: input.id, scope } }); return res.json({ ok: true }); }
      // 총평 편집 시 기존 도서 선택과 AI 분석을 재계산하거나 지우지 않습니다.
      if (input.id) {
        const existing = await prisma.portalSetting.findFirst({ where: { key: input.id, scope } });
        need(existing, '포트폴리오를 찾을 수 없습니다.', 404);
        const comment = text(input.comment, '총평', 20000);
        const value = { ...(existing.value as any), comment, commentSource: comment ? 'teacher' : 'ai' };
        const saved = await prisma.portalSetting.updateMany({ where: { key: input.id, scope, revision: Number(input.revision) }, data: { value, revision: { increment: 1 } } });
        need(saved.count === 1, '다른 선생님이 수정했습니다. 새로고침 후 다시 저장해 주세요.', 409);
        return res.json({ ok: true, id: input.id });
      }
      const student = await prisma.member.findFirst({ where: { id: input.memberId, academyId, role: 'STUDENT' } }); need(student, '소속 학생을 선택해 주세요.');
      const from = date(input.from, '시작'), to = date(input.to, '종료'); need(to >= from, '기간을 확인해 주세요.');
      // 한국 표준시(KST, UTC+9) 자정부터 종료일 23:59:59까지 포함하도록 조회 범위 보정
      const kstFrom = new Date(+from - 9 * 3600000);
      const kstTo = new Date(+to + 86400000);
      let logs = await prisma.quizAttempt.findMany({ where: { memberId: student.id, score: { gte: 60 }, completedAt: { gte: kstFrom, lt: kstTo } }, orderBy: { completedAt: 'desc' } });
      if (logs.length === 0) {
        logs = await prisma.quizAttempt.findMany({ where: { memberId: student.id, score: { gte: 60 } }, orderBy: { completedAt: 'desc' } });
      }
      const logBookIds = [...new Set(logs.map(l => l.bookId))];
      const books = logBookIds.length > 0
        ? await prisma.book.findMany({ where: { OR: [{ id: { in: logBookIds } }, { bookNo: { in: logBookIds } }] }, select: { id: true, bookNo: true, title: true, publisher: true, coverUrl: true, author: true, subCategory: true } })
        : [];
      const selectedTitlesNorm = Array.isArray(input.selectedTitles)
        ? input.selectedTitles.map((t: any) => String(t).replace(/\s+/g, '')).filter(Boolean)
        : [];
      const selectedAttemptIds = Array.isArray(input.selectedAttemptIds)
        ? input.selectedAttemptIds.map((id: any) => String(id).trim()).filter(Boolean)
        : [];
      const buildCertBooks = (filterBySelected: boolean) => {
        const list = [];
        for (const l of logs) {
          const matchedBook = books.find(b => b.id === l.bookId || b.bookNo === l.bookId);
          const bookTitle = matchedBook?.title || '삭제된 도서';
          if (filterBySelected) {
            if (selectedAttemptIds.length > 0) {
              if (!selectedAttemptIds.includes(String(l.id))) continue;
            } else if (selectedTitlesNorm.length > 0) {
              if (!selectedTitlesNorm.includes(bookTitle.replace(/\s+/g, ''))) continue;
            }
          }
          const completedDate = l.completedAt instanceof Date ? l.completedAt : new Date(l.completedAt);
          const kstDateStr = new Date(+completedDate + 9 * 3600000).toISOString().slice(0, 10);
          list.push({
            attemptId: l.id,
            bookId: l.bookId,
            bookNo: matchedBook?.bookNo || '',
            subCategory: matchedBook?.subCategory || '',
            title: bookTitle,
            pub: matchedBook?.publisher || '',
            cover: matchedBook?.coverUrl || '',
            author: matchedBook?.author || '',
            date: kstDateStr,
            score: l.score,
            thought: l.thinkReply || ''
          });
        }
        return list;
      };
      let certBooks = buildCertBooks(true);
      if (certBooks.length === 0 && logs.length > 0) {
        certBooks = buildCertBooks(false);
      }
      const reportTitle = typeof input.title === 'string' && input.title.trim() ? text(input.title, '리포트 명칭', 200, true) : (student.name + ' 독서 포트폴리오');
      const comment = text(input.comment, '총평', 20000);
      // 발급 시점 지도교사명을 함께 스냅샷 저장(학생 개별 지정 > 학급 메타 담당교사 순)
      const pickPfTeacher = (raw: any): string => {
        const s = typeof raw === 'string' ? raw.trim() : '';
        return s && s !== '미지정' && s !== '-' ? s : '';
      };
      let pfTeacher = pickPfTeacher(student.teacherName);
      if (!pfTeacher && student.classGroupId) {
        const clsMeta = await prisma.portalSetting.findUnique({ where: { key: 'class_meta:' + student.classGroupId } });
        pfTeacher = pickPfTeacher((clsMeta?.value as any)?.teacher);
      }
      const value = { memberId: student.id, name: student.name, teacher: pfTeacher, from: input.from, to: input.to, comment, commentSource: comment ? 'teacher' : 'ai',
        books: certBooks,
        title: reportTitle, createdAt: new Date().toISOString() };
      const created = await prisma.portalSetting.create({ data: { key: 'pf_' + randomUUID(), scope, value } });
      return res.json({ ok: true, id: created.key });
    }
    if (entity === 'owned') {
      if (body.operation === 'delete') { await prisma.academyBook.deleteMany({ where: { id: input.id, academyId } }); return res.json({ ok: true }); }
      if (body.operation === 'bulk') {
        const rawRows = Array.isArray(input.rows) ? input.rows : (Array.isArray(body.rows) ? body.rows : []);
        need(rawRows.length > 0, '업로드 파일에서 보유 여부(Y/N)를 반영할 행을 찾지 못했습니다. (0건)');
        need(rawRows.length <= 10000, `보유도서 일괄 반영은 한 번에 최대 10,000건까지 처리할 수 있습니다. (현재 ${rawRows.length.toLocaleString()}건 — 파일을 나누어 업로드해 주세요.)`);
        // 동일 도서코드가 중복 기재된 경우 마지막 행의 Y/N 값을 우선 적용합니다.
        const decisionByCode = new Map<string, 'Y' | 'N'>();
        for (const r of rawRows) {
          const code = String(r?.bookCode || r?.id || '').trim();
          const flag = String(r?.owned || '').trim().toUpperCase();
          if (!code || (flag !== 'Y' && flag !== 'N')) continue;
          decisionByCode.set(code, flag);
        }
        need(decisionByCode.size > 0, '보유 여부 컬럼에 유효한 Y 또는 N 값이 없습니다. (도서코드와 Y/N 입력 상태를 확인해 주세요.)');

        const codes = Array.from(decisionByCode.keys());
        const upperCodes = Array.from(new Set(codes.concat(codes.map(c => c.toUpperCase()))));
        const matchedBooks = await prisma.book.findMany({
          where: { OR: [{ bookNo: { in: upperCodes } }, { id: { in: codes } }] },
          select: { id: true, bookNo: true },
        });
        const bookIdByCode = new Map<string, string>();
        for (const b of matchedBooks) {
          if (b.bookNo) {
            bookIdByCode.set(b.bookNo, b.id);
            bookIdByCode.set(b.bookNo.toUpperCase(), b.id);
          }
          bookIdByCode.set(b.id, b.id);
        }

        const toAddSet = new Set<string>();
        const toRemoveSet = new Set<string>();
        const notFoundCodes: string[] = [];

        for (const [code, flag] of decisionByCode.entries()) {
          const resolvedId = bookIdByCode.get(code) || bookIdByCode.get(code.toUpperCase());
          if (!resolvedId) {
            notFoundCodes.push(code);
            continue;
          }
          if (flag === 'Y') {
            toAddSet.add(resolvedId);
            toRemoveSet.delete(resolvedId);
          } else {
            toRemoveSet.add(resolvedId);
            toAddSet.delete(resolvedId);
          }
        }

        const toAddIds = Array.from(toAddSet);
        const toRemoveIds = Array.from(toRemoveSet);
        need(toAddIds.length > 0 || toRemoveIds.length > 0, `업로드한 도서코드 ${notFoundCodes.length.toLocaleString()}건이 시스템 도서 목록과 일치하지 않아 반영할 수 없습니다. (예: ${notFoundCodes.slice(0, 5).join(', ')})`);

        await prisma.$transaction(async tx => {
          if (toAddIds.length > 0) {
            await tx.academyBook.createMany({
              data: toAddIds.map(bookId => ({ academyId, bookId })),
              skipDuplicates: true,
            });
          }
          if (toRemoveIds.length > 0) {
            await tx.academyBook.deleteMany({
              where: { academyId, bookId: { in: toRemoveIds } },
            });
          }
        }, { timeout: 30000 });

        const ownedItems = await prisma.academyBook.findMany({
          where: { academyId },
          select: { id: true, bookId: true, book: { select: { bookNo: true } } },
        });

        return res.json({
          ok: true,
          addedCount: toAddIds.length,
          removedCount: toRemoveIds.length,
          notFoundCodes,
          ownedItems,
        });
      }
      need(await prisma.book.findUnique({ where: { id: input.bookId } }), '도서를 선택해 주세요.');
      return res.json({ item: await prisma.academyBook.upsert({ where: { academyId_bookId: { academyId, bookId: input.bookId } }, create: { academyId, bookId: input.bookId }, update: {} }) });
    }
    if (entity === 'members') {
      need(user.role === 'DIRECTOR' || user.role === 'MASTER', '회원 변경은 원장 또는 본사 관리자만 가능합니다.', 403);
      const rows = body.operation === 'import' ? body.rows : [input];
      need(Array.isArray(rows) && rows.length > 0 && rows.length <= 200, '회원은 한 번에 1~200명까지 등록할 수 있습니다.');
      const items = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM academies WHERE id = ${academyId} FOR UPDATE`;
        const saved = [];
        for (const row of rows) {
          const existing = (row.id ? await tx.member.findFirst({ where: { id: String(row.id), academyId } }) : null)
            || (row.username ? await tx.member.findFirst({ where: { username: String(row.username), academyId } }) : null);
          need(!row.id || existing, '해당 학원의 회원을 찾을 수 없습니다.', 404);
          need(existing?.role !== 'MASTER', '본사 계정 변경은 계정 설정에서 진행해 주세요.', 403);
          need(existing?.id !== user.id || body.operation !== 'delete', '본인 계정은 삭제할 수 없습니다.');
          if (body.operation === 'delete') { need(user.role === 'MASTER' || existing!.role !== 'DIRECTOR', '원장 계정은 본사에서 관리합니다.', 403); saved.push(await tx.member.update({ where: { id: existing!.id }, data: { status: 'WITHDRAWN', classGroupId: null }, select: memberFields })); continue; }
          const role = enumValue(row.role || 'STUDENT', ['STUDENT','TEACHER','DIRECTOR'], '권한') as any;
          if (user.role !== 'MASTER') need(role !== 'DIRECTOR' && existing?.role !== 'DIRECTOR', '원장·본사 계정은 본사에서 관리합니다.', 403);
          const username = text(row.username || existing?.username, '아이디', 50, true);
          need(/^[\w-]{3,50}$/.test(username), '아이디는 영문·숫자·밑줄·하이픈 3~50자로 입력해 주세요.');
          let classGroupId = row.classGroupId || null;
          if (classGroupId) {
            need(await tx.classGroup.findFirst({ where: { id: classGroupId, academyId } }), '다른 학원의 학급을 선택할 수 없습니다.');
          } else if (typeof row.className === 'string' && typeof tx.classGroup?.findFirst === 'function') {
            const cleanClassName = row.className.trim();
            if (cleanClassName && cleanClassName !== '미지정' && cleanClassName !== '-') {
              const matchedClass = await tx.classGroup.findFirst({ where: { academyId, name: cleanClassName } });
              if (matchedClass) classGroupId = matchedClass.id;
            }
          }
          const data: any = { academyId, username, role, name: text(row.name, '이름', 100, true), classGroupId,
            status: enumValue(row.status || 'PENDING', ['APPROVED','PENDING','SUSPENDED','WITHDRAWN'], '승인 상태'),
            grade: text(row.grade, '학년'), school: text(row.school, '학교'), gender: text(row.gender, '성별'), phone: text(row.phone, '연락처', 30),
            parentName: text(row.parentName, '보호자 이름'), parentPhone: text(row.parentPhone, '보호자 연락처', 30), parentEmail: text(row.parentEmail, '이메일'), reportYn: row.reportYn === true };
          if (existing?.id === user.id) need(data.role === existing.role && data.status === 'APPROVED', '본인의 권한과 승인 상태는 변경할 수 없습니다.');
          if (role === 'STUDENT' && data.status === 'APPROVED' && !(existing?.role === 'STUDENT' && existing.status === 'APPROVED')) {
            const academy = await tx.academy.findUniqueOrThrow({ where: { id: academyId } });
            const count = await tx.member.count({ where: { academyId, role: 'STUDENT', status: 'APPROVED' } });
            need(count < academy.maxStudents, '계약 정원을 초과했습니다. 본사에 정원 변경을 요청해 주세요.');
          }
          if (row.password) {
            const rawPw = String(row.password).trim();
            const isMasked = !rawPw || /^[•·*]+$/.test(rawPw);
            if (!isMasked) {
              assertPasswordPolicyForRole(rawPw, role);
              data.password = hashPassword(rawPw);
            }
          }
          need(existing || data.password, '신규 회원의 비밀번호를 입력해 주세요.');
          if (existing) {
            if (row.updatedAt && !row.force) {
              const clientDate = new Date(row.updatedAt);
              const serverDate = existing.updatedAt;
              const isSameTime = !isNaN(clientDate.getTime()) && Math.abs(clientDate.getTime() - serverDate.getTime()) < 2000;
              const isSameIso = String(row.updatedAt).trim() === serverDate.toISOString();
              need(isSameTime || isSameIso, '다른 관리자가 수정한 회원입니다. 새로고침 후 다시 저장해 주세요.', 409);
            }
            const updated = await tx.member.update({ where: { id: existing.id }, data, select: memberFields });
            saved.push(updated);
          } else saved.push(await tx.member.create({ data, select: memberFields }));
        }
        return saved;
      }, { timeout: 30000 }); return res.json({ items });
    }
    if (entity === 'classes') {
      need(user.role !== 'TEACHER', '학급 변경은 원장 또는 본사 관리자만 가능합니다.', 403);
      const existing = input.id && await prisma.classGroup.findFirst({ where: { id: input.id, academyId } });
      need(!input.id || existing, '학급을 찾을 수 없습니다.', 404);
      if (body.operation === 'delete') {
        await prisma.classGroup.delete({ where: { id: existing.id } });
        try { await prisma.portalSetting.delete({ where: { key: 'class_meta:' + existing.id } }); } catch {}
        return res.json({ ok: true });
      }
      const data = { academyId, name: text(input.name, '학급명', 100, true), targetGrade: text(input.targetGrade, '대상 학년') };
      const item = existing ? await prisma.classGroup.update({ where: { id: existing.id }, data }) : await prisma.classGroup.create({ data });
      const teacherStr = typeof input.teacher === 'string' ? input.teacher.trim() : '';
      if (teacherStr !== undefined) {
        try {
          await prisma.portalSetting.upsert({
            where: { key: 'class_meta:' + item.id },
            create: { key: 'class_meta:' + item.id, scope: 'class_meta:' + academyId, value: { teacher: teacherStr } },
            update: { value: { teacher: teacherStr } }
          });
        } catch {}
      }
      return res.json({ item: { ...item, teacher: teacherStr } });
    }
    if (entity === 'assignments') {
      if (body.operation === 'delete') {
        const isBatchDelete = Array.isArray(input.ids);
        const rawIds: string[] = isBatchDelete
          ? input.ids.map((v: any) => String(v || '').trim()).filter(Boolean)
          : (input.id ? [String(input.id).trim()] : []);
        const deleteIds: string[] = [...new Set(rawIds)];
        need(deleteIds.length > 0 && deleteIds.length <= 500, '삭제할 배정 내역을 선택해 주세요.');
        const result = await prisma.bookAssignment.deleteMany({
          where: { id: deleteIds.length === 1 && !isBatchDelete ? deleteIds[0] : { in: deleteIds }, academyId },
        });
        need(result.count, '배정 내역을 찾을 수 없습니다.', 404);
        return res.json({ ok: true, deletedCount: result.count });
      }
      const requestedBooks = input.bookIds === undefined ? [input.bookId] : input.bookIds;
      need(Array.isArray(requestedBooks) && requestedBooks.length > 0 && requestedBooks.length <= 100, '배정할 도서는 한 번에 1~100권 선택해 주세요.');
      const bookIds = [...new Set(requestedBooks.map((id: any) => text(id, '도서 번호', 100, true)))];
      const books: { id: string }[] = [];
      for (const id of bookIds) {
        const book = await prisma.book.findFirst({ where: { OR: [{ id }, { bookNo: id }] } });
        need(book, '선택한 도서를 찾을 수 없습니다. 목록을 새로고침해 주세요.');
        if (!books.some(b => b.id === book.id)) books.push(book);
      }
      if (input.classGroupId) need(await prisma.classGroup.findFirst({ where: { id: text(input.classGroupId, '학급', 100, true), academyId } }), '소속 학급을 찾을 수 없습니다.', 404);
      const members = await prisma.member.findMany({ where: { academyId, role: 'STUDENT', status: 'APPROVED', ...(input.classGroupId ? { classGroupId: input.classGroupId } : { OR: [{ id: String(input.memberId || '') }, { username: String(input.memberId || '') }] }) }, select: { id: true } });
      need(members.length, '배정할 재원생이 없습니다.');
      const addedCount = await prisma.$transaction(async tx => {
        let added = 0;
        for (const member of members.sort((a, b) => a.id.localeCompare(b.id))) {
          // 같은 원생·도서 배정이 동시에 추가되지 않도록 회원 행 잠금을 사용합니다.
          await tx.$queryRaw`SELECT id FROM members WHERE id = ${member.id} FOR UPDATE`;
          for (const book of books) {
            if (!await tx.bookAssignment.findFirst({ where: { academyId, memberId: member.id, bookId: book.id, ...(input.bookIds === undefined ? { isCompleted: false } : {}) } })) {
              await tx.bookAssignment.create({ data: { academyId, memberId: member.id, bookId: book.id, status: 'ASSIGNED' } });
              added++;
            }
          }
        }
        return added;
      }, { timeout: 30000 }); return res.json({ ok: true, count: members.length, addedCount });
    }
    if (entity === 'points') {
      const targetKey = String(input.memberId || input.studentId || '').trim();
      need(targetKey.length > 0, '포인트를 조정할 원생을 선택해 주세요.');
      const delta = Number(input.amount);
      need(Number.isInteger(delta) && delta !== 0 && delta >= -100 && delta <= 100, '포인트는 한 번에 -100P ~ +100P 사이의 정수로 입력해 주세요.');
      const rawReason = text(input.content || input.reason, '사유', 500) || (delta > 0 ? '학원 선생님 독서 칭찬 수동 포인트 부여' : '학원 관리자 수동 포인트 차감');
      const roleLabel = user.role === 'TEACHER' ? '담당선생님' : '학원장';
      const content = rawReason.startsWith('[') ? rawReason : `[${roleLabel} 수동 ${delta > 0 ? '부여' : '차감'}] ${rawReason} (${delta > 0 ? '+' : ''}${delta}P)`;
      const saved = await prisma.$transaction(async (tx) => {
        const student = await tx.member.findFirst({
          where: { academyId, role: 'STUDENT', OR: [{ id: targetKey }, { username: targetKey }] },
          select: { id: true, points: true },
        });
        need(student, '소속 학원의 원생을 찾을 수 없습니다.', 404);
        await tx.$queryRaw`SELECT id FROM members WHERE id = ${student!.id} FOR UPDATE`;
        const current = await tx.member.findUniqueOrThrow({ where: { id: student!.id }, select: { id: true, points: true } });
        const nextPoints = Math.max(0, (current.points || 0) + delta);
        const logItem = await tx.pointHistory.create({
          data: {
            id: 'manual_' + randomUUID(),
            memberId: current.id,
            amount: delta,
            pointType: delta > 0 ? 'MANUAL_GRANT' : 'MANUAL_DEDUCT',
            content,
          },
        });
        await tx.member.update({ where: { id: current.id }, data: { points: nextPoints } });
        return { points: nextPoints, item: logItem };
      });
      return res.json({ ok: true, ...saved });
    }
    if (entity === 'payments') {
      need(false, '결제 관리 화면에서 상품과 입금 정보를 확인한 뒤 등록해 주세요.');
    }
    if (entity === 'academies') {
      master(user);
      need(input.brand === undefined || ['NANO', 'JD'].includes(input.brand), '구분을 확인해 주세요.');
      const existing = input.id && await prisma.academy.findUnique({ where: { id: input.id } }); need(!input.id || existing, '학원을 찾을 수 없습니다.', 404);
      if (body.operation === 'delete') { need(existing.id !== user.academyId, '본사 계정의 소속 학원은 삭제할 수 없습니다.'); await prisma.academy.update({ where: { id: existing.id }, data: { deletedAt: new Date(), status: 'SUSPENDED' } }); return res.json({ ok: true }); }
      if (body.operation === 'restore') { need(existing.deletedAt, '삭제된 학원이 아닙니다.'); return res.json({ item: await prisma.academy.update({ where: { id: existing.id }, data: { deletedAt: null, status: 'ACTIVE' } }) }); }
      const rawUiStatus = String(input.status || 'ACTIVE').toUpperCase();
      need(['ACTIVE', 'UNAPPROVED', 'EXPIRING', 'EXPIRED', 'PAUSED', 'SUSPENDED', 'TERMINATED'].includes(rawUiStatus), '학원 상태 값을 확인해 주세요.');
      const dbStatus = rawUiStatus === 'TERMINATED' ? 'TERMINATED' : (rawUiStatus === 'PAUSED' || rawUiStatus === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
      const data = { code: text(input.code, '학원 코드', 60, true), name: text(input.name, '학원명', 200, true), bizNo: text(input.bizNo, '사업자등록번호', 50), directorName: text(input.directorName, '원장 이름', 100, true), phone: text(input.phone, '연락처', 30), email: text(input.email, '이메일', 200), address: text(input.address, '주소', 500), memo: text(input.memo, '메모', 20000), joinDate: date(input.joinDate || input.startDate, '등록'),
        maxStudents: Number(input.maxStudents), monthlyFee: Number(input.monthlyFee) || 0, plan: enumValue(input.plan || 'STANDARD', ['BASIC','STANDARD','PREMIUM','VIP','ROYAL'], '요금제') as any,
        status: dbStatus as any, startDate: date(input.startDate, '시작'), endDate: date(input.endDate, '종료') };
      need(Number.isSafeInteger(data.maxStudents) && data.maxStudents > 0 && Number.isSafeInteger(data.monthlyFee) && data.monthlyFee >= 0 && data.endDate > data.startDate, '정원과 계약 기간·이용료를 확인해 주세요.');
      if (existing) need(data.maxStudents >= await prisma.member.count({ where: { academyId: existing.id, role: 'STUDENT', status: 'APPROVED' } }), '재원생 수보다 정원을 줄일 수 없습니다.');
      const academy = existing ? await prisma.academy.update({ where: { id: existing.id }, data }) : await prisma.academy.create({ data });
      if (existing && existing.name !== academy.name && prisma.portalSetting) {
        // 학원명이 변경(A → B)되면 기존 등록 도서/퀴즈/나노시트/공유폴더 스냅샷의 학원명도 DB에서 즉시 동기화합니다.
        await syncRenamedAcademyContentSettings(prisma, academy.id, academy.code, existing.name, academy.name);
      }
      if (prisma.portalSetting) {
        const previousMeta = await prisma.portalSetting.findUnique({ where: { key: 'academy_meta:' + academy.id } });
        const brand = input.brand === undefined ? brandOf(previousMeta?.value) : input.brand;
        need(['NANO', 'JD'].includes(brand), '구분을 확인해 주세요.');
        const acadMeta = { ...((previousMeta?.value as any) || {}), brand, autoUnapprove: input.autoUnapprove === true, uiStatus: rawUiStatus };
        await prisma.portalSetting.upsert({
          where: { key: 'academy_meta:' + academy.id },
          update: { scope: 'academy_meta', value: acadMeta },
          create: { key: 'academy_meta:' + academy.id, scope: 'academy_meta', value: acadMeta }
        });
      }
      const adminUsername = input.adminId || input.username;
      if (adminUsername) {
        const cleanUsername = String(adminUsername).trim();
        const rawPassword = String(input.adminPw || input.password || '').trim();
        const existingDirector = await prisma.member.findFirst({
          where: { OR: [{ username: cleanUsername }, { academyId: academy.id, role: 'DIRECTOR' }] }
        });
        if (existingDirector) {
          const updateData: any = { username: cleanUsername, academyId: academy.id, name: data.directorName, phone: data.phone, status: 'APPROVED' };
          if (rawPassword && !/^[•·*]+$/.test(rawPassword)) {
            assertPasswordPolicyForRole(rawPassword, 'DIRECTOR');
            updateData.password = hashPassword(rawPassword);
          }
          await prisma.member.update({ where: { id: existingDirector.id }, data: updateData });
        } else {
          need(Boolean(rawPassword) && !/^[•·*]+$/.test(rawPassword), '신규 가맹 학원 원장 계정의 비밀번호를 입력해 주세요.');
          assertPasswordPolicyForRole(rawPassword, 'DIRECTOR');
          await prisma.member.create({
            data: {
              academyId: academy.id,
              username: cleanUsername,
              name: data.directorName,
              role: 'DIRECTOR',
              status: 'APPROVED',
              phone: data.phone,
              password: hashPassword(rawPassword)
            }
          });
        }
      }
      return res.json({ item: academy });
    }
    if (entity === 'books') {
      if (body.operation === 'delete') {
        const targetBook = await prisma.book.findUnique({ where: { id: input.id } });
        need(targetBook, '도서를 찾을 수 없습니다.', 404);
        if ((user.role !== 'MASTER' || restrictedMaster(user)) && prisma.portalSetting) {
          const creatorSetting = await prisma.portalSetting.findUnique({ where: { key: `book_creator:${targetBook.bookNo}` } });
          const creatorData = creatorSetting?.value as any;
          need(creatorData && (restrictedMaster(user) ? creatorData.ownerMemberId === user.id : creatorData.academyId === academyId), '본사 도서 또는 타 학원의 도서는 삭제할 수 없습니다.', 403);
        }
        if (restrictedMaster(user)) {
          const access = await loadContentAccess(prisma);
          const sets = await prisma.bookQuiz.groupBy({ by: ['bookId', 'legacyQuizSeq'], where: { bookId: input.id } });
          need(sets.every(set => ownsContent(user, quizContent(access, set.bookId, set.legacyQuizSeq || 0))) && bookSheets(access, targetBook).every(sheet => ownsContent(user, sheet)), '다른 작성자의 퀴즈 또는 나노시트가 연결된 도서는 삭제할 수 없습니다.', 403);
        }
        need(!await prisma.quizAttempt.count({ where: { bookId: input.id } }), '학습 기록이 있는 도서는 삭제할 수 없습니다.');
        await prisma.book.delete({ where: { id: input.id } });
        return res.json({ ok: true });
      }
      const baseData = { title: text(input.title, '도서명', 300, true), author: text(input.author, '저자', 200, true), publisher: text(input.publisher, '출판사'), isbn: text(input.isbn, 'ISBN'), grade: text(input.grade, '권장 학년'), category: text(input.category, '분류'), subCategory: text(input.subCategory, '세부 분류'), description: text(input.description, '소개', 20000), thinkTitle: text(input.thinkTitle, '생각꺼내기', 3000), thinkQuiz: text(input.thinkQuiz, '생각담기', 3000) };
      for (const url of [input.coverUrl,input.worksheetUrl].filter(Boolean)) need(!/^javascript:/i.test(url) && /^(https?:\/\/|\/|\.\/|data:image\/|data:application\/pdf)/i.test(url), '자료 주소 형식을 확인해 주세요.');
      const rawSubject = String(input.subject || input.themeTag || '').replace(/^#/, '').trim();
      let resolvedThemeId: string | null = input.themeId || null;
      if (resolvedThemeId) {
        need(await prisma.themeCategory.findUnique({ where: { id: resolvedThemeId } }), '테마를 확인해 주세요.');
      } else if (prisma.themeCategory && typeof prisma.themeCategory.findFirst === 'function') {
        // 클라이언트가 themeId 없이 themeTag/subject/tags만 전달한 경우에도 표준 테마 ID를 자동 연결합니다.
        const themeCandidates = [
          rawSubject,
          ...String(input.tags || '').split(',').map((s: string) => s.replace(/^#/, '').trim())
        ].filter(Boolean);
        if (themeCandidates.length > 0) {
          const matchedTheme = await prisma.themeCategory.findFirst({ where: { name: { in: themeCandidates } }, select: { id: true } });
          if (matchedTheme) resolvedThemeId = matchedTheme.id;
        }
      }
      const rawWorksheetUrl = input.worksheetUrl !== undefined ? text(input.worksheetUrl, '학습지 주소', 2000) : undefined;
      // 빈 문자열이나 파일명 누락('/.pdf'), 이미지 URL 등 비정상 학습지 주소가 DB에 저장되지 않도록 null로 정규화합니다.
      const normalizedWorksheetUrl = rawWorksheetUrl === undefined
        ? undefined
        : (() => {
            const u = String(rawWorksheetUrl || '').trim();
            if (!u) return null;
            if (/^data:application\/pdf/i.test(u) || /^\/api\/(files|content)\?/i.test(u)) return u;
            const fileName = (u.split(/[?#]/)[0].split('/').pop() || '').trim();
            if (!fileName || !/\.pdf$/i.test(fileName)) return null;
            const baseName = fileName.replace(/\.pdf$/i, '').trim();
            if (!baseName || /^(null|undefined|none|nan|\.)$/i.test(baseName)) return null;
            return u;
          })();
      const extra = {
        themeId: resolvedThemeId,
        isRecommended: input.isRecommended === true,
        coverUrl: text(input.coverUrl, '표지 주소', 2000),
        ...(normalizedWorksheetUrl !== undefined ? { worksheetUrl: normalizedWorksheetUrl } : {}),
        tags: text(input.tags, '태그', 2000),
        series: text(input.series, '시리즈'),
        award: text(input.award || input.awards, '어워드', 1000),
        subject: text(rawSubject, '주제', 100)
      };

      // 1) ISBN 중복 검사
      if (baseData.isbn) {
        const cleanIsbn = baseData.isbn.replace(/[-\s]/g, '');
        if (cleanIsbn) {
          const existingIsbnBook = await prisma.book.findFirst({
            where: {
              OR: [
                { isbn: cleanIsbn },
                { isbn: baseData.isbn }
              ],
              ...(input.id ? { id: { not: input.id } } : {})
            }
          });
          need(!existingIsbnBook, `중복된 ISBN 넘버가 이미 등록되어 있습니다. (도서명: ${existingIsbnBook?.title || ''}, 코드: ${existingIsbnBook?.bookNo || ''})`, 409);
        }
      }

      // 2) 기존 도서 수정 시 존재 여부·권한 검사 (도서 관리 코드는 서버가 소유하며 수정 시에도 변경 불가)
      let originalBook: any = null;
      if (input.id) {
        originalBook = await prisma.book.findUnique({ where: { id: input.id } });
        need(originalBook, '도서를 찾을 수 없습니다.', 404);
        if ((user.role !== 'MASTER' || restrictedMaster(user)) && prisma.portalSetting) {
          const creatorSetting = await prisma.portalSetting.findUnique({ where: { key: `book_creator:${originalBook.bookNo}` } });
          const creatorData = creatorSetting?.value as any;
          need(creatorData && (restrictedMaster(user) ? creatorData.ownerMemberId === user.id : creatorData.academyId === academyId), '본사 도서 또는 다른 학원의 도서는 수정할 수 없습니다.', 403);
        }
        if (user.portalBrand === 'JD') {
          extra.isRecommended = originalBook.isRecommended;
          if (!extra.themeId && originalBook.themeId) extra.themeId = originalBook.themeId;
        }
      } else if (user.portalBrand === 'JD') {
        extra.isRecommended = false;
      }

      // 나노시트 공개/비공개 값 검증 (엑셀 대량 등록 등 선택 전달)
      const rawWorksheetIsPublic = input.worksheetIsPublic !== undefined && input.worksheetIsPublic !== null && String(input.worksheetIsPublic).trim() !== ''
        ? String(input.worksheetIsPublic).trim().toUpperCase()
        : null;
      if (rawWorksheetIsPublic !== null) {
        need(rawWorksheetIsPublic === 'Y' || rawWorksheetIsPublic === 'N', '나노시트 공개/비공개 값은 Y 또는 N만 허용됩니다.');
      }

      // 3) 신규 등록 시에는 클라이언트 입력값과 무관하게 서버가 유일한 도서 관리 코드를 자동 생성
      const codePrefix = bookCodePrefixFor(baseData.category, baseData.subCategory, baseData.grade);
      let savedBook: any = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          savedBook = await prisma.$transaction(async tx => {
            const bookNo = originalBook ? originalBook.bookNo : await allocateServerBookNo(tx, codePrefix);
            const data = { ...baseData, bookNo };
            const saved = input.id
              ? await tx.book.update({ where: { id: input.id }, data: { ...data, ...extra } })
              : await tx.book.create({ data: { ...data, ...extra } });
            const acad = prisma.portalSetting
              ? await tx.academy.findUnique({ where: { id: academyId }, select: { id: true, code: true, name: true } })
              : null;
            if (!input.id && prisma.portalSetting && acad) {
              const creatorKey = `book_creator:${saved.bookNo}`;
              await tx.portalSetting.upsert({
                where: { key: creatorKey },
                update: { scope: 'book_creator', value: { ownerMemberId: user.id, authorType: user.role === 'MASTER' ? 'HQ' : 'ACADEMY', academyId: acad.id, academyCode: acad.code, academyName: acad.name } },
                create: { key: creatorKey, scope: 'book_creator', value: { ownerMemberId: user.id, authorType: user.role === 'MASTER' ? 'HQ' : 'ACADEMY', academyId: acad.id, academyCode: acad.code, academyName: acad.name } }
              });
            }
            // 나노시트 URL이 연결되어 있고 공개/비공개(Y/N)가 지정된 경우 content_sheet 메타에 즉시 반영
            if (saved.worksheetUrl && rawWorksheetIsPublic && prisma.portalSetting) {
              const sheetId = `legacy-${saved.id}`;
              const sheetKey = `content_sheet:${sheetId}`;
              const oldSheetRow = await tx.portalSetting.findUnique({ where: { key: sheetKey } });
              const oldSheetVal = (oldSheetRow?.value as any) || {};
              const sheetVal = {
                ...oldSheetVal,
                id: sheetId,
                bookId: saved.id,
                name: oldSheetVal.name || `${saved.title}_나노시트.pdf`,
                isPublic: rawWorksheetIsPublic,
                ownerAcademyId: oldSheetVal.ownerAcademyId || acad?.id || academyId,
                ownerMemberId: oldSheetVal.ownerMemberId || user.id,
                academyName: oldSheetVal.academyName || (user.role === 'MASTER' && !restrictedMaster(user) ? '본사' : (acad?.name || '가맹학원')),
                authorType: oldSheetVal.authorType || (user.role === 'MASTER' ? 'HQ' : 'ACADEMY'),
                fileIds: Array.isArray(oldSheetVal.fileIds) ? oldSheetVal.fileIds : [],
                size: typeof oldSheetVal.size === 'number' ? oldSheetVal.size : 0,
                legacyUrl: saved.worksheetUrl
              };
              await tx.portalSetting.upsert({
                where: { key: sheetKey },
                create: { key: sheetKey, scope: 'content_sheet', value: sheetVal },
                update: { value: sheetVal, revision: { increment: 1 } }
              });
            }
            return saved;
          });
          break;
        } catch (err: any) {
          const isBookNoConflict = !input.id && err?.code === 'P2002' && (!err?.meta?.target || String(err.meta.target).includes('bookNo'));
          if (isBookNoConflict && attempt < 4) continue;
          throw err;
        }
      }
      return res.json({ item: { ...savedBook, canEdit: true } });
    }
    if (entity === 'quizzes') {
      if (body.operation === 'bulk_import' || (body.operation === 'import' && Array.isArray(body.items || body.rows))) {
        // 나노 본사(MASTER), JD 전용 마스터(restrictedMaster), 학원(DIRECTOR/TEACHER) 모두 북퀴즈 대량 등록 가능
        // 단, JD 전용 마스터는 나노 본사 공용 세트(seq=0)를 덮어쓰지 않고 전용 음수 시퀀스·본인 소유권(ownerMemberId)으로 격리 저장합니다.
        const isRestrictedJdMaster = restrictedMaster(user);
        const isMasterUser = user.role === 'MASTER' && !isRestrictedJdMaster;
        let academyQuizSeq: number | null = null;
        let academyMeta: { academyId: string; academyCode: string; academyName: string } | null = null;

        if (!isMasterUser) {
          const targetAcadId = isRestrictedJdMaster ? user.academyId : academyId;
          const acad = await prisma.academy.findUnique({ where: { id: targetAcadId }, select: { id: true, code: true, name: true } });
          if (acad) {
            academyQuizSeq = computeAcademyQuizSeq(isRestrictedJdMaster ? ('JD_MASTER:' + user.id) : (acad.code || acad.id));
            academyMeta = { academyId: acad.id, academyCode: acad.code, academyName: acad.name };
          } else {
            need(isRestrictedJdMaster, '소속 학원 정보를 확인할 수 없습니다.');
            academyQuizSeq = computeAcademyQuizSeq('JD_MASTER:' + user.id);
            academyMeta = {
              academyId: user.academyId,
              academyCode: user.academy?.code || 'JD-HQ',
              academyName: user.academy?.name || '정답이 있는 독서 본사'
            };
          }
        }

        // 북퀴즈 공개/비공개 정규화 및 동일 도서코드 내 일치 여부 서버 검증
        const normalizeBulkQuizVisibility = (raw: any, label: string): 'Y' | 'N' | '' => {
          if (raw === undefined || raw === null) return '';
          const s = String(raw).trim().toUpperCase();
          if (!s) return '';
          if (s === 'Y' || s === '공개') return 'Y';
          if (s === 'N' || s === '비공개') return 'N';
          need(false, `[${label}] 공개/비공개 값은 Y(공개) 또는 N(비공개)만 입력할 수 있습니다. (입력값: ${raw})`);
          return '';
        };

        let groups = body.items;
        if (!groups && Array.isArray(body.rows)) {
          const groupMap = new Map<string, { bookNo: string; questions: any[] }>();
          for (const r of body.rows) {
            const bNo = String(r.bookNo || r.code || r.도서코드 || '').trim();
            if (!bNo) continue;
            const bKey = bNo.toUpperCase();
            if (!groupMap.has(bKey)) groupMap.set(bKey, { bookNo: bNo, questions: [] });
            groupMap.get(bKey)!.questions.push(r);
          }
          groups = Array.from(groupMap.values());
        }

        need(Array.isArray(groups) && groups.length > 0 && groups.length <= 500, '한 번에 1~500권의 도서 북퀴즈를 일괄 등록할 수 있습니다.');

        // 그룹별·문항별 공개 여부 일관성 선검증 (동일 도서코드 내 Y/N/빈값 혼용 차단)
        const groupVisibilityMap = new Map<string, 'Y' | 'N' | null>();
        const groupVisibilityRawMap = new Map<string, 'Y' | 'N' | ''>();
        for (const g of groups) {
          const bNo = String(g.bookNo || '').trim();
          const bKey = bNo.toUpperCase();
          const label = bNo || '도서';
          const qList = Array.isArray(g.questions) ? g.questions : [];
          const hasPerRowVis = qList.some((q: any) => q && (q.isPublic !== undefined || q['공개/비공개'] !== undefined || q.공개여부 !== undefined));
          let resolvedRaw: 'Y' | 'N' | '' = '';
          if (hasPerRowVis) {
            const rowVisSet = new Set<'Y' | 'N' | ''>();
            for (const q of qList) {
              const rawVal = q?.isPublic ?? q?.['공개/비공개'] ?? q?.공개여부;
              rowVisSet.add(normalizeBulkQuizVisibility(rawVal, label));
            }
            need(rowVisSet.size <= 1, `[도서코드 ${label}] 동일 도서코드의 모든 문항은 공개/비공개(Y/N) 값이 동일해야 합니다.`);
            resolvedRaw = Array.from(rowVisSet)[0] || '';
          } else {
            resolvedRaw = normalizeBulkQuizVisibility(g.isPublic, label);
          }
          if (groupVisibilityRawMap.has(bKey)) {
            need(groupVisibilityRawMap.get(bKey) === resolvedRaw, `[도서코드 ${label}] 동일 도서코드의 모든 문항은 공개/비공개(Y/N) 값이 동일해야 합니다.`);
          } else {
            groupVisibilityRawMap.set(bKey, resolvedRaw);
          }
          groupVisibilityMap.set(bKey, resolvedRaw === 'Y' || resolvedRaw === 'N' ? resolvedRaw : null);
        }

        const bookNos = groups.map((g: any) => String(g.bookNo || '').trim()).filter(Boolean);
        const matchedBooks = await prisma.book.findMany({
          where: {
            OR: [
              { bookNo: { in: bookNos } },
              { id: { in: bookNos } }
            ]
          },
          select: { id: true, bookNo: true, title: true }
        });

        const bookMap = new Map<string, { id: string; bookNo: string; title: string }>();
        matchedBooks.forEach(b => {
          bookMap.set(b.bookNo.toUpperCase(), b);
          bookMap.set(b.bookNo, b);
          bookMap.set(b.id.toUpperCase(), b);
          bookMap.set(b.id, b);
        });

        const missingCodes = bookNos.filter(code => !bookMap.has(code) && !bookMap.has(code.toUpperCase()));
        need(missingCodes.length === 0, `등록되지 않은 도서코드가 포함되어 있습니다: [${missingCodes.slice(0, 5).join(', ')}${missingCodes.length > 5 ? ' 외 ' + (missingCodes.length - 5) + '건' : ''}]`);

        if (!isMasterUser && academyQuizSeq !== null && academyMeta && prisma.portalSetting) {
          const seqKey = `quiz_seq:${academyQuizSeq}`;
          const previousAuthor = await prisma.portalSetting.findUnique({ where: { key: seqKey } });
          need(!previousAuthor || (previousAuthor.value as any)?.academyId === academyMeta.academyId, '퀴즈 식별자가 충돌했습니다. 개별 퀴즈 등록을 이용해 주세요.', 409);
          const seqVal = {
            authorType: isRestrictedJdMaster ? 'HQ' : 'ACADEMY',
            authorName: academyMeta.academyName,
            academyName: academyMeta.academyName,
            academyCode: academyMeta.academyCode,
            academyId: academyMeta.academyId,
            ...(isRestrictedJdMaster ? { ownerMemberId: user.id, ownerBrand: 'JD' } : {})
          };
          await prisma.portalSetting.upsert({
            where: { key: seqKey },
            update: { scope: 'quiz_author_seq', value: seqVal },
            create: { key: seqKey, scope: 'quiz_author_seq', value: seqVal }
          });
        }

        const result = await prisma.$transaction(async tx => {
          let totalImportedQuestions = 0;
          let affectedBookCount = 0;

          for (const group of groups) {
            const bookCode = String(group.bookNo || '').trim();
            const book = bookMap.get(bookCode) || bookMap.get(bookCode.toUpperCase());
            if (!book) continue;

            const rawQuestions = Array.isArray(group.questions) ? group.questions : [];
            if (rawQuestions.length === 0) continue;

            const questions = rawQuestions.map((q: any, idx: number) => {
              const qNo = Number(q.questionNo) || (idx + 1);
              const qText = text(q.question || q.문항내용 || q.질문, '문항 내용', 5000, true);
              const opts = Array.isArray(q.options) 
                ? q.options.map((o: any) => text(o, '보기', 1000, true)) 
                : [q.opt1, q.opt2, q.opt3, q.opt4, q.opt5].filter(Boolean).map((o: any) => text(o, '보기', 1000, true));
              
              const isSubjective = q.quizType === 'SHORT_ANSWER' || q.type === 'SUBJECTIVE' || opts.length === 0;
              let correctAnswer = String(q.correctAnswer ?? q.ans ?? q.정답 ?? '').trim();
              need(correctAnswer.length > 0, `[${book.title}] ${qNo}번 문항의 정답이 비어 있습니다.`);
              
              if (!isSubjective) {
                need(opts.length >= 2 && opts.length <= 5, `[${book.title}] 보기 개수는 2~5개여야 합니다.`);
                const ansNum = Number(correctAnswer);
                if (Number.isInteger(ansNum) && ansNum >= 1 && ansNum <= opts.length) {
                  correctAnswer = String(ansNum);
                } else {
                  const matchIdx = opts.findIndex((o: string) => o.trim() === correctAnswer);
                  if (matchIdx >= 0) {
                    correctAnswer = String(matchIdx + 1);
                  } else {
                    need(false, `[${book.title}] ${qNo}번 문항의 정답(${correctAnswer})이 보기 범위(1~${opts.length})에 없습니다.`);
                  }
                }
              }

              const rawHint = String(q.explanation || q.hint || q.해설 || '').trim();
              const rawSimilar = isSubjective
                ? (Array.isArray(q.similarAnswers) && q.similarAnswers.length > 0
                    ? q.similarAnswers.map((s: any) => String(s).trim()).filter(Boolean).join(', ')
                    : String(q.similarAns || q.유사인정정답 || '').trim())
                : '';
              const combinedExplanation = rawSimilar
                ? (rawHint ? `[SIMILAR:${rawSimilar}] ${rawHint}` : `[SIMILAR:${rawSimilar}]`)
                : (rawHint || null);

              return {
                bookId: book.id,
                legacyQuizSeq: isMasterUser ? 0 : academyQuizSeq,
                questionNo: qNo,
                question: qText,
                options: isSubjective ? null : opts,
                correctAnswer,
                quizType: (isSubjective ? 'SHORT_ANSWER' : 'MULTIPLE_CHOICE') as any,
                explanation: combinedExplanation,
                score: Number(q.score) || 20
              };
            });

            if (isMasterUser) {
              // 본사 업로드 시 학원 전용 세트(음수 시퀀스 및 레거시 학원 출제 세트)는 보존하고 본사 세트만 교체
              const existingRows = await tx.bookQuiz.findMany({
                where: { bookId: book.id },
                select: { id: true, legacyQuizSeq: true }
              });
              const hqIdsToDelete = existingRows
                .filter(r => {
                  if (r.legacyQuizSeq === null || r.legacyQuizSeq === 0) return true;
                  if (r.legacyQuizSeq < 0) return false;
                  const meta = quizAuthorMap[String(r.legacyQuizSeq)];
                  return !meta || meta.authorType !== 'ACADEMY';
                })
                .map(r => r.id);
              if (hqIdsToDelete.length > 0) {
                await tx.bookQuiz.deleteMany({ where: { id: { in: hqIdsToDelete } } });
              }
            } else {
              // 학원 업로드 시 해당 학원이 출제한 세트(academyQuizSeq)만 안전하게 교체 (본사 및 타 학원 세트 완벽 보존)
              await tx.bookQuiz.deleteMany({ where: { bookId: book.id, legacyQuizSeq: academyQuizSeq } });
            }

            await tx.bookQuiz.createMany({ data: questions });

            // 엑셀에서 공개/비공개(Y/N)가 명시된 경우 해당 값을 적용하고, 미지정 시 기존 비공개 설정을 보존합니다.
            const policyKey = `content_quiz:${book.id}:${isMasterUser ? 0 : academyQuizSeq}`;
            const oldPolicy = await tx.portalSetting.findUnique({ where: { key: policyKey } });
            const explicitVis = groupVisibilityMap.get(bookCode.toUpperCase()) ?? null;
            const resolvedIsPublic = explicitVis ?? ((oldPolicy?.value as any)?.isPublic === 'N' ? 'N' : 'Y');
            const policy = { ...((oldPolicy?.value as any) || {}), bookId: book.id, seq: isMasterUser ? 0 : academyQuizSeq,
              ownerAcademyId: isRestrictedJdMaster ? user.academyId : academyId,
              ownerMemberId: isRestrictedJdMaster ? user.id : ((oldPolicy?.value as any)?.ownerMemberId || user.id),
              academyName: isMasterUser ? '본사' : academyMeta!.academyName,
              authorType: (isMasterUser || isRestrictedJdMaster) ? 'HQ' : 'ACADEMY',
              ...(isRestrictedJdMaster ? { ownerBrand: 'JD' } : (isMasterUser ? { ownerBrand: 'NANO' } : {})),
              isPublic: resolvedIsPublic };
            await tx.portalSetting.upsert({ where: { key: policyKey }, create: { key: policyKey, scope: 'content_quiz', value: policy }, update: { value: policy, revision: { increment: 1 } } });

            totalImportedQuestions += questions.length;
            affectedBookCount++;
          }

          return {
            ok: true,
            affectedBookCount,
            totalImportedQuestions,
            authorType: (isMasterUser || isRestrictedJdMaster) ? 'HQ' : 'ACADEMY',
            academyName: isMasterUser ? '본사 직속 (공용)' : (academyMeta?.academyName || '')
          };
        });

        // 엑셀 일괄 업로드 직후 각 도서별 노출 가능한 총 퀴즈 세트 수를 계산해 프런트 목록 배지를 즉시 동기화합니다.
        const bookQuizSetCounts: Record<string, number> = {};
        const importedBookIds = Array.from(new Set(matchedBooks.map(b => b.id)));
        if (importedBookIds.length > 0 && typeof prisma.bookQuiz?.groupBy === 'function') {
          const [latestAccess, groupedSets] = await Promise.all([
            loadContentAccess(prisma),
            prisma.bookQuiz.groupBy({
              by: ['bookId', 'legacyQuizSeq'],
              where: { bookId: { in: importedBookIds } },
              _count: { id: true }
            })
          ]);
          const seenPerBook = new Map<string, Set<number>>();
          for (const grp of groupedSets) {
            const seq = grp.legacyQuizSeq || 0;
            if (!canReadContent(user, quizContent(latestAccess, grp.bookId, seq), latestAccess)) continue;
            let seqSet = seenPerBook.get(grp.bookId);
            if (!seqSet) { seqSet = new Set<number>(); seenPerBook.set(grp.bookId, seqSet); }
            seqSet.add(seq);
          }
          for (const bk of matchedBooks) {
            const cnt = seenPerBook.get(bk.id)?.size || 0;
            bookQuizSetCounts[bk.id] = cnt;
            if (bk.bookNo) bookQuizSetCounts[bk.bookNo] = cnt;
          }
        }

        return res.json({ ...result, bookQuizSetCounts });
      }
      // 학원 편집은 소유 세트를 검증하는 콘텐츠 API를 사용합니다.
      master(user);
      if (body.operation === 'replace') {
        need(typeof input.bookId === 'string' && await prisma.book.findUnique({ where: { id: input.bookId } }), '도서를 찾을 수 없습니다.');
        need(Array.isArray(input.questions) && input.questions.length <= 100, '최대 100문항까지 저장할 수 있습니다.');
        const questions = input.questions.map((q: any, index: number) => {
          const options = Array.isArray(q.options) ? q.options.map((o: any) => text(o, '보기', 1000, true)) : [];
          need(options.length >= 2 && options.length <= 5 && new Set(options).size === options.length, '서로 다른 보기 2~5개를 입력해 주세요.');
          const answer = Number(q.correctAnswer);
          need(Number.isInteger(answer) && answer >= 1 && answer <= options.length, '정답 번호를 확인해 주세요.');
          return { bookId: input.bookId, questionNo: index + 1, question: text(q.question, '문항', 5000, true), options, correctAnswer: String(answer), quizType: 'MULTIPLE_CHOICE' as const };
        });
        const items = await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM books WHERE id = ${input.bookId} FOR UPDATE`;
          const existing = await tx.bookQuiz.findMany({ where: { bookId: input.bookId }, orderBy: { questionNo: 'asc' } });
          const saved = [];
          for (let i = 0; i < questions.length; i++) {
            saved.push(existing[i] ? await tx.bookQuiz.update({ where: { id: existing[i].id }, data: questions[i] }) : await tx.bookQuiz.create({ data: questions[i] }));
          }
          await tx.bookQuiz.deleteMany({ where: { bookId: input.bookId, id: { in: existing.slice(questions.length).map(q => q.id) } } });
          return saved;
        });
        return res.json({ items });
      }
      if (body.operation === 'delete') { await prisma.bookQuiz.delete({ where: { id: input.id } }); return res.json({ ok: true }); }
      need(await prisma.book.findUnique({ where: { id: input.bookId } }), '도서를 찾을 수 없습니다.');
      const options = Array.isArray(input.options) ? input.options.map((o: any) => text(o, '보기', 1000, true)) : [];
      need(options.length >= 2 && options.length <= 5 && new Set(options).size === options.length, '서로 다른 보기 2~5개를 입력해 주세요.');
      need(Number.isInteger(Number(input.correctAnswer)) && Number(input.correctAnswer) > 0 && Number(input.correctAnswer) <= options.length, '정답 번호를 확인해 주세요.');
      const data = { bookId: input.bookId, questionNo: Number(input.questionNo), question: text(input.question, '문항', 5000, true), options, correctAnswer: String(input.correctAnswer), quizType: 'MULTIPLE_CHOICE' as const };
      need(Number.isInteger(data.questionNo) && data.questionNo > 0, '문항 번호를 확인해 주세요.');
      const item = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM books WHERE id = ${data.bookId} FOR UPDATE`;
        need(!await tx.bookQuiz.findFirst({ where: { bookId: data.bookId, questionNo: data.questionNo, ...(input.id ? { id: { not: input.id } } : {}) } }), '이미 있는 문항 번호입니다. 다른 번호를 입력해 주세요.', 409);
        return input.id ? tx.bookQuiz.update({ where: { id: input.id }, data }) : tx.bookQuiz.create({ data });
      }); return res.json({ item });
    }
    if (entity === 'notices') {
      master(user);
      const result = await prisma.$transaction(async tx => {
        if (body.operation === 'delete') {
          await tx.notice.delete({ where: { id: input.id } });
          await tx.portalSetting.deleteMany({ where: { key: 'notice_meta:' + input.id, scope: 'notice_meta' } });
          return { ok: true };
        }
        const data = { title: text(input.title, '제목', 300, true), content: text(input.content, '내용', 20000, true), isPinned: input.isPinned === true, targetRole: input.targetRole ? enumValue(input.targetRole, ['STUDENT','TEACHER','DIRECTOR','MASTER'], '대상') as any : null };
        const saved = input.id ? await tx.notice.update({ where: { id: input.id }, data }) : await tx.notice.create({ data });
        const meta = {
          brand: user.portalBrand,
          isPinned: input.isPinned === true,
          isPopup: input.isPopup === true,
          popupStartDate: input.isPopup === true ? text(input.popupStartDate || '', '팝업 시작일', 20) : '',
          popupEndDate: input.isPopup === true ? text(input.popupEndDate || '', '팝업 종료일', 20) : '',
          category: text(input.category || '일반 공지', '분류', 50),
          status: text(input.status || '게시중', '상태', 30),
          target: text(input.target || '전체', '대상', 50),
          link: text(input.link || '', '링크', 2000)
        };
        await tx.portalSetting.upsert({
          where: { key: 'notice_meta:' + saved.id },
          update: { scope: 'notice_meta', value: meta },
          create: { key: 'notice_meta:' + saved.id, scope: 'notice_meta', value: meta }
        });
        return { item: { ...saved, ...meta } };
      });
      return res.json(result);
    }
    if (entity === 'themes') {
      master(user);
      need(!restrictedMaster(user), '테마 관리는 본사(nanos) 마스터 관리자에서만 관리할 수 있습니다.', 403);
      const result = await prisma.$transaction(async tx => {
        if (body.operation === 'delete') {
          await tx.themeCategory.delete({ where: { id: input.id } });
          await tx.portalSetting.deleteMany({ where: { key: 'theme_meta:' + input.id, scope: 'theme_meta' } });
          return { ok: true };
        }
        if (body.operation === 'reorder') {
          const orders = Array.isArray(input.orders) ? input.orders : [];
          need(orders.length > 0 && orders.length <= 200, '변경할 테마 노출 순서 정보를 확인해 주세요.');
          const existingRows = await tx.portalSetting.findMany({ where: { scope: 'theme_meta' } });
          const existingMap = new Map<string, Record<string, any>>(
            existingRows.map(r => [r.key.replace(/^theme_meta:/, ''), (r.value || {}) as Record<string, any>])
          );
          await Promise.all(
            orders.map((entry: any, idx: number) => {
              const themeId = text(entry?.id, '테마 ID', 100, true);
              const nextOrder = typeof entry?.order === 'number' && Number.isFinite(entry.order)
                ? entry.order
                : (parseInt(entry?.order, 10) || (idx + 1));
              const prevMeta = existingMap.get(themeId) || {};
              const nextMeta = { ...prevMeta, brand: 'NANO', order: nextOrder, active: prevMeta.active === 'N' ? 'N' : 'Y' };
              return tx.portalSetting.upsert({
                where: { key: 'theme_meta:' + themeId },
                update: { scope: 'theme_meta', value: nextMeta },
                create: { key: 'theme_meta:' + themeId, scope: 'theme_meta', value: nextMeta }
              });
            })
          );
          return { ok: true };
        }
        const data = { code: text(input.code, '코드', 60, true), name: text(input.name, '테마명', 200, true), description: text(input.description, '설명', 3000) };
        const saved = input.id ? await tx.themeCategory.update({ where: { id: input.id }, data }) : await tx.themeCategory.create({ data });
        const prevMetaRow = await tx.portalSetting.findUnique({ where: { key: 'theme_meta:' + saved.id } });
        const prevMeta = ((prevMetaRow?.value as any) || {}) as Record<string, any>;
        const parsedOrder = typeof input.order === 'number' && Number.isFinite(input.order)
          ? input.order
          : (parseInt(input.order, 10) || (typeof prevMeta.order === 'number' ? prevMeta.order : null));
        const meta = {
          brand: 'NANO',
          subTag: text(input.subTag || '', '서브 태그', 500),
          desc: text(input.desc || input.description || '', '테마 상세 설명', 3000),
          image: text(input.image || '', '테마 이미지', 1500000),
          order: parsedOrder,
          active: input.active === 'N' ? 'N' : 'Y',
          bookIds: Array.isArray(input.bookIds) ? input.bookIds.map((id: any) => String(id).trim()).filter(Boolean) : []
        };
        if (meta.image) need(!/^javascript:/i.test(meta.image), '유효한 이미지 주소를 입력해 주세요.');
        await tx.portalSetting.upsert({
          where: { key: 'theme_meta:' + saved.id },
          update: { scope: 'theme_meta', value: meta },
          create: { key: 'theme_meta:' + saved.id, scope: 'theme_meta', value: meta }
        });
        return { item: { ...saved, ...meta } };
      });
      return res.json(result);
    }
    if (entity === 'banners') {
      master(user);
      const result = await prisma.$transaction(async tx => {
        if (body.operation === 'delete') {
          await tx.mainBanner.delete({ where: { id: input.id } });
          await tx.portalSetting.deleteMany({ where: { key: 'banner_meta:' + input.id, scope: 'banner_meta' } });
          return { ok: true };
        }
        for (const url of [input.imageUrl,input.linkUrl].filter(Boolean)) need(!/^javascript:/i.test(url) && /^(https?:\/\/|\/|\.\/|upload\/|resources\/|images\/|assets\/|data:image\/|#)/i.test(url), '유효한 이미지 또는 연결 주소를 입력해 주세요.');
        const bookIds = Array.isArray(input.bookIds) ? input.bookIds.map((id: any) => String(id).trim()).filter(Boolean) : [];
        const subText = text(input.sub || '', '배너 서브 설명', 1000);
        const effectiveLinkUrl = (input.linkUrl && /^https?:\/\//i.test(String(input.linkUrl)))
          ? text(input.linkUrl, '연결 주소', 10000)
          : text('#books=' + encodeURIComponent(bookIds.join(',')) + (subText ? '&sub=' + encodeURIComponent(subText) : ''), '연결 주소', 10000);
        const data = { title: text(input.title, '배너명', 200, true), imageUrl: text(input.imageUrl, '이미지 주소', 500000), linkUrl: effectiveLinkUrl, isActive: input.isActive === true, orderNo: Number(input.orderNo) || 0 };
        const saved = input.id ? await tx.mainBanner.update({ where: { id: input.id }, data }) : await tx.mainBanner.create({ data });
        const meta = {
          brand: user.portalBrand,
          sub: subText,
          bookIds,
          clicks: Number(input.clicks) || 0,
          createdAt: text(input.createdAt || new Date().toISOString().slice(0, 10), '등록일', 20),
          updatedAt: Date.now()
        };
        await tx.portalSetting.upsert({
          where: { key: 'banner_meta:' + saved.id },
          update: { scope: 'banner_meta', value: meta },
          create: { key: 'banner_meta:' + saved.id, scope: 'banner_meta', value: meta }
        });
        return { item: { ...saved, ...meta } };
      });
      return res.json(result);
    }
    if (entity === 'ai_models') {
      master(user);
      const row = await prisma.portalSetting.findUnique({ where: { key: 'gemini_api_config' } });
      const prev = ((row?.value as any) || {}) as Record<string, any>;
      const inputKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : (typeof body?.apiKey === 'string' ? body.apiKey.trim() : '');
      const effectiveKey = inputKey || decryptManageGeminiKey(prev.apiKey) || (process.env.GEMINI_API_KEY || '').trim();
      need(effectiveKey, 'Google Gemini API 키가 필요합니다.', 400);
      need(!effectiveKey.startsWith('sk-'), 'OpenAI 키(sk-...)가 아닌 Google Gemini API 키(AIzaSy...)를 입력해 주세요.', 400);
      const models = await fetchManageGoogleAiStudioModels(effectiveKey);
      return res.json({ ok: true, models, syncedAt: new Date().toISOString() });
    }
    if (entity === 'ai_config') {
      master(user);
      const row = await prisma.portalSetting.findUnique({ where: { key: 'gemini_api_config' } });
      const prev = ((row?.value as any) || {}) as Record<string, any>;
      const inputKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
      const plainKey = inputKey || decryptManageGeminiKey(prev.apiKey);
      const encryptedKey = plainKey ? encryptManageGeminiKey(plainKey) : '';
      const model = normalizeManageGeminiModel(typeof input.model === 'string' && input.model.trim() ? input.model.trim() : (prev.model || DEFAULT_GEMINI_MODEL));
      const meta = { apiKey: encryptedKey, model, updatedAt: new Date().toISOString() };
      await prisma.portalSetting.upsert({
        where: { key: 'gemini_api_config' },
        update: { scope: 'system_config', value: meta },
        create: { key: 'gemini_api_config', scope: 'system_config', value: meta }
      });
      return res.json({
        ok: true,
        hasKey: Boolean(plainKey),
        maskedKey: plainKey ? (plainKey.slice(0, 6) + '...' + plainKey.slice(-4)) : '',
        model
      });
    }
    if (entity === 'summarize_synopsis') {
      master(user);
      const rawText = text(input.rawText, '원문 줄거리', 20000, true);
      const title = text(input.title || '', '도서명', 300);
      const author = text(input.author || '', '저자', 200);

      const configRow = await prisma.portalSetting.findUnique({ where: { key: 'gemini_api_config' } });
      const aiConfig = ((configRow?.value as any) || {}) as Record<string, any>;
      const apiKey = (typeof input.apiKey === 'string' && input.apiKey.trim()) || decryptManageGeminiKey(aiConfig.apiKey) || (process.env.GEMINI_API_KEY || '');
      let model = (typeof aiConfig.model === 'string' && aiConfig.model.trim()) || (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
      model = normalizeManageGeminiModel(model);

      const cleaned = rawText
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

      if (!apiKey) {
        const sentences = cleaned.split(/(?<=[.?!])\s+/).filter(Boolean);
        const fallback = sentences.slice(0, 3).join(' ');
        return res.json({ summary: fallback || cleaned.slice(0, 200) });
      }

      const prompt = `당신은 어린이·청소년 독서교육 전문가입니다.
다음 도서의 출판사 소개/줄거리 정보를 바탕으로, 학생과 지도교사가 도서의 핵심 내용과 흥미를 쉽게 파악할 수 있도록 정확히 3문장 이내의 읽기 쉬운 줄거리(도서 소개)로 재구성하여 요약해 주세요.

[도서 정보]
- 도서명: ${title || '도서'}
- 저자: ${author || '저자'}

[출판사 제공 원문]
${cleaned}

[작성 규칙]
1. 불필요한 홍보 문구, 시리즈 권수 안내, 특수기호 등은 제외하고 이야기의 중심 줄거리와 핵심 배경 위주로 서술하세요.
2. 부드럽고 정돈된 어조(~합니다, ~이야기입니다)로 작성하세요.
3. 반드시 2~3개의 완성된 문장으로만 작성하고, 번호 매김(1., 2.)이나 불릿 없이 자연스러운 줄글 형태로 작성하세요.`;

      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 1024 }
          }),
          signal: AbortSignal.timeout(15000)
        });
        if (resp.ok) {
          const geminiData = await resp.json();
          const rawResult = (((geminiData.candidates || [])[0] || {}).content || {}).parts?.[0]?.text || '';
          const trimmedResult = rawResult.trim().replace(/^["']|["']$/g, '');
          if (trimmedResult) {
            return res.json({ summary: trimmedResult });
          }
        }
      } catch (err) {
        console.warn('Gemini 요약 호출 실패, 스마트 폴백 적용:', err);
      }

      const sentences = cleaned.split(/(?<=[.?!])\s+/).filter(Boolean);
      const fallback = sentences.slice(0, 3).join(' ');
      return res.json({ summary: fallback || cleaned.slice(0, 200) });
    }
    need(false, '지원하지 않는 항목입니다.', 404);
  } catch (error) { return failure(res, error); }
}
