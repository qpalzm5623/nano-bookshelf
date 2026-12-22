import { randomUUID, randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../lib/prisma';
import { authenticate, staff, master, need, text, failure } from '../lib/portal-http';
import { restrictedMaster, brandAcademyIds } from '../lib/portal-brand';
import { loadContentAccess, canReadContent, ownsContent, isOwnSheet, canShareContent, isSuperContentMaster, bookSheets, sheetView, saveContentRecord, resolveShareRecipients, shareableBooks, quizContent, listOwnContents, isJdOwnedRecord, formatContentOriginName } from '../lib/portal-content';
import { isR2Configured, resolveR2NanoSheetUrls } from '../lib/r2-storage';

export const config = { api: { bodyParser: { sizeLimit: '4.5mb' } }, maxDuration: 300 };

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const user = await authenticate(req);
    const action = String(req.query.action || 'folders');
    const body = req.body || {};
    // 큰 PDF도 공개 CDN에 올리지 않고 인증 파일을 나누어 저장합니다.
    if (req.method === 'POST' && action === 'sheet-chunk') {
      staff(user);
      need(typeof body.base64 === 'string' && body.base64.length <= 4200000 && /^[A-Za-z0-9+/]+={0,2}$/.test(body.base64), '파일 형식을 확인해 주세요.');
      const data = Buffer.from(body.base64, 'base64');
      need(data.length > 0 && data.length <= 3 * 1024 * 1024, '파일 조각 크기를 확인해 주세요.');
      const file = await prisma.portalFile.create({ data: { academyId: user.academyId, memberId: user.id, attemptId: 'CONTENT_SHEET', name: 'sheet-part', mime: 'application/pdf', data }, select: { id: true } });
      return res.status(201).json(file);
    }
    const access = await loadContentAccess(prisma);
    if (req.method === 'GET' && action === 'file') {
      const id = text(req.query.id, '자료 ID', 150, true);
      let sheet = access.sheets.find(s => s.id === id);
      if (!sheet && id.startsWith('legacy-')) {
        const book = await prisma.book.findUnique({ where: { id: id.slice(7) } });
        if (book) sheet = bookSheets(access, book).find(s => s.id === id);
      }
      need(sheet && canReadContent(user, sheet, access), '자료를 이용할 권한이 없거나 공유가 해제되었습니다.', 403);
      if (sheet.legacyUrl) {
        // 기존 공개 자료의 주소는 서버에서 저장된 값만 사용합니다.
        let url = String(sheet.legacyUrl).trim().replace(/^\.\//, '/');
        const mediaBase = (process.env.R2_PUBLIC_BASE_URL || 'https://media.nanosbook.co.kr').trim().replace(/\/+$/, '');
        url = url.replace(/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, mediaBase);
        if (/^\/?upload\/book\//i.test(url)) url = mediaBase + '/' + url.replace(/^\/+/, '');
        need(/^(https?:\/\/|\/(?!\/)|upload\/)/.test(url) && !/[\r\n]/.test(url), '자료 주소를 확인해 주세요.');
        return res.redirect(302, url.startsWith('upload/') ? '/' + url : url);
      }
      const ids: string[] = sheet.fileIds || [];
      need(ids.length > 0, '자료 파일을 찾을 수 없습니다.', 404);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(sheet.name)}`);
      // PDF 뷰어의 범위 요청과 전체 다운로드 모두 지원합니다.
      const size = Number(sheet.size);
      const range = String(req.headers.range || '');
      let start = 0, end = size - 1;
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        need(match, '올바르지 않은 파일 범위입니다.', 416);
        start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        need(start <= end && start < size, '올바르지 않은 파일 범위입니다.', 416);
        res.status(206); res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      }
      res.setHeader('Accept-Ranges', 'bytes');
      let offset = 0;
      for (const fileId of ids) {
        const file = await prisma.portalFile.findUnique({ where: { id: fileId } });
        need(file && file.attemptId === 'CONTENT_SHEET' && (!sheet.ownerAcademyId || file.academyId === sheet.ownerAcademyId), '파일을 찾을 수 없습니다.', 404);
        const next = offset + file.data.length;
        if (next > start && offset <= end) res.write(file.data.subarray(Math.max(0, start - offset), Math.min(file.data.length, end - offset + 1)));
        offset = next;
        if (offset > end) break;
      }
      return res.end();
    }
    if (req.method === 'GET' && action === 'worksheets') {
      const id = text(req.query.bookId, '도서 ID', 100, true);
      const book = await prisma.book.findFirst({ where: { OR: [{ id }, { bookNo: id }] } });
      need(book, '도서를 찾을 수 없습니다.', 404);
      return res.json({ canUpload: user.role !== 'STUDENT', items: bookSheets(access, book).filter(s => canReadContent(user, s, access)).map(s => sheetView(s, user, access)) });
    }
    staff(user);
    if (action === 'director' || action === 'folders' || action === 'catalog' || action === 'folder' || action === 'my-contents' || action === 'visibility') {
      // 선생님(TEACHER) 계정은 콘텐츠 공유 메뉴 및 공유 폴더 조회/변경 불가
      need(user.role !== 'TEACHER', '콘텐츠 공유는 원장 또는 본사 관리자만 이용할 수 있습니다.', 403);
    }
    if (req.method === 'GET' && action === 'director') {
      const username = text(req.query.username, '학원장 ID', 100, true);
      const [item] = await resolveShareRecipients(prisma, [username], user.academyId);
      return res.json({ item });
    }
    if (req.method === 'GET' && action === 'folders') {
      const own = access.folders.filter((f: any) => f.ownerMemberId === user.id);
      const received = access.folders.filter((f: any) => user.academyId && f.recipients?.some((r: any) => r.academyId === user.academyId));
      const ids = [...new Set<string>([...own, ...received].flatMap((f: any) => f.bookIds))];
      const books = await prisma.book.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, bookNo: true, author: true, grade: true, coverUrl: true, createdAt: true } });
      const bookById = new Map(books.map((b: any) => [b.id, b]));
      const view = (f: any, mine: boolean) => {
        const folderIsJd = isJdOwnedRecord(f, access);
        const ownerBrand = folderIsJd ? 'JD' : (f.ownerRole === 'MASTER' ? 'NANO' : undefined);
        return {
          id: f.id,
          name: f.name,
          ownerAcademyName: formatContentOriginName({ ...f, academyName: f.ownerAcademyName, authorType: f.ownerRole === 'MASTER' ? 'HQ' : 'ACADEMY' }, access),
          ...(ownerBrand ? { ownerBrand } : {}),
          bookIds: f.bookIds,
          books: (f.bookIds || []).map((bid: string) => bookById.get(bid)).filter(Boolean),
          recipients: mine ? f.recipients : undefined,
          revision: f.revision,
          isMine: mine
        };
      };
      return res.json({ items: own.map((f: any) => view(f, true)), received: received.map((f: any) => view(f, false)) });
    }
    if (req.method === 'GET' && action === 'catalog') return res.json({ items: await shareableBooks(prisma, user, access) });
    if (req.method === 'GET' && action === 'my-contents') {
      return res.json(await listOwnContents(prisma, user, access, {
        type: typeof req.query.type === 'string' ? req.query.type : 'all',
        visibility: typeof req.query.visibility === 'string' ? req.query.visibility : 'all',
        q: typeof req.query.q === 'string' ? req.query.q : '',
        sort: typeof req.query.sort === 'string' ? req.query.sort : 'RECENT',
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15
      }));
    }
    if (req.method === 'POST' && action === 'visibility') {
      const rawItems: any[] = Array.isArray(body.items) ? body.items : [body];
      need(rawItems.length >= 1 && rawItems.length <= 50, '한 번에 1~50건의 공개 설정을 변경할 수 있습니다.');

      const prepared: Array<
        | { kind: 'quiz'; canonicalKey: string; book: any; seq: number; isPublic: 'Y' | 'N'; key: string; value: any; revision: number }
        | { kind: 'sheet'; canonicalKey: string; book: any; sheetId: string; isPublic: 'Y' | 'N'; key: string; value: any; revision: number }
      > = [];
      const seenKeys = new Set<string>();
      let quizGroupsCache: any[] | null = null;
      const actorAcademyName = user.academy?.name || (user.role === 'MASTER' ? '본사' : '가맹학원');

      for (const raw of rawItems) {
        need(raw && typeof raw === 'object' && !Array.isArray(raw), '요청 형식을 확인해 주세요.');
        const itemType = raw.type;
        need(itemType === 'quiz' || itemType === 'sheet', '콘텐츠 유형(quiz/sheet)을 확인해 주세요.');
        const isPublic = raw.isPublic;
        need(isPublic === 'Y' || isPublic === 'N', '공개 여부는 Y 또는 N만 선택할 수 있습니다.');
        const rawBookId = text(raw.bookId, '도서 ID', 100, true);
        const book = await prisma.book.findFirst({ where: { OR: [{ id: rawBookId }, { bookNo: rawBookId }] } });
        need(book, '도서를 찾을 수 없습니다.', 404);

        if (itemType === 'quiz') {
          const seq = Number(raw.seq);
          need(Number.isInteger(seq), '북퀴즈 세트 식별자(seq)를 확인해 주세요.');
          let quizExists = false;
          if (typeof prisma.bookQuiz?.findFirst === 'function') {
            const foundQuiz = await prisma.bookQuiz.findFirst({
              where: { bookId: book.id, ...(seq === 0 ? { OR: [{ legacyQuizSeq: 0 }, { legacyQuizSeq: null }] } : { legacyQuizSeq: seq }) },
              select: { id: true }
            });
            quizExists = Boolean(foundQuiz);
          } else {
            if (!quizGroupsCache) {
              quizGroupsCache = await prisma.bookQuiz.groupBy({ by: ['bookId', 'legacyQuizSeq'], _count: { id: true } });
            }
            quizExists = quizGroupsCache.some((g: any) => g.bookId === book.id && (g.legacyQuizSeq || 0) === seq);
          }
          need(quizExists, '북퀴즈를 찾을 수 없습니다.', 404);

          const previous = quizContent(access, book.id, seq);
          need(isSuperContentMaster(user) || canShareContent(user, previous, access), '직접 등록한 북퀴즈만 공개 여부를 변경할 수 있습니다.', 403);
          const key = `content_quiz:${book.id}:${seq}`;
          const oldRow = access.rows.find(r => r.key === key);
          const currentRevision = Number(oldRow?.revision) || 0;
          if (raw.revision !== undefined) {
            need(Number(raw.revision) === currentRevision, '다른 화면에서 북퀴즈 공개 설정이 변경되었습니다. 새로고침 후 다시 시도해 주세요.', 409);
          }
          const canonicalKey = `quiz:${book.id}:${seq}`;
          need(!seenKeys.has(canonicalKey), '중복된 콘텐츠 항목이 포함되어 있습니다.');
          seenKeys.add(canonicalKey);

          // 타 학원·타 브랜드가 출제한 북퀴즈를 master00이 공개/비공개 전환할 때도 원래 출제처(출제자) 메타를 100% 보존합니다.
          const isExternalQuiz = previous.authorType === 'ACADEMY' || isJdOwnedRecord(previous, access);
          const isMasterHqQuiz = user.role === 'MASTER' && !restrictedMaster(user) && !isExternalQuiz;
          const ownerBrand = previous.ownerBrand || (isJdOwnedRecord(previous, access) ? 'JD' : (isMasterHqQuiz ? 'NANO' : (restrictedMaster(user) ? 'JD' : undefined)));
          const preservedOwnerMemberId = isMasterHqQuiz ? user.id : (isExternalQuiz ? previous.ownerMemberId : (previous.ownerMemberId || user.id));
          const value = {
            bookId: book.id,
            seq,
            ownerAcademyId: isMasterHqQuiz ? user.academyId : (isExternalQuiz ? (previous.ownerAcademyId || '') : (previous.ownerAcademyId || user.academyId)),
            ...(preservedOwnerMemberId ? { ownerMemberId: preservedOwnerMemberId } : {}),
            ...(previous.academyCode ? { academyCode: previous.academyCode } : {}),
            ...(previous.authorName ? { authorName: previous.authorName } : {}),
            academyName: previous.academyName || (isExternalQuiz ? '가맹 학원' : actorAcademyName),
            authorType: isMasterHqQuiz ? 'HQ' : previous.authorType,
            ...(ownerBrand ? { ownerBrand } : {}),
            isPublic
          };
          prepared.push({ kind: 'quiz', canonicalKey, book, seq, isPublic, key, value, revision: currentRevision });
        } else {
          const sheetId = text(raw.sheetId ?? raw.id, '나노시트 ID', 150, true);
          const previous = bookSheets(access, book).find(s => s.id === sheetId);
          need(previous, '나노시트를 찾을 수 없습니다.', 404);
          need((isSuperContentMaster(user) || canShareContent(user, previous, access)) && isOwnSheet(user, previous, access), '직접 등록한 나노시트만 공개 여부를 변경할 수 있습니다.', 403);
          const currentRevision = Number(previous.revision) || 0;
          if (raw.revision !== undefined) {
            need(Number(raw.revision) === currentRevision, '다른 화면에서 나노시트 공개 설정이 변경되었습니다. 새로고침 후 다시 시도해 주세요.', 409);
          }
          const canonicalKey = `sheet:${previous.id}`;
          need(!seenKeys.has(canonicalKey), '중복된 콘텐츠 항목이 포함되어 있습니다.');
          seenKeys.add(canonicalKey);

          // 기존 PDF 파일 참조(fileIds / legacyUrl / size)와 원래 출제처 메타를 보존하고 isPublic만 안전하게 전환합니다.
          const isExternalSheet = previous.authorType === 'ACADEMY' || isJdOwnedRecord(previous, access);
          const ownerBrand = previous.ownerBrand || (isJdOwnedRecord(previous, access) ? 'JD' : (!isExternalSheet && user.role === 'MASTER' && !restrictedMaster(user) ? 'NANO' : (restrictedMaster(user) ? 'JD' : undefined)));
          const preservedSheetMemberId = isExternalSheet ? previous.ownerMemberId : (previous.ownerMemberId || user.id);
          const value = {
            id: previous.id,
            bookId: book.id,
            name: previous.name,
            isPublic,
            ownerAcademyId: isExternalSheet ? (previous.ownerAcademyId || '') : (previous.ownerAcademyId || user.academyId),
            ...(preservedSheetMemberId ? { ownerMemberId: preservedSheetMemberId } : {}),
            academyName: previous.academyName || (isExternalSheet ? '가맹 학원' : actorAcademyName),
            authorType: previous.authorType || (user.role === 'MASTER' ? 'HQ' : 'ACADEMY'),
            ...(ownerBrand ? { ownerBrand } : {}),
            fileIds: Array.isArray(previous.fileIds) ? previous.fileIds : [],
            size: Number(previous.size) || 0,
            ...(previous.legacyUrl ? { legacyUrl: previous.legacyUrl } : {})
          };
          prepared.push({ kind: 'sheet', canonicalKey, book, sheetId: previous.id, isPublic, key: `content_sheet:${previous.id}`, value, revision: currentRevision });
        }
      }

      const updated: any[] = [];
      await prisma.$transaction(async tx => {
        for (const item of prepared) {
          const scope = item.kind === 'quiz' ? 'content_quiz' : 'content_sheet';
          const saved = await saveContentRecord(tx, item.key, scope, item.value, item.revision);
          const nextRevision = Number(saved?.revision) || (item.revision + 1);
          if (item.kind === 'quiz') {
            updated.push({
              itemKey: item.canonicalKey,
              type: 'quiz',
              bookId: item.book.id,
              bookNo: item.book.bookNo || '',
              seq: item.seq,
              isPublic: item.isPublic,
              revision: nextRevision
            });
          } else {
            updated.push({
              itemKey: item.canonicalKey,
              type: 'sheet',
              bookId: item.book.id,
              bookNo: item.book.bookNo || '',
              sheetId: item.sheetId,
              isPublic: item.isPublic,
              revision: nextRevision
            });
          }
        }
      });

      return res.json({ ok: true, updated });
    }
    if (req.method === 'POST' && action === 'folder') {
      if (body.operation === 'delete') {
        const id = text(body.id, '폴더 ID', 100, true);
        const previous = access.folders.find((f: any) => f.id === id);
        need(previous && previous.ownerMemberId === user.id, '본인이 만든 공유 폴더만 삭제할 수 있습니다.', 403);
        await prisma.portalSetting.deleteMany({ where: { key: 'content_folder:' + id, scope: 'content_folder' } });
        return res.json({ ok: true, id });
      }
      const id = body.id ? text(body.id, '폴더 ID', 100, true) : randomUUID();
      const previous = access.folders.find((f: any) => f.id === id);
      need(!body.id || (previous && previous.ownerMemberId === user.id), '본인이 만든 공유 폴더만 편집할 수 있습니다.', 403);
      const name = text(body.name, '폴더명', 100, true);
      const rawBookIds = body.bookIds === undefined && !previous ? [] : body.bookIds;
      need(Array.isArray(rawBookIds) && rawBookIds.length <= 500 && rawBookIds.every((id: any) => typeof id === 'string'), '공유 도서는 최대 500권까지 선택할 수 있습니다.');
      const bookIds = [...new Set<string>(rawBookIds)];
      const available = new Set((await shareableBooks(prisma, user, access)).map((b: any) => b.id));
      for (const prevBookId of Array.isArray(previous?.bookIds) ? previous.bookIds : []) {
        available.add(String(prevBookId));
      }
      need(bookIds.every(id => available.has(id)), '비공개로 등록된 북퀴즈 또는 나노시트가 있는 내 도서만 공유할 수 있습니다.', 403);
      const rawDirectors = body.directorUsernames === undefined && !previous ? [] : body.directorUsernames;
      const recipients = await resolveShareRecipients(prisma, rawDirectors, user.academyId);
      const academyName = user.academy?.name || (user.role === 'MASTER' ? '본사' : '가맹학원');
      const folderOwnerBrand = restrictedMaster(user) ? 'JD' : (user.role === 'MASTER' ? 'NANO' : undefined);
      const value = {
        id,
        name,
        bookIds,
        recipients,
        ownerMemberId: user.id,
        ownerAcademyId: user.academyId,
        ownerAcademyName: academyName,
        ownerRole: user.role,
        ...(folderOwnerBrand ? { ownerBrand: folderOwnerBrand } : {})
      };
      if (previous) need(body.revision === previous.revision, '다른 화면에서 폴더가 변경되었습니다. 새로고침해 주세요.', 409);
      await saveContentRecord(prisma, 'content_folder:' + id, 'content_folder', value, previous ? body.revision : 0);
      return res.json({ ok: true, id });
    }
    if (req.method === 'POST' && action === 'worksheet') {
      const bookId = text(body.bookId, '도서 ID', 100, true);
      const book = await prisma.book.findFirst({ where: { OR: [{ id: bookId }, { bookNo: bookId }] } });
      need(book, '도서를 찾을 수 없습니다.', 404);
      if (body.operation === 'delete') {
        const targetId = text(body.id, '나노시트 ID', 120, true);
        const target = bookSheets(access, book).find(s => s.id === targetId);
        need(target, '나노시트를 찾을 수 없습니다.', 404);
        need(isOwnSheet(user, target, access), user.role === 'MASTER' ? '본사에서 등록한 나노시트만 삭제할 수 있습니다.' : '우리 학원에서 등록한 나노시트만 삭제할 수 있습니다.', 403);
        await prisma.portalSetting.deleteMany({ where: { key: 'content_sheet:' + target.id, scope: 'content_sheet' } });
        if (Array.isArray(target.fileIds) && target.fileIds.length > 0 && typeof prisma.portalFile?.deleteMany === 'function') {
          await prisma.portalFile.deleteMany({ where: { id: { in: target.fileIds }, attemptId: 'CONTENT_SHEET' } });
        }
        if (target.id === 'legacy-' + book.id && typeof prisma.book?.update === 'function') {
          await prisma.book.update({ where: { id: book.id }, data: { worksheetUrl: null } });
        }
        return res.json({ deletedId: target.id });
      }
      need(['Y', 'N'].includes(body.isPublic), '공개 여부를 선택해 주세요.');
      const previous = body.id ? bookSheets(access, book).find(s => s.id === body.id) : null;
      need(!body.id || (previous && isOwnSheet(user, previous, access)), user.role === 'MASTER' ? '본사에서 등록한 나노시트만 수정할 수 있습니다.' : '우리 학원에서 등록한 나노시트만 수정할 수 있습니다.', 403);
      if (previous) need(body.revision === previous.revision, '다른 화면에서 자료가 변경되었습니다. 다시 열어 주세요.', 409);
      const id = previous?.id || randomUUID();
      const isExternalSheet = Boolean(previous && (previous.authorType === 'ACADEMY' || isJdOwnedRecord(previous, access)));
      const preservedOwnerAcademyId = previous
        ? (isExternalSheet ? (previous.ownerAcademyId || '') : (previous.ownerAcademyId || user.academyId))
        : user.academyId;
      const preservedOwnerMemberId = previous
        ? (isExternalSheet ? previous.ownerMemberId : (previous.ownerMemberId || user.id))
        : user.id;
      const preservedAcademyName = previous
        ? (previous.academyName || (isExternalSheet ? '가맹 학원' : (user.academy?.name || '본사')))
        : (user.academy?.name || (user.role === 'MASTER' ? '본사' : '가맹학원'));
      let fileIds = previous?.fileIds || [], size = previous?.size || 0;
      if (body.fileIds !== undefined) {
        need(Array.isArray(body.fileIds) && body.fileIds.length > 0 && body.fileIds.length <= 9 && new Set(body.fileIds).size === body.fileIds.length && body.fileIds.every((x: any) => typeof x === 'string'), 'PDF 파일을 선택해 주세요.');
        const files = await prisma.portalFile.findMany({ where: { id: { in: body.fileIds }, memberId: user.id, academyId: user.academyId, attemptId: 'CONTENT_SHEET' } });
        need(files.length === body.fileIds.length, '직접 업로드한 파일만 등록할 수 있습니다.', 403);
        need(files.find(f => f.id === body.fileIds[0])?.data.subarray(0, 5).toString() === '%PDF-', '유효한 PDF 파일을 선택해 주세요.');
        size = files.reduce((n, f) => n + f.data.length, 0);
        need(size <= 25 * 1024 * 1024, 'PDF 파일은 25MB까지 등록할 수 있습니다.');
        // master00이 타 학원 나노시트의 PDF를 교체할 때 다운로드 검증(file.academyId === sheet.ownerAcademyId)이 일치하도록 소속 학원 ID를 원래 출제처로 맞춤
        if (preservedOwnerAcademyId && preservedOwnerAcademyId !== user.academyId && typeof prisma.portalFile?.updateMany === 'function') {
          await prisma.portalFile.updateMany({
            where: { id: { in: body.fileIds }, memberId: user.id, attemptId: 'CONTENT_SHEET' },
            data: { academyId: preservedOwnerAcademyId },
          });
        }
        const replacedOldIds = Array.isArray(previous?.fileIds)
          ? previous.fileIds.filter((oldId: string) => !body.fileIds.includes(oldId))
          : [];
        if (replacedOldIds.length > 0 && typeof prisma.portalFile?.deleteMany === 'function') {
          await prisma.portalFile.deleteMany({ where: { id: { in: replacedOldIds }, attemptId: 'CONTENT_SHEET' } });
        }
        fileIds = body.fileIds;
      }
      need(previous || fileIds.length, 'PDF 파일을 선택해 주세요.');
      const value = {
        id,
        bookId: book.id,
        name: text(body.name || previous?.name, '자료명', 200, true),
        isPublic: body.isPublic,
        ownerAcademyId: preservedOwnerAcademyId,
        ...(preservedOwnerMemberId ? { ownerMemberId: preservedOwnerMemberId } : {}),
        academyName: preservedAcademyName,
        fileIds,
        size,
        ...(previous?.legacyUrl && !body.fileIds ? { legacyUrl: previous.legacyUrl } : {}),
      };
      const ownerBrand = previous?.ownerBrand || (previous && isJdOwnedRecord(previous, access) ? 'JD' : (!isExternalSheet && user.role === 'MASTER' && !restrictedMaster(user) ? 'NANO' : (restrictedMaster(user) ? 'JD' : undefined)));
      const nextValue = { ...value, authorType: (previous && previous.authorType) || (user.role === 'MASTER' ? 'HQ' : 'ACADEMY'), ...(ownerBrand ? { ownerBrand } : {}) };
      const saved = await saveContentRecord(prisma, 'content_sheet:' + id, 'content_sheet', nextValue, previous ? body.revision : 0);
      return res.json({ item: sheetView({ ...nextValue, revision: saved.revision }, user, access) });
    }
    // 엑셀 나노시트 일괄 등록: 기존 도서 코드 + 출제처(학원장 아이디 또는 본사) + 서버 파일명 일치 검증 후 일괄 저장
    if (req.method === 'POST' && action === 'bulk-worksheets') {
      master(user);
      const rawRows: any[] = Array.isArray(body.rows) ? body.rows : [];
      need(rawRows.length > 0 && rawRows.length <= 500, '등록할 나노시트 데이터는 1건 이상 500건 이하로 업로드해 주세요.');

      const normalizedRows = rawRows.map((r: any, idx: number) => {
        const rowNum = Number.isInteger(Number(r?.rowNum)) && Number(r.rowNum) > 0 ? Number(r.rowNum) : (idx + 3);
        const bookCode = String(r?.bookCode ?? '').trim();
        const authorId = String(r?.authorId ?? '').trim();
        const fileName = String(r?.fileName ?? '').trim();
        const isPublic: 'Y' | 'N' = String(r?.isPublic || 'Y').trim().toUpperCase() === 'N' ? 'N' : 'Y';
        return { rowNum, bookCode, authorId, fileName, isPublic };
      });

      const hqAliases = new Set(['본사', 'hq', '본사직속', '본사(hq)', '본사 직속', '본사 직속 (공용)']);
      const uniqueBookCodes = [...new Set(normalizedRows.map(r => r.bookCode).filter(Boolean))];
      const uniqueAuthorIds = [...new Set(normalizedRows.map(r => r.authorId).filter(a => a && !hqAliases.has(a.toLowerCase())))];
      const uniqueFileNames = [...new Set(normalizedRows.map(r => r.fileName).filter(Boolean))];

      // 1) 도서·출제처(학원장/마스터)·서버 나노시트 파일 존재 여부를 병렬로 일괄 조회합니다.
      const [books, members, r2Resolved, jdIds] = await Promise.all([
        uniqueBookCodes.length > 0
          ? prisma.book.findMany({
              where: {
                OR: [
                  ...uniqueBookCodes.map(code => ({ bookNo: { equals: code, mode: 'insensitive' as const } })),
                  { id: { in: uniqueBookCodes } },
                ],
              },
              select: { id: true, bookNo: true, title: true, worksheetUrl: true },
            })
          : Promise.resolve([]),
        uniqueAuthorIds.length > 0
          ? prisma.member.findMany({
              where: {
                OR: uniqueAuthorIds.map(uname => ({ username: { equals: uname, mode: 'insensitive' as const } })),
              },
              select: {
                id: true,
                username: true,
                name: true,
                role: true,
                status: true,
                academyId: true,
                academy: { select: { id: true, code: true, name: true, status: true, deletedAt: true } },
              },
            })
          : Promise.resolve([]),
        uniqueFileNames.length > 0 && isR2Configured()
          ? resolveR2NanoSheetUrls(uniqueFileNames)
          : Promise.resolve({} as Record<string, { exists: boolean; objectKey: string; publicUrl: string }>),
        restrictedMaster(user) ? brandAcademyIds('JD') : Promise.resolve<string[] | null>(null),
      ]);

      const jdAcademySet = jdIds ? new Set(jdIds) : null;

      // 도서 매칭 맵 (도서코드/ID 대소문자 무시)
      const bookByKey = new Map<string, any>();
      for (const b of books) {
        if (b.bookNo) bookByKey.set(String(b.bookNo).trim().toUpperCase(), b);
        if (b.id) bookByKey.set(String(b.id).trim().toUpperCase(), b);
      }

      // 출제처(학원장/마스터 아이디) 매칭 맵
      const memberByUsername = new Map<string, any>();
      for (const m of members) {
        if (m.username) memberByUsername.set(String(m.username).trim().toLowerCase(), m);
      }

      // 파일 존재 여부 확인 맵 (R2 우선 + DB PortalFile 폴백 + 로컬 upload/book 폴백)
      const resolvedFileMap = new Map<string, { baseName: string; publicUrl: string }>();
      // R2에서 확인되지 않은 파일만 DB·로컬 폴백을 병렬 확인합니다(순차 조회 시 타임아웃 방지).
      await Promise.all(uniqueFileNames.map(async rawName => {
        const cleanInput = rawName.replace(/^\/+/, '').trim();
        const baseName = (cleanInput.split('/').pop() || cleanInput).trim();
        if (!baseName || !/\.[A-Za-z0-9]{2,5}$/.test(baseName)) return;

        if (r2Resolved[rawName]?.exists && r2Resolved[rawName]?.publicUrl) {
          resolvedFileMap.set(rawName, { baseName, publicUrl: r2Resolved[rawName].publicUrl });
          return;
        }

        const dbMedia = await prisma.portalFile.findFirst({
          where: { attemptId: 'BOOK_MEDIA', name: baseName },
          select: { id: true },
        }).catch(() => null);
        if (dbMedia) {
          resolvedFileMap.set(rawName, { baseName, publicUrl: `/api/files?mediaId=${encodeURIComponent(dbMedia.id)}` });
          return;
        }

        const safeBase = path.basename(baseName);
        const localBookPath = path.join(process.cwd(), 'public_html', 'upload', 'book', safeBase);
        if (fs.existsSync(localBookPath)) {
          resolvedFileMap.set(rawName, { baseName: safeBase, publicUrl: `upload/book/${encodeURIComponent(safeBase)}` });
        }
      }));

      // 2) 모든 행을 순회하며 오류를 한 번에 수집 (어느 행에 어떤 오류가 있는지 명확히 안내)
      const errors: string[] = [];
      const validated: Array<{
        rowNum: number;
        book: any;
        ownerAcademyId: string;
        ownerMemberId: string;
        academyName: string;
        authorType: 'HQ' | 'ACADEMY';
        ownerBrand?: 'JD' | 'NANO';
        fileName: string;
        publicUrl: string;
        isPublic: 'Y' | 'N';
      }> = [];

      for (const row of normalizedRows) {
        const rowErrors: string[] = [];

        // (1) 도서 코드 검증
        let matchedBook: any = null;
        if (!row.bookCode) {
          rowErrors.push('도서 코드가 비어있습니다. (필수)');
        } else {
          matchedBook = bookByKey.get(row.bookCode.toUpperCase()) || null;
          if (!matchedBook) {
            rowErrors.push(`도서 코드 '${row.bookCode}'에 해당하는 등록 도서가 없습니다.`);
          }
        }

        // (2) 출제처 검증 (학원장 아이디 -> 해당 가맹점 / '본사'·마스터 아이디 -> 본사)
        let ownerInfo: { ownerAcademyId: string; ownerMemberId: string; academyName: string; authorType: 'HQ' | 'ACADEMY'; ownerBrand?: 'JD' | 'NANO' } | null = null;
        if (!row.authorId) {
          rowErrors.push('출제처(학원장 아이디)가 비어있습니다. (필수)');
        } else if (hqAliases.has(row.authorId.toLowerCase())) {
          ownerInfo = {
            ownerAcademyId: user.academyId || 'HQ',
            ownerMemberId: user.id,
            academyName: user.academy?.name || '본사',
            authorType: 'HQ',
            ownerBrand: restrictedMaster(user) ? 'JD' : 'NANO',
          };
        } else {
          const matchedMember = memberByUsername.get(row.authorId.toLowerCase());
          if (!matchedMember) {
            rowErrors.push(`출제처 '${row.authorId}'에 해당하는 학원장(또는 본사) 아이디를 찾을 수 없습니다.`);
          } else if (matchedMember.role === 'DIRECTOR') {
            if (!matchedMember.academy || matchedMember.academy.deletedAt) {
              rowErrors.push(`출제처 '${row.authorId}'의 가맹점 정보가 비활성/삭제 상태입니다.`);
            } else if (jdAcademySet && !jdAcademySet.has(matchedMember.academyId)) {
              rowErrors.push(`출제처 '${row.authorId}'(${matchedMember.academy.name})는 현재 브랜드 소속 가맹점이 아닙니다.`);
            } else {
              ownerInfo = {
                ownerAcademyId: matchedMember.academyId,
                ownerMemberId: matchedMember.id,
                academyName: matchedMember.academy.name,
                authorType: 'ACADEMY',
              };
            }
          } else if (matchedMember.role === 'MASTER') {
            const matchedIsJd = Boolean(access.jdMemberIds?.has(matchedMember.id) || access.jdAcademyIds?.has(matchedMember.academyId));
            if (restrictedMaster(user) && matchedMember.id !== user.id) {
              rowErrors.push(`출제처 '${row.authorId}' 권한으로 등록할 수 없습니다.`);
            } else if (!restrictedMaster(user) && matchedIsJd) {
              rowErrors.push(`출제처 '${row.authorId}' 권한으로 등록할 수 없습니다.`);
            } else {
              ownerInfo = {
                ownerAcademyId: matchedMember.academyId || user.academyId || 'HQ',
                ownerMemberId: matchedMember.id,
                academyName: matchedMember.academy?.name || '본사',
                authorType: 'HQ',
                ownerBrand: matchedIsJd ? 'JD' : 'NANO',
              };
            }
          } else {
            rowErrors.push(`출제처 '${row.authorId}'는 학원장 계정이 아닙니다. (학원장 아이디를 입력해 주세요.)`);
          }
        }

        // (3) 나노시트 파일명 검증 (확장자 포함 + DB/R2 서버 실존 일치)
        let matchedFile: { baseName: string; publicUrl: string } | null = null;
        if (!row.fileName) {
          rowErrors.push('나노시트 파일명이 비어있습니다. (필수)');
        } else {
          const cleanInput = row.fileName.replace(/^\/+/, '').trim();
          const baseName = (cleanInput.split('/').pop() || cleanInput).trim();
          if (!baseName || !/\.[A-Za-z0-9]{2,5}$/.test(baseName)) {
            rowErrors.push(`나노시트 파일명 '${row.fileName}'에 확장자(예: .pdf)를 포함해 주세요.`);
          } else {
            matchedFile = resolvedFileMap.get(row.fileName) || null;
            if (!matchedFile) {
              rowErrors.push(`나노시트 파일 '${row.fileName}'이(가) 서버에 존재하지 않습니다. 파일명을 확인해 주세요.`);
            }
          }
        }

        if (rowErrors.length > 0) {
          errors.push(`[${row.rowNum}행] ${rowErrors.join(' / ')}`);
          continue;
        }

        validated.push({
          rowNum: row.rowNum,
          book: matchedBook,
          ...ownerInfo!,
          fileName: matchedFile!.baseName,
          publicUrl: matchedFile!.publicUrl,
          isPublic: row.isPublic,
        });
      }

      if (errors.length > 0) {
        const summaryMsg =
          `[엑셀 나노시트 등록 검증 오류]\n총 ${errors.length}건의 오류가 발견되어 등록이 중단되었습니다.\n오류 내용을 수정한 뒤 다시 업로드해 주세요.\n\n` +
          errors.slice(0, 12).join('\n') +
          (errors.length > 12 ? `\n\n... 외 ${errors.length - 12}건 추가 오류` : '');
        return res.status(400).json({ error: summaryMsg, errors });
      }

      // 3) 검증 통과한 모든 나노시트를 트랜잭션으로 일괄 저장 (서로 다른 출제처의 중복 도서 등록 허용)
      const existingSheetByComposite = new Map<string, any>();
      for (const s of access.sheets) {
        const compKey = `${s.bookId}|${s.ownerAcademyId || ''}|${String(s.name || '').trim().toLowerCase()}`;
        existingSheetByComposite.set(compKey, s);
      }

      let createdCount = 0;
      let updatedCount = 0;
      const savedItems: any[] = [];

      await prisma.$transaction(async tx => {
        for (const item of validated) {
          const compKey = `${item.book.id}|${item.ownerAcademyId}|${item.fileName.toLowerCase()}`;
          const prev = existingSheetByComposite.get(compKey);
          const id = prev?.id || randomUUID();
          const value = {
            id,
            bookId: item.book.id,
            name: item.fileName,
            isPublic: item.isPublic,
            ownerAcademyId: item.ownerAcademyId,
            ownerMemberId: item.ownerMemberId,
            academyName: item.academyName,
            authorType: item.authorType,
            ...(item.ownerBrand ? { ownerBrand: item.ownerBrand } : {}),
            fileIds: [],
            size: 0,
            legacyUrl: item.publicUrl,
          };

          if (prev) {
            const nextRev = (prev.revision || 0) + 1;
            await tx.portalSetting.update({
              where: { key: 'content_sheet:' + id },
              data: { value, revision: nextRev },
            });
            existingSheetByComposite.set(compKey, { ...value, revision: nextRev });
            updatedCount++;
            savedItems.push({ bookNo: item.book.bookNo, bookTitle: item.book.title, ...sheetView({ ...value, revision: nextRev }, user, access) });
          } else {
            await tx.portalSetting.create({
              data: { key: 'content_sheet:' + id, scope: 'content_sheet', value },
            });
            existingSheetByComposite.set(compKey, { ...value, revision: 1 });
            createdCount++;
            savedItems.push({ bookNo: item.book.bookNo, bookTitle: item.book.title, ...sheetView({ ...value, revision: 1 }, user, access) });
          }
        }
      }, { timeout: 120000, maxWait: 10000 });

      return res.status(201).json({
        ok: true,
        createdCount,
        updatedCount,
        totalProcessed: validated.length,
        items: savedItems,
      });
    }
    if (req.method === 'POST' && action === 'quiz') {
      const bookId = text(body.bookId, '도서 ID', 100, true);
      const book = await prisma.book.findFirst({ where: { OR: [{ id: bookId }, { bookNo: bookId }] } });
      need(book, '도서를 찾을 수 없습니다.', 404);
      if (body.operation === 'delete') {
        need(body.seq !== undefined && body.seq !== null && Number.isInteger(Number(body.seq)), '삭제할 퀴즈 세트를 확인해 주세요.');
        const targetSeq = Number(body.seq);
        const targetMeta = quizContent(access, book.id, targetSeq);
        need(ownsContent(user, targetMeta, access), '우리 학원에서 등록한 퀴즈만 삭제할 수 있습니다.', 403);
        const seqWhere = targetSeq === 0 ? { OR: [{ legacyQuizSeq: 0 }, { legacyQuizSeq: null }] } : { legacyQuizSeq: targetSeq };
        await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM books WHERE id = ${book.id} FOR UPDATE`;
          await tx.bookQuiz.deleteMany({ where: { bookId: book.id, ...seqWhere } });
          await tx.portalSetting.deleteMany({ where: { key: `content_quiz:${book.id}:${targetSeq}`, scope: 'content_quiz' } });
        });
        return res.json({ ok: true, deletedSeq: targetSeq });
      }
      need(['Y', 'N'].includes(body.isPublic), '공개 여부를 선택해 주세요.');
      const isNew = body.seq === undefined || body.seq === null;
      const seq = isNew ? randomInt(-2147000000, -2000000000) : Number(body.seq);
      need(Number.isInteger(seq), '퀴즈 세트를 확인해 주세요.');
      const previous = quizContent(access, book.id, seq);
      need(isNew || ownsContent(user, previous, access), '우리 학원에서 등록한 퀴즈만 수정할 수 있습니다.', 403);
      need(Array.isArray(body.questions) && body.questions.length > 0 && body.questions.length <= 100, '1~100문항을 입력해 주세요.');
      const questions = body.questions.map((q: any, index: number) => {
        need(q && typeof q === 'object' && !Array.isArray(q) && ['CHOICE', 'SUBJECTIVE'].includes(q.type), '문항 형식을 확인해 주세요.');
        const subjective = q.type === 'SUBJECTIVE';
        need(subjective || Array.isArray(q.options), '보기 형식을 확인해 주세요.');
        const options = subjective ? [] : q.options.map((o: any) => text(o, '보기', 1000, true));
        const answer = text(String(q.answer ?? ''), '정답', 1000, true);
        need(subjective || (options.length >= 2 && options.length <= 5 && Number.isInteger(Number(answer)) && Number(answer) >= 1 && Number(answer) <= options.length), '보기와 정답 번호를 확인해 주세요.');
        const hint = text(q.hint, '해설', 5000), similar = text(q.similarAns, '유사 정답', 1000);
        return { bookId: book.id, legacyQuizSeq: seq, questionNo: index + 1, question: text(q.question, '문항', 5000, true), options,
          correctAnswer: answer, quizType: subjective ? 'SHORT_ANSWER' as const : 'MULTIPLE_CHOICE' as const, score: 20,
          explanation: (subjective && similar ? `[SIMILAR:${similar}] ` : '') + hint };
      });
      const key = `content_quiz:${book.id}:${seq}`;
      const oldRow = access.rows.find(r => r.key === key);
      need((body.revision || 0) === (oldRow?.revision || 0), '다른 화면에서 퀴즈가 변경되었습니다. 다시 열어 주세요.', 409);
      const actorAcademyName = user.academy?.name || (user.role === 'MASTER' ? '본사' : '가맹학원');
      // 마스터가 자사 브랜드 본사 퀴즈를 저장할 때는 현재 본사 계정으로 정규화하되,
      // master00이 타 학원·타 브랜드 출제 퀴즈를 수정할 때는 원래 출제처(출제자) 메타를 변경 없이 유지합니다.
      const isExternalQuiz = !isNew && (previous.authorType === 'ACADEMY' || isJdOwnedRecord(previous, access));
      const isMasterHqQuiz = user.role === 'MASTER' && !restrictedMaster(user) && !isExternalQuiz;
      const ownerBrand = (!isNew && previous.ownerBrand)
        || (!isNew && isJdOwnedRecord(previous, access) ? 'JD' : undefined)
        || (isMasterHqQuiz ? 'NANO' : (restrictedMaster(user) ? 'JD' : undefined));
      const preservedOwnerMemberId = isNew || isMasterHqQuiz
        ? user.id
        : (isExternalQuiz ? previous.ownerMemberId : (previous.ownerMemberId || user.id));
      const value = {
        bookId: book.id,
        seq,
        ownerAcademyId: isNew || isMasterHqQuiz ? user.academyId : (previous.ownerAcademyId || ''),
        ...(preservedOwnerMemberId ? { ownerMemberId: preservedOwnerMemberId } : {}),
        ...(!isNew && previous.academyCode ? { academyCode: previous.academyCode } : {}),
        ...(!isNew && previous.authorName ? { authorName: previous.authorName } : {}),
        academyName: isNew ? actorAcademyName : (previous.academyName || (isExternalQuiz ? '가맹 학원' : actorAcademyName)),
        authorType: isMasterHqQuiz ? 'HQ' : (previous.authorType || (user.role === 'MASTER' ? 'HQ' : 'ACADEMY')),
        ...(ownerBrand ? { ownerBrand } : {}),
        isPublic: body.isPublic
      };
      await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM books WHERE id = ${book.id} FOR UPDATE`;
        if (isNew) {
          await tx.portalSetting.create({
            data: {
              key: `quiz_seq:${seq}`,
              scope: 'quiz_author_seq',
              value: {
                academyId: user.academyId,
                academyName: actorAcademyName,
                authorName: actorAcademyName,
                authorType: user.role === 'MASTER' ? 'HQ' : 'ACADEMY',
                ...(ownerBrand ? { ownerBrand } : {})
              }
            }
          });
        }
        await saveContentRecord(tx, key, 'content_quiz', value, oldRow?.revision || 0);
        await tx.bookQuiz.deleteMany({ where: { bookId: book.id, ...(seq === 0 ? { OR: [{ legacyQuizSeq: 0 }, { legacyQuizSeq: null }] } : { legacyQuizSeq: seq }) } });
        await tx.bookQuiz.createMany({ data: questions });
      });
      return res.json({ ok: true, seq });
    }
    return res.status(404).json({ error: '지원하지 않는 콘텐츠 요청입니다.' });
  } catch (error) {
    if (res.headersSent) return res.end();
    return failure(res, error);
  }
}
