import { createHash } from 'node:crypto';
import Reading = require('../public_html/js/reading-progress');

export async function readingProgress(db: any, memberIds: string[]) {
  if (!memberIds.length) return new Map<string, any>();
  const rows = await db.quizAttempt.findMany({ where: { memberId: { in: memberIds }, score: { gte: 60 } }, distinct: ['memberId', 'bookId'], select: { memberId: true, bookId: true } });
  const books = await db.book.findMany({ where: { id: { in: [...new Set(rows.map((r: any) => r.bookId))] } }, select: { id: true, title: true, subject: true, tags: true, theme: { select: { name: true } } } });
  const byId = new Map(books.map((b: any) => [b.id, b]));
  const grouped = new Map<string, any[]>(memberIds.map(id => [id, []]));
  rows.forEach((r: any) => grouped.get(r.memberId)?.push(byId.get(r.bookId) || { id: r.bookId }));
  return new Map(memberIds.map(id => [id, Reading.stats(grouped.get(id))]));
}

// 최초 지급액을 재전송하되, 회원 포인트는 다시 적립하지 않습니다.
export async function earnedForAttempt(db: any, attempt: any) {
  // 과거에 저장된 지급액이 있어도 인증 실패 응시는 획득 포인트를 반환하지 않습니다.
  if (!(Number(attempt?.score) >= 60)) return 0;
  if (typeof attempt.answers?.earned === 'number') return attempt.answers.earned;
  const ids = ['QUIZ_PASS_1', 'THOUGHT_1', 'QUIZ_PASS_2', 'THOUGHT_2'].map(kind =>
    'award_' + createHash('sha256').update(JSON.stringify([attempt.memberId, attempt.bookId, kind, attempt.id])).digest('hex'));
  const points = await db.pointHistory.findMany({ where: { memberId: attempt.memberId, id: { in: ids } }, select: { amount: true } });
  return points.reduce((sum: number, p: any) => sum + p.amount, 0);
}

// 로그 뷰 반환 시 DB 추가 조회 없이 현행 정책 기준 획득 포인트를 즉시 반환합니다.
export function estimateAttemptPoints(attempt: any, book?: any): number {
  const details = attempt?.answers && !Array.isArray(attempt.answers) ? attempt.answers : {};
  const score = Number(attempt?.score) || 0;
  if (score < 60) return 0;
  if (typeof details.earned === 'number') return details.earned;
  const isHighGrade = isGrade4OrAbove(book?.grade || book?.level || book?.recommendGrade);
  const multiplier = isHighGrade ? 1.2 : 1;
  const qrList = Array.isArray(details.quizResults) ? details.quizResults : [];
  const fallbackCorrect = qrList.length > 0
    ? qrList.filter((r: any) => r && r.isCorrect).length
    : Math.round((score / 100) * (Number(attempt?.questionCount) || 5));
  const correctCount = (typeof attempt?.correctCount === 'number' && attempt.correctCount > 0)
    ? attempt.correctCount
    : fallbackCorrect;
  const quizPts = Math.round(correctCount * 3 * multiplier);
  const hasThought = Boolean((attempt?.thinkReply && String(attempt.thinkReply).trim()) || (typeof details.thoughtPhoto === 'string' && details.thoughtPhoto.trim()));
  const thoughtPts = hasThought ? Math.round(5 * multiplier) : 0;
  return quizPts + thoughtPts;
}

// 초등학교 4학년 이상 권장도서 판정
export function isGrade4OrAbove(gradeStr?: string | null): boolean {
  if (!gradeStr) return false;
  const s = String(gradeStr).trim();
  if (/중|고/.test(s)) return true;
  const match = s.match(/(?:초등?\s*|초)?([1-6])/);
  return !!match && parseInt(match[1], 10) >= 4;
}

// 한국 시각 기준 오늘 0시 UTC Date 객체 반환
export function getTodayStartUtc(now = new Date()): Date {
  const koreaNow = new Date(+now + 9 * 3600000);
  return new Date(Date.UTC(koreaNow.getUTCFullYear(), koreaNow.getUTCMonth(), koreaNow.getUTCDate()) - 9 * 3600000);
}

