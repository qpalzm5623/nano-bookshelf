// ==============================================================
// 나노의책장 - 표지 누락/깨짐 도서 ISBN 기반 표지 자동 복구 (Kakao Book API -> Cloudflare R2)
// ==============================================================
// 사용법:
//   - 사전 진단(변경 없음): npx tsx scripts/r2/backfill-missing-covers.ts --dry-run
//   - 실제 복구 실행:      npx tsx scripts/r2/backfill-missing-covers.ts
// ==============================================================

import 'dotenv/config';
import { createHash } from 'node:crypto';
import { prisma } from '../../lib/prisma';
import {
  getR2Config,
  listR2Objects,
  putR2Object,
  buildPublicMediaUrl,
} from '../../lib/r2-storage';

const KAKAO_REST_API_KEY = process.env.KAKAO_REST_API_KEY || '11d75cc8189f15ddf547b5538827d04d';

interface BookRow {
  id: string;
  bookNo: string;
  title: string;
  author: string | null;
  publisher: string | null;
  isbn: string | null;
  coverUrl: string | null;
}

function extractCleanIsbn(book: BookRow): string {
  const fromField = String(book.isbn || '').replace(/[^0-9Xx]/g, '');
  if (fromField.length === 13 || fromField.length === 10) return fromField;
  // DB isbn이 비어있으면 coverUrl 파일명에서 10~13자리 ISBN 추출
  const match = String(book.coverUrl || '').match(/\/(\d{10,13})\.[a-z0-9]+$/i);
  return match ? match[1] : '';
}

