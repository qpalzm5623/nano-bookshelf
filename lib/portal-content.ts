import { restrictedMaster } from './portal-brand';
import { need } from './portal-http';
import legacyAuthors from './quiz-authors.json';

export const contentScopes = ['content_folder', 'content_quiz', 'content_sheet', 'quiz_author_seq', 'book_creator'];
export type ContentItem = { bookId: string; ownerAcademyId: string; ownerMemberId?: string; isPublic: string; [key: string]: any };

// 공개 여부와 공유 대상은 캐시하지 않습니다. 폴더에서 해제하면 다음 조회부터 차단됩니다.
// 학생 포털 초기 로딩(includeSheets=false)에서는 나노시트 PDF 메타 조회를 생략해 DB 응답 속도를 높입니다.
export async function loadContentAccess(db: any, knownAcademies?: any[] | Promise<any[]>, includeSheets = true) {
  const scopes = includeSheets ? contentScopes : contentScopes.filter(s => s !== 'content_sheet');
  // 나노 본사(NANO)와 정독 본사(JD) 콘텐츠·폴더 소유권을 정확히 분리하기 위해 브랜드/계정 정책 메타를 함께 조회합니다.
  const accessScopes = [...scopes, 'academy_meta', 'member_policy'];
  const [rows, academies] = await Promise.all([
    db.portalSetting.findMany({ where: { scope: { in: accessScopes } }, select: { key: true, scope: true, value: true, revision: true } }),
    knownAcademies || db.academy.findMany({ where: {}, select: { id: true, code: true, name: true } })
  ]);
  const jdAcademyIds = new Set<string>();
  const jdMemberIds = new Set<string>();
  for (const r of rows || []) {
    if (r?.scope === 'academy_meta' && r?.value?.brand === 'JD') {
      jdAcademyIds.add(String(r.key || '').replace(/^academy_meta:/, ''));
    } else if (r?.scope === 'member_policy' && r?.value?.kind === 'JD_MASTER') {
      jdMemberIds.add(String(r.key || '').replace(/^member_policy:/, ''));
    }
  }
  for (const a of academies || []) {
    if (a?.id && String(a.code || '').toUpperCase() === 'JD-HQ') {
      jdAcademyIds.add(a.id);
    }
  }
  const contentRows = (rows || []).filter((r: any) => scopes.includes(r.scope));
  const sheets = contentRows
    .filter((r: any) => r.scope === 'content_sheet')
    .map((r: any) => ({ ...r.value, academyName: resolveLiveAcademyName(academies, r.value, '본사'), revision: r.revision })) as ContentItem[];
  // 초기 화면은 모든 도서를 순회하므로 시트를 도서별로 한 번만 묶습니다.
  const sheetsByBook = new Map<string, ContentItem[]>();
  for (const sheet of sheets) {
    const list = sheetsByBook.get(sheet.bookId) || [];
    list.push(sheet);
    sheetsByBook.set(sheet.bookId, list);
  }
  return {
    rows: contentRows as any[],
    byKey: new Map<string, any>(contentRows.map((r: any) => [r.key, r.value])),
    academies: academies as any[],
    jdAcademyIds,
    jdMemberIds,
    folders: contentRows
      .filter((r: any) => r.scope === 'content_folder')
      .map((r: any) => {
        const v = r.value || {};
        const recipients = Array.isArray(v.recipients)
          ? v.recipients.map((rec: any) => ({ ...rec, academyName: resolveLiveAcademyName(academies, rec, rec?.academyName || '') }))
          : v.recipients;
        return {
          ...v,
          ownerAcademyName: resolveLiveAcademyName(academies, { ...v, academyName: v.ownerAcademyName }, '본사'),
          ...(recipients ? { recipients } : {}),
          revision: r.revision,
        };
      }),
    sheets,
    sheetsByBook
  };
}
export type ContentAccess = Awaited<ReturnType<typeof loadContentAccess>>;

function resolveCreatorAcademyId(access: ContentAccess, record: any): string {
  if (!record) return '';
  // 학생 부트스트랩 등 academies 목록이 제한된 컨텍스트에서도 저장된 ownerAcademyId를 잃지 않도록 우선 해석합니다.
  const targetAcademyId = String(record.ownerAcademyId || record.academyId || '').trim();
  const academy = access.academies.find(a =>
    (targetAcademyId && a.id === targetAcademyId) ||
    (record.academyCode && a.code === record.academyCode) ||
    (record.academyName && record.academyName !== '본사' && a.name === record.academyName)
  );
  return academy?.id || targetAcademyId || '';
}