// 한 회원 행을 잠가 동시 제출도 정합성 있게 처리합니다.
export async function saveAttempt(db: any, user: any, book: any, data: any, importing = false) {
  return db.$transaction(async (tx: any) => {
    await tx.$queryRaw`SELECT id FROM members WHERE id = ${user.id} FOR UPDATE`;
    const duplicate = await tx.quizAttempt.findUnique({ where: { id: data.id } });
    if (duplicate) {
      if (duplicate.memberId !== user.id) throw new Error('ATTEMPT_OWNER');
      const prevCertifiedBefore = await tx.quizAttempt.count({
        where: { memberId: user.id, bookId: book.id, score: { gte: 60 }, completedAt: { lt: duplicate.completedAt } }
      });
      return { attempt: duplicate, earned: await earnedForAttempt(tx, duplicate), isCertified: duplicate.score >= 60, roundNum: duplicate.score >= 60 ? prevCertifiedBefore + 1 : 0 };
    }

    // 해당 회원의 이 도서에 대한 과거 모든 응시 이력 조회
    const previous = await tx.quizAttempt.findMany({
      where: { memberId: user.id, bookId: book.id },
      select: { id: true, score: true, completedAt: true, thinkReply: true }
    });

    // 5. 동일한 도서에 한해서 하루 3번 이상 인증 실패 시 자정이 넘어갈때 까지 재도전 불가
    const todayStart = getTodayStartUtc();
    const tomorrowStart = new Date(+todayStart + 24 * 3600000);
    const todayFailures = previous.filter((a: any) => a.score < 60 && new Date(a.completedAt) >= todayStart && new Date(a.completedAt) < tomorrowStart).length;
    if (!importing && todayFailures >= 3) {
      throw new Error('DAILY_LIMIT_EXCEEDED');
    }

    // 1. 북퀴즈 점수가 60점 이상일 경우에만 인증 완료되며, 인증된 도서에 한해서만 포인트를 지급함.
    const isCertified = data.score >= 60;
    const awards: Array<{ kind: string; amount: number; content: string }> = [];
    let earned = 0;
    const previousCertifiedCount = previous.filter((a: any) => a.score >= 60).length;
    const roundNum = isCertified ? previousCertifiedCount + 1 : 0;

    if (!importing && isCertified) {
      // 4. 동일한 도서에 한해서 최대 2번까지 포인트 지급 됨.
      if (previousCertifiedCount < 2) {

        // 서버에서 채점한 정답 수 × 3P에 권장학년 가중치를 적용하고 반올림합니다.
        const isHighGrade = isGrade4OrAbove(book.grade || book.level || book.recommendGrade);
        const multiplier = isHighGrade ? 1.2 : 1;
        const quizPoints = Math.round(data.correctCount * 3 * multiplier);

        awards.push({
          kind: 'QUIZ_PASS_' + roundNum,
          amount: quizPoints,
          content: `${book.title} 북퀴즈 인증 완료 (${roundNum}회차 · 정답 ${data.correctCount}개 × 3P${isHighGrade ? ' · 초4이상 20% 가중' : ''})`
        });

        // 생각담기 기본 5P에도 동일한 가중치를 적용합니다. (타이핑 작성 또는 오프라인 사진 업로드 모두 인정)
        if (data.thinkReply?.trim() || (typeof data.answers?.thoughtPhoto === 'string' && data.answers.thoughtPhoto.trim())) {
          awards.push({
            kind: 'THOUGHT_' + roundNum,
            amount: Math.round(5 * multiplier),
            content: `${book.title} 생각담기 작성 (${roundNum}회차${isHighGrade ? ' · 초4이상 20% 가중' : ''})`
          });
        }
      }
    }

    const completedAtDate = data.completedAt ? new Date(data.completedAt) : new Date();
    const attempt = await tx.quizAttempt.create({ data: { ...data, answers: { ...data.answers, earned: awards.reduce((sum, award) => sum + award.amount, 0) } } });
    for (const award of awards) {
      const id = 'award_' + createHash('sha256').update(JSON.stringify([user.id, book.id, award.kind, data.id])).digest('hex');
      if (!await tx.pointHistory.findUnique({ where: { id } })) {
        await tx.pointHistory.create({ data: { id, memberId: user.id, amount: award.amount, pointType: award.kind, content: award.content, createdAt: completedAtDate } });
        earned += award.amount;
      }
    }

    // 회원 통계 갱신:
    // 완독 권수(bookCount)는 60점 이상 최초 인증 성공 시에만 +1
    const isFirstCertification = isCertified && !previous.some((a: any) => a.score >= 60);
    const average = await tx.quizAttempt.aggregate({ where: { memberId: user.id }, _avg: { score: true } });

    await tx.member.update({
      where: { id: user.id },
      data: {
        points: { increment: earned },
        bookCount: { increment: isFirstCertification ? 1 : 0 },
        quizAvg: Math.round(average._avg.score || 0)
      }
    });

    // 1번 규칙: 인증 완료(60점 이상) 시에만 과제 완료 처리
    if (isCertified) {
      await tx.bookAssignment.updateMany({
        where: { memberId: user.id, bookId: book.id, isCompleted: false },
        data: { isCompleted: true, status: 'COMPLETED' }
      });
    }

    return { attempt, earned, isCertified, roundNum };
  });
}

