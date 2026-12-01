// ==============================================================
// 나노의책장 - Neon PostgreSQL 전체 테이블 독립 백업 스크립트 (scripts/backup.ts)
// ==============================================================
// 실행: npm run db:backup
// 의도: 대용량 테이블(quizAttempts, pointHistories 등)도 V8 문자열 한도 오류 없이
//       안전하게 스냅샷을 남기기 위해 테이블별 JSON 파일로 분리 저장합니다.
// ==============================================================

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import prisma from '../lib/prisma';

async function writeTableJson(dir: string, name: string, rows: unknown[]): Promise<number> {
  const filePath = path.join(dir, `${name}.json`);
  // 대용량 테이블도 안정적으로 저장하도록 스트림으로 JSON 배열 출력
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createWriteStream(filePath, { encoding: 'utf-8' });
    stream.on('error', reject);
    stream.on('finish', resolve);
    stream.write('[\n');
    for (let i = 0; i < rows.length; i++) {
      stream.write(JSON.stringify(rows[i]));
      if (i < rows.length - 1) stream.write(',\n');
    }
    stream.write('\n]\n');
    stream.end();
  });
  return rows.length;
}

async function backup() {
  console.log('📦 나노의책장(nanobook) 전체 테이블 안전 백업 시작...');

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotDir = path.join(process.cwd(), 'backups', `nanobook_snapshot_${timestamp}`);
  fs.mkdirSync(snapshotDir, { recursive: true });

  const tables: Array<{ name: string; fetch: () => Promise<unknown[]> }> = [
    { name: 'academies', fetch: () => prisma.academy.findMany() },
    { name: 'classes', fetch: () => prisma.classGroup.findMany() },
    { name: 'members', fetch: () => prisma.member.findMany() },
    { name: 'payments', fetch: () => prisma.payment.findMany() },
    { name: 'themes', fetch: () => prisma.themeCategory.findMany() },
    { name: 'books', fetch: () => prisma.book.findMany() },
    { name: 'quizzes', fetch: () => prisma.bookQuiz.findMany() },
    { name: 'quizAttempts', fetch: () => prisma.quizAttempt.findMany() },
    { name: 'readingReports', fetch: () => prisma.readingReport.findMany() },
    { name: 'pointHistories', fetch: () => prisma.pointHistory.findMany() },
    { name: 'bookAssignments', fetch: () => prisma.bookAssignment.findMany() },
    { name: 'academyBooks', fetch: () => prisma.academyBook.findMany() },
    { name: 'banners', fetch: () => prisma.mainBanner.findMany() },
    { name: 'notices', fetch: () => prisma.notice.findMany() },
    { name: 'dispatchLogs', fetch: () => prisma.aligoDispatchLog.findMany() },
    { name: 'kakaoLedger', fetch: () => prisma.kakaoLedger.findMany() },
    { name: 'portalSettings', fetch: () => prisma.portalSetting.findMany() },
    {
      name: 'portalFiles',
      fetch: async () => {
        const files = await prisma.portalFile.findMany();
        return files.map((f) => ({
          ...f,
          data: undefined,
          dataBase64: Buffer.from(f.data).toString('base64'),
        }));
      },
    },
  ];

  const counts: Record<string, number> = {};
  for (const t of tables) {
    const rows = await t.fetch();
    counts[t.name] = await writeTableJson(snapshotDir, t.name, rows);
    console.log(`   - ${t.name}: ${counts[t.name].toLocaleString()}건 저장 완료`);
  }

  const manifest = {
    backupDate: new Date().toISOString(),
    schema: 'nanobook',
    counts,
  };
  fs.writeFileSync(path.join(snapshotDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');

  console.log(`\n✅ 전체 18개 테이블 백업 성공! 스냅샷 위치:\n   ${snapshotDir}`);
  console.log(
    `📊 주요 통계: 가맹 학원 ${counts.academies}개소, 통합 회원 ${counts.members.toLocaleString()}명, 도서 ${counts.books.toLocaleString()}권, 퀴즈이력 ${counts.quizAttempts.toLocaleString()}건, 포인트 ${counts.pointHistories.toLocaleString()}건, 설정 ${counts.portalSettings.toLocaleString()}건`
  );
}

backup()
  .catch((e) => {
    console.error('❌ 백업 실패:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