const HQ_NAME_SET = new Set(['본사', '본사 직속 (공용)', '본사 직속(HQ)', 'HQ']);

/**
 * 학원명이 이후 변경(A → B)되더라도 book_creator / content_sheet / quiz_author_seq 등에 저장된
 * 소속 학원 ID·코드를 기준으로 현재 Academy 테이블의 최신 학원명(B)을 실시간 해석합니다.
 */
export function resolveLiveAcademyName(academies: any[], record: any, fallback = ''): string {
  const saved = String(record?.academyName || record?.ownerAcademyName || record?.authorName || '').trim();
  if (HQ_NAME_SET.has(saved)) return saved;
  if (record?.authorType === 'HQ' && !record?.academyId && !record?.ownerAcademyId) {
    return saved || fallback;
  }
  const aid = String(record?.ownerAcademyId || record?.academyId || '').trim();
  const acode = String(record?.academyCode || '').trim();
  if (Array.isArray(academies) && (aid || acode)) {
    const matched = academies.find(a => a && ((aid && a.id === aid) || (acode && a.code === acode)));
    if (matched?.name) return String(matched.name).trim();
  }
  return saved || fallback;
}

/**
 * 마스터가 가맹 학원명을 변경(previousName → nextName)했을 때, 기존에 저장된
 * 도서/북퀴즈/나노시트/공유폴더 메타데이터의 학원명 스냅샷도 일괄 동기화합니다.
 */