function normalizeTitleForMatch(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[\s\-_.:,!?()[\]{}'"`~·•]/g, '');
}

async function fetchKakaoCoverUrl(isbn: string, title: string, author: string | null): Promise<{ thumbUrl: string; source: 'isbn' | 'title' } | null> {
  // 1차: ISBN 정확 조회
  if (isbn) {
    const url = `https://dapi.kakao.com/v3/search/book?target=isbn&query=${encodeURIComponent(isbn)}`;
    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${KAKAO_REST_API_KEY}` },
    });
    if (res.ok) {
      const data: any = await res.json();
      const docs: any[] = Array.isArray(data?.documents) ? data.documents : [];
      const hit = docs.find((d) => String(d?.thumbnail || '').trim().length > 0);
      if (hit?.thumbnail) {
        let thumb = String(hit.thumbnail).trim();
        if (thumb.includes('R120x174')) thumb = thumb.replace('R120x174', 'R300x0');
        return { thumbUrl: thumb, source: 'isbn' };
      }
    }
  }

  // 2차: ISBN 검색 결과에 썸네일이 없을 때 도서명으로 보조 검색 (ISBN 또는 정규화 제목 일치 시만 채택)
  if (title) {
    const url = `https://dapi.kakao.com/v3/search/book?target=title&size=10&query=${encodeURIComponent(title)}`;
    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${KAKAO_REST_API_KEY}` },
    });
    if (res.ok) {
      const data: any = await res.json();
      const docs: any[] = Array.isArray(data?.documents) ? data.documents : [];
      const targetTitle = normalizeTitleForMatch(title);
      const targetAuthor = normalizeTitleForMatch(author || '');

      // (a) 응답의 isbn 목록에 해당 ISBN이 포함된 항목 우선
      let hit = isbn
        ? docs.find((d) => {
            const docIsbns = String(d?.isbn || '').replace(/[^0-9Xx\s]/g, '').split(/\s+/);
            return docIsbns.includes(isbn) && String(d?.thumbnail || '').trim().length > 0;
          })
        : null;

      // (b) ISBN이 원래 없는 도서에 한해 제목+저자가 정확히 일치할 때만 채택
      if (!hit && !isbn && targetTitle.length >= 2) {
        hit = docs.find((d) => {
          if (!String(d?.thumbnail || '').trim()) return false;
          const dTitle = normalizeTitleForMatch(d.title || '');
          const dAuthors = normalizeTitleForMatch(Array.isArray(d.authors) ? d.authors.join('') : '');
          if (dTitle !== targetTitle) return false;
          if (targetAuthor && dAuthors && !dAuthors.includes(targetAuthor.slice(0, 2)) && !targetAuthor.includes(dAuthors.slice(0, 2))) {
            return false;
          }
          return true;
        }) || null;
      }

      if (hit?.thumbnail) {
        let thumb = String(hit.thumbnail).trim();
        if (thumb.includes('R120x174')) thumb = thumb.replace('R120x174', 'R300x0');
        return { thumbUrl: thumb, source: 'title' };
      }
    }
  }

  return null;
}

function extFromContentType(ct: string): { ext: string; mime: string } {
  const lower = String(ct || '').toLowerCase();
  if (lower.includes('png')) return { ext: '.png', mime: 'image/png' };
  if (lower.includes('webp')) return { ext: '.webp', mime: 'image/webp' };
  if (lower.includes('gif')) return { ext: '.gif', mime: 'image/gif' };
  return { ext: '.jpg', mime: 'image/jpeg' };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const maxProcess = limitArg ? Number(limitArg.split('=')[1]) : Infinity;

  const cfg = getR2Config();
  console.log(`\n🔍 [표지 복구 진단] DRY_RUN=${dryRun}, R2=${cfg.publicBaseUrl}`);

  const [r2Map, books] = await Promise.all([
    listR2Objects('upload/', cfg),
    prisma.book.findMany({
      select: { id: true, bookNo: true, title: true, author: true, publisher: true, isbn: true, coverUrl: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const r2Lower = new Map<string, string>();
  const r2ByIsbn = new Map<string, string>();
  for (const key of r2Map.keys()) {
    r2Lower.set(key.toLowerCase(), key);
    const m = key.match(/^upload\/book\/(\d{10,13})\.(jpe?g|png|webp|gif|jfif)$/i);
    if (m) {
      // 동일 ISBN에 .webp와 .jpg가 둘 다 있으면 경량 .webp를 우선 매칭
      const prev = r2ByIsbn.get(m[1]);
      if (!prev || (m[2].toLowerCase() === 'webp' && !/\.webp$/i.test(prev))) {
        r2ByIsbn.set(m[1], key);
      }
    }
  }

  const webpUpgrades: Array<{ book: BookRow; targetKey: string }> = [];
  const caseFixes: Array<{ book: BookRow; targetKey: string }> = [];
  const existingR2Relinks: Array<{ book: BookRow; targetKey: string }> = [];
  const needKakaoFetch: Array<{ book: BookRow; isbn: string; reason: 'empty' | 'broken_r2' }> = [];
  let validR2Count = 0;
  let otherHttpCount = 0;
  let noIsbnAndEmptyCount = 0;

  for (const b of books) {
    const c = String(b.coverUrl || '').trim();
    const isbn = extractCleanIsbn(b);

    if (!c) {
      if (isbn && r2ByIsbn.has(isbn)) {
        existingR2Relinks.push({ book: b, targetKey: r2ByIsbn.get(isbn)! });
      } else {
        if (!isbn) noIsbnAndEmptyCount++;
        needKakaoFetch.push({ book: b, isbn, reason: 'empty' });
      }
      continue;
    }

    if (c.startsWith(cfg.publicBaseUrl + '/')) {
      const encodedKey = c.slice(cfg.publicBaseUrl.length + 1);
      let decodedKey = encodedKey;
      try { decodedKey = decodeURIComponent(encodedKey); } catch { /* ignore */ }

      // DB에 .jpg/.png로 저장돼 있지만 R2에 실제 .webp 경량본이 존재하면 안전하게 .webp로 전환
      const webpCandidate = /\.(jpe?g|png|jfif)$/i.test(decodedKey)
        ? decodedKey.replace(/\.(jpe?g|png|jfif)$/i, '.webp')
        : '';
      if (webpCandidate && r2Map.has(webpCandidate)) {
        webpUpgrades.push({ book: b, targetKey: webpCandidate });
      } else if (r2Map.has(decodedKey)) {
        validR2Count++;
      } else if (r2Lower.has(decodedKey.toLowerCase())) {
        caseFixes.push({ book: b, targetKey: r2Lower.get(decodedKey.toLowerCase())! });
      } else if (isbn && r2ByIsbn.has(isbn)) {
        existingR2Relinks.push({ book: b, targetKey: r2ByIsbn.get(isbn)! });
      } else {
        needKakaoFetch.push({ book: b, isbn, reason: 'broken_r2' });
      }
      continue;
    }

    // 그 외 외부 HTTP URL (kakaocdn 등)
    otherHttpCount++;
  }

  const brokenR2Count = needKakaoFetch.filter((x) => x.reason === 'broken_r2').length;
  const emptyCount = needKakaoFetch.filter((x) => x.reason === 'empty').length;

  console.log('\n📊 전체 도서 표지 진단 결과:');
  console.log(`   - 총 도서 수: ${books.length.toLocaleString()}권 (R2 객체 ${r2Map.size.toLocaleString()}개)`);
  console.log(`   - 정상 R2 표지(그대로 유지): ${validR2Count.toLocaleString()}권`);
  console.log(`   - R2 실존 .webp 경량본으로 안전 전환 가능: ${webpUpgrades.length.toLocaleString()}권`);
  console.log(`   - 외부 HTTP 표지(카카오CDN 등): ${otherHttpCount.toLocaleString()}권`);
  console.log(`   - R2 대소문자 보정으로 즉시 복구 가능: ${caseFixes.length.toLocaleString()}권`);
  console.log(`   - R2 내 기존 ISBN 이미지 재연결 가능: ${existingR2Relinks.length.toLocaleString()}권`);
  console.log(`   - 카카오 API 조회 필요 (R2 파일 누락/404): ${brokenR2Count.toLocaleString()}권`);
  console.log(`   - 카카오 API 조회 필요 (coverUrl 비어있음): ${emptyCount.toLocaleString()}권 (이 중 ISBN 미보유 ${noIsbnAndEmptyCount}권)`);

  if (brokenR2Count > 0) {
    console.log('\n🔎 R2 404 누락 도서 샘플 (최대 10건):');
    needKakaoFetch.filter((x) => x.reason === 'broken_r2').slice(0, 10).forEach((x) => {
      console.log(`   - ${x.book.bookNo} | ISBN:${x.isbn || '-'} | ${x.book.title} (${x.book.coverUrl})`);
    });
  }

  if (dryRun) {
    console.log('\n✅ DRY RUN 완료 (DB/R2 변경 없음).');
    await prisma.$disconnect();
    return;
  }

  // 1) 실존 .webp 안전 전환 + 대소문자 보정 + 기존 R2 ISBN 파일 재연결 (병렬 처리)
  const directUpdates = [...webpUpgrades, ...caseFixes, ...existingR2Relinks];
  let relinkedCount = 0;
  if (directUpdates.length > 0) {
    console.log(`\n🔗 R2 실존 파일 안전 연결/WebP 최적화 진행 중 (${directUpdates.length.toLocaleString()}권)...`);
    let uCursor = 0;
    async function directWorker() {
      while (true) {
        const i = uCursor++;
        if (i >= directUpdates.length) break;
        const item = directUpdates[i];
        const newUrl = buildPublicMediaUrl(item.targetKey, cfg);
        await prisma.book.update({
          where: { id: item.book.id },
          data: { coverUrl: newUrl },
        });
        relinkedCount++;
      }
    }
    await Promise.all(Array.from({ length: 12 }, () => directWorker()));
    console.log(`   ✅ 완료: ${relinkedCount.toLocaleString()}권 (WebP전환 ${webpUpgrades.length}, 대소문자 ${caseFixes.length}, 재연결 ${existingR2Relinks.length})`);
  }

  // 2) 카카오 도서 API(+교보 ISBN 보조)로 표지 조회 후 R2 업로드 + DB coverUrl 업데이트
  const targets = needKakaoFetch.slice(0, maxProcess);
  console.log(`\n🚀 카카오/교보 ISBN 표지 조회 → R2 업로드 시작 (대상 ${targets.length}권, 동시 6개)...`);

  // 교보문고 '이미지 준비중' 기본 플레이스홀더 해시 확보 (가짜 표지 저장 원천 차단)
  let kyoboPlaceholderMd5 = '';
  try {
    const phRes = await fetch('https://contents.kyobobook.co.kr/sih/fit-in/300x0/pdt/9999999999999.jpg');
    if (phRes.ok) {
      const phBuf = Buffer.from(await phRes.arrayBuffer());
      kyoboPlaceholderMd5 = createHash('md5').update(phBuf).digest('hex');
    }
  } catch { /* ignore */ }

  let cursor = 0;
  let successR2 = 0;
  let successDirectUrl = 0;
  let notFound = 0;
  let failed = 0;
  const notFoundList: Array<{ bookNo: string; isbn: string; title: string }> = [];

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= targets.length) break;
      const { book, isbn } = targets[idx];
      try {
        let found = await fetchKakaoCoverUrl(isbn, book.title, book.author);
        let downloadedBuf: Buffer | null = null;
        let downloadedCt = 'image/jpeg';

        if (found) {
          const imgRes = await fetch(found.thumbUrl);
          if (imgRes.ok) {
            const ct = imgRes.headers.get('content-type') || 'image/jpeg';
            const buf = Buffer.from(await imgRes.arrayBuffer());
            if (ct.toLowerCase().startsWith('image/') && buf.length >= 400) {
              downloadedBuf = buf;
              downloadedCt = ct;
            }
          }
        }

        // 카카오에서 표지를 못 찾은 경우 교보문고 ISBN 고화질 표지 CDN 보조 조회 (플레이스홀더 제외)
        if (!downloadedBuf && isbn && kyoboPlaceholderMd5) {
          const kyoboUrl = `https://contents.kyobobook.co.kr/sih/fit-in/300x0/pdt/${isbn}.jpg`;
          const kRes = await fetch(kyoboUrl);
          if (kRes.ok) {
            const kCt = kRes.headers.get('content-type') || 'image/jpeg';
            const kBuf = Buffer.from(await kRes.arrayBuffer());
            const kMd5 = createHash('md5').update(kBuf).digest('hex');
            if (kCt.toLowerCase().startsWith('image/') && kBuf.length > 5000 && kMd5 !== kyoboPlaceholderMd5) {
              downloadedBuf = kBuf;
              downloadedCt = kCt;
            }
          }
        }

        if (downloadedBuf) {
          const { ext, mime } = extFromContentType(downloadedCt);
          const safeStem = isbn || book.bookNo.replace(/[^a-zA-Z0-9_-]/g, '');
          const objectKey = `upload/book/${safeStem}${ext}`;
          const uploaded = await putR2Object(objectKey, downloadedBuf, mime, 'public, max-age=31536000, immutable', cfg);
          await prisma.book.update({
            where: { id: book.id },
            data: { coverUrl: uploaded.publicUrl },
          });
          successR2++;
          continue;
        }

        if (!found) {
          notFound++;
          notFoundList.push({ bookNo: book.bookNo, isbn: isbn || '-', title: book.title });
          continue;
        }

        // R2 다운로드가 막힌 경우 카카오 썸네일 URL 직접 저장
        await prisma.book.update({
          where: { id: book.id },
          data: { coverUrl: found.thumbUrl },
        });
        successDirectUrl++;
      } catch (err: any) {
        failed++;
        console.warn(`   ⚠️ 실패 [${book.bookNo} ${book.title}]: ${err?.message || err}`);
      }

      const done = successR2 + successDirectUrl + notFound + failed;
      if (done % 50 === 0 || done === targets.length) {
        console.log(`   ... 진행 ${done}/${targets.length} (R2저장: ${successR2}, 직링크: ${successDirectUrl}, 미발견: ${notFound}, 오류: ${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, () => worker()));

  console.log('\n🎉 =============================================================');
  console.log('🎉 [표지 복구 최종 결과]');
  console.log(`   - 기존 R2 재연결: ${relinkedCount}권`);
  console.log(`   - 카카오 조회 -> R2 업로드 및 DB 반영: ${successR2}권`);
  console.log(`   - 카카오 썸네일 URL 직접 반영: ${successDirectUrl}권`);
  console.log(`   - 카카오 API 표지 미제공(절판/자체교재 등): ${notFound}권`);
  console.log(`   - 처리 오류: ${failed}권`);
  console.log('🎉 =============================================================\n');

  if (notFoundList.length > 0) {
    console.log('ℹ️ 표지 미제공 도서 목록 (최대 20건):');
    notFoundList.slice(0, 20).forEach((x) => console.log(`   - ${x.bookNo} | ISBN:${x.isbn} | ${x.title}`));
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('❌ 표지 복구 스크립트 오류:', err);
  await prisma.$disconnect();
  process.exit(1);
});