// 최고 마스터(master00) 전용 북퀴즈 학습 이력 완전 삭제 및 연관 데이터(포인트·랭킹·캐릭터·배정도서·포트폴리오·첨부파일) 일괄 동기화
// 단, 카카오톡 발송 내역(AligoDispatchLog)은 과금·정산 증빙이므로 일절 삭제하지 않고 유지합니다.
export async function deleteAttemptCascade(db: any, actor: any, attemptId: string) {
  if (!actor || actor.role !== 'MASTER' || String(actor.username || '').trim().toLowerCase() !== 'master00') {
    const err: any = new Error('북퀴즈 학습 내역 삭제는 최고 마스터(master00) 계정에서만 실행할 수 있습니다.');
    err.status = 403;
    throw err;
  }
  const cleanId = String(attemptId || '').trim();
  if (!cleanId) {
    const err: any = new Error('삭제할 북퀴즈 학습 내역을 선택해 주세요.');
    err.status = 400;
    throw err;
  }

  return db.$transaction(async (tx: any) => {
    const attempt = await tx.quizAttempt.findUnique({
      where: { id: cleanId },
      include: {
        member: {
          select: { id: true, username: true, name: true, academyId: true, points: true, bookCount: true, quizAvg: true }
        }
      }
    });
    if (!attempt || !attempt.member) {
      const err: any = new Error('삭제할 북퀴즈 학습 내역을 찾을 수 없습니다.');
      err.status = 404;
      throw err;
    }

    // 동시 퀴즈 제출·포인트 갱신과 충돌하지 않도록 해당 회원 행 잠금
    await tx.$queryRaw`SELECT id FROM members WHERE id = ${attempt.memberId} FOR UPDATE`;

    const book = await tx.book.findFirst({
      where: { OR: [{ id: attempt.bookId }, { bookNo: attempt.bookId }] },
      select: { id: true, bookNo: true, title: true }
    });
    const targetBookIds = Array.from(new Set([attempt.bookId, book?.id].filter(Boolean) as string[]));
    const details: any = attempt.answers && !Array.isArray(attempt.answers) ? attempt.answers : {};

    // 1. 연결된 포인트 내역(PointHistory) 정밀 역추적 및 삭제
    const awardKinds = ['QUIZ_PASS_1', 'THOUGHT_1', 'QUIZ_PASS_2', 'THOUGHT_2'];
    const candidateAwardIds = new Set<string>();
    for (const bId of targetBookIds) {
      for (const kind of awardKinds) {
        candidateAwardIds.add('award_' + createHash('sha256').update(JSON.stringify([attempt.memberId, bId, kind, attempt.id])).digest('hex'));
      }
    }
    const matchedPoints = await tx.pointHistory.findMany({
      where: { memberId: attempt.memberId, id: { in: Array.from(candidateAwardIds) } },
      select: { id: true, amount: true, pointType: true }
    });

    let deductedPoints = 0;
    const deletedPointCount = matchedPoints.length;
    if (matchedPoints.length > 0) {
      deductedPoints = matchedPoints.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
      await tx.pointHistory.deleteMany({
        where: { id: { in: matchedPoints.map((p: any) => p.id) } }
      });
    } else if (Number(attempt.score) >= 60 && typeof details.earned === 'number' && details.earned > 0) {
      deductedPoints = Number(details.earned);
    }

    // 2. 연결된 첨부파일(PortalFile) 정리 및 QuizAttempt 완전 삭제
    if (typeof tx.portalFile?.deleteMany === 'function') {
      await tx.portalFile.deleteMany({ where: { attemptId: attempt.id } });
    }
    await tx.quizAttempt.delete({ where: { id: attempt.id } });

    // 3. 회원 통계(포인트·완독권수·평균점수) 즉시 재계산 (랭킹 자동 반영)
    const latestMember = await tx.member.findUnique({
      where: { id: attempt.memberId },
      select: { points: true }
    });
    const remainingCertified = await tx.quizAttempt.findMany({
      where: { memberId: attempt.memberId, score: { gte: 60 } },
      distinct: ['bookId'],
      select: { bookId: true }
    });
    const avgAgg = await tx.quizAttempt.aggregate({
      where: { memberId: attempt.memberId },
      _avg: { score: true }
    });
    const nextPoints = Math.max(0, Number(latestMember?.points ?? attempt.member.points ?? 0) - Math.max(0, deductedPoints));
    const nextBookCount = remainingCertified.length;
    const nextQuizAvg = Math.round(avgAgg?._avg?.score || 0);

    await tx.member.update({
      where: { id: attempt.memberId },
      data: {
        points: nextPoints,
        bookCount: nextBookCount,
        quizAvg: nextQuizAvg
      }
    });

    // 4. 캐릭터 해금 조건 재검사 -> 조건 미달 시 기본 캐릭터('nano')로 즉시 자동 초기화
    let characterReset = false;
    let previousCharacterId = '';
    const charKey = 'character:' + attempt.memberId;
    const charRow = typeof tx.portalSetting?.findUnique === 'function'
      ? await tx.portalSetting.findUnique({ where: { key: charKey } })
      : null;
    const currentCharId = String((charRow?.value as any)?.characterId || 'nano');
    if (currentCharId !== 'nano' && Object.prototype.hasOwnProperty.call(Reading.rules, currentCharId)) {
      const progressMap = await readingProgress(tx, [attempt.memberId]);
      const counts = progressMap.get(attempt.memberId);
      if (Reading.stage(currentCharId, counts) <= 0) {
        await tx.portalSetting.upsert({
          where: { key: charKey },
          create: { key: charKey, scope: attempt.memberId, value: { characterId: 'nano' } },
          update: { value: { characterId: 'nano' }, revision: { increment: 1 } }
        });
        characterReset = true;
        previousCharacterId = currentCharId;
      }
    }

    // 5. 배정 도서 완료 상태 복구: 같은 도서의 남은 60점 이상 통과 기록이 0건이면 미완료('ASSIGNED')로 복구
    const remainingBookPasses = await tx.quizAttempt.count({
      where: { memberId: attempt.memberId, bookId: { in: targetBookIds }, score: { gte: 60 } }
    });
    let reopenedAssignments = 0;
    if (remainingBookPasses === 0 && typeof tx.bookAssignment?.updateMany === 'function') {
      const reopened = await tx.bookAssignment.updateMany({
        where: { memberId: attempt.memberId, bookId: { in: targetBookIds }, isCompleted: true },
        data: { isCompleted: false, status: 'ASSIGNED' }
      });
      reopenedAssignments = reopened?.count || 0;
    }

    // 6. 이미 생성된 독서 포트폴리오 스냅샷에서도 해당 도서 내역 함께 제거 및 요약 재계산
    let updatedPortfolios = 0;
    if (attempt.member.academyId && typeof tx.portalSetting?.findMany === 'function') {
      const pfRows = await tx.portalSetting.findMany({
        where: { scope: 'portfolio:' + attempt.member.academyId }
      });
      for (const pf of pfRows) {
        const val: any = pf?.value && typeof pf.value === 'object' ? pf.value : null;
        if (!val || !Array.isArray(val.books)) continue;
        const belongsToStudent =
          String(val.memberId || '') === String(attempt.memberId) ||
          String(val.studentId || '') === String(attempt.memberId) ||
          (attempt.member.username && String(val.studentId || '') === String(attempt.member.username));
        if (!belongsToStudent) continue;

        const filteredBooks = val.books.filter((entry: any) => {
          if (!entry || typeof entry !== 'object') return true;
          if (entry.attemptId) {
            return String(entry.attemptId) !== String(attempt.id);
          }
          // attemptId가 없는 구형 포트폴리오는 해당 도서의 남은 통과 기록이 0건이 된 경우에만 도서코드 기준으로 제거
          if (remainingBookPasses > 0) return true;
          const eBookId = String(entry.bookId || '').trim();
          const eBookNo = String(entry.bookNo || '').trim();
          const matchesId = targetBookIds.includes(eBookId);
          const matchesNo = Boolean(book?.bookNo && (eBookNo === book.bookNo || eBookId === book.bookNo));
          return !(matchesId || matchesNo);
        });

        if (filteredBooks.length !== val.books.length) {
          const validScores = filteredBooks
            .map((b: any) => Number(b?.score))
            .filter((n: number) => Number.isFinite(n));
          const nextPfAvg = validScores.length
            ? Math.round(validScores.reduce((a: number, b: number) => a + b, 0) / validScores.length)
            : null;
          const nextVal: any = {
            ...val,
            books: filteredBooks,
            ...(val.bookCount !== undefined ? { bookCount: filteredBooks.length } : {}),
            ...(val.quizAvg !== undefined ? { quizAvg: nextPfAvg !== null ? `${nextPfAvg}점` : '-' } : {})
          };
          await tx.portalSetting.update({
            where: { key: pf.key },
            data: { value: nextVal, revision: { increment: 1 } }
          });
          updatedPortfolios++;
        }
      }
    }

    // 7. 삭제 감사 로그 저장 (카카오톡 발송 내역 AligoDispatchLog는 정산 증빙으로 그대로 유지)
    if (typeof tx.portalSetting?.create === 'function') {
      await tx.portalSetting.create({
        data: {
          key: `audit_learning_delete:${Date.now()}:${attempt.id}`,
          scope: 'audit_learning_delete',
          value: {
            deletedBy: actor.username,
            deletedAt: new Date().toISOString(),
            attemptId: attempt.id,
            memberId: attempt.memberId,
            studentUsername: attempt.member.username,
            studentName: attempt.member.name,
            academyId: attempt.member.academyId,
            bookId: attempt.bookId,
            bookNo: book?.bookNo || '',
            bookTitle: book?.title || '',
            score: attempt.score,
            deductedPoints,
            deletedPointCount,
            nextPoints,
            nextBookCount,
            nextQuizAvg,
            characterReset,
            previousCharacterId,
            reopenedAssignments,
            updatedPortfolios
          }
        }
      });
    }

    return {
      ok: true,
      deletedId: attempt.id,
      memberId: attempt.memberId,
      studentName: attempt.member.name,
      bookTitle: book?.title || attempt.bookId,
      deductedPoints,
      deletedPointCount,
      nextPoints,
      nextBookCount,
      nextQuizAvg,
      characterReset,
      previousCharacterId,
      reopenedAssignments,
      updatedPortfolios
    };
  }, { timeout: 30000 });
}

export function monthWindow(period: string, now = new Date()) {
  const ymMatch = String(period || '').trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const monthIdx = Number(ymMatch[2]) - 1;
    return {
      gte: new Date(Date.UTC(year, monthIdx, 1) - 9 * 3600000),
      lt: new Date(Date.UTC(year, monthIdx + 1, 1) - 9 * 3600000)
    };
  }
  const korea = new Date(+now + 9 * 3600000);
  const offset = period === 'lastMonth' ? -1 : 0;
  return { gte: new Date(Date.UTC(korea.getUTCFullYear(), korea.getUTCMonth() + offset, 1) - 9 * 3600000),
    lt: new Date(Date.UTC(korea.getUTCFullYear(), korea.getUTCMonth() + offset + 1, 1) - 9 * 3600000) };
}