export async function syncRenamedAcademyContentSettings(
  db: any,
  academyId: string,
  academyCode: string,
  previousName: string,
  nextName: string
) {
  const prev = String(previousName || '').trim();
  const next = String(nextName || '').trim();
  if (!db?.portalSetting || !next || prev === next || HQ_NAME_SET.has(next)) return 0;

  const rows = await db.portalSetting.findMany({
    where: { scope: { in: contentScopes } },
    select: { key: true, scope: true, value: true },
  });

  const matchesAcademy = (obj: any): boolean => {
    if (!obj || typeof obj !== 'object') return false;
    const saved = String(obj.academyName || obj.ownerAcademyName || '').trim();
    if (HQ_NAME_SET.has(saved)) return false;
    if (academyId && (obj.academyId === academyId || obj.ownerAcademyId === academyId)) return true;
    if (academyCode && obj.academyCode === academyCode) return true;
    if (prev && !obj.academyId && !obj.ownerAcademyId && !obj.academyCode && saved === prev) return true;
    return false;
  };

  let updatedCount = 0;
  for (const row of rows) {
    const val = row?.value;
    if (!val || typeof val !== 'object') continue;
    let changed = false;
    const nextVal: any = { ...val };

    if (row.scope === 'content_folder') {
      if (matchesAcademy(nextVal) && nextVal.ownerAcademyName !== next) {
        nextVal.ownerAcademyName = next;
        changed = true;
      }
      if (Array.isArray(nextVal.recipients)) {
        const nextRecipients = nextVal.recipients.map((r: any) => {
          if (r && ((academyId && r.academyId === academyId) || (prev && !r.academyId && r.academyName === prev)) && r.academyName !== next) {
            changed = true;
            return { ...r, academyName: next };
          }
          return r;
        });
        if (changed) nextVal.recipients = nextRecipients;
      }
    } else if (matchesAcademy(nextVal)) {
      if (nextVal.academyName !== undefined && nextVal.academyName !== next) {
        nextVal.academyName = next;
        changed = true;
      }
      if (row.scope === 'quiz_author_seq' && nextVal.authorName !== undefined && nextVal.authorName !== next && !HQ_NAME_SET.has(String(nextVal.authorName || '').trim())) {
        nextVal.authorName = next;
        changed = true;
      }
    }

    if (changed) {
      await db.portalSetting.update({ where: { key: row.key }, data: { value: nextVal } });
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export function quizContent(access: ContentAccess, bookId: string, seq: number): ContentItem {
  const meta = access.byKey.get(`content_quiz:${bookId}:${seq}`);
  const author = access.byKey.get(`quiz_seq:${seq}`) || (legacyAuthors as any)[seq] || {};
  const ownerAcademyId = resolveCreatorAcademyId(access, { ...author, ...meta });
  const fallbackName = meta?.academyName || author.academyName || author.authorName || (seq < 0 ? '가맹 학원' : '본사');
  const liveName = resolveLiveAcademyName(access.academies, { ...author, ...meta, ownerAcademyId }, fallbackName);
  const ownerBrand = meta?.ownerBrand || author?.ownerBrand;
  return {
    bookId, seq, isPublic: 'Y',
    ...(author?.academyCode ? { academyCode: author.academyCode } : {}),
    ...(author?.authorName ? { authorName: author.authorName } : {}),
    ...meta,
    ownerAcademyId,
    ...(ownerBrand ? { ownerBrand } : {}),
    academyName: liveName,
    authorType: meta?.authorType || author.authorType || (seq < 0 ? 'ACADEMY' : 'HQ'),
  };
}

export function isJdOwnedRecord(record: any, access?: ContentAccess): boolean {
  if (!record || typeof record !== 'object') return false;
  if (record.ownerBrand === 'JD') return true;
  if (String(record.academyCode || '').toUpperCase() === 'JD-HQ') return true;
  const rawNames = [record.academyName, record.ownerAcademyName, record.authorName]
    .map(v => String(v || '').trim())
    .filter(Boolean);
  if (rawNames.some(n => /정답이\s*있는\s*독서|정독\s*본사/.test(n))) return true;
  if (access?.jdMemberIds && record.ownerMemberId && access.jdMemberIds.has(record.ownerMemberId)) return true;
  const aid = String(record.ownerAcademyId || record.academyId || '').trim();
  if (aid && access?.jdAcademyIds && access.jdAcademyIds.has(aid)) return true;
  return false;
}

/**
 * 나노 본사(NANO)와 정독 본사(JD) 출제 콘텐츠가 모두 '본사'로 뭉뚱그려지지 않도록
 * 브랜드별 공식 출제처 표시명을 일관되게 생성합니다.
 */
export function formatContentOriginName(record: any, access?: ContentAccess, opts?: { detailed?: boolean }): string {
  const saved = String(record?.academyName || record?.ownerAcademyName || record?.authorName || '').trim();
  if (isJdOwnedRecord(record, access)) {
    const liveJd = resolveLiveAcademyName(access?.academies || [], record, '');
    if (liveJd && !HQ_NAME_SET.has(liveJd) && liveJd !== '가맹 학원') return liveJd;
    if (saved && !HQ_NAME_SET.has(saved) && saved !== '가맹 학원') return saved;
    return '정답이 있는 독서 본사';
  }
  const resolved = resolveLiveAcademyName(access?.academies || [], record, saved || '본사');
  const isHqLike = record?.authorType === 'HQ' || HQ_NAME_SET.has(resolved) || !resolved;
  if (isHqLike && (!resolved || HQ_NAME_SET.has(resolved) || resolved === '나노 본사' || resolved === '나노의 책장 본사')) {
    return opts?.detailed ? '나노의 책장 본사' : '나노 본사';
  }
  return resolved || (opts?.detailed ? '나노의 책장 본사' : '나노 본사');
}

function isForeignBrandHqContent(user: any, item: ContentItem, access?: ContentAccess): boolean {
  if (!user || user.role !== 'MASTER' || restrictedMaster(user) || !item) return false;
  if (isJdOwnedRecord(item, access)) return true;
  // access가 없거나 브랜드 메타가 비어 있는 테스트/레거시 레코드에서도 별도 HQ 이름(예: 정답 본사)은 분리합니다.
  if (item.authorType === 'HQ' && item.ownerAcademyId && user.academyId && item.ownerAcademyId !== user.academyId) {
    const savedName = String(item.academyName || '').trim();
    if (savedName && !HQ_NAME_SET.has(savedName)) return true;
  }
  return false;
}

/**
 * 나노의 책장 최고 마스터 계정(master00) 여부 판별.
 * 타 가맹 학원(및 타 기관)이 출제한 북퀴즈·나노시트에 대해서도 열람·수정·삭제·공개/비공개 전환의 모든 권한을 부여하며,
 * 수정 시에는 원래 출제처(출제자) 정보를 그대로 유지합니다.
 */
export function isSuperContentMaster(user: any): boolean {
  return Boolean(
    user &&
    user.role === 'MASTER' &&
    !restrictedMaster(user) &&
    String(user.username || '').trim().toLowerCase() === 'master00'
  );
}

export function ownsContent(user: any, item: ContentItem, access?: ContentAccess) {
  if (isSuperContentMaster(user)) return true;
  if (restrictedMaster(user)) return item.ownerMemberId === user.id;
  if (user.role === 'MASTER') return !isForeignBrandHqContent(user, item, access);
  return !!item.ownerAcademyId && item.ownerAcademyId === user.academyId;
}
export function isOwnSheet(user: any, item: ContentItem, access?: ContentAccess) {
  if (isSuperContentMaster(user)) return true;
  if (restrictedMaster(user)) return item?.ownerMemberId === user.id;
  // 일반 마스터는 나노 본사 등록/기본 나노시트만, 학원은 자사 기관이 등록한 나노시트만 수정·삭제할 수 있습니다.
  if (!user || user.role === 'STUDENT' || !item) return false;
  if (user.role === 'MASTER') {
    if (item.authorType === 'ACADEMY' || isForeignBrandHqContent(user, item, access)) return false;
    if (item.ownerAcademyId && (!user.academyId || item.ownerAcademyId !== user.academyId)) return false;
    return true;
  }
  return !!item.ownerAcademyId && item.ownerAcademyId === user.academyId;
}
export function canShareContent(user: any, item: ContentItem, access?: ContentAccess) {
  if (restrictedMaster(user)) return item.ownerMemberId === user.id;
  // 나노 마스터는 나노 본사 콘텐츠만 공유 대상으로 노출하고, 가맹 학원 및 정독(JD) 마스터 등록물은 제외합니다.
  if (user.role === 'MASTER') {
    if (item.authorType === 'ACADEMY' || isForeignBrandHqContent(user, item, access)) return false;
    // 본사 계정이 여러 명이거나 시드·대량등록 데이터여도 나노 본사(HQ) 등록물은 마스터 공유 목록에 모두 노출합니다.
    if (item.authorType === 'HQ') return true;
    if (item.ownerAcademyId && user.academyId && item.ownerAcademyId !== user.academyId) return false;
    return !item.ownerMemberId || item.ownerMemberId === user.id;
  }
  return ownsContent(user, item, access) && (!item.ownerMemberId || item.ownerMemberId === user.id);
}
export function canReadContent(user: any, item: ContentItem, access: ContentAccess) {
  if (item.isPublic !== 'N' || ownsContent(user, item, access)) return true;
  const itemIsJd = isJdOwnedRecord(item, access);
  return access.folders.some((folder: any) => {
    const folderIsJd = isJdOwnedRecord(folder, access);
    // 동일 출제처 일치 외에도 나노 본사(MASTER) 폴더가 공유한 나노 본사(HQ) 비공개 콘텐츠는 계정/시드와 무관하게 허용하되,
    // 나노(NANO)와 정독(JD) 브랜드 간 본사 비공개 콘텐츠/폴더는 상호 교차 공유되지 않도록 차단합니다.
    const sameBrandHq =
      item.authorType === 'HQ' &&
      folder.ownerRole === 'MASTER' &&
      itemIsJd === folderIsJd &&
      (folderIsJd
        ? (folder.ownerMemberId === item.ownerMemberId || (!!folder.ownerAcademyId && folder.ownerAcademyId === item.ownerAcademyId))
        : (
            !item.ownerAcademyId ||
            !folder.ownerAcademyId ||
            folder.ownerAcademyId === item.ownerAcademyId ||
            (HQ_NAME_SET.has(String(item.academyName || '').trim()) && HQ_NAME_SET.has(String(folder.ownerAcademyName || '').trim()))
          ));
    const matchesOwner =
      (folder.ownerAcademyId === item.ownerAcademyId && (!item.ownerMemberId || folder.ownerMemberId === item.ownerMemberId)) ||
      sameBrandHq;
    return matchesOwner &&
      Array.isArray(folder.bookIds) && folder.bookIds.includes(item.bookId) &&
      Array.isArray(folder.recipients) && folder.recipients.some((r: any) => r.academyId === user.academyId);
  });
}

/**
 * 나노시트(PDF) 주소가 실제 열람 가능한 정상 PDF 경로인지 검증합니다.
 * 레거시 이관 과정에서 파일명 없이 'upload/book/.pdf'로 저장되었거나,
 * 빈 문자열·이미지(.jpg 등)가 잘못 들어간 도서가 '시트 있음'으로 오인되는 것을 차단합니다.
 */
export function isValidWorksheetUrl(rawUrl: unknown): boolean {
  const url = String(rawUrl || '').trim();
  if (!url || /^javascript:/i.test(url)) return false;
  if (/^data:application\/pdf/i.test(url)) return true;
  if (/^\/api\/(files|content)\?/i.test(url)) return true;
  const cleanPath = url.split(/[?#]/)[0];
  const fileName = (cleanPath.split('/').pop() || '').trim();
  if (!fileName || !/\.pdf$/i.test(fileName)) return false;
  const baseName = fileName.replace(/\.pdf$/i, '').trim();
  if (!baseName || /^(null|undefined|none|nan|\.)$/i.test(baseName)) return false;
  return true;
}

function hasValidSheetSource(sheet: any): boolean {
  if (!sheet || typeof sheet !== 'object') return false;
  if (Array.isArray(sheet.fileIds) && sheet.fileIds.length > 0) return true;
  if (sheet.legacyUrl !== undefined) return isValidWorksheetUrl(sheet.legacyUrl);
  if (Array.isArray(sheet.fileIds)) return false;
  return Boolean(sheet.id);
}

export function bookSheets(access: ContentAccess, book: any): ContentItem[] {
  // 기본 시트를 추가해도 인덱스 원본은 바뀌지 않도록 복사하며, 깨진 레거시 URL 시트는 제외합니다.
  const rawList = access.sheetsByBook ? (access.sheetsByBook.get(book.id) || []) : access.sheets.filter(s => s.bookId === book.id);
  const list = rawList.filter(hasValidSheetSource);
  // 기존 도서 파일은 기본 공개로 호환하며, 이후 수정한 공개 범위가 우선합니다.
  if (isValidWorksheetUrl(book.worksheetUrl) && !list.some(s => s.id === 'legacy-' + book.id)) {
    const creator = access.byKey.get('book_creator:' + book.bookNo) || access.byKey.get('book_creator:' + book.id) || {};
    const creatorAcademyId = resolveCreatorAcademyId(access, creator);
    list.unshift({
      id: 'legacy-' + book.id,
      bookId: book.id,
      ownerAcademyId: creatorAcademyId,
      ownerMemberId: creator.ownerMemberId,
      authorType: creator.authorType || (creatorAcademyId ? 'ACADEMY' : 'HQ'),
      academyName: resolveLiveAcademyName(access.academies, creator, '본사'),
      name: book.title + '_나노시트.pdf',
      isPublic: 'Y',
      legacyUrl: String(book.worksheetUrl).trim(),
      revision: 0
    });
  }
  return list;
}

export function sheetView(sheet: ContentItem, user: any, access?: ContentAccess) {
  const ownerBrand = isJdOwnedRecord(sheet, access) ? 'JD' : (sheet.authorType === 'HQ' ? 'NANO' : undefined);
  const isExternalManaged = isSuperContentMaster(user) && (sheet.authorType === 'ACADEMY' || isJdOwnedRecord(sheet, access));
  return {
    id: sheet.id,
    bookId: sheet.bookId,
    name: sheet.name,
    academyName: formatContentOriginName(sheet, access),
    ...(ownerBrand ? { ownerBrand } : {}),
    isPublic: sheet.isPublic,
    isMine: isOwnSheet(user, sheet, access),
    ...(isExternalManaged ? { isExternalManaged: true } : {}),
    revision: sheet.revision || 0,
    url: '/api/content?action=file&id=' + encodeURIComponent(sheet.id)
  };
}

export async function saveContentRecord(db: any, key: string, scope: string, value: any, revision?: number) {
  if (revision === undefined || revision === 0) {
    return db.portalSetting.create({ data: { key, scope, value } });
  }
  const result = await db.portalSetting.updateMany({ where: { key, scope, revision }, data: { value, revision: { increment: 1 } } });
  need(result.count === 1, '다른 화면에서 변경되었습니다. 목록을 새로고침한 뒤 다시 편집해 주세요.', 409);
  return { revision: revision + 1 };
}

// 클라이언트에서 전달된 소유자/학원 이름을 신뢰하지 않고 실제 원장 계정에서 대상 학원을 결정합니다.
export async function resolveShareRecipients(db: any, usernames: any, ownerAcademyId: string) {
  need(Array.isArray(usernames) && usernames.length <= 100 && usernames.every(x => typeof x === 'string' && x.trim().length > 0 && x.length <= 100), '공유받을 학원장 ID를 확인해 주세요.');
  const ids = [...new Set<string>(usernames.map(x => x.trim()))];
  if (ids.length === 0) return [];
  const directors = await db.member.findMany({ where: { username: { in: ids }, role: 'DIRECTOR', status: 'APPROVED', academy: { status: 'ACTIVE', deletedAt: null } }, select: { id: true, username: true, name: true, academyId: true, academy: { select: { name: true } } } });
  need(directors.length === ids.length, '활성 학원의 승인된 학원장 ID만 등록할 수 있습니다. 입력한 ID를 확인해 주세요.');
  need(directors.every((d: any) => d.academyId !== ownerAcademyId), '우리 학원은 별도 공유 등록 없이 이용할 수 있습니다.');
  return directors.map((d: any) => ({ directorId: d.id, username: d.username, ...(d.name ? { directorName: d.name } : {}), academyId: d.academyId, academyName: d.academy.name }));
}

// 직접 등록한 북퀴즈 또는 나노시트 중 1개 이상이 비공개('N')로 설정된 도서만 공유 후보로 반환합니다.
export async function shareableBooks(db: any, user: any, access: ContentAccess) {
  const [groups, books] = await Promise.all([
    db.bookQuiz.groupBy({ by: ['bookId', 'legacyQuizSeq'], _count: { id: true } }),
    db.book.findMany({ select: { id: true, bookNo: true, title: true, author: true, publisher: true, grade: true, coverUrl: true, worksheetUrl: true, createdAt: true } })
  ]);
  const quizCounts = new Map<string, number>();
  const privateQuizCounts = new Map<string, number>();
  for (const g of groups) {
    const qMeta = quizContent(access, g.bookId, g.legacyQuizSeq || 0);
    if (!canShareContent(user, qMeta, access)) continue;
    const count = typeof g._count?.id === 'number' ? g._count.id : 1;
    quizCounts.set(g.bookId, (quizCounts.get(g.bookId) || 0) + count);
    if (qMeta.isPublic === 'N') {
      privateQuizCounts.set(g.bookId, (privateQuizCounts.get(g.bookId) || 0) + count);
    }
  }
  return books.map((b: any) => {
    const shareableSheets = bookSheets(access, b).filter(s => canShareContent(user, s, access));
    const privateSheets = shareableSheets.filter(s => s.isPublic === 'N');
    const quizCount = quizCounts.get(b.id) || 0;
    const privateQuizCount = privateQuizCounts.get(b.id) || 0;
    const createdAtIso = b.createdAt ? new Date(b.createdAt).toISOString() : '';
    return {
      id: b.id,
      bookNo: b.bookNo,
      title: b.title,
      author: b.author || '',
      publisher: b.publisher || '',
      grade: b.grade || '',
      coverUrl: b.coverUrl || '',
      createdAt: createdAtIso,
      hasQuiz: quizCount > 0,
      quizCount,
      hasPrivateQuiz: privateQuizCount > 0,
      privateQuizCount,
      hasSheet: shareableSheets.length > 0,
      sheetCount: shareableSheets.length,
      hasPrivateSheet: privateSheets.length > 0,
      privateSheetCount: privateSheets.length
    };
  }).filter((b: any) => b.hasPrivateQuiz || b.hasPrivateSheet);
}

function resolveContentCoverUrl(rawUrl?: string | null): string {
  const r2PublicBase = (process.env.R2_PUBLIC_BASE_URL || 'https://media.nanosbook.co.kr').trim().replace(/\/+$/, '');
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
}

export type OwnContentListOptions = {
  type?: string;
  visibility?: string;
  q?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

/**
 * 로그인한 계정(원장/본사/JD마스터)이 직접 등록한 북퀴즈 세트와 나노시트를 통합 조회합니다.
 * 수천 권 규모의 본사 계정에서도 빠르게 탐색·관리할 수 있도록 요약 집계 + 검색·필터·페이지네이션을 제공합니다.
 */
export async function listOwnContents(db: any, user: any, access: ContentAccess, options: OwnContentListOptions = {}) {
  const [groups, books] = await Promise.all([
    db.bookQuiz.groupBy({ by: ['bookId', 'legacyQuizSeq'], _count: { id: true } }),
    db.book.findMany({ select: { id: true, bookNo: true, title: true, author: true, publisher: true, grade: true, coverUrl: true, worksheetUrl: true, createdAt: true } })
  ]);

  const bookById = new Map<string, any>(books.map((b: any) => [b.id, b]));
  const foldersByBookId = new Map<string, string[]>();
  for (const folder of access.folders || []) {
    if (!folder || folder.ownerMemberId !== user.id) continue;
    const folderName = String(folder.name || '').trim();
    if (!folderName) continue;
    for (const bid of Array.isArray(folder.bookIds) ? folder.bookIds : []) {
      const key = String(bid || '').trim();
      if (!key) continue;
      const names = foldersByBookId.get(key) || [];
      if (!names.includes(folderName)) names.push(folderName);
      foldersByBookId.set(key, names);
    }
  }

  const revisionByKey = new Map<string, number>(
    (access.rows || []).map((r: any) => [String(r.key), Number(r.revision) || 0])
  );

  const superMaster = isSuperContentMaster(user);
  // legacyQuizSeq null과 0은 동일한 본사 기본 세트(0)로 합산해 중복 행 노출을 방지합니다.
  const quizBucketMap = new Map<string, { bookId: string; seq: number; questionCount: number; qMeta: ContentItem }>();
  for (const g of groups || []) {
    const seq = g.legacyQuizSeq || 0;
    const qMeta = quizContent(access, g.bookId, seq);
    if (!superMaster && !canShareContent(user, qMeta, access)) continue;
    const bucketKey = `${g.bookId}:${seq}`;
    const qCount = typeof g._count?.id === 'number' ? g._count.id : 1;
    const existing = quizBucketMap.get(bucketKey);
    if (existing) {
      existing.questionCount += qCount;
    } else {
      quizBucketMap.set(bucketKey, { bookId: g.bookId, seq, questionCount: qCount, qMeta });
    }
  }

  const allItems: any[] = [];
  for (const bucket of quizBucketMap.values()) {
    const book = bookById.get(bucket.bookId);
    if (!book) continue;
    const sharedFolderNames = foldersByBookId.get(book.id) || [];
    const createdAtIso = book.createdAt ? new Date(book.createdAt).toISOString() : '';
    allItems.push({
      itemKey: `quiz:${book.id}:${bucket.seq}`,
      type: 'quiz',
      bookId: book.id,
      bookNo: book.bookNo || '',
      bookTitle: book.title || '',
      bookAuthor: book.author || '',
      grade: book.grade || '',
      coverUrl: resolveContentCoverUrl(book.coverUrl),
      seq: bucket.seq,
      questionCount: bucket.questionCount,
      academyName: formatContentOriginName(bucket.qMeta, access),
      ...(isJdOwnedRecord(bucket.qMeta, access) ? { ownerBrand: 'JD' } : (bucket.qMeta.authorType === 'HQ' ? { ownerBrand: 'NANO' } : {})),
      isPublic: bucket.qMeta.isPublic === 'N' ? 'N' : 'Y',
      revision: revisionByKey.get(`content_quiz:${book.id}:${bucket.seq}`) || 0,
      sharedFolderCount: sharedFolderNames.length,
      sharedFolderNames,
      createdAt: createdAtIso
    });
  }

  for (const b of books || []) {
    const sheets = bookSheets(access, b).filter(s => superMaster || canShareContent(user, s, access));
    if (sheets.length === 0) continue;
    const sharedFolderNames = foldersByBookId.get(b.id) || [];
    const createdAtIso = b.createdAt ? new Date(b.createdAt).toISOString() : '';
    const coverUrl = resolveContentCoverUrl(b.coverUrl);
    for (const s of sheets) {
      allItems.push({
        itemKey: `sheet:${s.id}`,
        type: 'sheet',
        bookId: b.id,
        bookNo: b.bookNo || '',
        bookTitle: b.title || '',
        bookAuthor: b.author || '',
        grade: b.grade || '',
        coverUrl,
        sheetId: s.id,
        sheetName: s.name || '',
        url: '/api/content?action=file&id=' + encodeURIComponent(s.id),
        academyName: formatContentOriginName(s, access),
        ...(isJdOwnedRecord(s, access) ? { ownerBrand: 'JD' } : (s.authorType === 'HQ' ? { ownerBrand: 'NANO' } : {})),
        isPublic: s.isPublic === 'N' ? 'N' : 'Y',
        revision: Number(s.revision) || 0,
        sharedFolderCount: sharedFolderNames.length,
        sharedFolderNames,
        createdAt: createdAtIso
      });
    }
  }

  let quizPublic = 0;
  let quizPrivate = 0;
  let sheetPublic = 0;
  let sheetPrivate = 0;
  for (const item of allItems) {
    if (item.type === 'quiz') {
      if (item.isPublic === 'N') quizPrivate++;
      else quizPublic++;
    } else {
      if (item.isPublic === 'N') sheetPrivate++;
      else sheetPublic++;
    }
  }
  const summary = {
    total: allItems.length,
    quizTotal: quizPublic + quizPrivate,
    quizPublic,
    quizPrivate,
    sheetTotal: sheetPublic + sheetPrivate,
    sheetPublic,
    sheetPrivate,
    publicTotal: quizPublic + sheetPublic,
    privateTotal: quizPrivate + sheetPrivate
  };

  const typeFilter = options.type === 'quiz' || options.type === 'sheet' ? options.type : 'all';
  const visFilter = options.visibility === 'Y' || options.visibility === 'N' ? options.visibility : 'all';
  const query = String(options.q || '').trim().toLowerCase();
  const sortMode = options.sort === 'PRIVATE_FIRST' || options.sort === 'TITLE' ? options.sort : 'RECENT';

  const filtered = allItems.filter(item => {
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;
    if (visFilter !== 'all' && item.isPublic !== visFilter) return false;
    if (!query) return true;
    return (
      String(item.bookTitle || '').toLowerCase().includes(query) ||
      String(item.bookNo || '').toLowerCase().includes(query) ||
      String(item.bookAuthor || '').toLowerCase().includes(query) ||
      String(item.sheetName || '').toLowerCase().includes(query) ||
      String(item.academyName || '').toLowerCase().includes(query)
    );
  });

  filtered.sort((a, b) => {
    if (sortMode === 'PRIVATE_FIRST') {
      const aPriv = a.isPublic === 'N' ? 0 : 1;
      const bPriv = b.isPublic === 'N' ? 0 : 1;
      if (aPriv !== bPriv) return aPriv - bPriv;
    } else if (sortMode === 'TITLE') {
      const titleCmp = String(a.bookTitle || '').localeCompare(String(b.bookTitle || ''), 'ko', { numeric: true });
      if (titleCmp !== 0) return titleCmp;
      if (a.type !== b.type) return a.type === 'quiz' ? -1 : 1;
      return String(a.itemKey).localeCompare(String(b.itemKey));
    }

    const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
    const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    const codeCmp = String(b.bookNo || b.bookId || '').localeCompare(String(a.bookNo || a.bookId || ''), 'ko', { numeric: true });
    if (codeCmp !== 0) return codeCmp;
    if (a.type !== b.type) return a.type === 'quiz' ? -1 : 1;
    return String(a.itemKey).localeCompare(String(b.itemKey));
  });

  const rawPageSize = Number(options.pageSize);
  const pageSize = Number.isFinite(rawPageSize) && rawPageSize > 0 ? Math.min(50, Math.floor(rawPageSize)) : 15;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rawPage = Number(options.page);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(totalPages, Math.floor(rawPage)) : 1;
  const start = (page - 1) * pageSize;

  return {
    summary,
    filteredTotal: filtered.length,
    page,
    pageSize,
    totalPages,
    items: filtered.slice(start, start + pageSize)
  };
}
