/**
 * ==============================================================
 * 나노의 책장 - 학원 도서 및 북퀴즈 관리 & 대량 엑셀 등록 & 보안 PDF 뷰어 모듈
 * File: public_html/js/admin_books.js
 * ==============================================================
 */

// ==============================================================
// 콘텐츠 관리 (도서 목록 + 콘텐츠 학습자료 PDF 업로드) 로직
// 양장본 기본 도서 커버 (HTML 따옴표 깨짐 방지를 위한 안전한 Base64 SVG Data URI)
var DEFAULT_BOOK_COVER = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjAgMTYwIiB3aWR0aD0iMTIwIiBoZWlnaHQ9IjE2MCI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImNvdmVyQmciIHgxPSIwJSIgeTE9IjAlIiB4Mj0iMTAwJSIgeTI9IjEwMCUiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjM2I4MmY2IiAvPgogICAgICA8c3RvcCBvZmZzZXQ9IjUwJSIgc3RvcC1jb2xvcj0iIzFkNGVkOCIgLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMWUzYThhIiAvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0ic3BpbmVTaGFkZSIgeDE9IjAlIiB5MT0iMCUiIHgyPSIxMDAlIiB5Mj0iMCUiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSJyZ2JhKDAsMCwwLDAuMzUpIiAvPgogICAgICA8c3RvcCBvZmZzZXQ9IjYwJSIgc3RvcC1jb2xvcj0icmdiYSgwLDAsMCwwLjEpIiAvPgogICAgICA8c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9InJnYmEoMjU1LDI1NSwyNTUsMC4xNSkiIC8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogICAgPGxpbmVhckdyYWRpZW50IGlkPSJyaWJib25HcmFkIiB4MT0iMCUiIHkxPSIwJSIgeDI9IjEwMCUiIHkyPSIwJSI+CiAgICAgIDxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiNmNTllMGIiIC8+CiAgICAgIDxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iI2ZiYmYyNCIgLz4KICAgIDwvbGluZWFyR3JhZGllbnQ+CiAgICA8ZmlsdGVyIGlkPSJzaGFkb3ciIHg9Ii01JSIgeT0iLTUlIiB3aWR0aD0iMTE1JSIgaGVpZ2h0PSIxMTUlIj4KICAgICAgPGZlRHJvcFNoYWRvdyBkeD0iMCIgZHk9IjIiIHN0ZERldmlhdGlvbj0iMiIgZmxvb2Qtb3BhY2l0eT0iMC4xNSIgLz4KICAgIDwvZmlsdGVyPgogIDwvZGVmcz4KICA8cmVjdCB4PSIyIiB5PSIyIiB3aWR0aD0iMTE2IiBoZWlnaHQ9IjE1NiIgcng9IjYiIGZpbGw9InVybCgjY292ZXJCZykiIGZpbHRlcj0idXJsKCNzaGFkb3cpIiAvPgogIDxyZWN0IHg9IjEyIiB5PSI4IiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjE0NCIgcng9IjMiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjI1KSIgc3Ryb2tlLXdpZHRoPSIxIiBzdHJva2UtZGFzaGFycmF5PSIyLDIiIC8+CiAgPHBhdGggZD0iTTIgOCBDMiA0LjY5IDQuNjkgMiA4IDIgTDEyIDIgTDEyIDE1OCBMOCAxNTggQzQuNjkgMTU4IDIgMTU1LjMxIDIgMTUyIFoiIGZpbGw9InVybCgjc3BpbmVTaGFkZSkiIC8+CiAgPGxpbmUgeDE9IjEyIiB5MT0iMiIgeDI9IjEyIiB5Mj0iMTU4IiBzdHJva2U9InJnYmEoMCwwLDAsMC4yKSIgc3Ryb2tlLXdpZHRoPSIxIiAvPgogIDxwb2x5Z29uIHBvaW50cz0iNzYsMiA5MCwyIDkwLDMyIDgzLDI0IDc2LDMyIiBmaWxsPSJ1cmwoI3JpYmJvbkdyYWQpIiBvcGFjaXR5PSIwLjk1IiAvPgogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDM4LCA1NikiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLXdpZHRoPSIyLjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgb3BhY2l0eT0iMC45Ij4KICAgIDxwYXRoIGQ9Ik0yMiAyOCBDMTUgMjQgNiAyNSAwIDI4IEwwIDYgQzYgMyAxNSAyIDIyIDYgWiIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwwLjEyKSIgLz4KICAgIDxwYXRoIGQ9Ik0yMiAyOCBDMjkgMjQgMzggMjUgNDQgMjggTDQ0IDYgQzM4IDMgMjkgMiAyMiA2IFoiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4xOCkiIC8+CiAgICA8bGluZSB4MT0iMjIiIHkxPSI2IiB4Mj0iMjIiIHkyPSIyOCIgc3Ryb2tlPSIjZmZmZmZmIiBzdHJva2Utd2lkdGg9IjIuNSIgLz4KICAgIDxsaW5lIHgxPSI2IiB5MT0iMTIiIHgyPSIxNiIgeTI9IjEwIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC40KSIgc3Ryb2tlLXdpZHRoPSIxLjUiIC8+CiAgICA8bGluZSB4MT0iNiIgeTE9IjE4IiB4Mj0iMTYiIHkyPSIxNiIgc3Ryb2tlPSJyZ2JhKDI1NSwyNTUsMjU1LDAuNCkiIHN0cm9rZS13aWR0aD0iMS41IiAvPgogICAgPGxpbmUgeDE9IjI4IiB5MT0iMTAiIHgyPSIzOCIgeTI9IjEyIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC40KSIgc3Ryb2tlLXdpZHRoPSIxLjUiIC8+CiAgICA8bGluZSB4MT0iMjgiIHkxPSIxNiIgeDI9IjM4IiB5Mj0iMTgiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjQpIiBzdHJva2Utd2lkdGg9IjEuNSIgLz4KICA8L2c+CiAgPHRleHQgeD0iNjQiIHk9IjExMiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9Ii1hcHBsZS1zeXN0ZW0sIEJsaW5rTWFjU3lzdGVtRm9udCwgJ1ByZXRlbmRhcmQnLCBzYW5zLXNlcmlmIiBmb250LXNpemU9IjkiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiNmZmZmZmYiIGxldHRlci1zcGFjaW5nPSIxIiBvcGFjaXR5PSIwLjg1Ij5OQU5PIEJPT0s8L3RleHQ+CiAgPHJlY3QgeD0iNDIiIHk9IjExOCIgd2lkdGg9IjQ0IiBoZWlnaHQ9IjEuNSIgcng9IjAuNzUiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4zKSIgLz4KPC9zdmc+';

// 도서 표지 경로 정규화:
function normalizeBookCoverUrl(url) {
  if (!url || url === 'undefined' || url === 'null' || !String(url).trim()) return DEFAULT_BOOK_COVER;
  var trimmed = String(url).trim();
  if (trimmed.includes('book_default.svg') || trimmed.includes('book_default.png')) {
    return DEFAULT_BOOK_COVER;
  }
  if (/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i.test(trimmed)) {
    trimmed = trimmed.replace(/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, 'https://media.nanosbook.co.kr');
  }
  // R2에 .webp 변환본이 없는 신규 .jpg/.png 표지가 404로 깨지지 않도록 원본 확장자를 유지합니다.
  if (/^(https?:)?\/\//.test(trimmed) || trimmed.indexOf('data:') === 0) return trimmed;
  if (trimmed.startsWith('/upload/') || trimmed.startsWith('upload/')) {
    return trimmed.startsWith('/') ? trimmed : ('/' + trimmed);
  }
  return trimmed;
}

// 나노시트 URL이 실제 열람 가능한 PDF 경로인지 검증 (파일명 없는 '/.pdf'·이미지 오등록 배제)
function isValidAcadSheetUrl(rawUrl) {
  var u = String(rawUrl || '').trim();
  if (!u || /^javascript:/i.test(u)) return false;
  if (/^data:application\/pdf/i.test(u) || /^\/api\/(files|content)\?/i.test(u)) return true;
  if (!/^https?:\/\//i.test(u)) return false;
  var fileName = (u.split(/[?#]/)[0].split('/').pop() || '').trim();
  if (!fileName || !/\.pdf$/i.test(fileName)) return false;
  var baseName = fileName.replace(/\.pdf$/i, '').trim();
  return Boolean(baseName) && !/^(null|undefined|none|nan|\.)$/i.test(baseName);
}

// 나노시트 실제 파일 실존 여부 정밀 판정 함수 (업로드된 커스텀 시트 우선 인정 & 서버 배포본 대조)
function checkBookHasAvailableSheet(b) {
  if (!b) return false;
  if (window.NANO_SERVER_DATA) return b.hasSheet === true || (Array.isArray(b.worksheetList) && b.worksheetList.length > 0);

  // 1. 방금 직접 업로드한 실제 PDF 파일/Blob이 메모리에 있는 경우 또는 커스텀 시트 등록 플래그
  if (b.pdfBlob || b.pdfDataUrl || b.hasCustomSheet === true) return true;

  // 2. 도서에 시트 파일명이 명시되어 있거나 시트/워크시트 플래그가 있는 경우
  if (b.materialName && typeof b.materialName === 'string' && b.materialName.trim() && !b.materialName.includes('미등록') && !b.materialName.includes('없음')) {
    return true;
  }
  if (b.hasSheet === true || b.sheet === true || b.worksheet === true) {
    return true;
  }

  // 3. 외부 호스팅 절대 URL(https://) 또는 미디어 API(/api/files)가 유효한 PDF로 명시된 경우
  if (isValidAcadSheetUrl(b.pdfUrl) || isValidAcadSheetUrl(b.worksheetUrl)) {
    return true;
  }

  // 4. 서버에 배포된 검증 나노시트 Set(AVAILABLE_NANOSHEET_SET) 대조
  var sheetSet = (typeof window !== 'undefined' && window.AVAILABLE_NANOSHEET_SET) || null;
  if (!sheetSet) {
    return false;
  }

  var candidates = [];
  if (b.id) candidates.push(String(b.id).trim().toLowerCase());
  if (b.bookNo) candidates.push(String(b.bookNo).trim().toLowerCase());
  if (b.serverId) candidates.push(String(b.serverId).trim().toLowerCase());
  if (b.isbn) candidates.push(String(b.isbn).replace(/[^0-9]/g, ''));
  if (b.cover && typeof b.cover === 'string') {
    var m = String(b.cover).match(/([0-9]{10,13}|book_[0-9]+)/);
    if (m && m[1]) candidates.push(m[1].toLowerCase());
  }
  var extraPath = b.pdfUrl || b.worksheetUrl || '';
  if (extraPath) {
    var pMatch = String(extraPath).match(/([0-9]{10,13}|book_[0-9]+)/);
    if (pMatch && pMatch[1]) candidates.push(pMatch[1].toLowerCase());
  }

  return candidates.some(function(k) { return k && sheetSet.has(k); });
}

function countValidAcadQuizSets(sets) {
  if (!Array.isArray(sets)) return 0;
  return sets.filter(function(s) {
    if (!s) return false;
    var qLen = Array.isArray(s.questions)
      ? s.questions.length
      : (Array.isArray(s.quizzes) ? s.quizzes.length : 0);
    return qLen > 0;
  }).length;
}

// 학원 콘텐츠 관리 '북퀴즈 현황' 컬럼용 등록 세트 수 계산 (모달/서버/로컬 데이터 통합 판정)
function getAcademyBookQuizSetCount(b) {
  if (!b) return 0;

  if (b._quizLoadedFromServer && Array.isArray(b.quizSets)) {
    return countValidAcadQuizSets(b.quizSets);
  }

  if (Array.isArray(b.quizSets) && b.quizSets.length > 0) {
    var validCount = countValidAcadQuizSets(b.quizSets);
    if (validCount > 0) return validCount;
  }

  if (typeof b.quizSetCount === 'number' && b.quizSetCount >= 0) {
    return b.quizSetCount;
  }

  if (typeof window !== 'undefined' && window.MIGRATED_QUIZZES) {
    var qList = window.MIGRATED_QUIZZES[b.id] || window.MIGRATED_QUIZZES[b.bookNo] || window.MIGRATED_QUIZZES[b.serverId];
    if (Array.isArray(qList) && qList.length > 0) {
      if (qList[0] && (qList[0].questions || qList[0].quizzes || qList[0].authorName || qList[0].authorType)) {
        var migValid = countValidAcadQuizSets(qList);
        return migValid > 0 ? migValid : qList.length;
      }
      return 1;
    }
  }

  if (b.title && String(b.title).indexOf('어린 왕자') !== -1) {
    return 2;
  }

  if (Array.isArray(b.quizList) && b.quizList.length > 0) return 1;
  if (typeof b.quizCount === 'number' && b.quizCount > 0) return 1;
  if (typeof b.quizzes === 'number' && b.quizzes > 0) return 1;
  if (Array.isArray(b.quizzes) && b.quizzes.length > 0) return 1;
  if (b.hasQuiz === true || b.hasQuiz === 'Y') return 1;

  if (b.quizStatus && (String(b.quizStatus).indexOf('미등록') !== -1 || String(b.quizStatus).indexOf('미출제') !== -1 || String(b.quizStatus).indexOf('0문항') !== -1)) {
    return 0;
  }

  if (b.id === 'FA000001' || (b.title && String(b.title).indexOf('고양이 목욕탕') !== -1)) {
    return 1;
  }

  return 0;
}

function formatAcadQuizSetStatusText(setCount) {
  var cnt = Number(setCount) > 0 ? Number(setCount) : 0;
  return cnt > 0 ? (cnt + '세트 등록') : '미등록';
}

function buildAcadQuizSetBadgeHtml(setCount) {
  var cnt = Number(setCount) > 0 ? Number(setCount) : 0;
  if (cnt > 0) {
    return `<span class="badge-soft badge-soft-success font-weight-bold" style="font-size: 11.5px; padding: 3px 8px; white-space: nowrap;"><i class="fa-solid fa-circle-check mr-1"></i>${cnt}세트 등록</span>`;
  }
  return `<span class="badge-soft badge-soft-warn font-weight-bold" style="font-size: 11.5px; padding: 3px 8px; white-space: nowrap;"><i class="fa-solid fa-circle-xmark mr-1"></i>미등록</span>`;
}

// 모달/엑셀 퀴즈 변경 후 academyBookList와 MIGRATED_BOOKS·MIGRATED_QUIZZES의 세트 수 메타를 일괄 동기화
function syncAcademyBookQuizMeta(book, sets, opts) {
  if (!book) return 0;
  var options = opts || {};
  var validCount = typeof options.overrideSetCount === 'number'
    ? options.overrideSetCount
    : countValidAcadQuizSets(sets);
  var totalQuestions = Array.isArray(sets)
    ? sets.reduce(function(n, s) { return n + (Array.isArray(s && s.questions) ? s.questions.length : 0); }, 0)
    : 0;
  var statusLabel = formatAcadQuizSetStatusText(validCount);

  var applyMeta = function(target) {
    if (!target) return;
    if (Array.isArray(sets)) target.quizSets = sets;
    target.quizSetCount = validCount;
    target.hasQuiz = validCount > 0;
    if (totalQuestions > 0 || validCount === 0) {
      target.quizCount = totalQuestions;
      if (Array.isArray(sets) && sets[0] && Array.isArray(sets[0].questions)) {
        target.quizzes = sets[0].questions.length;
        target.quizList = sets[0].questions;
      } else if (validCount === 0) {
        target.quizzes = 0;
        target.quizList = [];
      }
    }
    target.quizStatus = statusLabel;
    if (options.loadedFromServer !== undefined) {
      target._quizLoadedFromServer = !!options.loadedFromServer;
    }
  };

  applyMeta(book);

  var matchTarget = function(other) {
    if (!other || other === book) return false;
    return Boolean(
      (book.id && (other.id === book.id || other.bookNo === book.id)) ||
      (book.bookNo && (other.id === book.bookNo || other.bookNo === book.bookNo)) ||
      (book.serverId && other.serverId === book.serverId)
    );
  };

  if (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList)) {
    academyBookList.forEach(function(item) {
      if (matchTarget(item)) applyMeta(item);
    });
  }
  if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
    window.MIGRATED_BOOKS.forEach(function(item) {
      if (matchTarget(item)) applyMeta(item);
    });
  }
  if (typeof window !== 'undefined' && Array.isArray(sets)) {
    window.MIGRATED_QUIZZES = window.MIGRATED_QUIZZES || {};
    if (book.id) window.MIGRATED_QUIZZES[book.id] = sets;
    if (book.bookNo) window.MIGRATED_QUIZZES[book.bookNo] = sets;
    if (book.serverId) window.MIGRATED_QUIZZES[book.serverId] = sets;
  }

  return validCount;
}

function createAcademyBookItem(b) {
  if (!b) return null;

  // 1. 도서 번호 및 컬럼 밀림 자가 치유 (Self-Healing Pipeline)
  // 도서번호가 누락되었거나(undefined), 제목 자리에 'FA000001' 등 도서 관리 코드가 들어간 경우 자동 보정
  var bookId = b.id || b.bookNo;
  var title = b.title || '';
  var isShifted = (!bookId || bookId === 'undefined') && /^[A-Z]{2}\d{6}$/.test(title);

  if (isShifted) {
    bookId = title;
    title = (b.series && b.series !== '단권') ? b.series : (b.subtitle || '도서명 미상');
    b.series = (b.author && b.author !== '작가 미상') ? b.author : '단권';
    b.publisher = (b.subject && b.subject !== '이야기') ? b.subject : (b.publisher || '출판사');
    b.author = '구사카 미나코 글/기타무라 유카 그림/황진희 역';
    b.category = '문학';
    b.subject = '이야기';
    b.grade = b.grade || '유치부';
    if (!b.cover || b.cover.indexOf(bookId) !== -1 || b.cover === 'resources/images/book_default.svg') {
      b.cover = '/upload/book/9791187079521.jpg';
    }
  }

  // 2. MIGRATED_BOOKS 표준 데이터셋과 동기화 및 누락 정보 복원 (O(1) 인덱스 맵 최적화)
  // b가 이미 author, publisher 등 표준 필드를 갖추고 있다면 불필요한 전체 순회(3,400만 루프) 생략
  if (isShifted || !b.publisher || !b.author) {
    var matchKey = bookId || title;
    var canon = getMigratedBookFromIndex(matchKey);
    if (canon && canon !== b) {
      bookId = canon.id || canon.bookNo || bookId;
      title = canon.title || title;
      b.author = canon.author || b.author;
      b.publisher = canon.publisher || b.publisher;
      b.grade = canon.grade || b.grade;
      b.category = canon.category || b.category;
      b.cat1 = canon.cat1 || b.cat1;
      b.cat2 = canon.cat2 || b.cat2;
      b.series = canon.series || b.series;
      b.cover = canon.cover || b.cover;
      b.quizzes = canon.quizzes || b.quizzes;
      if (typeof canon.quizSetCount === 'number' && typeof b.quizSetCount !== 'number') b.quizSetCount = canon.quizSetCount;
      if (canon.hasQuiz !== undefined && b.hasQuiz === undefined) b.hasQuiz = canon.hasQuiz;
      if (canon.quizCount !== undefined && b.quizCount === undefined) b.quizCount = canon.quizCount;
      if (canon.sheet !== undefined) b.sheet = canon.sheet;
      if (canon.worksheet !== undefined) b.worksheet = canon.worksheet;
      if (canon.worksheetUrl !== undefined) b.worksheetUrl = canon.worksheetUrl;
      if (canon.pdfUrl !== undefined) b.pdfUrl = canon.pdfUrl;
    }
  }

  bookId = bookId || b.id || b.bookNo || b.serverId || 'FA000001';
  var hasValidSeries = !!(b.series && b.series.trim() !== '' && b.series.trim() !== '단권');
  var isSingleBook = (!hasValidSeries || b.isSingle === true || b.series === '단권');
  var seriesVal = isSingleBook ? '단권' : b.series.trim();

  // 나노시트 실제 파일 준비 여부 명확한 판정 (서버 실존 검증)
  var hasSheet = checkBookHasAvailableSheet(b);

  return {
    id: bookId,
    bookNo: bookId,
    serverId: b.serverId,
    themeId: b.themeId || null,
    title: title,
    subtitle: (seriesVal && seriesVal !== '단권') ? seriesVal : ((b.cat1 || '소설') + ' · ' + (b.cat2 || '국내서')),
    author: b.author || '작가 미상',
    publisher: b.publisher || '출판사 미상',
    category: (b.category || '문학') + ' / ' + (b.subject || '이야기'),
    grade: b.grade || '초등 3학년',
    subCategory: b.subCategory || '',
    cat1: b.cat1 || (b.subCategory === 'C' ? '비문학/정보글' : (b.subCategory === 'B' ? '인물 이야기 (위인)' : '소설')),
    cat2: b.cat2 || '국내서',
    isbn: b.isbn || '',
    series: seriesVal,
    isSingle: isSingleBook,
    themeName: b.themeName || b.subject || '',
    tag: b.tag || b.themeTag || (b.themeName ? ('#' + b.themeName) : ''),
    themeTag: b.themeTag || b.tag || (b.themeName ? ('#' + b.themeName) : (b.subject ? ('#' + b.subject) : '')),
    subject: b.subject || '이야기',
    tags: b.tags || [],
    detailTag: b.detailTag || '',
    awards: b.awards || '',
    creatorType: (function() {
      if (b.creatorType && b.creatorType !== 'HQ') return b.creatorType;
      var cInfo = (typeof window !== 'undefined' && window.NANO_ACADEMY_BOOK_CREATORS && window.NANO_ACADEMY_BOOK_CREATORS[bookId]) || null;
      return cInfo ? 'ACADEMY' : (b.creatorType || 'HQ');
    })(),
    academyId: (function() {
      if (b.academyId && b.academyId !== 'HQ') return b.academyId;
      var cInfo = (typeof window !== 'undefined' && window.NANO_ACADEMY_BOOK_CREATORS && window.NANO_ACADEMY_BOOK_CREATORS[bookId]) || null;
      return cInfo ? cInfo[0] : (b.academyId || 'HQ');
    })(),
    academyName: (function() {
      var rawName = '';
      if (b.academyName && !b.academyName.includes('본사')) {
        rawName = (typeof window !== 'undefined' && window.NANO_ACADEMY_NAME_BY_CODE && b.academyId && window.NANO_ACADEMY_NAME_BY_CODE[b.academyId])
          ? window.NANO_ACADEMY_NAME_BY_CODE[b.academyId]
          : b.academyName;
      } else {
        var cInfo = (typeof window !== 'undefined' && window.NANO_ACADEMY_BOOK_CREATORS && window.NANO_ACADEMY_BOOK_CREATORS[bookId]) || null;
        rawName = cInfo
          ? ((typeof window !== 'undefined' && window.NANO_ACADEMY_NAME_BY_CODE && window.NANO_ACADEMY_NAME_BY_CODE[cInfo[0]]) || cInfo[1])
          : (b.academyName || '본사 직속(HQ)');
      }
      if (rawName && (rawName.includes('?') || rawName.includes('숈썝') || rawName.includes('습점') || /^[a-z0-9_]+\s*\?/.test(rawName))) {
        return '가맹 교육원';
      }
      return rawName;
    })(),
    originAcademies: Array.isArray(b.originAcademies) ? b.originAcademies.slice() : [],
    cover: normalizeBookCoverUrl(b.cover),
    hasSheet: hasSheet,
    worksheetList: b.worksheetList || [],
    worksheetUrl: b.worksheetUrl || b.pdfUrl || (typeof b.worksheet === 'string' ? b.worksheet : null) || null,
    pdfUrl: b.pdfUrl || b.worksheetUrl || (typeof b.worksheet === 'string' ? b.worksheet : null) || null,
    materialName: hasSheet ? (b.materialName || (title + '_나노시트.pdf')) : null,
    materialSize: hasSheet ? (b.materialSize || '1.45 MB') : null,
    materialType: hasSheet ? '나노 시트 (PDF)' : null,
    hasQuiz: typeof b.hasQuiz === 'boolean' ? b.hasQuiz : (b.hasQuiz === 'Y' || getAcademyBookQuizSetCount(b) > 0),
    quizCount: typeof b.quizCount === 'number' ? b.quizCount : (typeof b.quizzes === 'number' ? b.quizzes : 0),
    quizSetCount: typeof b.quizSetCount === 'number' ? b.quizSetCount : undefined,
    quizStatus: formatAcadQuizSetStatusText(getAcademyBookQuizSetCount(b)),
    readCount: (b.quizCompletions || 0) + '회',
    answerGuide: '【나노 시트 핵심 정답 및 생각담기 가이드】\n\n' + (b.thinkInsert ? ('▶ 생각담기: ' + b.thinkInsert) : '정규 독서논술 답안'),
    thinkExtract: b.thinkExtract,
    thinkInsert: b.thinkInsert,
    createdAt: b.createdAt || b.date || b.regDate || '',
    quizSets: b.quizSets || [],
    _quizLoadedFromServer: !!b._quizLoadedFromServer
  };
}

function deduplicateAcademyBooks(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  var result = [];
  list.forEach(function(b) {
    if (!b) return;
    var k = String(b.id || b.bookNo || '').trim();
    if (!k || seen[k]) return;
    seen[k] = true;
    result.push(b);
  });
  return result;
}

var academyBookList = (function() {
  if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS) && (window.NANO_SERVER_DATA || window.MIGRATED_BOOKS.length > 0)) {
    return deduplicateAcademyBooks(window.MIGRATED_BOOKS.map(createAcademyBookItem));
  }
  return [
    {
      id: 'FA000001',
      title: '고양이 목욕탕',
      subtitle: '상상그림책 5',
      author: '구사카 미나코',
      publisher: '옐로스톤',
      category: '문학 / 이야기',
      grade: '유치부',
      creatorType: 'HQ',
      academyName: '본사 직속(HQ)',
      cover: '/upload/book/9791187079521.jpg',
      materialName: '고양이목욕탕_나노시트.pdf',
      materialSize: '1.45 MB',
      materialType: '나노 시트 (PDF)',
      hasQuiz: true,
      quizSetCount: 1,
      quizStatus: '1세트 등록',
      readCount: '42회',
      answerGuide: '【나노 시트 생각담기】\n▶ 이야기는 끝났지만, 그 이후 어떤 일이 벌어졌는지 상상해서 이야기를 만들어주세요.'
    }
  ];
})();

// 마스터 페이지와 100% 동일하게 MIGRATED_BOOKS 실데이터 상시 동기화 보장 (도서번호 기준 중복 제거)
function syncAcademyBooksState() {
  if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS) && window.MIGRATED_BOOKS.length > 0) {
    var deduped = deduplicateAcademyBooks(window.MIGRATED_BOOKS.map(createAcademyBookItem));
    if (!academyBookList || academyBookList.length <= 1 || academyBookList.length !== deduped.length) {
      academyBookList = deduped;
      syncOwnedBooksState();
      if (typeof populateAcadBookOriginFilter === 'function') {
        populateAcadBookOriginFilter();
      }
    }
  }
}

// 로컬 저장소에 보관된 학원 신규 등록 도서(PDF 데이터 포함) 자동 복원 및 손상 데이터 정제
(function restoreCustomAcademyBooks() {
  if (window.NANO_SERVER_DATA) return;
  try {
    var stored = localStorage.getItem('nano_custom_academy_books');
    if (stored) {
      var list = JSON.parse(stored);
      if (Array.isArray(list)) {
        var cleanList = [];
        list.forEach(function(item) {
          // 1) id가 없거나 'undefined'인 손상 항목은 완전 제외
          if (!item || !item.id || item.id === 'undefined') return;
          // 2) 본사 정규 도서(FA/KC/FB/KA9 등)가 잘못 캐시되어 들어간 경우 커스텀 도서에서 제거
          if (/^(FA|KC|FB|KA9)\d{6}$/.test(item.id) && item.creatorType !== 'ACADEMY') return;

          var exists = academyBookList.some(function(b) { return b.id === item.id; });
          if (!exists) {
            academyBookList.unshift(createAcademyBookItem(item));
          }
          cleanList.push(item);
        });
        localStorage.setItem('nano_custom_academy_books', JSON.stringify(cleanList));
      }
    }
  } catch(e) {
    console.warn('자체 등록 도서 로컬 복원 실패:', e);
  }
})();

// 학원 자체 등록 도서 로컬 저장소 동기화 헬퍼
function syncCustomAcademyBooksToStorage() {
  try {
    var myBooks = academyBookList.filter(function(b) {
      return b.creatorType === 'ACADEMY' || b.isMyCreation === true || (b.id && b.id.startsWith('KA'));
    });
    localStorage.setItem('nano_custom_academy_books', JSON.stringify(myBooks));
  } catch(e) {
    console.warn('자체 등록 도서 로컬 저장 실패 (용량 초과 등):', e);
  }
}

var currentUploadedMaterial = null;
var currentUploadedCover = null;
var lastAddedBookId = null;

// ==============================================================
// 학원별 보유 도서(isOwned) 로컬스토리지 관리 및 필터 로직
// ==============================================================
var window_ONLY_OWNED_FILTER = false;

function getAcademyOwnedBookStorageKey() {
  var curAcadId = (typeof CURRENT_ACADEMY_ID !== 'undefined' && CURRENT_ACADEMY_ID) ? CURRENT_ACADEMY_ID : (currentAcademyInfo && currentAcademyInfo.id ? currentAcademyInfo.id : 'ACAD-033');
  return 'NANO_OWNED_BOOK_IDS_' + curAcadId;
}

function loadOwnedBookIds() {
  if (window.NANO_SERVER_DATA) return window.NANO_SERVER_OWNED || [];
  var key = getAcademyOwnedBookStorageKey();
  try {
    var raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  // 기본적으로 상위 50권을 초기 보유 도서로 등록하여 즉각적인 사용성 제공
  var defaultOwned = [];
  if (Array.isArray(academyBookList)) {
    defaultOwned = academyBookList.slice(0, 50).map(function(b) { return b.id; });
  }
  try {
    localStorage.setItem(key, JSON.stringify(defaultOwned));
  } catch(e) {}
  return defaultOwned;
}

function saveCustomAcademyBooks(list) {
  var key = getAcademyOwnedBookStorageKey();
  try {
    var ownedIds = (list || academyBookList).filter(function(b) { return b.isOwned === true; }).map(function(b) { return b.id; });
    localStorage.setItem(key, JSON.stringify(ownedIds));
  } catch(e) {}
  updateOwnedBookCountBadge();
}

function syncOwnedBooksState() {
  var ownedIds = loadOwnedBookIds();
  var ownedSet = new Set(ownedIds);
  academyBookList.forEach(function(b) {
    b.isOwned = ownedSet.has(b.id);
  });
  updateOwnedBookCountBadge();
}

function updateOwnedBookCountBadge() {
  var ownedCount = academyBookList.filter(function(b) { return b.isOwned === true; }).length;
  var unownedCount = academyBookList.length - ownedCount;
  var badge = document.getElementById('ownedBookCountBadge');
  if (badge) badge.innerText = ownedCount + '권';
  var subBadge = document.getElementById('ownedCountSub');
  if (subBadge) subBadge.innerText = ownedCount;

  // 상단 카드 보유 도서 총 권수 동기화
  var totalBadge = document.getElementById('totalAcadBookCount');
  if (totalBadge) totalBadge.innerText = ownedCount;

  // 보유 여부 드롭다운 옵션 텍스트에 실시간 권수 반영
  var sel = document.getElementById('filterAcadBookOwned');
  if (sel && sel.options && sel.options.length >= 3) {
    sel.options[0].text = '전체 보기 (' + academyBookList.length + '권)';
    sel.options[1].text = '보유도서만 보기 (' + ownedCount + '권)';
    sel.options[2].text = '미보유 도서만 보기 (' + unownedCount + '권)';
  }
}

// 보유 도서만 보기 필터 전환 함수 (하위 호환)
function toggleOnlyOwnedBooksFilter() {
  var r = document.querySelector('input[name="filterAcadBookOwned"][value="OWNED"]');
  if (r) {
    r.checked = true;
  }
  var sel = document.getElementById('filterAcadBookOwned');
  if (sel) {
    sel.value = (sel.value === 'OWNED') ? 'ALL' : 'OWNED';
  }
  filterAcademyBooks();
}

// 하단 체크박스 변경 시 드롭다운과 동기화 (하위 호환)
function syncOnlyOwnedBooksFromCheckbox(checked) {
  var targetVal = checked ? 'OWNED' : 'ALL';
  var r = document.querySelector('input[name="filterAcadBookOwned"][value="' + targetVal + '"]');
  if (r) r.checked = true;
  var sel = document.getElementById('filterAcadBookOwned');
  if (sel) {
    sel.value = targetVal;
  }
  filterAcademyBooks();
}

// 보유 도서 여부 토글 (체크 클릭 시 보유 전환 및 로컬스토리지 저장)
async function toggleBookOwnership(bookId) {
  var book = academyBookList.find(function(b) { return b.id === bookId; });
  if (!book) return;
  var nextOwned = !book.isOwned;
  if (window.NanoPortal && NanoPortal.remote) {
    try {
      if (nextOwned) {
        var savedOwned = await NanoPortal.saveOwnedBook(book, currentAcademyInfo.id);
        window.NANO_SERVER_OWNED_RECORDS = window.NANO_SERVER_OWNED_RECORDS || {};
        if (savedOwned.item) window.NANO_SERVER_OWNED_RECORDS[book.id] = savedOwned.item.id;
      } else {
        var ownedId = (window.NANO_SERVER_OWNED_RECORDS || {})[book.id];
        if (!ownedId) throw new Error('보유 도서 정보를 새로고침한 뒤 다시 시도해 주세요.');
        await NanoPortal.deleteOwnedBook(ownedId, currentAcademyInfo.id);
        delete window.NANO_SERVER_OWNED_RECORDS[book.id];
      }
    } catch (error) {
      showAcademyToast('보유 상태를 저장하지 못했습니다: ' + error.message);
      return;
    }
  }
  book.isOwned = nextOwned;
  saveCustomAcademyBooks(academyBookList);
  updateOwnedBookCountBadge();
  filterAcademyBooks(true); // 보유 여부 토글 시 현재 페이지 유지
  showAcademyToast(`[${book.title}] 도서가 [${book.isOwned ? '보유' : '미보유'}] 상태로 변경되었습니다. (도서 배정 시 활용)`);
}

// -------------------------------------------------------------
// 등록처 필터 드롭다운 옵션 동적 구성
// (1순위: 전체, 2순위: 본사, 3순위: 내 가맹점 명, 4순위부터: 가나다 오름차순 정렬)
// -------------------------------------------------------------
function populateAcadBookOriginFilter() {
  var sel = document.getElementById('filterAcadBookOrigin');
  if (!sel) return;

  var currentVal = sel.value || 'ALL';
  var myAcadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name)
    ? currentAcademyInfo.name.trim()
    : '내 가맹점';

  function isAcadBookGenericNanoHqName(name) {
    var clean = String(name || '').trim();
    if (!clean) return true;
    return /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(clean);
  }
  function isAcadBookJdHq(b) {
    if (!b) return false;
    if (b.ownerBrand === 'JD' || String(b.academyId || '').toUpperCase() === 'JD-HQ') return true;
    return /정답이\s*있는\s*독서|정독\s*본사/.test(String(b.academyName || '').trim());
  }

  // 도서 목록 전체에서 고유 등록처(학원명 및 정답이 있는 독서 본사) 수집
  var originSet = new Set();
  (academyBookList || []).forEach(function(b) {
    var acad = (b.academyName || '').trim();
    if (acad.includes('?') || acad.includes('숈썝') || acad.includes('습점') || /^[a-z0-9_]+\s*\?/.test(acad)) {
      acad = '가맹 교육원';
    }
    if (acad && !isAcadBookGenericNanoHqName(acad) && acad !== myAcadName) {
      originSet.add(acad);
    }
  });

  // 가나다 오름차순 정렬
  var sortedOrigins = Array.from(originSet).sort(function(a, b) {
    return a.localeCompare(b, 'ko');
  });

  var html = '<option value="ALL">전체 등록처</option>';
  html += '<option value="HQ">나노 본사</option>';
  html += '<option value="MY_ACADEMY">' + myAcadName + ' (내 가맹점)</option>';

  sortedOrigins.forEach(function(orig) {
    html += '<option value="' + orig.replace(/"/g, '&quot;') + '">' + orig + '</option>';
  });

  sel.innerHTML = html;

  // 기존 선택값 유지 (유효한 경우)
  if (currentVal && Array.from(sel.options).some(function(opt) { return opt.value === currentVal; })) {
    sel.value = currentVal;
  } else {
    sel.value = 'ALL';
  }
}

// -------------------------------------------------------------
// 학원 도서 페이징 상태 관리 (페이지당 30권)
// -------------------------------------------------------------
var academyBookPageSize = 30;
var academyBookCurrentPage = 1;
var currentAcademyFilteredBooks = [];

// 학원 도서 검색 입력 실시간 핸들러
function handleAcadBookSearchInput(input) {
  var clearBtn = document.getElementById("btnAcadBookSearchClear");
  if (clearBtn) {
    clearBtn.style.display = (input && input.value.trim().length > 0) ? "inline-flex" : "none";
  }
}

var appliedAcadBookDates = { startDate: '', endDate: '' };
var appliedAcadBookFilters = { initialized: false, origin: 'ALL', grade: 'ALL', ownedFilter: 'ALL', query: '' };

// 검색창 입력만 지움 (확정 검색 결과/미적용 필터는 유지)
function clearAcadBookSearchInput() {
  var input = document.getElementById("searchAcadBookInput");
  if (input) input.value = "";
  var clearBtn = document.getElementById("btnAcadBookSearchClear");
  if (clearBtn) clearBtn.style.display = "none";
}

// 검색 결과 배지 [✕ 검색 해제] 클릭 시 이미 확정된 조건만으로 검색어 해제
function clearAcadBookSearch() {
  clearAcadBookSearchInput();
  var badgeEl = document.getElementById("acadBookSearchActiveBadge");
  if (badgeEl) { badgeEl.style.display = "none"; badgeEl.innerHTML = ""; }
  appliedAcadBookFilters.query = '';
  filterAcademyBooks(false, { applyDates: false, useApplied: true });
}

// 리스트 정렬 드롭박스 변경 시 미조회 검색 바 조건을 섞지 않고 현재 조건만 재정렬
function changeAcadBookSort() {
  filterAcademyBooks(false, { applyDates: false, useApplied: true });
}

// 도서 필터링 & 정렬 (기본: 보유 순 -> 도서 번호 내림차순, 30개 페이징, 검색/조회 클릭 시에만 조건 반영)
function filterAcademyBooks(keepPage, options) {
  syncAcademyBooksState();

  // 등록처 드롭다운이 아직 초기화되지 않았거나 옵션이 3개 미만이면 채우기
  var originSel = document.getElementById('filterAcadBookOrigin');
  if (originSel && originSel.options.length <= 3 && academyBookList && academyBookList.length > 0) {
    populateAcadBookOriginFilter();
  }

  if (!keepPage) {
    academyBookCurrentPage = 1;
  }

  var useApplied = Boolean(appliedAcadBookFilters.initialized && ((options && options.useApplied) || keepPage));
  if (!useApplied) {
    var ownedRadioDom = document.querySelector('input[name="filterAcadBookOwned"]:checked');
    appliedAcadBookFilters = {
      initialized: true,
      origin: originSel ? originSel.value : 'ALL',
      grade: document.getElementById('filterAcadBookGrade') ? document.getElementById('filterAcadBookGrade').value : 'ALL',
      ownedFilter: ownedRadioDom ? ownedRadioDom.value : (document.getElementById('filterAcadBookOwned') ? document.getElementById('filterAcadBookOwned').value : 'ALL'),
      query: (document.getElementById('searchAcadBookInput') ? document.getElementById('searchAcadBookInput').value : '').toLowerCase().trim()
    };
  }

  var originVal = appliedAcadBookFilters.origin;
  var gradeVal = appliedAcadBookFilters.grade;
  var sortVal = document.getElementById('sortAcadBookSelect') ? document.getElementById('sortAcadBookSelect').value : 'DATE_DESC';
  var ownedFilter = appliedAcadBookFilters.ownedFilter;
  var query = appliedAcadBookFilters.query;
  var dateStartInput = document.getElementById('filterAcadBookDateStart');
  var dateEndInput = document.getElementById('filterAcadBookDateEnd');
  if (!useApplied && !keepPage && (!options || options.applyDates !== false)) {
    appliedAcadBookDates.startDate = dateStartInput ? dateStartInput.value : '';
    appliedAcadBookDates.endDate = dateEndInput ? dateEndInput.value : '';
  }
  var dateStartVal = appliedAcadBookDates.startDate || '';
  var dateEndVal = appliedAcadBookDates.endDate || '';

  updateOwnedBookCountBadge();

  var myAcadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name)
    ? currentAcademyInfo.name.trim()
    : '';

  var filtered = academyBookList.filter(function(b) {
    // 0. 보유 여부 필터 (ALL: 전체 보기 / OWNED: 보유도서만 보기 / UNOWNED: 미보유 도서만 보기)
    if (ownedFilter === 'OWNED' && !b.isOwned) return false;
    if (ownedFilter === 'UNOWNED' && b.isOwned) return false;

    // 1. 등록처 매칭 (ALL / HQ(나노 본사) / MY_ACADEMY / 특정 가맹점명·정답이 있는 독서 본사)
    var isJdHqBook = b.ownerBrand === 'JD' || String(b.academyId || '').toUpperCase() === 'JD-HQ' || /정답이\s*있는\s*독서|정독\s*본사/.test(String(b.academyName || '').trim());
    var isHqBook = !isJdHqBook && (!b.creatorType || b.creatorType === 'HQ' || (b.academyName && b.academyName.includes('본사')));
    var matchOrigin = true;
    if (originVal === 'HQ') {
      matchOrigin = isHqBook;
    } else if (originVal === 'MY_ACADEMY') {
      matchOrigin = isBookCreatedByMyAcademy(b);
    } else if (originVal !== 'ALL') {
      matchOrigin = (b.academyName && b.academyName.trim() === originVal.trim());
    }
    if (!matchOrigin) return false;

    // 2. 학년 매칭
    var matchGrade = true;
    if (gradeVal !== 'ALL') {
      matchGrade = bookGradeMatches(b.grade, gradeVal);
    }
    if (!matchGrade) return false;

    // 3. 상단 도서 검색어 매칭 (도서명, 도서 관리 코드, ISBN 넘버, 저자, 출판사, 세부태그, 시리즈, 등록처 학원명, '본사' 지원)
    var normQuery = query ? query.replace(/^(코드|도서코드|관리코드|isbn)\s*[:：]?\s*/i, '').trim() : '';
    var compactQuery = normQuery ? normQuery.replace(/[-\s]/g, '') : '';
    var coverIsbnMatch = String(b.cover || b.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i);
    var bIsbnRaw = String(b.isbn || b.isbn13 || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').toLowerCase();
    var bIsbnCompact = bIsbnRaw.replace(/[-\s]/g, '');
    var bIdLower = String(b.id || '').toLowerCase();
    var bBookNoLower = String(b.bookNo || '').toLowerCase();
    var bTagsStr = Array.isArray(b.tags) ? b.tags.join(' ').toLowerCase() : String(b.tags || '').toLowerCase();

    var matchQuery = !normQuery ||
      (b.title && b.title.toLowerCase().indexOf(normQuery) !== -1) ||
      (b.author && b.author.toLowerCase().indexOf(normQuery) !== -1) ||
      (b.publisher && b.publisher.toLowerCase().indexOf(normQuery) !== -1) ||
      (b.detailTag && String(b.detailTag).toLowerCase().indexOf(normQuery) !== -1) ||
      (b.themeTag && String(b.themeTag).toLowerCase().indexOf(normQuery) !== -1) ||
      (bTagsStr && bTagsStr.indexOf(normQuery) !== -1) ||
      (b.series && String(b.series).toLowerCase().indexOf(normQuery) !== -1) ||
      (bIdLower && bIdLower.indexOf(normQuery) !== -1) ||
      (bBookNoLower && bBookNoLower.indexOf(normQuery) !== -1) ||
      (bIsbnRaw && bIsbnRaw.indexOf(normQuery) !== -1) ||
      (compactQuery.length >= 2 && (
        bIdLower.replace(/[-\s]/g, '').indexOf(compactQuery) !== -1 ||
        bBookNoLower.replace(/[-\s]/g, '').indexOf(compactQuery) !== -1 ||
        bIsbnCompact.indexOf(compactQuery) !== -1
      )) ||
      (b.academyName && b.academyName.toLowerCase().indexOf(normQuery) !== -1) ||
      (isHqBook && ('본사'.indexOf(normQuery) !== -1 || '본사 직속'.indexOf(normQuery) !== -1));

    if (!matchQuery) return false;

    // 4. 등록일 기간 매칭
    if (dateStartVal || dateEndVal) {
      var bDate = String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10);
      if (dateStartVal && (!bDate || bDate < dateStartVal)) return false;
      if (dateEndVal && (!bDate || bDate > dateEndVal)) return false;
    }

    return true;
  });

  // 정렬 적용
  // 사용자 요구사항: "보유 순, 도서 번호순(내림차순)" -> DEFAULT
  filtered.sort(function(a, b) {
    if (sortVal === 'DEFAULT') {
      // 1순위: 보유 여부 (보유 도서 우선)
      var aOwned = (a.isOwned === true) ? 1 : 0;
      var bOwned = (b.isOwned === true) ? 1 : 0;
      if (aOwned !== bOwned) {
        return bOwned - aOwned;
      }
      // 2순위: 도서 번호 내림차순 (예: KC900003 > FA000001)
      var idA = String(a.id || a.bookNo || '');
      var idB = String(b.id || b.bookNo || '');
      return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
    } else if (sortVal === 'ID_DESC') {
      var idA = String(a.id || a.bookNo || '');
      var idB = String(b.id || b.bookNo || '');
      return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
    } else if (sortVal === 'ID_ASC') {
      var idA = String(a.id || a.bookNo || '');
      var idB = String(b.id || b.bookNo || '');
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
    } else if (sortVal === 'DATE_DESC') {
      var da = a.createdAt || a.date || a.regDate || '';
      var db = b.createdAt || b.date || b.regDate || '';
      if (da && db && da !== db) {
        return String(db).localeCompare(String(da));
      }
      var idA = String(a.id || a.bookNo || '');
      var idB = String(b.id || b.bookNo || '');
      return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
    } else if (sortVal === 'DATE_ASC') {
      var da = a.createdAt || a.date || a.regDate || '';
      var db = b.createdAt || b.date || b.regDate || '';
      if (da && db && da !== db) {
        return String(da).localeCompare(String(db));
      }
      var idA = String(a.id || a.bookNo || '');
      var idB = String(b.id || b.bookNo || '');
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
    } else if (sortVal === 'TITLE_ASC') {
      return a.title.localeCompare(b.title, 'ko');
    } else if (sortVal === 'GRADE_ASC') {
      return (a.grade || '').localeCompare(b.grade || '', 'ko');
    }
    return 0;
  });

  currentAcademyFilteredBooks = filtered;

  // 30개 단위 페이징 슬라이싱
  var total = filtered.length;

  // ✕ 버튼 및 활성 검색 배지 상태 동기화
  var rawInputVal = (document.getElementById('searchAcadBookInput') ? document.getElementById('searchAcadBookInput').value : '').trim();
  var clearBtn = document.getElementById("btnAcadBookSearchClear");
  if (clearBtn) clearBtn.style.display = rawInputVal.length > 0 ? "inline-flex" : "none";
  var badgeEl = document.getElementById("acadBookSearchActiveBadge");
  if (badgeEl) {
    if (query) {
      badgeEl.style.display = "inline-flex";
      var displayQ = query.length > 25 ? query.substring(0, 25) + '...' : query;
      badgeEl.innerHTML = '<span class="badge-search-active"><i class="fa-solid fa-magnifying-glass mr-1"></i>"' + displayQ + '" 검색 결과 ' + total.toLocaleString() + '권 <span class="badge-clear-link" onclick="clearAcadBookSearch()" title="검색 필터 해제">✕ 검색 해제</span></span>';
    } else {
      badgeEl.style.display = "none";
      badgeEl.innerHTML = "";
    }
  }

  var totalPages = Math.ceil(total / academyBookPageSize) || 1;
  if (academyBookCurrentPage < 1) academyBookCurrentPage = 1;
  if (academyBookCurrentPage > totalPages) academyBookCurrentPage = totalPages;

  var startIdx = (academyBookCurrentPage - 1) * academyBookPageSize;
  var pagedList = filtered.slice(startIdx, startIdx + academyBookPageSize);

  renderAcademyBookTable(pagedList, total, startIdx);
  renderAcademyBookPagination(total, academyBookCurrentPage, totalPages);
}

// -------------------------------------------------------------
// 도서 권장학년 문자열("초등 5학년", "초등 1~2학년", "중등 전학년" 등)을
// 개별 학년 목록으로 풀어 선택한 학년이 포함되는지 판별 (문자열 포함 비교로는 범위 표기를 놓침)
// -------------------------------------------------------------
function bookGradeMatches(bookGrade, selected) {
  if (!selected || selected === 'ALL') return true;
  var text = String(bookGrade || '').trim();
  if (!text) return false;

  // 1. 유치부 (유아, 유치, 유치부, 미취학 등 포함)
  if (selected === '유치부' || selected === '미취학') {
    return /미취학|유아|유치/i.test(text);
  }

  // 2. 초등 / 중등(중학교) 단일 학년 매칭
  var m = selected.match(/^(초등|중등|중학교)\s*(\d)학년$/);
  if (!m) return text.indexOf(selected) !== -1;

  var isTargetMiddle = (m[1] === '중등' || m[1] === '중학교');
  var num = parseInt(m[2], 10);

  // 해당 학교급(초등/중등) 표기가 있는 부분만 분리해 검사
  var parts = text.split(/[,\/]/);
  return parts.some(function(part) {
    var p = part.trim();
    if (!p) return false;

    var isMiddle = p.indexOf('중등') !== -1 || p.indexOf('중학교') !== -1 || /^중\d/.test(p) || p === '중학';
    var isElem = p.indexOf('초등') !== -1 || /^초\d/.test(p) || p === '초등';

    if (isTargetMiddle && !isMiddle) return false;
    if (!isTargetMiddle && !isElem) return false;

    // '전학년' 또는 '중학교/중등' 전체 표기인 경우
    if (p.indexOf('전학년') !== -1 || (isTargetMiddle && (p === '중학교' || p === '중등' || p === '중학'))) {
      return true;
    }

    // 범위 표기 (예: 1~2, 1-2, 1~3, 5~6)
    var range = p.match(/(\d)\s*[~\-]\s*(\d)/);
    if (range) {
      var min = parseInt(range[1], 10);
      var max = parseInt(range[2], 10);
      return num >= min && num <= max;
    }

    // 단일 학년 표기 (예: 초1, 초등 1학년)
    var single = p.match(/(\d)/);
    return !!single && parseInt(single[1], 10) === num;
  });
}

// -------------------------------------------------------------
// 도서 등록 권한 판별: 내가(우리 학원이) 직접 등록한 도서인지 검증
// -------------------------------------------------------------
function isBookCreatedByMyAcademy(b) {
  if (!b) return false;
  // 1. 본사 공식 도서는 편집 불가
  if (!b.creatorType || b.creatorType === 'HQ' || (b.academyName && b.academyName.includes('본사'))) {
    return false;
  }
  // 2. 내가 직접 등록한 도서 플래그 확인
  if (b.isMyCreation === true) return true;

  // 3. 현재 로그인한 학원 정보 대조
  var curAcadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name) ? currentAcademyInfo.name : '';
  var curAcadId = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.id) ? currentAcademyInfo.id : '';

  if (curAcadId && b.academyId === curAcadId) return true;
  if (curAcadName && b.academyName === curAcadName) return true;

  // 4. 로컬스토리지에 저장된 내가 등록한 도서 ID 목록 대조
  try {
    var key = 'NANO_MY_CREATED_BOOKS_' + (curAcadId || 'DEFAULT');
    var raw = localStorage.getItem(key);
    if (raw) {
      var arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.indexOf(b.id) !== -1) return true;
    }
  } catch(e) {}

  return false;
}

// 신규 도서 등록 시 내 학원 도서로 영구 기록
function markBookAsMyCreation(bookId) {
  var curAcadId = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.id) ? currentAcademyInfo.id : 'DEFAULT';
  var key = 'NANO_MY_CREATED_BOOKS_' + curAcadId;
  try {
    var arr = JSON.parse(localStorage.getItem(key) || '[]');
    if (arr.indexOf(bookId) === -1) {
      arr.push(bookId);
      localStorage.setItem(key, JSON.stringify(arr));
    }
  } catch(e) {}
}

// 다른 가맹점 또는 본사 도서 편집 시도 시 안내 토스트
function showCannotEditNotice(typeStr) {
  showAcademyToast((typeStr || '다른 가맹점에서 등록한 도서') + '는 편집할 수 없습니다. (내가 등록한 도서만 수정 가능)');
}

// 도서 테이블 렌더링 (No. 내림차순, 보유 여부 토글, 내가 올린 도서만 편집 가능)
function renderAcademyBookTable(data, totalCount, startIdx) {
  if (!data) {
    filterAcademyBooks(true);
    return;
  }
  var list = data;
  var tbody = document.getElementById('academyBookTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  var total = (typeof totalCount === 'number') ? totalCount : list.length;
  var countBadge = document.getElementById('acadBookTableTotalCount');
  if (countBadge) countBadge.innerText = total;
  var baseIdx = (typeof startIdx === 'number') ? startIdx : 0;

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="14" class="text-center py-5 text-muted">일치하는 도서가 없습니다.</td></tr>';
    return;
  }

  list.forEach(function(b, idx) {
    var tr = document.createElement('tr');
    if (b.id === lastAddedBookId) {
      tr.className = 'row-highlight-new';
    }

    // 전체 도서 수 기준 No. 내림차순 넘버링 (예: 500, 499, ... 1)
    var numDesc = total - (baseIdx + idx);

    // 보유 여부 컬럼 (기본: 미보유, 클릭 시 토글)
    var isOwned = (b.isOwned === true);
    var ownershipBtn = isOwned
      ? `<button type="button" class="btn btn-xs btn-success font-weight-bold" onclick="toggleBookOwnership('${b.id}')" title="클릭하여 '미보유'로 변경" style="font-size: 11px; padding: 2.5px 8px; border-radius: 6px; box-shadow: 0 1px 3px rgba(34,197,94,0.3);">
           <i class="fa-solid fa-check mr-1"></i>보유
         </button>`
      : `<button type="button" class="btn btn-xs btn-outline-secondary font-weight-bold" onclick="toggleBookOwnership('${b.id}')" title="클릭하여 '보유'로 변경" style="font-size: 11px; padding: 2.5px 8px; border-radius: 6px; background: #fff;">
           미보유
         </button>`;

    var coverImg = normalizeBookCoverUrl(b.cover);
    
    // 나노시트 단독 버튼 (실제 등록/열람 가능한 나노시트가 존재하는 도서만 버튼 표시, 없는 도서는 버튼 숨김)
    var isSheetAvailable = checkBookHasAvailableSheet(b);
    var pdfBtn = isSheetAvailable
      ? `<button type="button" class="btn-sheet-action btn-sheet-nanosheet w-100" onclick="openContentPdfModal('${b.id}')" title="나노시트 목록 보기 및 열기" style="padding: 3px 8px; font-size: 11.5px;">
           <i class="fa-solid fa-file-pdf mr-1" style="font-size: 11px;"></i>나노시트
         </button>`
      : `<span style="color: #cbd5e1; font-size: 12px;" title="등록된 나노시트(PDF)가 없습니다. 우측 [나노시트]에서 등록할 수 있습니다.">-</span>`;

    // 등록처 뱃지 및 내가 올린 도서 여부 판정 (나노 본사 vs 정답이 있는 독서 본사 구분)
    var isJdHq = b.ownerBrand === 'JD' || String(b.academyId || '').toUpperCase() === 'JD-HQ' || /정답이\s*있는\s*독서|정독\s*본사/.test(String(b.academyName || '').trim());
    var isHq = !isJdHq && (!b.creatorType || b.creatorType === 'HQ' || /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(String(b.academyName || '').trim()));
    var isMyBook = isBookCreatedByMyAcademy(b);

    var originBadge = isJdHq
      ? `<span class="badge-soft font-weight-bold" style="background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; white-space: nowrap;" title="정답이 있는 독서 본사"><i class="fa-solid fa-crown mr-1"></i>정답이 있는 독서 본사</span>`
      : (isHq
          ? `<span class="badge-soft badge-soft-warning font-weight-bold" style="white-space: nowrap;" title="나노의 책장 본사"><i class="fa-solid fa-crown mr-1"></i>나노 본사</span>`
          : (isMyBook
              ? `<span class="badge-soft badge-soft-success font-weight-bold" style="white-space: nowrap;" title="${b.academyName || '우리 학원'}"><i class="fa-solid fa-user-pen mr-1"></i>내가 등록</span>`
              : `<span class="badge-soft badge-soft-primary font-weight-bold" style="white-space: nowrap;" title="${b.academyName || '타 가맹점'}"><i class="fa-solid fa-school mr-1"></i>${b.academyName || '타 가맹점'}</span>`
            ));

    // 관리 컬럼: 내가 올린 도서는 '도서 수정', 타 가맹점/본사 도서는 '정보 보기' (읽기 전용 모달 열기)
    var editBtnHtml = isMyBook
      ? `<button type="button" class="btn btn-xs btn-outline-secondary w-100" onclick="openAcademyBookOnlyAddModal('${b.id}')" style="border-radius: 6px; font-size: 11px; padding: 2.5px 6px; font-weight: 600;" title="도서 서지 정보 수정">
           <i class="fa-solid fa-pen-to-square mr-1 text-secondary"></i>도서 수정
         </button>`
      : `<button type="button" class="btn btn-xs btn-outline-info w-100" onclick="openAcademyBookOnlyAddModal('${b.id}')" style="border-radius: 6px; font-size: 11px; padding: 2.5px 6px; font-weight: 600;" title="도서 상세 서지 정보 조회 (읽기 전용)">
           <i class="fa-solid fa-circle-info mr-1 text-info"></i>정보 보기
         </button>`;

    var quizSetCount = getAcademyBookQuizSetCount(b);
    var quizSetTitle = quizSetCount > 0
      ? ('현재 ' + quizSetCount + '세트의 북퀴즈가 등록되어 있습니다 (클릭하여 관리)')
      : '등록된 북퀴즈 세트가 없습니다 (클릭하여 출제)';
    var quizBadgeHtml = buildAcadQuizSetBadgeHtml(quizSetCount);
    var coverIsbnMatch = String(b.cover || b.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i);
    var displayIsbn = String(b.isbn || b.isbn13 || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').trim();
    var rawAuthor = String(b.author || '-').trim() || '-';
    var displayAuthor = rawAuthor.length > 9 ? (rawAuthor.slice(0, 9) + '...') : rawAuthor;
    var safeAuthorTitle = rawAuthor.replace(/"/g, '&quot;');

    tr.innerHTML = 
      `<td class="text-center font-weight-bold text-muted" style="font-size: 12px;">${numDesc}</td>
      <td class="text-center">
        ${ownershipBtn}
      </td>
      <td class="text-center">
        <div class="book-thumb-wrap" onclick="openAcademyBookCoverModal('${b.id || b.bookNo}')" style="cursor: pointer;">
          <img src="${coverImg}" class="book-thumb" alt="" onerror="this.onerror=null; this.src=DEFAULT_BOOK_COVER;">
          <div class="book-thumb-overlay"><i class="fa-solid fa-magnifying-glass-plus"></i></div>
        </div>
      </td>
      <td class="text-center font-weight-bold text-muted" style="line-height: 1.45; white-space: nowrap;">
        <div>코드: ${b.id || b.bookNo || '-'}</div>
        ${displayIsbn ? `<div style="font-size: 10.5px; font-weight: 500; margin-top: 2px;">ISBN: ${displayIsbn}</div>` : ''}
      </td>
      <td>
        <div style="font-weight: 700; font-size: 14.5px; color: var(--text-main); cursor: pointer;" onclick="openAcademyBookOnlyAddModal('${b.id}')" title="클릭하여 도서 상세 정보 보기" class="book-title-hover">${b.title}</div>
        <small class="text-muted">${b.subtitle || '나노 추천 교과 연계 도서'}</small>
      </td>
      <td class="text-center">
        ${originBadge}
      </td>
      <td class="text-center">
        <div style="font-weight: 600; white-space: nowrap;" title="${safeAuthorTitle}">${displayAuthor}</div>
        <small class="text-muted">${b.publisher}</small>
      </td>
      <td class="text-center" style="min-width: 120px; white-space: nowrap;"><span class="badge-soft badge-soft-neutral">${b.category}</span></td>
      <td class="text-center"><span class="badge-soft badge-soft-neutral">${b.grade}</span></td>
      <td class="text-center" style="white-space: nowrap; width: 100px; padding: 6px 8px;">
        ${pdfBtn}
      </td>
      <td class="text-center" style="cursor: pointer; white-space: nowrap;" onclick="openAcademyStandaloneQuizModal('${b.id}')" title="${quizSetTitle}">
        ${quizBadgeHtml}
      </td>
      <td class="text-center font-weight-bold">${b.readCount || '0회'}</td>
      <td class="text-center" style="white-space: nowrap; font-size: 11.5px; color: #64748b; font-weight: 600;">
        ${String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10) || '-'}
      </td>
      <td class="text-center" style="white-space: nowrap;">
        <div class="d-flex flex-column align-items-center justify-content-center" style="gap: 3px;">
          ${editBtnHtml}
          <div style="display: inline-grid; grid-template-columns: repeat(2, 64px); grid-auto-rows: 25px; gap: 3px; justify-content: center; align-items: center;">
            <button type="button" class="btn btn-xs" onclick="openAcademyStandaloneQuizModal('${b.id}')" style="width: 64px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 6px; font-size: 10.5px; padding: 0 3px; font-weight: 700; background: #fffbeb; border: 1px solid #fde68a; color: #b45309; white-space: nowrap; box-sizing: border-box;" title="북퀴즈 문항 세트 관리 및 출제">
              <i class="fa-solid fa-clipboard-question text-warning"></i>퀴즈 관리
            </button>
            <button type="button" class="btn btn-xs" onclick="openAcademySheetManageModal('${b.id}')" style="width: 64px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 6px; font-size: 10.5px; padding: 0 3px; font-weight: 700; background: #fff5f5; border: 1px solid #fecaca; color: #b91c1c; white-space: nowrap; box-sizing: border-box;" title="나노시트(PDF) 업로드·공개설정·삭제">
              <i class="fa-solid fa-file-pdf"></i>나노시트
            </button>
          </div>
        </div>
      </td>`;

    tbody.appendChild(tr);
  });
}

// -------------------------------------------------------------
// 학원 도서 페이지네이션 UI 렌더링 (30개씩 분할 표시)
// -------------------------------------------------------------
function renderAcademyBookPagination(total, page, totalPages) {
  var infoEl = document.getElementById('academyBookPageInfo');
  var pagEl = document.getElementById('academyBookPagination');
  if (!pagEl) return;

  if (total === 0) {
    if (infoEl) infoEl.innerHTML = '검색된 도서가 없습니다.';
    pagEl.innerHTML = '';
    return;
  }

  var startItem = (page - 1) * academyBookPageSize + 1;
  var endItem = Math.min(page * academyBookPageSize, total);
  if (infoEl) {
    infoEl.innerHTML = `<span>총 <strong>${total.toLocaleString()}</strong>권 중 <strong>${startItem.toLocaleString()}–${endItem.toLocaleString()}</strong></span><span class="nano-page-pill">${page} / ${totalPages} 페이지</span>`;
  }

  var html = '';
  // 처음 / 이전 버튼
  html += `<button type="button" class="acad-page-btn is-nav" onclick="goAcademyBookPage(1)" ${page === 1 ? 'disabled' : ''} title="첫 페이지"><i class="fa-solid fa-angles-left"></i></button>`;
  html += `<button type="button" class="acad-page-btn is-nav is-nav-prev" onclick="goAcademyBookPage(${page - 1})" ${page === 1 ? 'disabled' : ''} title="이전 페이지"><i class="fa-solid fa-chevron-left"></i></button>`;

  // 5페이지 단위 페이징 블록
  var blockSize = 5;
  var startPage = Math.floor((page - 1) / blockSize) * blockSize + 1;
  var endPage = Math.min(startPage + blockSize - 1, totalPages);

  for (var p = startPage; p <= endPage; p++) {
    if (p === page) {
      html += `<button type="button" class="acad-page-btn active" aria-current="page">${p}</button>`;
    } else {
      html += `<button type="button" class="acad-page-btn" onclick="goAcademyBookPage(${p})">${p}</button>`;
    }
  }

  // 다음 / 마지막 버튼
  html += `<button type="button" class="acad-page-btn is-nav is-nav-next" onclick="goAcademyBookPage(${page + 1})" ${page === totalPages ? 'disabled' : ''} title="다음 페이지"><i class="fa-solid fa-chevron-right"></i></button>`;
  html += `<button type="button" class="acad-page-btn is-nav" onclick="goAcademyBookPage(${totalPages})" ${page === totalPages ? 'disabled' : ''} title="마지막 페이지"><i class="fa-solid fa-angles-right"></i></button>`;

  pagEl.innerHTML = html;
}

// 학원 도서 특정 페이지로 이동
function goAcademyBookPage(targetPage) {
  if (targetPage < 1) targetPage = 1;
  academyBookCurrentPage = targetPage;
  filterAcademyBooks(true);

  // 테이블 카드 상단으로 부드럽게 스크롤 이동
  var tableEl = document.getElementById('academyBookTableBody');
  if (tableEl) {
    var cardEl = tableEl.closest('.simple-card');
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

// ==============================================================
// 대량 엑셀 업로드 모달 및 다운로드/처리 모듈
// ==============================================================
var selectedBulkBookFile = null;

function openBulkModal() {
  selectedBulkBookFile = null;
  var nameEl = document.getElementById('acadBulkFileNameDisplay');
  if (nameEl) nameEl.innerHTML = '클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭';
  var inputEl = document.getElementById('acadBulkExcelFileInput');
  if (inputEl) inputEl.value = '';

  if (window.jQuery && typeof $('#acadBookExcelModal').modal === 'function') {
    $('#acadBookExcelModal').modal('show');
  } else {
    showModalVanilla('acadBookExcelModal');
  }
}

function handleBulkFileSelect(input) {
  if (!input.files || !input.files[0]) return;
  selectedBulkBookFile = input.files[0];
  var nameEl = document.getElementById('acadBulkFileNameDisplay');
  if (nameEl) {
    nameEl.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-file-excel mr-1"></i>${selectedBulkBookFile.name}</span> (${(selectedBulkBookFile.size / 1024).toFixed(1)} KB)`;
  }
}

// 엑셀 드래그 앤 드롭 영역 호버/이탈 시각 피드백 공통 헬퍼
function handleAcadExcelDragOver(e, zoneEl, activeBorderColor, activeBgColor) {
  e.preventDefault();
  e.stopPropagation();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  if (zoneEl) {
    zoneEl.style.borderColor = activeBorderColor || '#16a34a';
    zoneEl.style.backgroundColor = activeBgColor || '#f0fdf4';
  }
}

function handleAcadExcelDragLeave(e, zoneEl, defaultBorderColor, defaultBgColor) {
  e.preventDefault();
  e.stopPropagation();
  if (zoneEl) {
    zoneEl.style.borderColor = defaultBorderColor || '#cbd5e1';
    zoneEl.style.backgroundColor = defaultBgColor || '#f8fafc';
  }
}

function handleBulkFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  var zoneEl = document.getElementById('acadBookExcelDropZone') || e.currentTarget;
  if (zoneEl) {
    zoneEl.style.borderColor = '#cbd5e1';
    zoneEl.style.backgroundColor = '#f8fafc';
  }
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
    var droppedFile = e.dataTransfer.files[0];
    var ext = String(droppedFile.name || '').split('.').pop().toLowerCase();
    if (['xlsx', 'xls', 'csv'].indexOf(ext) === -1) {
      alert('지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.');
      return;
    }
    selectedBulkBookFile = droppedFile;
    var inputEl = document.getElementById('acadBulkExcelFileInput');
    if (inputEl) {
      try {
        var dt = new DataTransfer();
        dt.items.add(droppedFile);
        inputEl.files = dt.files;
      } catch (err) {}
    }
    var nameEl = document.getElementById('acadBulkFileNameDisplay');
    if (nameEl) {
      nameEl.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-file-excel mr-1"></i>${selectedBulkBookFile.name}</span> (${(selectedBulkBookFile.size / 1024).toFixed(1)} KB)`;
    }
  }
}

// 샘플 엑셀(XLSX) 양식 다운로드
function downloadAcadBookSampleExcel() {
  var fileName = "나노의책장_개편_책등록_양식_v1.xlsx";
  var filePath = "resources/" + encodeURIComponent(fileName);

  fetch(filePath)
    .then(function(res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    })
    .then(function(blob) {
      var blobUrl = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function() { URL.revokeObjectURL(blobUrl); }, 1000);
    })
    .catch(function() {
      var a = document.createElement("a");
      a.href = filePath;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

  if (typeof showAcademyToast === 'function') {
    showAcademyToast('표준 도서 등록 엑셀 양식(' + fileName + ') 다운로드가 시작되었습니다.');
  }
}

// 학원 도서 콘텐츠 전체 목록 엑셀(CSV) 다운로드 기능
// ------------------------------------------
function exportAcademyBooksToExcel() {
  if (typeof syncAcademyBooksState === 'function') syncAcademyBooksState();
  var booksToExport = (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList) && academyBookList.length > 0)
    ? academyBookList
    : ((typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) ? window.MIGRATED_BOOKS : []);

  if (!booksToExport || booksToExport.length === 0) {
    showAcademyToast('다운로드할 도서 콘텐츠 데이터가 없습니다.');
    return;
  }

  // 표준 CSV 헤더 컬럼 (마스터와 100% 동일한 서식 체계)
  var headers = [
    "도서코드(ID)",
    "ISBN",
    "도서명",
    "시리즈",
    "저자",
    "출판사",
    "출판년도",
    "추천학년",
    "도서분류",
    "주제분류태그",
    "소속학원(HQ/가맹점)",
    "북퀴즈세트",
    "나노시트활동지",
    "공개여부",
    "등록일자",
    "보유 여부"
  ];

  var escapeCsv = function(val) {
    if (val === null || val === undefined) return '""';
    var str = String(val).replace(/"/g, '""');
    return '"' + str + '"';
  };

  // 날짜 형식 변환: YYYY-MM-DD (년월일) 까지만 안전 추출
  var formatBookDate = function(rawDate) {
    if (!rawDate) return "";
    var str = String(rawDate).trim();
    var match = str.match(/^(\d{4}[-/.]\d{2}[-/.]\d{2})/);
    if (match) {
      return match[1].replace(/[/.]/g, "-");
    }
    return str.slice(0, 10);
  };

  // 도서 주제 분류 태그(테마 태그) 추출 헬퍼 (세부 태그가 아닌 '주제 분류 태그 선택'의 테마)
  var getThemeTag = function(b) {
    if (!b) return "";
    if (b.themeTag && typeof b.themeTag === 'string' && b.themeTag.trim()) {
      var t = b.themeTag.trim();
      return t.indexOf('#') === 0 ? t : ('#' + t);
    }
    if (b.subject && typeof b.subject === 'string' && b.subject.trim()) {
      var s = b.subject.trim();
      return s.indexOf('#') === 0 ? s : ('#' + s);
    }
    var themes = (typeof themeList !== 'undefined' && Array.isArray(themeList)) ? themeList : ((typeof window !== 'undefined' && Array.isArray(window.NANO_SERVER_THEMES)) ? window.NANO_SERVER_THEMES : []);
    if (themes.length > 0) {
      for (var i = 0; i < themes.length; i++) {
        var th = themes[i];
        var cleanTh = String(th.tag || th.title || "").replace(/^#/, "").trim().toLowerCase();
        if (!cleanTh) continue;
        if (Array.isArray(b.tags)) {
          for (var j = 0; j < b.tags.length; j++) {
            var tg = b.tags[j];
            var cleanTg = String(tg || "").replace(/^#/, "").trim().toLowerCase();
            if (cleanTg === cleanTh) return th.tag ? (th.tag.indexOf('#') === 0 ? th.tag : ('#' + th.tag)) : ('#' + cleanTh);
          }
        }
        if (b.category && String(b.category).toLowerCase().indexOf(cleanTh) !== -1) {
          return th.tag ? (th.tag.indexOf('#') === 0 ? th.tag : ('#' + th.tag)) : ('#' + cleanTh);
        }
      }
    }
    if (Array.isArray(b.tags) && b.tags.length > 0 && typeof b.tags[0] === 'string') {
      var first = b.tags[0].trim();
      if (first.indexOf('#') === 0) return first;
    }
    if (b.category && typeof b.category === 'string' && !/^[A-Z]$/.test(b.category.trim())) {
      var c = b.category.trim();
      return c.indexOf('#') === 0 ? c : ('#' + c);
    }
    return "";
  };

  // 북퀴즈 등록 세트 수 산출 헬퍼 (몇 곳에서 등록했는지 기준)
  var getQuizSetCount = function(b) {
    if (!b) return '0';
    var cnt = typeof getBookQuizSetCount === 'function'
      ? getBookQuizSetCount(b)
      : getAcademyBookQuizSetCount(b);
    return cnt > 0 ? (cnt + 'Set') : '0';
  };

  // 도서 ISBN 추출 헬퍼 (13자리 숫자 유지)
  var getIsbn = function(b) {
    if (!b) return "";
    if (b.isbn && String(b.isbn).trim()) return String(b.isbn).trim();
    if (b.isbn13 && String(b.isbn13).trim()) return String(b.isbn13).trim();
    if (b.cover && typeof b.cover === 'string') {
      var m = b.cover.match(/\/(\d{10,13})\.(jpg|png|webp)/i);
      if (m && m[1]) return m[1];
    }
    return "";
  };

  var rows = booksToExport.map(function(b) {
    var isHq = !b.academyId || b.academyId === "HQ" || b.creatorType === "HQ";
    var academyName = b.academyName || (isHq ? "본사 직속(HQ)" : "가맹 학원");
    var quizSetDisplay = getQuizSetCount(b);
    var hasSheet = (b.hasSheet || b.sheet) ? "유" : "무";
    var isPublic = b.isPublic !== "N" ? "공개" : "비공개";
    var pubYear = b.pubYear || b.year || "";
    var themeTag = getThemeTag(b);
    var isbnVal = getIsbn(b);
    var dateVal = formatBookDate(b.createdAt || b.date || b.regDate || "");

    // ISBN은 엑셀에서 숫자로 인식하여 지수 변환(9.79119E+12)되는 것을 방지하기 위해 ="ISBN" 텍스트 수식 포맷 사용
    var isbnCell = isbnVal ? ('="' + isbnVal + '"') : '""';

    return [
      escapeCsv(b.id || b.bookNo || ""),
      isbnCell,
      escapeCsv(b.title),
      escapeCsv(b.series || ""),
      escapeCsv(b.author || ""),
      escapeCsv(b.publisher || ""),
      escapeCsv(pubYear),
      escapeCsv(b.grade || ""),
      escapeCsv(b.category || ""),
      escapeCsv(themeTag),
      escapeCsv(academyName),
      escapeCsv(quizSetDisplay),
      escapeCsv(hasSheet),
      escapeCsv(isPublic),
      escapeCsv(dateVal),
      escapeCsv(b.isOwned ? "Y" : "N")
    ].join(",");
  });

  // UTF-8 BOM(\uFEFF)을 추가하여 엑셀에서 열었을 때 한글이 깨지지 않도록 보장
  var csvContent = "\uFEFF" + [headers.map(function(h) { return '"' + h + '"'; }).join(","), rows.join("\r\n")].join("\r\n");
  var blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  var today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = "도서 콘텐츠 목록 (" + today + ").csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showAcademyToast("도서 콘텐츠 전체 " + booksToExport.length + "권이 엑셀(CSV)로 성공적으로 다운로드되었습니다.");
}

// ==============================================================
// 보유도서 엑셀/CSV 일괄 등록·해제 기능 (도서코드 + 보유 여부 Y/N만 판별)
// ==============================================================
var pendingOwnedBookUploadState = null;

function openAcadOwnedBookExcelModal() {
  pendingOwnedBookUploadState = null;
  var fileInput = document.getElementById('acadOwnedBookFileInput');
  if (fileInput) fileInput.value = '';
  var nameEl = document.getElementById('acadOwnedBookFileNameDisplay');
  if (nameEl) nameEl.innerText = '클릭하여 엑셀/CSV 파일 선택 또는 드래그 앤 드롭';
  var previewBox = document.getElementById('acadOwnedBookPreviewBox');
  if (previewBox) {
    previewBox.style.display = 'none';
    previewBox.innerHTML = '';
  }
  var execBtn = document.getElementById('btnExecuteOwnedBookUpload');
  if (execBtn) {
    execBtn.disabled = true;
    execBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>보유도서 일괄 적용';
  }
  if (window.jQuery && typeof $('#acadOwnedBookExcelModal').modal === 'function') {
    $('#acadOwnedBookExcelModal').modal({ backdrop: true, show: true });
  } else if (typeof showModalVanilla === 'function') {
    showModalVanilla('acadOwnedBookExcelModal');
  }
}

function handleAcadOwnedBookFileDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  var dz = document.getElementById('acadOwnedBookDropZone');
  if (dz) {
    dz.style.borderColor = '#99d5cc';
    dz.style.backgroundColor = '#ffffff';
  }
  var files = event.dataTransfer && event.dataTransfer.files;
  if (files && files.length > 0) {
    processAcadOwnedBookFile(files[0]);
  }
}

function handleAcadOwnedBookFileSelect(inputEl) {
  if (!inputEl || !inputEl.files || inputEl.files.length === 0) return;
  processAcadOwnedBookFile(inputEl.files[0]);
}

// RFC-4180 CSV 파서 (UTF-8 BOM, 따옴표 내 쉼표, CRLF, 엑셀 ="..." 수식 셀 안전 처리)
function parseOwnedCsvTextToMatrix(text) {
  var src = String(text || '').replace(/^\uFEFF/, '');
  var rows = [];
  var row = [];
  var cell = '';
  var inQuotes = false;

  for (var i = 0; i < src.length; i++) {
    var ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        if (src[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function escapeOwnedHtml(val) {
  return String(val == null ? '' : val).replace(/[&<>"']/g, function(ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function cleanOwnedCellText(val) {
  var s = String(val == null ? '' : val).trim();
  // 엑셀에서 ="FA000001" 형태로 저장된 텍스트 수식 해제
  var formulaMatch = s.match(/^="([\s\S]*)"$/);
  if (formulaMatch) s = formulaMatch[1].trim();
  return s;
}

function parseOwnedBookMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { error: '엑셀/CSV 파일에 헤더와 데이터 행이 없습니다.' };
  }

  var headerRowIdx = -1;
  var codeColIdx = -1;
  var ownedColIdx = -1;
  var maxScan = Math.min(5, matrix.length);

  for (var r = 0; r < maxScan; r++) {
    var cols = Array.isArray(matrix[r]) ? matrix[r] : [];
    var foundCode = -1;
    var foundOwned = -1;
    for (var c = 0; c < cols.length; c++) {
      var norm = cleanOwnedCellText(cols[c]).replace(/\s+/g, '').toLowerCase();
      if (foundCode === -1 && (/도서코드|도서관리코드|bookno|^id$/.test(norm))) {
        foundCode = c;
      }
      if (foundOwned === -1 && (/보유여부|보유도서|^보유$|^owned$/.test(norm))) {
        foundOwned = c;
      }
    }
    if (foundCode !== -1 && foundOwned !== -1) {
      headerRowIdx = r;
      codeColIdx = foundCode;
      ownedColIdx = foundOwned;
      break;
    }
  }

  if (headerRowIdx === -1 || codeColIdx === -1 || ownedColIdx === -1) {
    return {
      error: "'도서코드(ID)' 컬럼과 '보유 여부' 컬럼을 찾을 수 없습니다. [도서 목록 양식 다운로드] 파일의 양식을 사용해 주세요."
    };
  }

  var decisionMap = new Map();
  var totalRows = 0;
  var keepCount = 0;
  var invalidValues = [];

  for (var i = headerRowIdx + 1; i < matrix.length; i++) {
    var row = Array.isArray(matrix[i]) ? matrix[i] : [];
    var code = cleanOwnedCellText(row[codeColIdx]);
    if (!code) continue;
    totalRows++;

    var rawFlag = cleanOwnedCellText(row[ownedColIdx]).toUpperCase();
    // 보유 여부가 빈칸이면 기존 시스템 상태 그대로 유지
    if (!rawFlag) {
      keepCount++;
      continue;
    }
    if (rawFlag === 'Y' || rawFlag === 'N') {
      decisionMap.set(code, rawFlag);
    } else {
      invalidValues.push({ rowNo: i + 1, code: code, val: rawFlag });
    }
  }

  var changeRows = [];
  var addCount = 0;
  var removeCount = 0;
  decisionMap.forEach(function(flag, code) {
    changeRows.push({ bookCode: code, owned: flag });
    if (flag === 'Y') addCount++;
    else removeCount++;
  });

  return {
    totalRows: totalRows,
    addCount: addCount,
    removeCount: removeCount,
    keepCount: keepCount,
    invalidValues: invalidValues,
    changeRows: changeRows
  };
}

function processAcadOwnedBookFile(file) {
  var ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['csv', 'xlsx', 'xls'].indexOf(ext) === -1) {
    showAcademyToast('지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.');
    return;
  }

  var nameEl = document.getElementById('acadOwnedBookFileNameDisplay');
  if (nameEl) nameEl.innerHTML = '<span style="color:#0f766e;"><i class="fa-solid fa-file-excel mr-1"></i>' + escapeOwnedHtml(file.name) + '</span>';

  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var matrix = null;
      var buf = e.target.result;
      if (ext === 'csv') {
        var bytes = new Uint8Array(buf);
        var text = '';
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch (_) {
          text = new TextDecoder('euc-kr').decode(bytes);
        }
        matrix = parseOwnedCsvTextToMatrix(text);
      } else {
        if (typeof XLSX === 'undefined') {
          throw new Error('엑셀 파서(XLSX)가 로드되지 않았습니다. CSV 형식으로 저장해 업로드해 주세요.');
        }
        var wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
        var firstSheet = wb.Sheets[wb.SheetNames[0]];
        matrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
      }

      var parsed = parseOwnedBookMatrix(matrix);
      var previewBox = document.getElementById('acadOwnedBookPreviewBox');
      var execBtn = document.getElementById('btnExecuteOwnedBookUpload');

      if (parsed.error) {
        pendingOwnedBookUploadState = null;
        if (previewBox) {
          previewBox.style.display = 'block';
          previewBox.innerHTML = '<div class="text-danger font-weight-bold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>' + escapeOwnedHtml(parsed.error) + '</div>';
        }
        if (execBtn) execBtn.disabled = true;
        return;
      }

      pendingOwnedBookUploadState = parsed;
      var invalidNotice = parsed.invalidValues.length > 0
        ? '<div class="mt-2 text-danger" style="font-size:11.5px;"><i class="fa-solid fa-circle-exclamation mr-1"></i>Y/N 외 잘못된 입력 <strong>' + parsed.invalidValues.length + '건</strong>은 무시되고 기존 상태를 유지합니다. (예: ' + escapeOwnedHtml(parsed.invalidValues.slice(0, 3).map(function(x) { return x.rowNo + '행(' + x.val + ')'; }).join(', ')) + ')</div>'
        : '';

      if (previewBox) {
        previewBox.style.display = 'block';
        previewBox.innerHTML =
          '<div class="font-weight-bold text-dark mb-2"><i class="fa-solid fa-magnifying-glass-chart mr-1" style="color:#0d9488;"></i>업로드 파일 분석 결과</div>' +
          '<div class="d-flex flex-wrap" style="gap:8px;">' +
            '<span class="badge badge-light border px-2 py-1" style="font-size:12px;">전체 도서 행 <strong>' + parsed.totalRows + '건</strong></span>' +
            '<span class="badge badge-success px-2 py-1" style="font-size:12px;">보유 등록(Y) <strong>' + parsed.addCount + '건</strong></span>' +
            '<span class="badge badge-secondary px-2 py-1" style="font-size:12px;">미보유 해제(N) <strong>' + parsed.removeCount + '건</strong></span>' +
            '<span class="badge badge-info px-2 py-1" style="font-size:12px;">기존 유지(빈칸) <strong>' + parsed.keepCount + '건</strong></span>' +
          '</div>' +
          invalidNotice +
          (parsed.changeRows.length === 0 ? '<div class="mt-2 text-muted" style="font-size:11.5px;">Y 또는 N이 입력된 행이 없어 반영할 변경 사항이 없습니다.</div>' : '') +
          '<div id="acadOwnedBookErrorAlert" class="mt-2 p-2 rounded" style="display:none; background:#fef2f2; border:1px solid #fecaca; color:#b91c1c; font-size:12px;"></div>';
      }
      if (execBtn) {
        execBtn.disabled = parsed.changeRows.length === 0;
        execBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>보유도서 일괄 적용';
      }
    } catch (err) {
      pendingOwnedBookUploadState = null;
      showAcademyToast('파일 분석 실패: ' + (err && err.message ? err.message : '알 수 없는 오류'));
    }
  };
  reader.readAsArrayBuffer(file);
}

async function executeAcadOwnedBookUpload() {
  if (!pendingOwnedBookUploadState || !pendingOwnedBookUploadState.changeRows || pendingOwnedBookUploadState.changeRows.length === 0) {
    showAcademyToast('먼저 Y 또는 N 값이 입력된 엑셀/CSV 파일을 선택해 주세요.');
    return;
  }

  var errAlert = document.getElementById('acadOwnedBookErrorAlert');
  if (errAlert) {
    errAlert.style.display = 'none';
    errAlert.innerHTML = '';
  }

  var execBtn = document.getElementById('btnExecuteOwnedBookUpload');
  if (execBtn) {
    execBtn.disabled = true;
    execBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>보유도서 반영 중...';
  }

  var rows = pendingOwnedBookUploadState.changeRows;
  var keepCount = pendingOwnedBookUploadState.keepCount || 0;

  try {
    var addedCount = 0;
    var removedCount = 0;
    var notFoundCount = 0;
    var notFoundSample = [];

    if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.bulkSyncOwnedBooks === 'function') {
      var res = await NanoPortal.bulkSyncOwnedBooks(rows, currentAcademyInfo && currentAcademyInfo.id);
      addedCount = Number(res.addedCount || 0);
      removedCount = Number(res.removedCount || 0);
      var notFoundArr = Array.isArray(res.notFoundCodes) ? res.notFoundCodes : [];
      notFoundCount = notFoundArr.length;
      notFoundSample = notFoundArr.slice(0, 3);

      // 서버에서 반환된 최신 보유 도서 매핑으로 로컬 상태·토글 레코드 즉시 동기화
      var ownedRecordMap = {};
      var ownedCodeSet = new Set();
      var ownedServerIdSet = new Set();
      (res.ownedItems || []).forEach(function(it) {
        if (it.book && it.book.bookNo) {
          ownedRecordMap[it.book.bookNo] = it.id;
          ownedCodeSet.add(String(it.book.bookNo).toUpperCase());
        }
        if (it.bookId) {
          ownedRecordMap[it.bookId] = it.id;
          ownedServerIdSet.add(String(it.bookId));
        }
      });
      window.NANO_SERVER_OWNED_RECORDS = ownedRecordMap;

      (academyBookList || []).forEach(function(b) {
        var codeUpper = String(b.id || b.bookNo || '').toUpperCase();
        var sId = String(b.serverId || '');
        b.isOwned = ownedCodeSet.has(codeUpper) || (sId ? ownedServerIdSet.has(sId) : false);
      });
    } else {
      var localMap = new Map();
      rows.forEach(function(r) {
        localMap.set(String(r.bookCode).toUpperCase(), r.owned);
      });
      var matchedCodes = new Set();
      (academyBookList || []).forEach(function(b) {
        var key = String(b.id || b.bookNo || '').toUpperCase();
        if (localMap.has(key)) {
          var flag = localMap.get(key);
          b.isOwned = (flag === 'Y');
          matchedCodes.add(key);
          if (flag === 'Y') addedCount++;
          else removedCount++;
        }
      });
      notFoundCount = localMap.size - matchedCodes.size;
    }

    if (typeof saveCustomAcademyBooks === 'function') saveCustomAcademyBooks(academyBookList);
    if (typeof updateOwnedBookCountBadge === 'function') updateOwnedBookCountBadge();
    if (typeof filterAcademyBooks === 'function') filterAcademyBooks(true);

    if (window.jQuery && typeof $('#acadOwnedBookExcelModal').modal === 'function') {
      $('#acadOwnedBookExcelModal').modal('hide');
    } else if (typeof hideModalVanilla === 'function') {
      hideModalVanilla('acadOwnedBookExcelModal');
    }

    var notFoundPart = notFoundCount > 0
      ? ' · 미일치 코드 ' + notFoundCount + '건' + (notFoundSample.length > 0 ? '(예: ' + notFoundSample.join(', ') + ')' : '')
      : '';
    var msg = '보유도서 일괄 반영 완료! (보유 등록 ' + addedCount + '건 · 미보유 해제 ' + removedCount + '건' + (keepCount > 0 ? ' · 기존 유지 ' + keepCount + '건' : '') + notFoundPart + ')';
    showAcademyToast(msg);
  } catch (error) {
    var reason = (error && error.message) ? error.message : '서버 요청 처리 중 알 수 없는 오류가 발생했습니다.';
    if (errAlert) {
      errAlert.style.display = 'block';
      errAlert.innerHTML = '<i class="fa-solid fa-triangle-exclamation mr-1"></i><strong>보유도서 일괄 반영 실패 사유:</strong> ' + escapeOwnedHtml(reason);
    }
    showAcademyToast('보유도서 일괄 반영 실패: ' + reason, 'error');
    if (execBtn) {
      execBtn.disabled = false;
      execBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>보유도서 일괄 적용';
    }
  }
}

// ==============================================================
// 공통 엑셀/CSV 파서 및 도서·북퀴즈 대량 등록 실행 모듈 (본사 관리자와 동일 규격)
// ==============================================================
var ACAD_THINK_PROMPTS_7_PRESETS = [
  "주인공이 옆에 있다면 하고 싶은 이야기를 적어주세요.",
  "이 책을 읽고 가장 많이 떠오른 내 주변의 사람은 누구이며 그 이유는 무엇인가요?",
  "이야기는 끝났지만, 그 이후 어떤 일이 벌어졌는 지 상상해서 이야기를 만들어주세요.",
  "기억나는 장면이나 문장을 적어보세요.",
  "이 책에서 얻은 교훈이 있다면?",
  "가장 기억에 남는 등장인물은 누구이며 그 이유는 무엇인가요?",
  "이 책을 친구에게 추천한다면, 뭐라고 소개하고 싶은가요?"
];

// RFC 4180 호환 다중행 CSV 파서 (쌍따옴표 내 쉼표, 큰따옴표 이스케이프 "", 줄바꿈 처리)
function parseAcadRobustCSV(text) {
  var clean = String(text || '').replace(/^\uFEFF/, '');
  var rows = [];
  var curRow = [];
  var curCell = '';
  var inQuotes = false;

  for (var i = 0; i < clean.length; i++) {
    var c = clean[i];
    var next = clean[i + 1];

    if (c === '"') {
      if (inQuotes && next === '"') {
        curCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      curRow.push(curCell.trim());
      curCell = '';
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') i++;
      curRow.push(curCell.trim());
      if (curRow.some(function(cell) { return cell.length > 0; })) {
        rows.push(curRow);
      }
      curRow = [];
      curCell = '';
    } else {
      curCell += c;
    }
  }

  curRow.push(curCell.trim());
  if (curRow.some(function(cell) { return cell.length > 0; })) {
    rows.push(curRow);
  }
  return rows;
}

// 업로드된 파일(.csv / .xlsx / .xls)을 2차원 배열로 안전 변환
function parseAcadSpreadsheetFileToRows(file) {
  return new Promise(function(resolve, reject) {
    var ext = String(file.name || '').split('.').pop().toLowerCase();
    var reader = new FileReader();

    if (ext === 'csv') {
      reader.onload = function(e) {
        try {
          resolve(parseAcadRobustCSV(e.target.result));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsText(file, 'UTF-8');
    } else if (ext === 'xlsx' || ext === 'xls') {
      if (typeof XLSX === 'undefined') {
        reject(new Error('엑셀 파싱 라이브러리가 아직 로드되지 않았습니다. 잠시 후 다시 시도하거나 CSV 파일을 이용해주세요.'));
        return;
      }
      reader.onload = function(e) {
        try {
          var data = new Uint8Array(e.target.result);
          var workbook = XLSX.read(data, { type: 'array' });
          // 시트가 두 개 있는데, '입력' 시트만 읽음
          var targetSheetName = workbook.SheetNames.find(function(name) { return name.trim() === '입력'; }) || workbook.SheetNames[0];
          var worksheet = workbook.Sheets[targetSheetName];
          if (!worksheet) {
            reject(new Error("엑셀 파일 내에서 '입력' 시트를 찾을 수 없습니다."));
            return;
          }
          var rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
          resolve(rows);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    } else {
      reject(new Error('지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.'));
    }
  });
}

// ISBN 정제 헬퍼 (엑셀 수식 ="978..." 및 하이픈/공백 제거, 13자리 우선 추출)
function sanitizeAcadIsbnString(raw) {
  if (raw === null || raw === undefined) return '';
  var s = String(raw).trim().replace(/^="?|"?$/g, '');
  var tokens = s.split(/[\s,/|]+/).map(function(t) { return t.replace(/[^0-9Xx]/g, ''); }).filter(Boolean);
  var isbn13 = tokens.find(function(t) { return t.length === 13; });
  if (isbn13) return isbn13;
  var isbn10 = tokens.find(function(t) { return t.length === 10; });
  if (isbn10) return isbn10;
  var digits = s.replace(/[^0-9Xx]/g, '');
  return (digits.length === 10 || digits.length === 13) ? digits : '';
}

// 생각 담기 코드(1~7, 0, 직접입력) 해석 헬퍼
function resolveAcadThinkInsertValue(rawVal) {
  if (rawVal === null || rawVal === undefined) return '';
  var s = String(rawVal).trim();
  if (!s || s === '0' || s === '없음' || s.toUpperCase() === 'NONE') return '';
  var codeNum = parseInt(s, 10);
  if (String(codeNum) === s && codeNum >= 1 && codeNum <= 7) {
    return ACAD_THINK_PROMPTS_7_PRESETS[codeNum - 1];
  }
  return s;
}

// 카카오 API에 저자 배열이 비어 있는 신간 도서용 서버 보조 저자 조회 헬퍼 (Yes24/알라딘 → 역자 순 폴백)
async function resolveAcadMissingIsbnAuthor(isbn, doc) {
  if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.lookupIsbnAuthor === 'function') {
    try {
      var fallback = await NanoPortal.lookupIsbnAuthor(isbn);
      if (fallback && typeof fallback.author === 'string' && fallback.author.trim()) {
        return fallback.author.trim();
      }
    } catch (_) {}
  }
  if (doc && Array.isArray(doc.translators) && doc.translators.length > 0) {
    return doc.translators.join(', ');
  }
  return '';
}

// 카카오 도서 검색 비동기 헬퍼 (대량 등록 전용)
async function fetchAcadKakaoBookMetadata(isbn) {
  if (!isbn) return null;
  var kakaoApiKey = '11d75cc8189f15ddf547b5538827d04d';
  var apiUrl = 'https://dapi.kakao.com/v3/search/book?target=isbn&query=' + encodeURIComponent(isbn);
  try {
    var res = await fetch(apiUrl, {
      method: 'GET',
      headers: { 'Authorization': 'KakaoAK ' + kakaoApiKey }
    });
    if (!res.ok) return null;
    var data = await res.json();
    if (data && Array.isArray(data.documents) && data.documents.length > 0) {
      var doc = data.documents[0];
      var hasAuthors = Array.isArray(doc.authors)
        ? doc.authors.some(function(a) { return Boolean(String(a || '').trim()); })
        : Boolean(String(doc.authors || '').trim());
      if (!hasAuthors) {
        var fallbackAuthor = await resolveAcadMissingIsbnAuthor(isbn, doc);
        if (fallbackAuthor) doc.authors = [fallbackAuthor];
      }
      return doc;
    }
  } catch (err) {
    console.warn('Kakao book fetch failed for ISBN ' + isbn, err);
  }
  return null;
}

// 학원 대량 등록용 고유 도서 관리 코드(KA300001 규격) 채번 헬퍼
function generateNextAcadBookCode(cat1Val, cat2Val, gradeVal, reservedSet) {
  var c2Code = 'K';
  if (cat2Val && (cat2Val.indexOf('외서') !== -1 || cat2Val === 'F')) c2Code = 'F';
  else if (cat2Val && (cat2Val.indexOf('구분') !== -1 || cat2Val === 'N')) c2Code = 'N';

  var c1Code = 'A';
  if (cat1Val && (cat1Val.indexOf('인물') !== -1 || cat1Val.indexOf('위인') !== -1 || cat1Val === 'B')) c1Code = 'B';
  else if (cat1Val && (cat1Val.indexOf('비문학') !== -1 || cat1Val.indexOf('정보') !== -1 || cat1Val === 'C')) c1Code = 'C';

  var gCode = '3';
  var gStr = String(gradeVal || '');
  if (gStr.indexOf('유치') !== -1 || gStr.indexOf('미취학') !== -1) gCode = '0';
  else if (gStr.indexOf('중등 1') !== -1 || gStr.indexOf('중1') !== -1) gCode = '7';
  else if (gStr.indexOf('중등 2') !== -1 || gStr.indexOf('중2') !== -1) gCode = '8';
  else if (gStr.indexOf('중등 3') !== -1 || gStr.indexOf('중3') !== -1) gCode = '9';
  else {
    var gm = gStr.match(/([1-6])/);
    if (gm) gCode = gm[1];
  }

  var prefix = c2Code + c1Code + gCode;
  var maxSeq = 0;

  var allBooks = (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList)) ? academyBookList : [];
  allBooks.forEach(function(b) {
    var code = String((b && (b.bookNo || b.id)) || '');
    if (code.indexOf(prefix) === 0) {
      var num = parseInt(code.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });

  if (reservedSet) {
    reservedSet.forEach(function(code) {
      if (code.indexOf(prefix) === 0) {
        var num = parseInt(code.slice(prefix.length), 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    });
  }

  var candidate = prefix + String(maxSeq + 1).padStart(5, '0');
  while (reservedSet && reservedSet.has(candidate)) {
    maxSeq++;
    candidate = prefix + String(maxSeq + 1).padStart(5, '0');
  }
  if (reservedSet) reservedSet.add(candidate);
  return candidate;
}

// 유효한 주제분류태그 검증 헬퍼 ('참고' 시트 및 시스템 테마 기준)
function isAllowedAcadTheme(rawTheme) {
  if (!rawTheme) return false;
  var clean = String(rawTheme).replace(/^#/, '').trim().toLowerCase();
  if (!clean) return false;

  var validThemeList = [
    '인간', '생활', '자연', '생물', '기술', '과학', '역사', '이야기',
    '건강', '음식', '요리', '학습', '수학', '기타', '사회', '철학', '예술', '문화', '환경', '감정'
  ];
  for (var i = 0; i < validThemeList.length; i++) {
    if (validThemeList[i].toLowerCase() === clean) return true;
  }

  var themes = (typeof themeList !== 'undefined' && Array.isArray(themeList)) ? themeList :
    ((typeof window !== 'undefined' && Array.isArray(window.NANO_SERVER_THEMES)) ? window.NANO_SERVER_THEMES : []);
  for (var j = 0; j < themes.length; j++) {
    var th = themes[j];
    if (!th) continue;
    var tTitle = String(th.title || '').replace(/^#/, '').trim().toLowerCase();
    var tTag = String(th.tag || '').replace(/^#/, '').trim().toLowerCase();
    if (tTitle === clean || tTag === clean) return true;
  }
  return false;
}

// 이미 등록된 ISBN인지 확인하는 헬퍼 (학원 라이브러리 기준)
function findExistingAcademyBookByIsbn(cleanIsbn) {
  if (!cleanIsbn) return null;
  var allBooks = (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList)) ? academyBookList : [];
  var found = allBooks.find(function(b) {
    return b && b.isbn && sanitizeAcadIsbnString(b.isbn) === cleanIsbn;
  });
  if (found) return found;
  if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
    var found2 = window.MIGRATED_BOOKS.find(function(b) {
      return b && b.isbn && sanitizeAcadIsbnString(b.isbn) === cleanIsbn && (b.registered || b.isMyAcademy || b.academyId);
    });
    if (found2) return found2;
  }
  return null;
}

// 엑셀 도서 등록 시 '나노시트' 컬럼에 입력된 파일명(확장자 포함)이 R2 서버에 존재하는지 일괄 조회하는 헬퍼
async function resolveAcadNanoSheetFiles(fileNames) {
  var unique = Array.from(new Set(
    (Array.isArray(fileNames) ? fileNames : [])
      .map(function(n) { return String(n || '').trim(); })
      .filter(function(n) { return n && n !== '-' && n !== '0' && n !== '없음'; })
  ));
  var resolvedMap = {};
  if (unique.length === 0) return resolvedMap;

  // 1) 서버 API(/api/files resolve-sheets)를 통한 R2 버킷 실시간 조회
  try {
    var apiRes = null;
    if (typeof window !== 'undefined' && window.NanoPortal && typeof NanoPortal.api === 'function') {
      apiRes = await NanoPortal.api('/api/files', {
        scope: 'media',
        operation: 'resolve-sheets',
        fileNames: unique
      }, 20000);
    } else if (typeof fetch === 'function') {
      var resp = await fetch('/api/files', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'media', operation: 'resolve-sheets', fileNames: unique })
      });
      if (resp.ok) apiRes = await resp.json();
    }
    if (apiRes && apiRes.items) {
      Object.keys(apiRes.items).forEach(function(k) {
        if (apiRes.items[k] && apiRes.items[k].exists && apiRes.items[k].publicUrl) {
          resolvedMap[k] = apiRes.items[k].publicUrl;
        }
      });
    }
  } catch (e) {
    console.warn('[resolveAcadNanoSheetFiles] /api/files R2 조회 폴백:', e);
  }

  // 2) 미확인 항목에 대해 AVAILABLE_SHEETS 및 R2 공개 CDN HEAD 요청 폴백 확인
  var availSet = new Set(
    (typeof window !== 'undefined' && Array.isArray(window.AVAILABLE_SHEETS))
      ? window.AVAILABLE_SHEETS.map(function(s) { return String(s || '').trim(); })
      : []
  );

  for (var i = 0; i < unique.length; i++) {
    var rawName = unique[i];
    if (resolvedMap[rawName]) continue;
    var cleanInput = rawName.replace(/^\/+/, '').trim();
    var baseName = (cleanInput.split('/').pop() || cleanInput).trim();
    if (!baseName || !/\.[A-Za-z0-9]{2,5}$/.test(baseName)) continue;

    if (availSet.has(baseName)) {
      resolvedMap[rawName] = 'https://media.nanosbook.co.kr/upload/book/' + encodeURIComponent(baseName);
      continue;
    }

    if (typeof fetch === 'function') {
      var candidateUrls = [
        'https://media.nanosbook.co.kr/upload/book/' + encodeURIComponent(baseName),
        'https://media.nanosbook.co.kr/' + encodeURIComponent(baseName),
        'upload/book/' + encodeURIComponent(baseName)
      ];
      for (var c = 0; c < candidateUrls.length; c++) {
        try {
          var headResp = await fetch(candidateUrls[c], { method: 'HEAD', cache: 'no-store' });
          if (headResp && headResp.ok) {
            resolvedMap[rawName] = candidateUrls[c];
            break;
          }
        } catch (headErr) {}
      }
    }
  }

  return resolvedMap;
}

// 대량 엑셀 도서 일괄 등록 실행
async function executeBulkBookUpload() {
  var inputEl = document.getElementById('acadBulkExcelFileInput');
  var file = selectedBulkBookFile || (inputEl && inputEl.files && inputEl.files[0]) || null;
  if (!file) {
    alert('업로드할 엑셀/CSV 파일을 먼저 선택해주세요.');
    return;
  }

  var fileName = file.name;
  var progressEl = document.getElementById('acadBulkFileNameDisplay');
  var btnEl = document.getElementById('btnExecuteBulkUpload');
  if (btnEl) btnEl.disabled = true;

  try {
    var rawRows = await parseAcadSpreadsheetFileToRows(file);
    if (!rawRows || rawRows.length < 2) {
      alert('등록할 도서 데이터 행이 존재하지 않습니다. (헤더만 있거나 빈 파일)');
      if (btnEl) btnEl.disabled = false;
      return;
    }

    // 헤더 행 및 실제 데이터 시작 행 판별 (신규 양식은 1행:설명, 2행:헤더, 3행부터 데이터)
    var headerRowIndex = 1;
    var startRowIndex = 2;

    var row0Str = (rawRows[0] || []).map(function(c) { return String(c || '').toLowerCase(); }).join(',');
    var row1Str = (rawRows[1] || []).map(function(c) { return String(c || '').toLowerCase(); }).join(',');

    if (row1Str.indexOf('isbn') !== -1) {
      headerRowIndex = 1;
      startRowIndex = 2; // 3행부터 시작
    } else if (row0Str.indexOf('isbn') !== -1) {
      headerRowIndex = 0;
      startRowIndex = 1; // 1행 헤더 양식인 경우 2행부터
    }

    var headerRow = rawRows[headerRowIndex] || [];
    var colMap = {
      isbn: -1,
      theme: -1,
      detail1: -1,
      detail2: -1,
      detail3: -1,
      detail4: -1,
      detail5: -1,
      awards: -1,
      thinkExtract: -1,
      thinkInsert: -1
    };

    headerRow.forEach(function(h, idx) {
      var text = String(h || '').replace(/[\s_\-()（）[\]/]/g, '').toLowerCase();
      if (text.indexOf('isbn') !== -1) colMap.isbn = idx;
      else if (text.indexOf('주제분류') !== -1 || text.indexOf('주제명') !== -1) colMap.theme = idx;
      else if (text.indexOf('세부태그1') !== -1) colMap.detail1 = idx;
      else if (text.indexOf('세부태그2') !== -1) colMap.detail2 = idx;
      else if (text.indexOf('세부태그3') !== -1) colMap.detail3 = idx;
      else if (text.indexOf('세부태그4') !== -1) colMap.detail4 = idx;
      else if (text.indexOf('세부태그5') !== -1) colMap.detail5 = idx;
      else if (text.indexOf('어워드') !== -1 || text.indexOf('추천') !== -1) colMap.awards = idx;
      else if (text.indexOf('생각꺼내기') !== -1) colMap.thinkExtract = idx;
      else if (text.indexOf('생각담기') !== -1) colMap.thinkInsert = idx;
    });

    // 기본 위치 fallback (C열~L열)
    if (colMap.isbn === -1) colMap.isbn = 2;
    if (colMap.theme === -1) colMap.theme = 3;
    if (colMap.detail1 === -1) colMap.detail1 = 4;
    if (colMap.detail2 === -1) colMap.detail2 = 5;
    if (colMap.detail3 === -1) colMap.detail3 = 6;
    if (colMap.detail4 === -1) colMap.detail4 = 7;
    if (colMap.detail5 === -1) colMap.detail5 = 8;
    if (colMap.awards === -1) colMap.awards = 9;
    if (colMap.thinkExtract === -1) colMap.thinkExtract = 10;
    if (colMap.thinkInsert === -1) colMap.thinkInsert = 11;

    var parsedRows = [];
    var validationErrors = [];
    var seenIsbnInFile = new Set();

    for (var i = startRowIndex; i < rawRows.length; i++) {
      var row = rawRows[i];
      var rowNum = i + 1; // 1-based 행 번호

      var rawIsbn = String(row[colMap.isbn] ?? '').trim();
      var rawTheme = String(row[colMap.theme] ?? '').trim();
      var detail1 = String(row[colMap.detail1] ?? '').trim();
      var detail2 = String(row[colMap.detail2] ?? '').trim();
      var detail3 = String(row[colMap.detail3] ?? '').trim();
      var detail4 = String(row[colMap.detail4] ?? '').trim();
      var detail5 = String(row[colMap.detail5] ?? '').trim();
      var awards = String(row[colMap.awards] ?? '').trim();
      var thinkExtract = String(row[colMap.thinkExtract] ?? '').trim();
      var rawThinkInsert = String(row[colMap.thinkInsert] ?? '').trim();

      // 순번, 책제목 무시 및 전체 비어있는 템플릿 빈 행 skip
      var hasAnyData = rawIsbn || rawTheme || detail1 || detail2 || detail3 || detail4 || detail5 || awards || thinkExtract || rawThinkInsert;
      if (!hasAnyData) {
        continue;
      }

      // 1. ISBN 필수 및 형식 검증
      if (!rawIsbn) {
        validationErrors.push('[' + rowNum + '행] ISBN이 비어있습니다. (필수 입력 항목)');
        continue;
      }
      var cleanIsbn = sanitizeAcadIsbnString(rawIsbn);
      if (!cleanIsbn || (cleanIsbn.length !== 10 && cleanIsbn.length !== 13)) {
        validationErrors.push('[' + rowNum + '행] 유효하지 않은 ISBN 넘버입니다. (입력값: \'' + rawIsbn + '\'): 10자리 또는 13자리 숫자로 입력해주세요.');
        continue;
      }

      // 2. 파일 내 ISBN 중복 검증
      if (seenIsbnInFile.has(cleanIsbn)) {
        validationErrors.push('[' + rowNum + '행] 업로드 파일 내에 중복된 ISBN이 존재합니다. (ISBN: ' + cleanIsbn + ')');
        continue;
      }
      seenIsbnInFile.add(cleanIsbn);

      // 3. 기존에 이미 등록되어 있는 ISBN 넘버 검증
      var existingBook = findExistingAcademyBookByIsbn(cleanIsbn);
      if (existingBook) {
        var existingTitle = existingBook.title || '등록 도서';
        validationErrors.push('[' + rowNum + '행] 이미 등록되어 있는 ISBN 넘버입니다. (ISBN: ' + cleanIsbn + ', 도서명: \'' + existingTitle + '\')');
        continue;
      }

      // 4. 주제분류태그(필수) 검증
      if (!rawTheme) {
        validationErrors.push('[' + rowNum + '행: ISBN ' + cleanIsbn + '] 주제분류태그가 비어있습니다. (필수 입력 항목)');
        continue;
      }
      var cleanTheme = rawTheme.replace(/^#/, '').trim();
      if (!isAllowedAcadTheme(cleanTheme)) {
        validationErrors.push('[' + rowNum + '행: ISBN ' + cleanIsbn + '] 유효하지 않은 주제분류태그입니다. (입력값: \'' + rawTheme + '\'): \'참고\' 시트의 표준 주제명(인간, 생활, 자연, 생물, 기술, 과학, 역사, 이야기, 건강, 음식, 학습, 수학, 기타 등)을 입력해주세요.');
        continue;
      }

      // 5. 생각담기(필수) 검증 (1~7 코드, 직접 입력, 또는 0/없음 필수 입력)
      if (!rawThinkInsert) {
        validationErrors.push('[' + rowNum + '행: ISBN ' + cleanIsbn + '] 생각담기가 비어있습니다. (필수 입력 항목: 1~7 코드, 직접 입력 또는 0 입력)');
        continue;
      }

      var themeTag = '#' + cleanTheme;
      var detailList = [detail1, detail2, detail3, detail4, detail5]
        .filter(function(t) { return t && t.length > 0; })
        .map(function(t) { return t.indexOf('#') === 0 ? t : ('#' + t); });
      var detailTag = detailList.join(' ');
      var thinkInsert = resolveAcadThinkInsertValue(rawThinkInsert);

      parsedRows.push({
        isNew: true,
        isbn: cleanIsbn,
        themeTag: themeTag,
        detailTag: detailTag,
        detailList: detailList,
        awards: awards,
        thinkExtract: thinkExtract,
        thinkInsert: thinkInsert,
        rowNum: rowNum
      });
    }

    if (validationErrors.length > 0) {
      var errorMsg = '[엑셀 도서 등록 검증 오류]\n총 ' + validationErrors.length + '건의 규격 오류가 발견되어 도서 등록이 중단되었습니다.\n엑셀 파일 내용을 확인 후 수정하여 다시 업로드해주세요.\n\n' +
        validationErrors.slice(0, 8).join('\n\n') +
        (validationErrors.length > 8 ? '\n\n... 외 ' + (validationErrors.length - 8) + '건 추가 오류' : '');
      alert(errorMsg);
      if (btnEl) btnEl.disabled = false;
      return;
    }

    if (parsedRows.length === 0) {
      alert('등록 가능한 유효 도서 데이터 행이 없습니다. (3행부터 작성된 도서 데이터를 확인해주세요.)');
      if (btnEl) btnEl.disabled = false;
      return;
    }

    var acadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name) ? currentAcademyInfo.name : '우리 학원';
    var acadId = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.id) ? currentAcademyInfo.id : 'MY_ACAD';
    var reservedCodes = new Set();
    var finalBooks = [];
    var skippedDuplicates = 0;

    for (var idx = 0; idx < parsedRows.length; idx++) {
      var item = parsedRows[idx];
      if (progressEl) {
        progressEl.innerHTML = '<span class="text-primary font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>[' + (idx + 1) + '/' + parsedRows.length + '] ISBN(' + (item.isbn || item.title) + ') 도서 정보 자동 수집 중...</span>';
      }

      if (item.isNew) {
        var existingByIsbn = (Array.isArray(academyBookList) ? academyBookList : []).find(function(b) {
          return b && b.isbn && sanitizeAcadIsbnString(b.isbn) === item.isbn;
        });

        var matchedLocal = existingByIsbn;
        if (!matchedLocal && typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
          matchedLocal = window.MIGRATED_BOOKS.find(function(b) {
            return b && b.isbn && sanitizeAcadIsbnString(b.isbn) === item.isbn;
          });
        }

        // 운영 서버에 이미 동일 ISBN 도서가 등록되어 있는 경우 중복 생성 방지
        if (existingByIsbn && window.NanoPortal && NanoPortal.remote && existingByIsbn.serverId) {
          skippedDuplicates++;
          continue;
        }

        var doc = matchedLocal ? null : await fetchAcadKakaoBookMetadata(item.isbn);
        var bTitle = '';
        var bAuthor = '작자 미상';
        var bPub = '출판사 미상';
        var bCover = 'upload/banner/banner_reading_king.jpg';
        var bSynopsis = '';
        var bCat1 = '소설';
        var bCat2 = (item.isbn.indexOf('97889') === 0 || item.isbn.indexOf('97911') === 0) ? '국내서' : '외서';
        var bGrade = '초등 3학년';
        var bSeries = '단권';
        var bIsSingle = true;

        if (matchedLocal) {
          bTitle = matchedLocal.title || '';
          bAuthor = matchedLocal.author || bAuthor;
          bPub = matchedLocal.publisher || matchedLocal.pub || bPub;
          bCover = matchedLocal.cover || matchedLocal.coverUrl || bCover;
          bSynopsis = matchedLocal.synopsis || matchedLocal.description || '';
          bCat1 = matchedLocal.cat1 || bCat1;
          bCat2 = matchedLocal.cat2 || bCat2;
          bGrade = matchedLocal.grade || bGrade;
          bSeries = matchedLocal.series || bSeries;
          bIsSingle = matchedLocal.isSingle !== false;
        } else if (doc) {
          bTitle = doc.title || '';
          bAuthor = Array.isArray(doc.authors) && doc.authors.length > 0 ? doc.authors.join(', ') : (doc.authors || bAuthor);
          bPub = doc.publisher || bPub;
          if (doc.thumbnail) {
            bCover = doc.thumbnail.indexOf('R120x174') !== -1 ? doc.thumbnail.replace('R120x174', 'R300x0') : doc.thumbnail;
          }
          bSynopsis = doc.contents || '';
        } else {
          bTitle = '신규 등록 도서 (ISBN: ' + item.isbn + ')';
        }

        var isNonfiction = (bCat1.indexOf('비문학') !== -1 || bCat1 === 'C');
        var newBookId = generateNextAcadBookCode(bCat1, bCat2, bGrade, reservedCodes);
        var tags = [item.themeTag].concat(item.detailList || []);

        finalBooks.push({
          id: newBookId,
          bookNo: newBookId,
          isbn: item.isbn,
          title: bTitle,
          subtitle: bSeries && bSeries !== '단권' ? bSeries : '학원 등록 도서',
          author: bAuthor,
          publisher: bPub,
          pub: bPub,
          grade: bGrade,
          cat1: bCat1,
          cat2: bCat2,
          category: (bCat2 === '외서' ? 'F' : 'K') + ' / ' + item.themeTag.replace(/^#/, ''),
          series: bSeries,
          isSingle: bIsSingle,
          themeTag: item.themeTag,
          tags: tags,
          detailTag: item.detailTag,
          awards: item.awards || '',
          thinkExtract: item.thinkExtract || '',
          thinkInsert: item.thinkInsert || '',
          synopsis: bSynopsis,
          description: bSynopsis,
          cover: bCover,
          coverUrl: bCover,
          sheet: false,
          hasSheet: false,
          isPublic: 'Y',
          creatorType: 'ACADEMY',
          academyName: acadName,
          academyId: acadId,
          isMyCreation: true,
          isOwned: false,
          hasQuiz: false,
          quizSetCount: 0,
          quizStatus: '미등록',
          readCount: '0회',
          createdAt: new Date().toISOString()
        });
      } else {
        var legBookId = generateNextAcadBookCode(item.cat1, item.cat2, item.grade, reservedCodes);
        finalBooks.push({
          id: legBookId,
          bookNo: legBookId,
          isbn: item.isbn || '',
          title: item.title,
          subtitle: item.series && item.series !== '단권' ? item.series : '학원 등록 도서',
          author: item.author,
          publisher: item.publisher,
          pub: item.publisher,
          grade: item.grade,
          cat1: item.cat1,
          cat2: item.cat2,
          category: item.cat1 || '문학',
          series: item.series,
          isSingle: !item.series || item.series === '단권',
          themeTag: '#이야기',
          tags: ['#이야기'],
          detailTag: '',
          awards: '',
          thinkExtract: '',
          thinkInsert: '',
          synopsis: '',
          description: '',
          cover: 'upload/banner/banner_reading_king.jpg',
          coverUrl: 'upload/banner/banner_reading_king.jpg',
          isPublic: 'Y',
          creatorType: 'ACADEMY',
          academyName: acadName,
          academyId: acadId,
          isMyCreation: true,
          isOwned: false,
          hasQuiz: false,
          quizSetCount: 0,
          quizStatus: '미등록',
          readCount: '0회',
          createdAt: new Date().toISOString()
        });
      }
    }

    if (finalBooks.length === 0 && skippedDuplicates > 0) {
      alert('업로드하신 파일의 모든 도서(' + skippedDuplicates + '권)가 이미 라이브러리에 등록되어 있습니다.');
      return;
    }

    // 운영 서버 연동 시 백엔드 DB에 실제 도서 저장
    if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.saveBook === 'function') {
      var savedServerBooks = [];
      var serverErrors = [];
      for (var sIdx = 0; sIdx < finalBooks.length; sIdx++) {
        var targetBook = finalBooks[sIdx];
        if (progressEl) {
          progressEl.innerHTML = '<span class="text-success font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>[' + (sIdx + 1) + '/' + finalBooks.length + '] 서버 DB 저장 중: ' + targetBook.title + '</span>';
        }
        try {
          await NanoPortal.saveBook(targetBook);
          savedServerBooks.push(targetBook);
        } catch (saveErr) {
          console.error('도서 서버 저장 실패:', targetBook.title, saveErr);
          serverErrors.push('[' + targetBook.title + '] ' + (saveErr.message || '저장 실패'));
        }
      }
      if (savedServerBooks.length === 0 && serverErrors.length > 0) {
        alert('[도서 일괄 서버 저장 오류]\n' + serverErrors.slice(0, 5).join('\n'));
        return;
      }
      finalBooks = savedServerBooks;
    }

    for (var k = finalBooks.length - 1; k >= 0; k--) {
      var nb = finalBooks[k];
      academyBookList.unshift(nb);
      if (typeof markBookAsMyCreation === 'function') markBookAsMyCreation(nb.id);
      if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
        window.MIGRATED_BOOKS.unshift(nb);
      }
    }

    if (typeof saveCustomAcademyBooks === 'function') saveCustomAcademyBooks(academyBookList);
    filterAcademyBooks();

    selectedBulkBookFile = null;
    if (inputEl) inputEl.value = '';
    if (progressEl) progressEl.innerHTML = '클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭';

    if (window.jQuery && typeof $('#acadBookExcelModal').modal === 'function') {
      $('#acadBookExcelModal').modal('hide');
    } else {
      hideModalVanilla('acadBookExcelModal');
    }

    var dupNote = skippedDuplicates > 0 ? ' (기등록 중복 ' + skippedDuplicates + '권 제외)' : '';
    showAcademyToast('[' + fileName + '] 총 ' + finalBooks.length + '권의 도서가 ISBN 자동 채우기와 함께 등록되었습니다!' + dupNote);
  } catch (err) {
    console.error('대량 도서 업로드 오류:', err);
    alert('파일을 읽고 처리하는 중 오류가 발생했습니다: ' + (err.message || err));
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

// ==============================================================
// 학원 관리자 엑셀 대량 북퀴즈 등록 모달 & 샘플 다운로드 & 일괄 업로드
// ==============================================================
var selectedBulkQuizFile = null;

function openAcadQuizExcelModal() {
  selectedBulkQuizFile = null;
  var nameEl = document.getElementById('acadQuizExcelFileName');
  if (nameEl) nameEl.innerHTML = '클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭';
  var fileInp = document.getElementById('acadQuizExcelFileInput');
  if (fileInp) fileInp.value = '';

  if (window.jQuery && typeof $('#acadQuizExcelModal').modal === 'function') {
    $('#acadQuizExcelModal').modal('show');
  } else {
    showModalVanilla('acadQuizExcelModal');
  }
}

function handleAcadQuizExcelFileSelect(input) {
  if (!input.files || !input.files[0]) return;
  selectedBulkQuizFile = input.files[0];
  var el = document.getElementById('acadQuizExcelFileName');
  if (el) {
    el.innerHTML = '<span class="text-warning font-weight-bold" style="color: #d97706 !important;"><i class="fa-solid fa-file-excel mr-1"></i>' +
      selectedBulkQuizFile.name + ' (' + Math.max(1, Math.round(selectedBulkQuizFile.size / 1024)) + 'KB)</span>';
  }
}

function handleAcadQuizExcelFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  var zoneEl = document.getElementById('acadQuizExcelDropZone') || e.currentTarget;
  if (zoneEl) {
    zoneEl.style.borderColor = '#f59e0b';
    zoneEl.style.backgroundColor = '#fffdfa';
  }
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
    var droppedFile = e.dataTransfer.files[0];
    var ext = String(droppedFile.name || '').split('.').pop().toLowerCase();
    if (['xlsx', 'xls', 'csv'].indexOf(ext) === -1) {
      alert('지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.');
      return;
    }
    selectedBulkQuizFile = droppedFile;
    var inputEl = document.getElementById('acadQuizExcelFileInput');
    if (inputEl) {
      try {
        var dt = new DataTransfer();
        dt.items.add(droppedFile);
        inputEl.files = dt.files;
      } catch (err) {}
    }
    var el = document.getElementById('acadQuizExcelFileName');
    if (el) {
      el.innerHTML = '<span class="text-warning font-weight-bold" style="color: #d97706 !important;"><i class="fa-solid fa-file-excel mr-1"></i>' +
        selectedBulkQuizFile.name + ' (' + Math.max(1, Math.round(selectedBulkQuizFile.size / 1024)) + 'KB)</span>';
    }
  }
}

// 북퀴즈 엑셀 헤더 유연 인식 (본사 마스터와 100% 동일 규격)
function parseAcadQuizHeaderIndices(headerRow) {
  var map = {
    bookNo: -1,
    title: -1,
    questionNo: -1,
    quizType: -1,
    question: -1,
    opt1: -1,
    opt2: -1,
    opt3: -1,
    opt4: -1,
    opt5: -1,
    ans: -1,
    similarAns: -1,
    isPublic: -1,
    hint: -1,
    score: -1
  };

  headerRow.forEach(function(col, idx) {
    if (!col) return;
    var s = String(col).toLowerCase().replace(/[\s_\-()（）[\]/]/g, '');

    if (s.indexOf('도서코드') !== -1 || s.indexOf('관리코드') !== -1 || s === 'bookno' || s === 'code' || s === '도서번호') {
      map.bookNo = idx;
    } else if (s.indexOf('도서명') !== -1 || s === '제목' || s === 'booktitle' || s === 'title') {
      map.title = idx;
    } else if (s.indexOf('문항번호') !== -1 || s.indexOf('문제번호') !== -1 || s === '순번' || s === 'no' || s === 'questionno') {
      map.questionNo = idx;
    } else if (s.indexOf('문항유형') !== -1 || s.indexOf('문제유형') !== -1 || s === '유형' || s === 'quiztype' || s === 'type') {
      map.quizType = idx;
    } else if (s.indexOf('문항내용') !== -1 || s.indexOf('질문') !== -1 || s === '문제' || s === '문항' || s === 'question') {
      map.question = idx;
    } else if (s.indexOf('보기1') !== -1 || s.indexOf('선택지1') !== -1 || s === 'opt1' || s === 'option1') {
      map.opt1 = idx;
    } else if (s.indexOf('보기2') !== -1 || s.indexOf('선택지2') !== -1 || s === 'opt2' || s === 'option2') {
      map.opt2 = idx;
    } else if (s.indexOf('보기3') !== -1 || s.indexOf('선택지3') !== -1 || s === 'opt3' || s === 'option3') {
      map.opt3 = idx;
    } else if (s.indexOf('보기4') !== -1 || s.indexOf('선택지4') !== -1 || s === 'opt4' || s === 'option4') {
      map.opt4 = idx;
    } else if (s.indexOf('보기5') !== -1 || s.indexOf('선택지5') !== -1 || s === 'opt5' || s === 'option5') {
      map.opt5 = idx;
    } else if (s.indexOf('유사인정') !== -1 || s.indexOf('유사정답') !== -1 || s.indexOf('인정정답') !== -1 || s.indexOf('similarans') !== -1 || s.indexOf('similaranswer') !== -1 || s.indexOf('similar') !== -1) {
      map.similarAns = idx;
    } else if (s.indexOf('정답') !== -1 || s.indexOf('정답번호') !== -1 || s === '답' || s === 'ans' || s === 'answer' || s === 'correctanswer') {
      map.ans = idx;
    } else if (s.indexOf('공개비공개') !== -1 || s.indexOf('공개여부') !== -1 || s === '공개' || s === 'ispublic' || s === 'public' || s === 'visibility') {
      map.isPublic = idx;
    } else if (s.indexOf('해설') !== -1 || s.indexOf('힌트') !== -1 || s === '설명' || s === 'hint' || s === 'explanation') {
      map.hint = idx;
    } else if (s.indexOf('배점') !== -1 || s === '점수' || s === 'score') {
      map.score = idx;
    }
  });

  return map;
}

// 북퀴즈 정답 정규화 헬퍼 (숫자 1~5, 원문자 ①~⑤, 보기 텍스트 일치 처리)
function normalizeAcadQuizAnswerVal(rawAns, options, isSubjective) {
  if (rawAns === null || rawAns === undefined) return null;
  var s = String(rawAns).trim();
  if (!s) return null;

  if (isSubjective) {
    var parts = s.split(/[,/|]/).map(function(p) { return p.trim(); }).filter(Boolean);
    return parts[0] || s;
  }

  var circleMap = { '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5' };
  if (circleMap[s]) {
    var cNum = Number(circleMap[s]);
    if (cNum >= 1 && cNum <= options.length) return String(cNum);
  }

  var numMatch = s.match(/^[보기\s]*([1-5])[번]?$/);
  if (numMatch) {
    var n = Number(numMatch[1]);
    if (n >= 1 && n <= options.length) return String(n);
  }

  var pureNum = Number(s);
  if (Number.isInteger(pureNum) && pureNum >= 1 && pureNum <= options.length) {
    return String(pureNum);
  }

  var matchIdx = options.findIndex(function(o) { return o.trim() === s; });
  if (matchIdx >= 0) {
    return String(matchIdx + 1);
  }

  return null;
}

// 표준 북퀴즈 개편 서식(XLSX) 다운로드
function downloadAcadQuizExcelTemplate() {
  var fileName = "나노의책장_개편_퀴즈등록_양식_v1.xlsx";
  var filePath = "resources/" + encodeURIComponent(fileName);

  fetch(filePath)
    .then(function(res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    })
    .then(function(blob) {
      var blobUrl = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function() { URL.revokeObjectURL(blobUrl); }, 1000);
    })
    .catch(function() {
      var a = document.createElement("a");
      a.href = filePath;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

  if (typeof showAcademyToast === "function") {
    showAcademyToast("표준 북퀴즈 등록 엑셀 양식(" + fileName + ") 다운로드가 시작되었습니다.");
  }
}

// 학원 관리자 북퀴즈 대량 업로드 실행 핸들러 (개편 서식 v1 대응: 4행부터 데이터, 객관식/주관식, 3~20문항)
async function executeAcadBulkQuizUpload() {
  var fileInput = document.getElementById('acadQuizExcelFileInput');
  var file = selectedBulkQuizFile || (fileInput && fileInput.files && fileInput.files[0]) || null;
  if (!file) {
    alert('업로드할 엑셀/CSV 파일을 먼저 선택해주세요.');
    return;
  }

  var fileName = file.name;
  var ext = String(fileName || '').split('.').pop().toLowerCase();
  if (['csv', 'xlsx', 'xls'].indexOf(ext) === -1) {
    alert('지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.');
    return;
  }

  var btnEl = document.getElementById('btnExecuteAcadBulkQuizUpload');
  var progressEl = document.getElementById('acadQuizExcelFileName');
  if (btnEl) btnEl.disabled = true;

  try {
    var rawRows = await parseAcadSpreadsheetFileToRows(file);
    if (!rawRows || rawRows.length <= 1) {
      alert('등록할 북퀴즈 데이터 행이 존재하지 않습니다. (헤더만 있거나 빈 파일)');
      return;
    }

    // 1. 헤더 행 인덱스 동적 감지 (개편 서식은 3행(인덱스 2), 구 서식은 1행(인덱스 0))
    // 셀 단위로 '도서코드' 및 '문항내용/질문' 컬럼이 독립적으로 존재하는 행을 헤더로 정확히 식별
    var headerRowIdx = -1;
    for (var r = 0; r < Math.min(6, rawRows.length); r++) {
      var row = rawRows[r] || [];
      var hasExactCodeCol = row.some(function(cell) {
        var s = String(cell ?? '').trim().replace(/[\s_\-()（）[\]]/g, '');
        return s === '도서코드' || s === '도서번호' || s === 'bookno' || s === 'code';
      });
      var hasQuestionCol = row.some(function(cell) {
        var s = String(cell ?? '').trim().replace(/[\s_\-()（）[\]]/g, '');
        return s.indexOf('문항내용') !== -1 || s.indexOf('질문') !== -1 || s === 'question';
      });
      if (hasExactCodeCol && hasQuestionCol) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      headerRowIdx = 0;
    }

    var header = rawRows[headerRowIdx];
    var colMap = parseAcadQuizHeaderIndices(header);

    if (colMap.bookNo === -1 || colMap.question === -1 || colMap.ans === -1) {
      alert("[엑셀 서식 헤더 오류]\n필수 컬럼이 인식되지 않았습니다.\n'도서코드', '문항내용(질문)', '정답' 컬럼명이 포함되어 있는지 확인해주세요.");
      return;
    }

    var validationErrors = [];
    var parsedQuestions = [];

    // 도서 매칭 맵 구축 (학원 도서 목록 + 서버 부트스트랩 도서 목록 통합)
    var bookLookup = new Map();
    if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
      window.MIGRATED_BOOKS.forEach(function(b) {
        if (!b) return;
        if (b.bookNo) bookLookup.set(String(b.bookNo).trim().toUpperCase(), b);
        if (b.id) bookLookup.set(String(b.id).trim().toUpperCase(), b);
      });
    }
    if (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList)) {
      academyBookList.forEach(function(b) {
        if (!b) return;
        if (b.bookNo) bookLookup.set(String(b.bookNo).trim().toUpperCase(), b);
        if (b.id) bookLookup.set(String(b.id).trim().toUpperCase(), b);
      });
    }

    // 데이터 행 파싱 (headerRowIdx + 1 부터 시작, 개편 양식은 4행(인덱스 3)부터)
    for (var i = headerRowIdx + 1; i < rawRows.length; i++) {
      var row = rawRows[i];
      var rowNum = i + 1;
      if (!row || !row.some(function(cell) { return String(cell ?? '').trim().length > 0; })) continue;

      var rawBookCode = String(row[colMap.bookNo] ?? '').trim();
      var rawQNo = colMap.questionNo !== -1 ? String(row[colMap.questionNo] ?? '').trim() : '';
      var rawType = colMap.quizType !== -1 ? String(row[colMap.quizType] ?? '').trim() : '';
      var rawQuestion = String(row[colMap.question] ?? '').trim();
      var opt1 = colMap.opt1 !== -1 ? String(row[colMap.opt1] ?? '').trim() : '';
      var opt2 = colMap.opt2 !== -1 ? String(row[colMap.opt2] ?? '').trim() : '';
      var opt3 = colMap.opt3 !== -1 ? String(row[colMap.opt3] ?? '').trim() : '';
      var opt4 = colMap.opt4 !== -1 ? String(row[colMap.opt4] ?? '').trim() : '';
      var opt5 = colMap.opt5 !== -1 ? String(row[colMap.opt5] ?? '').trim() : '';
      var rawAns = String(row[colMap.ans] ?? '').trim();
      var rawSimilarAns = colMap.similarAns !== -1 ? String(row[colMap.similarAns] ?? '').trim() : '';
      var rawIsPublic = colMap.isPublic !== -1 ? String(row[colMap.isPublic] ?? '').trim() : '';
      var hint = colMap.hint !== -1 ? String(row[colMap.hint] ?? '').trim() : '';
      var rawScore = colMap.score !== -1 ? String(row[colMap.score] ?? '').trim() : '';

      // 1. 도서코드 필수 검증
      if (!rawBookCode) {
        validationErrors.push('[' + rowNum + '행] 도서코드가 비어있습니다.');
        continue;
      }

      // 2. 도서 존재 여부 검증
      var matchedBook = bookLookup.get(rawBookCode.toUpperCase());
      if (!matchedBook) {
        validationErrors.push('[' + rowNum + "행] 도서코드 '" + rawBookCode + "'에 해당하는 등록 도서가 없습니다.");
        continue;
      }

      var bookTitle = matchedBook.title || rawBookCode;

      // 3. 문항번호 검증 (1부터 20 사이 정수)
      var questionNo = null;
      if (rawQNo) {
        var numQNo = Number(rawQNo);
        if (isNaN(numQNo) || !Number.isInteger(numQNo) || numQNo < 1 || numQNo > 20) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 문항번호는 1번부터 20번 사이의 정수여야 합니다. (입력값: '" + rawQNo + "')");
          continue;
        }
        questionNo = numQNo;
      } else {
        questionNo = parsedQuestions.filter(function(q) { return q.bookCode.toUpperCase() === rawBookCode.toUpperCase(); }).length + 1;
        if (questionNo > 20) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + '] 문항번호는 최대 20번까지만 등록할 수 있습니다. (현재 계산된 문항순번: ' + questionNo + ')');
          continue;
        }
      }

      // 4. 문항유형 검증 ('객관식' 혹은 '주관식' 둘 중에 하나만 인정)
      if (rawType !== '객관식' && rawType !== '주관식') {
        validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 문항유형은 '객관식' 또는 '주관식' 중 하나여야 합니다. (입력값: '" + (rawType || '미입력') + "')");
        continue;
      }

      // 5. 문항 질문(내용) 필수 검증
      if (!rawQuestion) {
        validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + '] 문항내용(질문)이 비어있습니다.');
        continue;
      }

      // 6. 유형별 상세 검증 (객관식 vs 주관식)
      var finalOptions = [];
      var finalOpt1 = '';
      var finalOpt2 = '';
      var finalOpt3 = '';
      var finalOpt4 = '';
      var finalOpt5 = '';
      var normalizedAns = '';
      var finalSimilarAns = '';
      var finalSimilarAnswers = [];

      if (rawType === '객관식') {
        // 객관식: 보기1~3 필수, 보기4, 보기5 선택
        if (!opt1 || !opt2 || !opt3) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 객관식 문항은 '보기1', '보기2', '보기3'을 필수로 입력해야 합니다.");
          continue;
        }

        finalOpt1 = opt1;
        finalOpt2 = opt2;
        finalOpt3 = opt3;
        finalOpt4 = opt4 || '';
        finalOpt5 = opt5 || '';

        finalOptions = [finalOpt1, finalOpt2, finalOpt3];
        if (finalOpt4) finalOptions.push(finalOpt4);
        if (finalOpt5) finalOptions.push(finalOpt5);

        // 정답 검증: 정답은 번호가 아닌 보기에 있는 값 중 동일한 값
        if (!rawAns) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 객관식 문항의 '정답'이 비어있습니다. 보기(보기1~" + finalOptions.length + ') 중 정답 내용과 동일하게 입력해주세요.');
          continue;
        }

        var matchedIndex = finalOptions.findIndex(function(o) { return o.trim() === rawAns.trim(); });
        if (matchedIndex === -1) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 객관식 '정답'('" + rawAns + "')이 입력된 보기(보기1~" + finalOptions.length + ') 내용과 일치하지 않습니다. 보기 내용과 동일한 값을 입력해주세요.');
          continue;
        }

        normalizedAns = String(matchedIndex + 1);

      } else {
        // 주관식: '보기'를 채우지 않고도 등록되어야 함. '정답'만 들어가 있으면 됨. '보기'에 뭘 채워 넣고 업로드 하더라도 그냥 무시
        finalOptions = [];
        finalOpt1 = '';
        finalOpt2 = '';
        finalOpt3 = '';
        finalOpt4 = '';
        finalOpt5 = '';

        if (!rawAns) {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 주관식 문항은 '정답'을 필수로 입력해야 합니다.");
          continue;
        }

        normalizedAns = rawAns.trim();

        // 유사인정정답(선택): 각 값을 콤마로 구분해서 입력
        if (rawSimilarAns) {
          finalSimilarAnswers = rawSimilarAns
            .split(',')
            .map(function(s) { return s.trim(); })
            .filter(function(token) { return token.length > 0 && token !== normalizedAns; });
          finalSimilarAnswers = Array.from(new Set(finalSimilarAnswers));
          finalSimilarAns = finalSimilarAnswers.join(', ');
        }
      }

      // 6-2. 공개/비공개 검증 (Y: 공개, N: 비공개, 미입력: '' — 도서코드별 일치 여부는 그룹 검증에서 재확인)
      var normalizedVisibility = '';
      if (rawIsPublic) {
        var upperVis = rawIsPublic.toUpperCase();
        if (upperVis === 'Y' || upperVis === '공개') {
          normalizedVisibility = 'Y';
        } else if (upperVis === 'N' || upperVis === '비공개') {
          normalizedVisibility = 'N';
        } else {
          validationErrors.push('[' + rowNum + '행: 도서 ' + bookTitle + "] 공개/비공개 값은 'Y'(공개) 또는 'N'(비공개)만 입력할 수 있습니다. (입력값: '" + rawIsPublic + "')");
          continue;
        }
      }

      var score = Number(rawScore) || 20;

      parsedQuestions.push({
        rowNum: rowNum,
        bookCode: rawBookCode,
        matchedBook: matchedBook,
        questionNo: questionNo,
        type: rawType === '주관식' ? 'SUBJECTIVE' : 'CHOICE',
        quizType: rawType === '주관식' ? 'SHORT_ANSWER' : 'MULTIPLE_CHOICE',
        question: rawQuestion,
        opt1: finalOpt1,
        opt2: finalOpt2,
        opt3: finalOpt3,
        opt4: finalOpt4,
        opt5: finalOpt5,
        options: finalOptions,
        ans: normalizedAns,
        subjectiveAns: rawType === '주관식' ? normalizedAns : '',
        similarAns: finalSimilarAns,
        similarAnswers: finalSimilarAnswers,
        correctAnswer: normalizedAns,
        rawVisibility: normalizedVisibility,
        hint: hint || '',
        score: score
      });
    }

    if (parsedQuestions.length === 0 && validationErrors.length === 0) {
      alert('등록 가능한 유효 북퀴즈 문항이 없습니다.');
      return;
    }

    var groupedMap = new Map();
    parsedQuestions.forEach(function(q) {
      var key = q.matchedBook.id || q.matchedBook.bookNo;
      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          book: q.matchedBook,
          bookNo: q.matchedBook.bookNo || q.matchedBook.id,
          questions: []
        });
      }
      groupedMap.get(key).questions.push(q);
    });

    // 도서코드 당 문항 수 검증 (최소 3문항 이상 ~ 최대 20문항 이하), 문항번호 중복 검증, 동일 도서코드 공개/비공개 일치 검증
    groupedMap.forEach(function(group) {
      if (group.questions.length < 3) {
        validationErrors.push('[도서: ' + group.book.title + ' (' + group.bookNo + ')] 등록된 문항 수가 ' + group.questions.length + '개로 부족합니다. 도서코드 당 최소 3문항 이상 등록해야 합니다. (1~2문항 등록 불가)');
      }
      if (group.questions.length > 20) {
        validationErrors.push('[도서: ' + group.book.title + ' (' + group.bookNo + ')] 등록된 문항 수가 ' + group.questions.length + '개로 20개를 초과했습니다. 도서코드 당 최대 20문항까지만 등록할 수 있습니다.');
      }

      var seenNos = new Set();
      var visRowMap = new Map();
      group.questions.forEach(function(q) {
        if (seenNos.has(q.questionNo)) {
          validationErrors.push('[도서: ' + group.book.title + ' (' + group.bookNo + ')] 문항번호 ' + q.questionNo + '번이 중복되었습니다. (' + q.rowNum + '행)');
        }
        seenNos.add(q.questionNo);
        var visKey = q.rawVisibility || '';
        if (!visRowMap.has(visKey)) visRowMap.set(visKey, []);
        visRowMap.get(visKey).push(q.rowNum);
      });

      if (visRowMap.size > 1) {
        var detail = Array.from(visRowMap.entries())
          .map(function(entry) {
            var k = entry[0];
            var rNums = entry[1];
            return (k ? k : '미입력') + '(' + rNums.slice(0, 3).map(function(n) { return n + '행'; }).join(',') + (rNums.length > 3 ? ' 등' : '') + ')';
          })
          .join(' / ');
        validationErrors.push('[도서: ' + group.book.title + ' (' + group.bookNo + ")] 동일 도서코드의 '공개/비공개' 값이 행마다 일치하지 않습니다. (" + detail + ') 모든 문항 행을 동일한 값(Y 또는 N)으로 통일해주세요.');
      } else {
        var onlyVis = Array.from(visRowMap.keys())[0] || '';
        group.isPublic = onlyVis === 'N' ? 'N' : 'Y';
      }
    });

    if (validationErrors.length > 0) {
      var errorMsg = '[북퀴즈 엑셀 업로드 유효성 검사 실패]\n총 ' + validationErrors.length + '건의 규격 오류가 발견되어 등록이 중단되었습니다.\n엑셀 서식을 수정한 후 다시 업로드해주세요.\n\n' +
        validationErrors.slice(0, 6).join('\n\n') +
        (validationErrors.length > 6 ? '\n\n... 외 ' + (validationErrors.length - 6) + '건 추가 오류' : '');
      alert(errorMsg);
      return;
    }

    var groups = Array.from(groupedMap.values());

    var bulkQuizSetCounts = null;
    // 1. 운영 서버 연동 시 백엔드 API(/api/manage?entity=quizzes)로 학원 전용 세트 일괄 저장
    if (window.NanoPortal && typeof NanoPortal.api === 'function' && window.NANO_SERVER_DATA) {
      if (progressEl) {
        progressEl.innerHTML = '<span class="text-warning font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>서버에 북퀴즈 ' + parsedQuestions.length + '문항 일괄 저장 중...</span>';
      }
      try {
        var payload = {
          operation: 'bulk_import',
          items: groups.map(function(g) {
            return {
              bookNo: g.bookNo,
              isPublic: g.isPublic || 'Y',
              questions: g.questions.map(function(q) {
                return {
                  questionNo: q.questionNo,
                  question: q.question,
                  quizType: q.quizType,
                  options: q.options,
                  opt1: q.opt1,
                  opt2: q.opt2,
                  opt3: q.opt3,
                  opt4: q.opt4,
                  opt5: q.opt5,
                  correctAnswer: q.ans,
                  similarAns: q.similarAns,
                  similarAnswers: q.similarAnswers,
                  explanation: q.hint,
                  score: q.score
                };
              })
            };
          })
        };
        var bulkRes = await NanoPortal.api('/api/manage?entity=quizzes', payload);
        if (bulkRes && bulkRes.bookQuizSetCounts && typeof bulkRes.bookQuizSetCounts === 'object') {
          bulkQuizSetCounts = bulkRes.bookQuizSetCounts;
        }
      } catch (apiErr) {
        console.error('학원 북퀴즈 일괄 서버 저장 오류:', apiErr);
        alert('[서버 북퀴즈 저장 오류]\n' + (apiErr.message || '서버 통신 중 오류가 발생했습니다.'));
        return;
      }
    }

    // 2. 프론트엔드 학원 도서 목록 및 다중 출제 기관(quizSets) 실시간 동기화
    var today = new Date().toISOString().split('T')[0];
    var acadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name) ? currentAcademyInfo.name : '우리 학원';
    var acadId = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.id) ? currentAcademyInfo.id : 'MY_ACAD';
    if (!window.MIGRATED_QUIZZES) window.MIGRATED_QUIZZES = {};

    groups.forEach(function(g) {
      var book = g.book;
      var formattedQuestions = g.questions.map(function(q) {
        return {
          type: q.type,
          optionCount: q.type === 'SUBJECTIVE' ? 3 : Math.max(3, q.options.length),
          question: q.question,
          mediaType: 'none',
          mediaUrl: '',
          mediaCaption: '',
          opt1: q.opt1,
          opt2: q.opt2,
          opt3: q.opt3,
          opt4: q.opt4,
          opt5: q.opt5,
          ans: q.ans,
          subjectiveAns: q.subjectiveAns,
          subjectiveAnswer: q.subjectiveAns,
          similarAns: q.similarAns,
          similarAnswers: q.similarAnswers,
          hint: q.hint,
          score: q.score
        };
      });

      var newAcadSet = {
        id: 'qs_acad_' + acadId + '_' + (book.id || book.bookNo),
        authorType: 'ACADEMY',
        authorName: acadName,
        academyName: acadName,
        academyId: acadId,
        isMine: true,
        isPublic: g.isPublic || 'Y',
        createdAt: today,
        questions: formattedQuestions
      };

      // 기존 본사(HQ) 및 타 학원 세트는 보존하고 우리 학원 세트만 교체·추가
      var existingSets = Array.isArray(book.quizSets) ? book.quizSets.filter(function(s) {
        return !(s && (s.isMine || (s.authorType === 'ACADEMY' && (s.academyId === acadId || s.academyName === acadName))));
      }) : [];
      existingSets.push(newAcadSet);

      var serverSetCount = bulkQuizSetCounts
        ? (bulkQuizSetCounts[book.serverId] !== undefined
            ? bulkQuizSetCounts[book.serverId]
            : (bulkQuizSetCounts[book.bookNo] !== undefined ? bulkQuizSetCounts[book.bookNo] : bulkQuizSetCounts[book.id]))
        : undefined;
      syncAcademyBookQuizMeta(book, existingSets, {
        overrideSetCount: typeof serverSetCount === 'number' ? serverSetCount : existingSets.length,
        loadedFromServer: false
      });
    });

    selectedBulkQuizFile = null;
    if (fileInput) fileInput.value = '';
    if (progressEl) progressEl.innerHTML = '클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭';

    if (window.jQuery && typeof $('#acadQuizExcelModal').modal === 'function') {
      $('#acadQuizExcelModal').modal('hide');
    } else {
      hideModalVanilla('acadQuizExcelModal');
    }

    filterAcademyBooks(true);
    showAcademyToast('[' + fileName + '] 북퀴즈 대량 등록 완료: 총 ' + groups.length + '권의 도서에 ' + parsedQuestions.length + '문항이 성공적으로 등록되었습니다!');
  } catch (err) {
    console.error('학원 북퀴즈 파일 처리 오류:', err);
    alert('파일을 읽고 처리하는 중 오류가 발생했습니다: ' + (err.message || err));
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

// 퀴즈 미디어 토글
function toggleAcadQuizMediaBox() {
  var box = document.getElementById('abMediaContainerBox');
  if (box) {
    box.style.display = (box.style.display === 'none' || !box.style.display) ? 'block' : 'none';
  }
}

// ==============================================================
// [보안 PDF 뷰어 엔진] PDF.js 캔버스 렌더링 & 전면 보안 워터마크 파이프라인
// ==============================================================
var currentUploadedPdfBlob = null; // 사용자가 첨부한 실제 PDF File/Blob 객체
var activePdfDoc = null;          // PDF.js 로드된 문서 객체
var activePdfPageNum = 1;         // 현재 페이지 번호
var activePdfTotalPages = 1;      // 전체 페이지 수
var activePdfRenderTasks = [];    // 진행 중인 다중 페이지 렌더링 태스크 목록
var activePdfRenderSessionId = 0; // 빠른 도서 전환 시 이전 비동기 렌더링 중단용 토큰
var activePdfRenderPromise = null;// 전체 페이지 렌더링 완료 대기 프로미스

function cancelActivePdfRender() {
  activePdfRenderSessionId++;
  activePdfRenderPromise = null;
  if (typeof activePdfRenderTask !== 'undefined' && activePdfRenderTask) {
    try { activePdfRenderTask.cancel(); } catch(e) {}
    activePdfRenderTask = null;
  }
  if (Array.isArray(activePdfRenderTasks) && activePdfRenderTasks.length > 0) {
    activePdfRenderTasks.forEach(function(task) {
      try { if (task && typeof task.cancel === 'function') task.cancel(); } catch(e) {}
    });
    activePdfRenderTasks = [];
  }
}

// PDF.js 글로벌 워커 설정
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// 표준 샘플 PDF 바이너리 Blob 생성 (테스트 및 즉시 시연용 유효한 A4 PDF 데이터)
function createMinimalSamplePdfBlob(title) {
  var content = "BT /F1 18 Tf 50 720 Td (" + (title || "Nano Sheet Material") + ") Tj ET\nBT /F1 12 Tf 50 680 Td (Nano Reading Academy Standard Worksheet) Tj ET\nBT /F1 10 Tf 50 640 Td ([STEP 1] Vocabulary and Background Reading) Tj ET\nBT /F1 10 Tf 50 600 Td ([STEP 2] Critical Thinking and Book Quiz Verification) Tj ET\nBT /F1 10 Tf 50 560 Td ([STEP 3] Essay and Perspective Sharing) Tj ET";
  var streamLen = content.length;
  var pdfSource = "%PDF-1.4\n" +
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n" +
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n" +
    "5 0 obj\n<< /Length " + streamLen + " >>\nstream\n" + content + "\nendstream\nendobj\n" +
    "xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000244 00000 n \n0000000318 00000 n \n" +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + (370 + streamLen) + "\n%%EOF";
  return new Blob([pdfSource], { type: 'application/pdf' });
}

// 전면 보안 워터마크 동적 주입 (학원명, 출력일시, IP 대각선 중앙 단일 워터마크 - 모든 페이지 카드 적용)
function buildRealPdfWatermarkTileHtml() {
  var acadElem = document.getElementById('wmAcademyName');
  var timeElem = document.getElementById('wmPrintTime');
  var ipElem = document.getElementById('wmIpAddress');

  var resolvedAcad = getWatermarkAcademyName();
  var resolvedIp = getWatermarkClientIp();
  var rawAcad = (acadElem && acadElem.innerText && acadElem.innerText.trim() && acadElem.innerText.trim() !== '가맹 학원') ? acadElem.innerText.trim() : resolvedAcad;
  var rawTime = (timeElem && timeElem.innerText && timeElem.innerText.trim() && timeElem.innerText.trim() !== '-') ? timeElem.innerText.trim() : new Date().toISOString().slice(0, 16).replace('T', ' ');
  var rawIp = (ipElem && ipElem.innerText && ipElem.innerText.trim() && ipElem.innerText.trim() !== '-') ? ipElem.innerText.trim() : resolvedIp;
  var acad = escapeWatermarkHtml(rawAcad);
  var time = escapeWatermarkHtml(rawTime);
  var ip = escapeWatermarkHtml(rawIp);

  return (
    '<div style="transform: rotate(-28deg); opacity: 0.16; font-weight: 900; text-align: center; color: #000; line-height: 1.4; user-select: none; margin: 0;">' +
      '<div style="font-size: 21px; letter-spacing: -0.5px; color: #1e293b;">' + acad + '</div>' +
      '<div style="font-size: 14.5px; font-family: monospace; color: #334155;">' + time + ' &middot; IP: ' + ip + '</div>' +
      '<div style="font-size: 11px; color: #dc2626; font-weight: 800; margin-top: 2px;">[보안 인가 문서] 무단 복제 및 캡처 배포 금지</div>' +
    '</div>'
  );
}

function updateRealPdfWatermarkOverlay() {
  var tileHtml = buildRealPdfWatermarkTileHtml();
  var targets = [];
  if (typeof document.querySelectorAll === 'function') {
    var list = document.querySelectorAll('#realPdfViewerWrapper .nano-pdf-page-watermark, #realPdfWatermarkOverlay');
    for (var i = 0; i < list.length; i++) targets.push(list[i]);
  }
  var fallbackOverlay = document.getElementById('realPdfWatermarkOverlay');
  if (fallbackOverlay && targets.indexOf(fallbackOverlay) === -1) {
    targets.push(fallbackOverlay);
  }
  for (var j = 0; j < targets.length; j++) {
    if (targets[j].style) targets[j].style.justifyContent = 'center';
    targets[j].innerHTML = tileHtml;
  }
}

// 현재 열람 중인 도서 객체 보관용 전역 변수
var activeViewingBook = null;

// 도서별 실제 PDF 후보 경로 추출 헬퍼 (ISBN, 표지 파일명, ID 기반)
function extractBookPdfCandidates(book) {
  if (!book) return [];
  var list = [];
  var rawBase = (typeof window !== 'undefined' && window.NANO_MEDIA_BASE_URL) ? String(window.NANO_MEDIA_BASE_URL).replace(/\/+$/, '') : 'https://media.nanosbook.co.kr';
  var mediaBase = rawBase.replace(/^https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, 'https://media.nanosbook.co.kr');
  var pushRelAndCloud = function(stem) {
    if (!stem) return;
    if (mediaBase) list.push(mediaBase + '/upload/book/' + stem + '.pdf');
    list.push('upload/book/' + stem + '.pdf');
    list.push('/upload/book/' + stem + '.pdf');
  };

  if (book.pdfUrl) list.push(book.pdfUrl);
  if (book.worksheetUrl) list.push(book.worksheetUrl);

  // 1. 도서 표지 경로에서 ISBN 또는 고유 파일명 추출 (예: /upload/book/9791187079521.jpg -> 9791187079521)
  if (book.cover && typeof book.cover === 'string') {
    var coverClean = String(book.cover).split('?')[0];
    var match = coverClean.match(/([0-9]{10,13}|book_[0-9]+)/);
    if (match && match[1]) pushRelAndCloud(match[1]);
  }

  // 2. ISBN 필드가 직접 명시된 경우
  if (book.isbn) {
    var cleanIsbn = String(book.isbn).replace(/[^0-9]/g, '');
    if (cleanIsbn) pushRelAndCloud(cleanIsbn);
  }

  // 3. 도서 번호 / serverId 기반
  if (book.id) {
    var cleanId = String(book.id).trim();
    if (cleanId) pushRelAndCloud(cleanId);
  }
  if (book.serverId) {
    var cleanSId = String(book.serverId).trim();
    if (cleanSId) {
      list.push('upload/book/' + cleanSId + '.pdf');
      list.push('/upload/book/' + cleanSId + '.pdf');
    }
  }

  // 타 도서 대표 PDF(거상 김만덕 등)를 엉뚱하게 fallback으로 주입하지 않고 도서 고유 경로만 유지
  return list.filter(function(item, idx) { return list.indexOf(item) === idx; });
}

// 후보 PDF 목록을 순차적으로 시도하여 첫 번째로 로드 가능한 실제 PDF를 렌더링하고, 실패 시 타 도서 PDF로 오염시키지 않음
function tryLoadCandidatePdfs(candidates, index, book) {
  if (!candidates || index >= candidates.length) {
    var loadingInd = document.getElementById('pdfLoadingIndicator');
    if (loadingInd) loadingInd.style.display = 'none';
    if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
      $('#contentPdfPreviewModal').modal('hide');
    } else {
      hideModalVanilla('contentPdfPreviewModal');
    }
    showAcademyToast(`[${(book && book.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
    return;
  }

  var currentCandidate = candidates[index];
  if (typeof currentCandidate === 'string' && currentCandidate.includes('r2.dev')) {
    currentCandidate = currentCandidate.replace(/https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, 'https://media.nanosbook.co.kr');
  }

  var loadingInd = document.getElementById('pdfLoadingIndicator');
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var htmlContainer = document.getElementById('nanoSheetViewerContainer');
  if (loadingInd) loadingInd.style.display = 'block';
  if (realWrapper) realWrapper.style.display = 'none';
  if (htmlContainer) htmlContainer.style.display = 'none';

  var pdfDataCache = window._nanoPdfBufferCache || (window._nanoPdfBufferCache = new Map());
  var fetchPromise;
  if (pdfDataCache.has(currentCandidate)) {
    fetchPromise = Promise.resolve(pdfDataCache.get(currentCandidate));
  } else if (typeof currentCandidate === 'string' && (/^https?:\/\//i.test(currentCandidate) || currentCandidate.startsWith('/upload/'))) {
    fetchPromise = fetch(currentCandidate)
      .then(function(res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function(buf) {
        var bytes = new Uint8Array(buf);
        pdfDataCache.set(currentCandidate, bytes);
        return bytes;
      });
  } else {
    fetchPromise = Promise.resolve(currentCandidate);
  }

  fetchPromise.then(function(data) {
    var engine = (typeof pdfjsLib !== 'undefined') ? pdfjsLib : ((typeof PDFJS !== 'undefined') ? PDFJS : (window.pdfjsLib || null));
    if (!engine) {
      console.warn('PDF.js 엔진 미탑재, 커스텀 HTML 시트로 전환');
      renderCustomNanoSheetHtml(book);
      return;
    }
    if (!engine.GlobalWorkerOptions) engine.GlobalWorkerOptions = {};
    engine.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    var loadingTask = (data instanceof Uint8Array) ? engine.getDocument({ data: data }) : engine.getDocument(data);
    return loadingTask.promise;
  }).then(function(pdf) {
    activePdfDoc = pdf;
    activePdfTotalPages = pdf.numPages;
    activePdfPageNum = 1;

    if (loadingInd) loadingInd.style.display = 'none';
    if (realWrapper) realWrapper.style.display = 'block';
    if (htmlContainer) htmlContainer.style.display = 'none';

    var pageControls = document.getElementById('pdfPageControls');
    if (pageControls) {
      pageControls.style.display = (pdf.numPages > 1) ? 'flex' : 'none';
    }
    updateRealPdfWatermarkOverlay();
    renderCurrentPdfPage();
  }).catch(function(err) {
    console.warn('PDF 후보 파일 로드 실패 (' + currentCandidate + '), 다음 후보 시도:', err);
    tryLoadCandidatePdfs(candidates, index + 1, book);
  });
}

// 실제 PDF 파일 읽어와서 캔버스 렌더링 + 워터마크 합성
function renderPdfFileWithWatermark(pdfSource, fallbackBook) {
  if (typeof pdfSource === 'string' && pdfSource.includes('r2.dev')) {
    pdfSource = pdfSource.replace(/https?:\/\/pub-[a-z0-9]+\.r2\.dev/i, 'https://media.nanosbook.co.kr');
  }
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var htmlContainer = document.getElementById('nanoSheetViewerContainer');
  var pageControls = document.getElementById('pdfPageControls');
  var loadingInd = document.getElementById('pdfLoadingIndicator');

  if (loadingInd) loadingInd.style.display = 'block';
  if (realWrapper) realWrapper.style.display = 'none';
  if (htmlContainer) htmlContainer.style.display = 'none';

  updateRealPdfWatermarkOverlay();

  // PDF.js workerSrc 설정
  var engine = (typeof pdfjsLib !== 'undefined') ? pdfjsLib : ((typeof PDFJS !== 'undefined') ? PDFJS : (window.pdfjsLib || null));
  if (engine) {
    if (!engine.GlobalWorkerOptions) engine.GlobalWorkerOptions = {};
    engine.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  var loadPromise = null;
  // 나노시트 PDF 로딩 초고속화: 단일 스트림 버퍼링 및 브라우저 메모리 캐시 (Range 요청 지연 원천 차단)
  var pdfDataCache = window._nanoPdfBufferCache || (window._nanoPdfBufferCache = new Map());
  if (pdfSource instanceof Blob || pdfSource instanceof File) {
    loadPromise = new Promise(function(resolve, reject) {
      var reader = new FileReader();
      reader.onload = function(e) { resolve(new Uint8Array(e.target.result)); };
      reader.onerror = reject;
      reader.readAsArrayBuffer(pdfSource);
    });
  } else if (typeof pdfSource === 'string' && pdfSource.startsWith('data:')) {
    try {
      var base64 = pdfSource.split(',')[1];
      var binaryStr = atob(base64);
      var len = binaryStr.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      loadPromise = Promise.resolve(bytes);
    } catch(e) {
      loadPromise = Promise.resolve(pdfSource);
    }
  } else if (typeof pdfSource === 'string' && (/^https?:\/\//i.test(pdfSource) || pdfSource.startsWith('/upload/'))) {
    if (pdfDataCache.has(pdfSource)) {
      loadPromise = Promise.resolve(pdfDataCache.get(pdfSource));
    } else {
      loadPromise = fetch(pdfSource)
        .then(function(res) {
          if (!res.ok) throw new Error('PDF 다운로드 실패 HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .then(function(buf) {
          var bytes = new Uint8Array(buf);
          if (pdfDataCache.size > 20) {
            var firstKey = pdfDataCache.keys().next().value;
            pdfDataCache.delete(firstKey);
          }
          pdfDataCache.set(pdfSource, bytes);
          return bytes;
        })
        .catch(function(err) {
          console.warn('[PDF] 단일 스트림 다운로드 실패, PDF.js 직접 로드로 폴백:', err);
          return pdfSource;
        });
    }
  } else {
    loadPromise = Promise.resolve(pdfSource);
  }

  loadPromise.then(function(data) {
    var engine = (typeof pdfjsLib !== 'undefined') ? pdfjsLib : ((typeof PDFJS !== 'undefined') ? PDFJS : (window.pdfjsLib || null));
    if (!engine) {
      throw new Error('PDF.js 엔진을 찾을 수 없습니다.');
    }
    var loadingTask = (data instanceof Uint8Array) 
      ? engine.getDocument({ data: data }) 
      : engine.getDocument(data);
    return loadingTask.promise;
  }).then(function(pdf) {
    activePdfDoc = pdf;
    activePdfTotalPages = pdf.numPages;
    activePdfPageNum = 1;

    if (loadingInd) loadingInd.style.display = 'none';
    if (realWrapper) realWrapper.style.display = 'block';
    if (htmlContainer) htmlContainer.style.display = 'none';

    if (pageControls) {
      pageControls.style.display = (pdf.numPages > 1) ? 'flex' : 'none';
    }
    renderCurrentPdfPage();
  }).catch(function(err) {
    console.warn('PDF 캔버스 렌더링 실패, 도서 맞춤형 동적 나노시트로 안전 전환:', err);
    if (typeof pdfSource === 'string' && pdfSource.indexOf('/api/content?') === 0) {
      if (loadingInd) { loadingInd.style.display = 'block'; loadingInd.textContent = '나노시트를 열 수 없습니다. 공유 권한을 확인한 뒤 목록에서 다시 선택해 주세요.'; }
      return;
    }
    if (fallbackBook || activeViewingBook) {
      renderCustomNanoSheetHtml(fallbackBook || activeViewingBook);
    } else {
      showDefaultHtmlSheetView();
    }
  });
}

var activePdfRenderTask = null;

function resetPdfSheetPrintUi() {
  var printBtn = document.getElementById('btnPrintNanoSheet');
  if (printBtn) {
    printBtn.innerHTML = '<i class="fa-solid fa-print mr-1"></i>인쇄';
  }
  var pageControls = document.getElementById('pdfPageControls');
  if (pageControls) {
    pageControls.style.display = 'none';
  }
}

// 전체 PDF 페이지 세로 스크롤 일괄 렌더링 (페이지별 워터마크 동시 적용)
function renderAllPdfPages() {
  if (!activePdfDoc) return Promise.resolve();
  cancelActivePdfRender();
  var sessionId = activePdfRenderSessionId;
  var pdf = activePdfDoc;
  var totalPages = pdf.numPages || 1;
  activePdfTotalPages = totalPages;
  activePdfPageNum = 1;

  var wrapper = document.getElementById('realPdfViewerWrapper');
  var container = document.getElementById('realPdfPagesContainer');
  if (wrapper && wrapper.parentElement) {
    wrapper.parentElement.scrollTop = 0;
  }

  var pageControls = document.getElementById('pdfPageControls');
  if (pageControls) {
    pageControls.style.display = totalPages > 0 ? 'flex' : 'none';
  }
  var pageNumDisplay = document.getElementById('pdfPageNumDisplay');
  if (pageNumDisplay) {
    pageNumDisplay.innerText = totalPages > 1
      ? ('총 ' + totalPages + '페이지 · 전체 스크롤 열람')
      : '총 1페이지';
  }
  var printBtn = document.getElementById('btnPrintNanoSheet');
  if (printBtn) {
    printBtn.innerHTML = totalPages > 1
      ? ('<i class="fa-solid fa-print mr-1"></i>전체 인쇄 (' + totalPages + '장)')
      : '<i class="fa-solid fa-print mr-1"></i>인쇄';
  }

  if (!container) {
    updateRealPdfWatermarkOverlay();
    return Promise.resolve();
  }

  container.innerHTML = '';
  var pageCanvases = [];
  for (var p = 1; p <= totalPages; p++) {
    var card = document.createElement('div');
    card.className = 'nano-pdf-page-card';
    card.setAttribute('data-page', String(p));
    card.style.cssText = 'position: relative; width: 100%; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.12);';

    var canvas = document.createElement('canvas');
    if (p === 1) canvas.id = 'pdfViewerCanvas';
    canvas.className = 'nano-pdf-page-canvas';
    canvas.setAttribute('data-page', String(p));
    canvas.setAttribute('data-rendered', '0');
    canvas.style.cssText = 'display: block; width: 100%; height: auto; margin: 0 auto;';

    var overlay = document.createElement('div');
    if (p === 1) overlay.id = 'realPdfWatermarkOverlay';
    overlay.className = 'nano-pdf-page-watermark';
    overlay.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 10; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; user-select: none;';

    card.appendChild(canvas);
    card.appendChild(overlay);
    container.appendChild(card);
    pageCanvases.push(canvas);
  }

  // 모든 페이지 카드에 보안 워터마크 일괄 주입
  updateRealPdfWatermarkOverlay();

  var targetWidth = wrapper ? (wrapper.clientWidth || 740) : 740;
  if (targetWidth < 300) targetWidth = 740;
  var outputScale = Math.min(window.devicePixelRatio || 1, 2);

  var renderChain = Promise.resolve();
  for (var pageIdx = 1; pageIdx <= totalPages; pageIdx++) {
    (function(pageNumber, targetCanvas) {
      renderChain = renderChain.then(function() {
        if (sessionId !== activePdfRenderSessionId || !activePdfDoc) return;
        return pdf.getPage(pageNumber).then(function(page) {
          if (sessionId !== activePdfRenderSessionId || !activePdfDoc) return;
          var ctx = targetCanvas.getContext('2d');
          var unscaledViewport = page.getViewport({ scale: 1.0 });
          var scale = targetWidth / unscaledViewport.width;
          if (scale < 1.2) scale = 1.2;
          var viewport = page.getViewport({ scale: scale });

          targetCanvas.width = Math.floor(viewport.width * outputScale);
          targetCanvas.height = Math.floor(viewport.height * outputScale);
          targetCanvas.style.width = Math.floor(viewport.width) + 'px';
          targetCanvas.style.height = Math.floor(viewport.height) + 'px';

          var transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
          var task = page.render({ canvasContext: ctx, transform: transform, viewport: viewport });
          activePdfRenderTask = task;
          activePdfRenderTasks.push(task);

          return task.promise.then(function() {
            if (sessionId === activePdfRenderSessionId) {
              targetCanvas.setAttribute('data-rendered', '1');
            }
          });
        });
      });
    })(pageIdx, pageCanvases[pageIdx - 1]);
  }

  activePdfRenderPromise = renderChain.then(function() {
    if (sessionId === activePdfRenderSessionId) {
      activePdfRenderTask = null;
      activePdfRenderPromise = null;
    }
  }).catch(function(err) {
    if (err && err.name === 'RenderingCancelledException') return;
    console.error('PDF.js 다중 페이지 렌더링 에러:', err);
    if (sessionId === activePdfRenderSessionId) {
      activePdfRenderPromise = null;
    }
  });

  return activePdfRenderPromise;
}

function renderCurrentPdfPage() {
  return renderAllPdfPages();
}

function showDefaultHtmlSheetView() {
  cancelActivePdfRender();
  resetPdfSheetPrintUi();
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var htmlContainer = document.getElementById('nanoSheetViewerContainer');
  var loadingInd = document.getElementById('pdfLoadingIndicator');
  if (loadingInd) loadingInd.style.display = 'none';
  if (realWrapper) realWrapper.style.display = 'none';
  if (htmlContainer) htmlContainer.style.display = 'block';
}

// 도서별 맞춤형 표준 동적 나노 시트 렌더러 (실제 메타데이터, 퀴즈, 서술형 발문 100% 반영)
function renderCustomNanoSheetHtml(b) {
  cancelActivePdfRender();
  resetPdfSheetPrintUi();
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var htmlContainer = document.getElementById('nanoSheetViewerContainer');
  var loadingInd = document.getElementById('pdfLoadingIndicator');

  if (loadingInd) loadingInd.style.display = 'none';
  if (realWrapper) realWrapper.style.display = 'none';
  if (!htmlContainer) return;

  htmlContainer.style.display = 'block';

  var title = (b && b.title) ? b.title : '나노 도서';
  var author = (b && b.author) ? b.author : '저자 미상';
  var publisher = (b && b.publisher) ? b.publisher : '출판사';
  var grade = (b && b.grade) ? b.grade : '초등 전학년';
  var category = (b && (b.category || b.cat1)) ? (b.category || b.cat1) : '문학';
  var tags = (b && (b.rawTags || (b.tags && b.tags.join(' ')))) ? String(b.rawTags || b.tags.join(' ')).replace(/#/g, '').split(/[,\s]+/).filter(Boolean) : ['독서 성찰', '문해력'];
  var thinkExtract = (b && b.thinkExtract) ? b.thinkExtract : '이 책에서 가장 흥미로웠거나 기억에 남는 장면은 무엇이었나요? 그 이유는 무엇인가요?';
  var thinkInsert = (b && b.thinkInsert) ? b.thinkInsert : '책 속 주인공의 선택이나 교훈을 바탕으로, 나의 생각이나 경험을 자유롭게 서술해 보세요.';
  var coverUrl = (b && b.cover) ? normalizeBookCoverUrl(b.cover) : DEFAULT_BOOK_COVER;

  // 관련 퀴즈 검색 (실제 등록된 북퀴즈 문항이 있으면 추출)
  var quizQuestions = [];
  try {
    var qData = (window.MIGRATED_QUIZZES && (MIGRATED_QUIZZES[title] || (b && MIGRATED_QUIZZES[b.id]))) || null;
    if (qData && qData.length > 0 && qData[0].questions) {
      quizQuestions = qData[0].questions;
    }
  } catch(e) {}

  var q1Text = quizQuestions.length > 0 ? ('<strong>Q1. </strong>' + escapeHtml(quizQuestions[0].question)) : '<strong>Q1. </strong>본문의 핵심 사건과 등장인물의 선택을 되짚어보며 내용을 간략히 정리해 보세요.';
  var q2Text = quizQuestions.length > 1 ? ('<strong>Q2. </strong>' + escapeHtml(quizQuestions[1].question)) : '<strong>Q2. </strong>주인공의 가치관이나 행동에 대해 나의 일상생활에 빗대어 느낀 점을 설명해 보세요.';

  var tagBadges = tags.slice(0, 5).map(function(t) {
    return '<span style="display: inline-block; background: #f1f5f9; color: #475569; padding: 2px 8px; border-radius: 4px; font-size: 11px; margin-right: 5px; border: 1px solid #e2e8f0; font-weight: 600;">#' + escapeHtml(t) + '</span>';
  }).join('');

  var wmAcadEl = document.getElementById('wmAcademyName');
  var rawAcadName = (wmAcadEl && wmAcadEl.innerText && wmAcadEl.innerText.trim() && wmAcadEl.innerText.trim() !== '가맹 학원') ? wmAcadEl.innerText.trim() : getWatermarkAcademyName();
  var wmTimeEl = document.getElementById('wmPrintTime');
  var rawPrintTime = (wmTimeEl && wmTimeEl.innerText && wmTimeEl.innerText.trim() && wmTimeEl.innerText.trim() !== '-') ? wmTimeEl.innerText.trim() : new Date().toISOString().slice(0, 16).replace('T', ' ');
  var wmIpEl = document.getElementById('wmIpAddress');
  var rawIpAddr = (wmIpEl && wmIpEl.innerText && wmIpEl.innerText.trim() && wmIpEl.innerText.trim() !== '-') ? wmIpEl.innerText.trim() : getWatermarkClientIp();
  var acadName = escapeWatermarkHtml(rawAcadName);
  var printTime = escapeWatermarkHtml(rawPrintTime);
  var ipAddr = escapeWatermarkHtml(rawIpAddr);

  var html = 
    '<!-- 워터마크 오버레이 -->' +
    '<div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); pointer-events: none; opacity: 0.12; font-weight: 900; font-size: 24px; line-height: 1.6; text-align: center; color: #111; z-index: 10; user-select: none; width: 100%; letter-spacing: -0.5px;">' +
      '<div>' + acadName + '</div>' +
      '<div style="font-size: 20px;">' + printTime + '</div>' +
      '<div style="font-size: 18px; font-family: monospace;">' + ipAddr + '</div>' +
    '</div>' +

    '<!-- 시트지 헤더 -->' +
    '<div class="d-flex justify-content-between align-items-center pb-3 mb-3" style="border-bottom: 2px solid #2563eb;">' +
      '<div style="flex: 1; padding-right: 15px;">' +
        '<div class="d-flex align-items-center gap-2 mb-1">' +
          '<span class="badge badge-warning text-dark font-weight-bold px-2 py-1" style="font-size: 11px;">나노 독서논술 정규 워크시트</span>' +
          '<span class="badge badge-secondary px-2 py-1" style="font-size: 11px;">' + escapeHtml(grade) + '</span>' +
          '<span class="badge badge-light border px-2 py-1" style="font-size: 11px;">' + escapeHtml(category) + '</span>' +
        '</div>' +
        '<h4 class="font-weight-bold mb-1 mt-1" style="color: #1e293b; font-size: 20px; letter-spacing: -0.5px;">' + escapeHtml(title) + '</h4>' +
        '<div style="font-size: 12px; color: #64748b;">' +
          '<span>지은이: <strong>' + escapeHtml(author) + '</strong></span> &middot; ' +
          '<span>출판사: <strong>' + escapeHtml(publisher) + '</strong></span>' +
        '</div>' +
      '</div>' +
      '<div class="d-flex align-items-center gap-3">' +
        (coverUrl ? '<img src="' + coverUrl + '" style="width: 52px; height: 72px; object-fit: cover; border-radius: 4px; border: 1px solid #cbd5e1; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">' : '') +
        '<div class="text-right" style="font-size: 11.5px; color: #64748b; line-height: 1.5; min-width: 120px;">' +
          '<div>소속: <span class="border-bottom pb-0 px-2 font-weight-bold text-dark">' + acadName + '</span></div>' +
          '<div class="mt-1">원생: <span class="border-bottom pb-0 px-2 font-weight-bold text-dark">____________</span></div>' +
          '<div class="mt-1">지도: <span class="border-bottom pb-0 px-2 font-weight-bold text-dark">담당교사</span></div>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<!-- 1단계: 독서 전/중 핵심 어휘 및 배경 -->' +
    '<div class="mb-3">' +
      '<h6 class="font-weight-bold text-primary mb-2" style="font-size: 13.5px;">' +
        '<i class="fa-solid fa-feather mr-1"></i>[STEP 1] 어휘 및 배경 이해하기' +
      '</h6>' +
      '<div class="p-3 rounded" style="background: #faf8f4; border: 1px dashed #dcd5c7; font-size: 12.5px; line-height: 1.7;">' +
        '<div class="mb-2"><strong>도서 속 주요 키워드:</strong> ' + (tagBadges || '<span class="text-muted">독서 활동, 어휘 탐색</span>') + '</div>' +
        '<div style="color: #475569;">책을 읽기 전 이 책의 표지와 제목, 위 키워드를 살펴보며 어떤 이야기가 펼쳐질지 자유롭게 상상해 적어보세요.</div>' +
        '<div class="p-2 mt-2 bg-white rounded" style="min-height: 38px; border: 1px dotted #cbd5e1; color: #94a3b8;">(어휘 정리 및 독서 전 생각 작성란)</div>' +
      '</div>' +
    '</div>' +

    '<!-- 2단계: 핵심 내용 이해 및 문해력 독해 퀴즈 -->' +
    '<div class="mb-3">' +
      '<h6 class="font-weight-bold text-primary mb-2" style="font-size: 13.5px;">' +
        '<i class="fa-solid fa-compass mr-1"></i>[STEP 2] 본문 속 문해력 성찰' +
      '</h6>' +
      '<div class="p-3 rounded" style="background: #ffffff; border: 1px solid #e2e8f0; font-size: 12.5px; line-height: 1.8;">' +
        '<p class="mb-1" style="color: #1e293b;">' + q1Text + '</p>' +
        '<div class="p-2 mb-2 bg-light rounded text-muted" style="min-height: 42px; border: 1px dotted #ccc;">(학생 작성란)</div>' +
        '<p class="mb-1" style="color: #1e293b;">' + q2Text + '</p>' +
        '<div class="p-2 bg-light rounded text-muted" style="min-height: 42px; border: 1px dotted #ccc;">(학생 작성란)</div>' +
      '</div>' +
    '</div>' +

    '<!-- 3단계: 나노 시트 생각담기 논술 -->' +
    '<div class="mb-3">' +
      '<h6 class="font-weight-bold text-primary mb-2" style="font-size: 13.5px;">' +
        '<i class="fa-solid fa-lightbulb mr-1"></i>[STEP 3] 나노 시트 생각담기 서술형 논술' +
      '</h6>' +
      '<div class="p-3 rounded" style="background: #ffffff; border: 1px solid #e2e8f0; font-size: 12.5px;">' +
        '<p class="font-weight-bold mb-1" style="color: #0f172a;"><i class="fa-solid fa-circle-question text-warning mr-1"></i>생각 끄집어내기 (발문 1): ' + escapeHtml(thinkExtract) + '</p>' +
        '<p class="font-weight-bold mb-2" style="color: #0f172a;"><i class="fa-solid fa-circle-question text-info mr-1"></i>생각 집어넣기 (발문 2): ' + escapeHtml(thinkInsert) + '</p>' +
        '<div style="border: 1px dashed #cbd5e1; height: 130px; border-radius: 6px; background: #fffdfa; padding: 10px; color: #94a3b8; font-size: 11.5px; line-height: 1.6;">' +
          '(200~400자 내외 서술형 논술 작성 영역 &middot; 교사의 첨삭 지도가 이루어집니다)' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<!-- 교사용 가이드 -->' +
    '<div class="p-2 text-right text-muted" style="font-size: 11px; border-top: 1px solid #e2e8f0;">' +
      '* 나노의 책장 B2B 공식 인증 활동지 &middot; 교사용 평가 가이드라인 준수 &middot; ' + escapeHtml(title) + ' 전용 시트' +
    '</div>';

  htmlContainer.innerHTML = html;
}

// 학습자료 파일 선택 시 처리 (PDF 파일 검증 및 실제 Blob 보관)
function handleAcademySheetFileUpload(input) {
  if (!input.files || !input.files[0]) return;
  var file = input.files[0];

  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    alert('나노 시트 학습자료는 PDF 파일(*.pdf)만 업로드할 수 있습니다.');
    input.value = '';
    return;
  }

  currentUploadedPdfBlob = file; // 실제 PDF File 객체 저장!
  var sizeStr = (file.size / (1024 * 1024)).toFixed(2) + ' MB';
  if (file.size < 1024 * 1024) {
    sizeStr = Math.round(file.size / 1024) + ' KB';
  }

  currentUploadedMaterial = {
    name: file.name,
    size: sizeStr,
    type: document.getElementById('reg_material_type') ? document.getElementById('reg_material_type').value : '나노 시트 (PDF)',
    pdfBlob: file
  };

  document.getElementById('material_upload_empty').style.display = 'none';
  document.getElementById('material_upload_filled').style.display = 'block';
  document.getElementById('uploaded_pdf_name').innerText = currentUploadedMaterial.name;
  document.getElementById('uploaded_pdf_meta').innerText = `${currentUploadedMaterial.size} · ${currentUploadedMaterial.type} · 정상 첨부됨`;

  showAcademyToast(`[${file.name}] PDF가 성공적으로 첨부되었습니다. '미리보기'를 누르면 보안 워터마크가 박힌 뷰어로 즉시 열람됩니다.`);
}

// 표준 샘플 PDF 첨부 버튼 (시연용 실제 PDF 생성)
function attachSampleContentPdf() {
  var bookName = (document.getElementById('reg_book_name') ? document.getElementById('reg_book_name').value : '').trim() || '신규도서';
  var cleanName = bookName.split('(')[0].trim().replace(/\s+/g, '');
  var sampleFileName = `${cleanName}_나노시트_학습용.pdf`;

  currentUploadedPdfBlob = createMinimalSamplePdfBlob(cleanName + ' - Nano Sheet');
  currentUploadedMaterial = {
    name: sampleFileName,
    size: '1.45 MB',
    type: document.getElementById('reg_material_type') ? document.getElementById('reg_material_type').value : '나노 시트 (PDF)',
    pdfBlob: currentUploadedPdfBlob
  };

  document.getElementById('material_upload_empty').style.display = 'none';
  document.getElementById('material_upload_filled').style.display = 'block';
  document.getElementById('uploaded_pdf_name').innerText = currentUploadedMaterial.name;
  document.getElementById('uploaded_pdf_meta').innerText = `${currentUploadedMaterial.size} · ${currentUploadedMaterial.type} · 정상 첨부됨`;

  showAcademyToast('표준 나노 시트 (PDF)가 첨부되었습니다. 미리보기를 누르면 보안 뷰어에 워터마크가 그려집니다.');
}

// 첨부된 자료 삭제
function removeUploadedMaterial() {
  currentUploadedMaterial = null;
  currentUploadedPdfBlob = null;
  var fileInput = document.getElementById('reg_sheet_file');
  if (fileInput) fileInput.value = '';
  document.getElementById('material_upload_empty').style.display = 'block';
  document.getElementById('material_upload_filled').style.display = 'none';
  showAcademyToast('첨부된 콘텐츠 자료가 삭제되었습니다.');
}

// 도서 표지 이미지 업로드 처리
function handleAcademyCoverUpload(input) {
  if (!input.files || !input.files[0]) return;
  var file = input.files[0];
  var reader = new FileReader();
  reader.onload = function(e) {
    currentUploadedCover = e.target.result;
    var previewBox = document.getElementById('cover_preview_box');
    if (previewBox) {
      previewBox.innerHTML = `<img src="${currentUploadedCover}" style="width:100%; height:100%; object-fit:cover; border-radius:6px;">`;
    }
    showAcademyToast('도서 표지 이미지가 업로드되었습니다.');
  };
  reader.readAsDataURL(file);
}

// 워터마크 정보 갱신 (1행: 학원명, 2행: 출력일시, 3행: IP주소)
function escapeWatermarkHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getWatermarkAcademyName() {
  var auth = null;
  try {
    if (window.NanoPortal && typeof window.NanoPortal.user === 'function') auth = window.NanoPortal.user();
  } catch (e) {}
  if (!auth) {
    try { auth = JSON.parse(sessionStorage.getItem('nano_auth_user') || 'null'); } catch (e) {}
  }
  var infoName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name)
    ? String(currentAcademyInfo.name).trim()
    : '';
  if (infoName && infoName !== '학원 미선택') return infoName;
  if (auth && auth.academyName && String(auth.academyName).trim()) return String(auth.academyName).trim();
  if (typeof currentAcademyName !== 'undefined' && currentAcademyName && String(currentAcademyName).trim()) {
    return String(currentAcademyName).trim();
  }
  return '가맹 학원';
}

function getWatermarkClientIp() {
  var ip = '';
  try {
    if (window.NanoPortal && typeof window.NanoPortal.clientIp === 'function') {
      ip = window.NanoPortal.clientIp();
    }
  } catch (e) {}
  if (!ip && typeof window.NANO_CLIENT_IP === 'string') ip = window.NANO_CLIENT_IP.trim();
  if (!ip) {
    try {
      var auth = JSON.parse(sessionStorage.getItem('nano_auth_user') || 'null');
      if (auth && typeof auth.clientIp === 'string') ip = auth.clientIp.trim();
    } catch (e) {}
  }
  return ip || 'IP 미확인';
}

function updateWatermarkInfo() {
  var acadElem = document.getElementById('wmAcademyName');
  var timeElem = document.getElementById('wmPrintTime');
  var ipElem = document.getElementById('wmIpAddress');
  var sheetAcadElem = document.getElementById('pdfSheetAcademyName');
  var academyName = getWatermarkAcademyName();
  if (acadElem) acadElem.innerText = academyName;
  if (sheetAcadElem) sheetAcadElem.innerText = academyName;
  if (timeElem) {
    var now = new Date();
    var pad = function(n) { return String(n).padStart(2, '0'); };
    timeElem.innerText = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  if (ipElem) {
    ipElem.innerText = getWatermarkClientIp();
  }
}

// PDF 학습자료 미리보기 모달 열기 (도서별 실제 전용 PDF 캔버스 렌더링 + 도서 맞춤형 동적 나노시트 완벽 지원)
// 나노시트 독립 관리 모달 열기 (업로드 / 본인 등록 시트 삭제 / 공개·비공개 전환)
function openAcademySheetManageModal(bookId) {
  var b = (academyBookList || []).find(function(item) { return item.id === bookId; });
  if (!b) return;
  if (!window.ContentSharing || typeof ContentSharing.openSheets !== 'function') {
    if (typeof showAcademyToast === 'function') showAcademyToast('나노시트 관리 모듈을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
    return;
  }
  return ContentSharing.openSheets(
    b,
    function (url, sheet) { openContentPdfModal(bookId, sheet); },
    {
      mode: 'manage',
      onChange: function (items) {
        var list = Array.isArray(items) ? items : [];
        b.worksheetList = list;
        b.hasSheet = list.length > 0;
        b.sheet = list.length > 0;
        b.worksheetUrl = list[0] ? list[0].url : null;
        b.pdfUrl = list[0] ? list[0].url : null;
        b.materialName = list[0] ? list[0].name : null;
        if (list.length === 0) {
          b.hasCustomSheet = false;
          b.pdfBlob = null;
          b.pdfDataUrl = null;
          b.sheetFile = null;
        }
        if (typeof renderAcademyBookTable === 'function') renderAcademyBookTable();
      }
    }
  );
}

function openContentPdfModal(bookId, selectedSheet) {
  var b = academyBookList.find(function(item) { return item.id === bookId; });
  if (window.NANO_SERVER_DATA && !selectedSheet) {
    return ContentSharing.openSheets(b, function (url, sheet) { openContentPdfModal(bookId, sheet); }, { mode: 'view' });
  }
  if (selectedSheet) b = Object.assign({}, b, { worksheetUrl: selectedSheet.url, pdfUrl: selectedSheet.url, materialName: selectedSheet.name, hasSheet: true, pdfBlob: null, pdfDataUrl: null, isMyCreation: false });
  activeViewingBook = b || null;

  // 서버에 나노시트 파일이 없는 도서는 팝업 모달을 전혀 띄우지 않고 즉시 차단
  if (!b || !checkBookHasAvailableSheet(b)) {
    showAcademyToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
    return;
  }

  var title = b ? b.title : '나노 도서';
  var fileName = b && b.materialName ? b.materialName : `${title}_나노시트.pdf`;

  var titleEl = document.getElementById('pdfModalTitle');
  if (titleEl) titleEl.innerText = `[${title}] 나노 시트 (보안 PDF 웹뷰어)`;

  var nameDisp = document.getElementById('pdfFileNameDisplay');
  if (nameDisp) nameDisp.innerText = fileName;

  var sheetBookTitle = document.getElementById('pdfSheetBookTitle');
  if (sheetBookTitle) sheetBookTitle.innerText = title;

  cancelActivePdfRender();
  resetPdfSheetPrintUi();
  updateWatermarkInfo();

  // 모달 먼저 열기
  if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
    $('#contentPdfPreviewModal').modal('show');
  } else {
    showModalVanilla('contentPdfPreviewModal');
  }

  // 1. 도서 객체에 직접 첨부된 실제 PDF Blob/File/DataURL이 있는 경우 (방금 업로드한 경우 등)
  var directPdf = (b && (b.pdfBlob || b.pdfDataUrl)) || null;
  if (!directPdf && b && b.isMyCreation) {
    var cachedData = sessionStorage.getItem('nano_last_uploaded_pdf');
    if (cachedData) {
      directPdf = cachedData;
      b.pdfDataUrl = cachedData;
    }
  }

  if (directPdf) {
    renderPdfFileWithWatermark(directPdf, b);
    return;
  }

  // 2. 이미 명시된 실제 PDF 경로가 있는 경우 바로 렌더링
  if (b && (b.pdfUrl || b.worksheetUrl)) {
    renderPdfFileWithWatermark(b.pdfUrl || b.worksheetUrl, b);
    return;
  }

  // 3. 실제 서버 DB 및 파일시스템 조회 API 호출 (api/get_worksheet.php)
  var loadingInd = document.getElementById('pdfLoadingIndicator');
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var htmlContainer = document.getElementById('nanoSheetViewerContainer');
  if (loadingInd) loadingInd.style.display = 'block';
  if (realWrapper) realWrapper.style.display = 'none';
  if (htmlContainer) htmlContainer.style.display = 'none';

  // Vercel/Node 운영 환경에서는 레거시 PHP API(get_worksheet.php) 404 대기 없이 즉시 R2 CDN 후보 로드
  if (typeof window !== 'undefined' && window.NANO_SERVER_DATA) {
    var directCandidates = extractBookPdfCandidates(b);
    if (directCandidates.length > 0) {
      tryLoadCandidatePdfs(directCandidates, 0, b);
    } else {
      if (loadingInd) loadingInd.style.display = 'none';
      if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
        $('#contentPdfPreviewModal').modal('hide');
      } else {
        hideModalVanilla('contentPdfPreviewModal');
      }
      showAcademyToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
    }
    return;
  }

  var queryParams = new URLSearchParams({
    book_id: b ? (b.serverId || b.id || '') : (bookId || ''),
    isbn: b && b.isbn ? String(b.isbn).replace(/[^0-9]/g, '') : '',
    title: b ? (b.title || '') : '',
    cover: b ? (b.cover || '') : ''
  });

  fetch('api/get_worksheet.php?' + queryParams.toString())
    .then(function(res) {
      if (!res.ok) throw new Error('API 응답 HTTP ' + res.status);
      return res.json();
    })
    .then(function(data) {
      if (data && data.ok && data.pdfUrl) {
        if (b) {
          b.pdfUrl = data.pdfUrl;
          if (data.fileName) b.materialName = data.fileName;
        }
        if (nameDisp && data.fileName) nameDisp.innerText = data.fileName;
        renderPdfFileWithWatermark(data.pdfUrl, b);
      } else {
        // API 매칭 안 된 경우 파일시스템 후보 경로 시도
        var candidates = extractBookPdfCandidates(b);
        if (candidates.length > 0) {
          tryLoadCandidatePdfs(candidates, 0, b);
        } else {
          if (loadingInd) loadingInd.style.display = 'none';
          if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
            $('#contentPdfPreviewModal').modal('hide');
          }
          showAcademyToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
        }
      }
    })
    .catch(function(err) {
      console.warn('get_worksheet.php API 조회 실패 또는 정적 프리뷰 환경, 로컬 후보 파일 순차 로드:', err);
      var candidates = extractBookPdfCandidates(b);
      if (candidates.length > 0) {
        tryLoadCandidatePdfs(candidates, 0, b);
      } else {
        if (loadingInd) loadingInd.style.display = 'none';
        if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
          $('#contentPdfPreviewModal').modal('hide');
        }
        showAcademyToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
      }
    });
}

// 등록 폼 작성 중 현재 첨부된 PDF 바로 확인 (보안 뷰어 + 워터마크 합성)
function previewCurrentUploadedPdf() {
  var bookName = (document.getElementById('reg_book_name') ? document.getElementById('reg_book_name').value : '').trim() || '도서 미리보기';
  var fileName = currentUploadedMaterial ? currentUploadedMaterial.name : `${bookName}_학습시트.pdf`;
  var fileSize = currentUploadedMaterial ? currentUploadedMaterial.size : '1.45 MB';

  document.getElementById('pdfModalTitle').innerText = `[${bookName}] 콘텐츠 학습시트 (보안 PDF 웹뷰어)`;
  document.getElementById('pdfFileNameDisplay').innerText = fileName;
  document.getElementById('pdfFileSizeDisplay').innerText = `(${fileSize} · 첨부 파일 검수)`;
  document.getElementById('pdfSheetBookTitle').innerText = bookName;

  cancelActivePdfRender();
  resetPdfSheetPrintUi();
  updateWatermarkInfo();

  // 사용자가 방금 첨부한 실제 PDF File/Blob이 있으면 PDF.js 캔버스 렌더링 + 워터마크 합성!
  if (currentUploadedPdfBlob) {
    renderPdfFileWithWatermark(currentUploadedPdfBlob);
  } else {
    showDefaultHtmlSheetView();
  }

  if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
    $('#contentPdfPreviewModal').modal('show');
  } else {
    showModalVanilla('contentPdfPreviewModal');
  }
}

// 도서 및 콘텐츠 학습자료 최종 저장
function saveAcademyBook() {
  if (window.NanoPortal && NanoPortal.remote) { showAcademyToast('학원 자체 도서 등록은 전용 서버 저장 구조가 준비된 뒤 사용할 수 있습니다.'); return; }
  var bookName = (document.getElementById('reg_book_name') ? document.getElementById('reg_book_name').value : '').trim();
  var author = (document.getElementById('reg_author') ? document.getElementById('reg_author').value : '').trim();
  var publisher = (document.getElementById('reg_publisher') ? document.getElementById('reg_publisher').value : '').trim();
  var grade = document.getElementById('reg_grade') ? document.getElementById('reg_grade').value : '초등 5~6학년';
  var category = document.getElementById('reg_category') ? document.getElementById('reg_category').value : '세계문학 / 우정';
  var memo = (document.getElementById('reg_memo') ? document.getElementById('reg_memo').value : '').trim();

  if (!bookName) {
    alert('도서명을 입력해 주세요.');
    document.getElementById('reg_book_name').focus();
    return;
  }
  if (!author) {
    alert('지은이(저자)를 입력해 주세요.');
    document.getElementById('reg_author').focus();
    return;
  }
  if (!publisher) {
    alert('출판사명을 입력해 주세요.');
    document.getElementById('reg_publisher').focus();
    return;
  }

  // 학습자료 파일 기본 처리 (없으면 자동 생성 첨부)
  var matName = currentUploadedMaterial ? currentUploadedMaterial.name : `${bookName.split('(')[0].trim()}_나노시트.pdf`;
  var matSize = currentUploadedMaterial ? currentUploadedMaterial.size : '1.45 MB';
  var matType = currentUploadedMaterial ? currentUploadedMaterial.type : '나노 시트 (PDF)';

  // 새 도서 번호 채번
  var maxId = 1004;
  academyBookList.forEach(function(b) {
    var num = parseInt(b.id, 10);
    if (!isNaN(num) && num > maxId) maxId = num;
  });
  var newId = String(maxId + 1);

  var coverPath = currentUploadedCover || 'assets/covers/cover_1001.jpg';

  var newBook = {
    id: newId,
    title: bookName,
    subtitle: '학원 자체 등록 맞춤 도서',
    author: author,
    publisher: publisher,
    category: category,
    grade: grade,
    cover: coverPath,
    materialName: matName,
    materialSize: matSize,
    materialType: matType,
    pdfBlob: currentUploadedPdfBlob,
    hasQuiz: false,
    quizSetCount: 0,
    quizStatus: '미등록',
    readCount: '0회',
    answerGuide: memo || '【나노 시트 핵심 정답】\n교사용 지도 가이드 및 정답안 등록 완료.'
  };

  academyBookList.unshift(newBook);
  lastAddedBookId = newId;

  // 도서 배정 카탈로그 갱신
  renderCartBookCatalog();
  renderAcademyBookTable();

  // 폼 초기화
  document.getElementById('reg_book_name').value = '';
  document.getElementById('reg_author').value = '';
  document.getElementById('reg_publisher').value = '';
  document.getElementById('reg_memo').value = '';
  document.getElementById('cover_preview_box').innerHTML = '<span class="text-muted" style="font-size: 11px;">표지 없음</span>';
  removeUploadedMaterial();
  currentUploadedCover = null;

  // 목록 탭으로 전환
  switchContentSubTab('list');

  showAcademyToast(`[${newBook.title}] 도서 및 콘텐츠 학습자료(PDF)가 성공적으로 등록되었습니다.`);
}

// ISBN 자동조회
function magicFetchIsbn() {
  var btn = document.getElementById('btn-isbn-fetch');
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>조회중...';
  btn.disabled = true;

  setTimeout(function() {
    document.getElementById('reg_book_name').value = '어린 왕자 (생텍쥐페리 탄생 120주년 기념판)';
    document.getElementById('reg_author').value = '앙투안 드 생텍쥐페리';
    document.getElementById('reg_publisher').value = '열린책들';
    document.getElementById('cover_preview_box').innerHTML = '<img src="assets/covers/cover_1001.jpg" style="width:100%; height:100%; object-fit:cover; border-radius:6px;">';
    document.getElementById('reg_memo').value = '【나노 시트 핵심 정답】\nQ1. 고향 별: B-612 소행성\nQ2. 마음으로 보아야 분명하게 보인다 (여우의 가르침)\nQ3. 길들임과 책임에 대한 교훈';

    // 콘텐츠 자료(PDF)도 자동 첨부
    attachSampleContentPdf();

    btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>조회 완료';
    btn.disabled = false;

    showAcademyToast('알라딘에서 서지정보, 표지 및 나노 시트(PDF)를 불러왔습니다.');
  }, 400);
}

// 학생 체험 포털 열기 (새 탭)
function previewStudentPortal() {
  window.open('student_preview.html', '_blank');
  showAcademyToast('학생 포털이 새 탭에서 열렸습니다. 배정 도서 확인 및 북퀴즈를 테스트해보세요!');
}

// ==============================================================
// 10. 마스터 계정과 100% 동일한 학원 도서 및 북퀴즈 등록/편집 모달 로직
// ==============================================================
var editingAcadBookId = null;
var editingAcadQuizSets = [];
var currentAcadQuizSetIdx = 0;
var editingAcadQuizzes = [];
var currentAcadQuizIdx = 0;
var editingAcadSheetFile = null;
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'plugin/build/pdf.worker.js';
}
var curActiveAcadQuizInput = null;

function createBlankAcadQuizQuestion() {
  return {
    question: '',
    type: 'CHOICE',
    optionCount: 3,
    mediaType: 'none',
    mediaUrl: '',
    mediaCaption: '',
    mediaName: '',
    opt1: '',
    opt2: '',
    opt3: '',
    opt4: '',
    opt5: '',
    subjectiveAnswer: '',
    ans: '1',
    hint: ''
  };
}

function getInitialAcadQuizList(book) {
  if (book && Array.isArray(book.quizList) && book.quizList.length > 0) {
    return JSON.parse(JSON.stringify(book.quizList));
  }
  return [createBlankAcadQuizQuestion()];
}

// 도서별 퀴즈 세트 다중 관리 (본사, 타 가맹점, 우리 학원 세트)
// 미등록 도서인 경우 임의의 빈 세트를 자동 생성하지 않고 빈 배열([])을 반환하여 [+ 새 북퀴즈 추가] 클릭 시 생성되도록 유지
function ensureAcadBookQuizSets(book) {
  if (book && Array.isArray(book.quizSets) && book.quizSets.length > 0) {
    return JSON.parse(JSON.stringify(book.quizSets));
  }
  if (window.NANO_SERVER_DATA) {
    return [];
  }

  if (book && Array.isArray(book.quizSets) && book.quizSets.length === 0) {
    return [];
  }

  if (book && typeof getAcademyBookQuizSetCount === 'function' && getAcademyBookQuizSetCount(book) === 0) {
    return [];
  }

  var defaultHQQuizzes = getInitialAcadQuizList(book);
  var sets = [
    {
      id: 'qs_hq_' + (book ? book.id : 'new'),
      authorType: 'HQ',
      authorName: '본사',
      academyName: '본사 직속(HQ)',
      isMine: false,
      questions: defaultHQQuizzes
    }
  ];

  // '어린 왕자' 등 주요 도서에 타 가맹점(A 학원) 및 우리 학원 샘플 퀴즈 세트 구성
  if (book && book.title && book.title.includes('어린 왕자')) {
    sets.push({
      id: 'qs_acad_a_' + book.id,
      authorType: 'ACADEMY',
      authorName: 'A 학원',
      academyName: '울산 삼산 인재리딩캠퍼스',
      isMine: false,
      questions: [
        {
          question: '[A 학원 출제] 어린 왕자가 살던 고향 별의 명칭으로 알맞은 것은 무엇인가요?',
          opt1: 'A-101 소행성',
          opt2: 'B-612 소행성',
          opt3: 'C-303 소행성',
          opt4: 'D-909 소행성',
          ans: '2',
          hint: 'B-612 소행성입니다.'
        },
        {
          question: '[A 학원 출제] 여우가 어린 왕자에게 알려준 ㉠길들임의 참된 의미는 무엇인가요?',
          opt1: '상대를 내 마음대로 통제하는 것',
          opt2: '서로에게 특별한 관계를 맺고 책임을 다하는 것',
          opt3: '정해진 시간에 먹이를 주는 것',
          opt4: '상대의 약점을 모두 알아내는 것',
          ans: '2',
          hint: '세상에서 오직 하나뿐인 소중한 존재가 되는 과정'
        }
      ]
    });

    sets.push({
      id: 'qs_my_' + book.id,
      authorType: 'ACADEMY',
      authorName: '우리 학원',
      academyName: '나노 독서아카데미 본원',
      isMine: true,
      questions: [
        {
          question: '[우리 학원 자체 출제 1번] 어린 왕자가 지구 사막에서 만난 비행사에게 처음으로 그려달라고 부탁한 동물은 무엇인가요?',
          opt1: '양 한 마리',
          opt2: '비행기 프로펠러',
          opt3: '사막의 여우',
          opt4: '소행성의 장미꽃',
          ans: '1',
          hint: '상자에 구멍을 뚫어 넣어주었던 작은 동물입니다.'
        }
      ]
    });
  }

  return sets;
}

// ==============================================================
// 6-A. 학원 신규 도서 등록 및 서지 정보 수정 모달 로직 (본사와 100% 동일 규격)
// ==============================================================
var originalEditingAcadBookId = null;

// 카테고리 1별 학원 생각담기 제시문 세트
var ACAD_THINK_PROMPTS_NOVEL = [
  "주인공이 옆에 있다면 하고 싶은 이야기를 적어주세요.",
  "이 책을 읽고 가장 많이 떠오른 내 주변의 사람은 누구이며 그 이유는 무엇인가요?",
  "이야기는 끝났지만, 그 이후 어떤 일이 벌어졌는지 상상해서 이야기를 만들어주세요.",
  "기억나는 장면이나 문장을 적어보세요.",
  "이 책에서 얻은 교훈이 있다면?",
  "가장 기억에 남는 등장인물은 누구이며 그 이유는 무엇인가요?",
  "이 책을 친구에게 추천한다면, 뭐라고 소개하고 싶은가요?"
];

var ACAD_THINK_PROMPTS_NONFICTION = [
  "이 책을 읽고 생각난 사람은 누구이며 이유는 무엇인가요?",
  "이 책에서 가장 기억에 남은 내용은 무엇인가요?",
  "책을 읽고 새롭게 알게된 내용은 무엇인가요?",
  "이 책을 추천한다면 어떻게 설명하고 싶나요?"
];

function updateAcadThinkPresets(cat1) {
  var select = document.getElementById("abEditThinkPresetSelect");
  if (!select) return;

  var isNonfiction = (cat1 === "비문학/정보글" || cat1 === "비문학" || cat1 === "C");
  var prompts = isNonfiction ? ACAD_THINK_PROMPTS_NONFICTION : ACAD_THINK_PROMPTS_NOVEL;

  select.innerHTML = prompts.map(function(p, i) {
    return `<option value="${p}">${i + 1}. ${p}</option>`;
  }).join("");

  var textarea = document.getElementById("abEditThinkInsert");
  if (textarea && prompts.length > 0) {
    textarea.value = prompts[0];
  }
}

function onAcadCategory1Changed(cat1) {
  updateAcadThinkPresets(cat1);
  if (!originalEditingAcadBookId) {
    generateAcademyBookId();
  }
}

function onAcadCategory2Changed(cat2) {
  if (!originalEditingAcadBookId) {
    generateAcademyBookId();
  }
}

function onAcadGradeChanged(grade) {
  if (!originalEditingAcadBookId) {
    generateAcademyBookId();
  }
}

function applyAcadThinkPresetToInput(val) {
  var textarea = document.getElementById("abEditThinkInsert");
  if (textarea) textarea.value = val;
}

function switchAcadThinkMode(mode) {
  var btnPreset = document.getElementById("btnAcadThinkPreset");
  var btnCustom = document.getElementById("btnAcadThinkCustom");
  var btnNone = document.getElementById("btnAcadThinkNone");
  var presetWrap = document.getElementById("acadThinkPresetWrap");
  var customWrap = document.getElementById("acadThinkCustomWrap");
  var noneNotice = document.getElementById("acadThinkNoneNotice");

  if (!btnPreset || !btnCustom || !btnNone) return;

  btnPreset.classList.remove("active");
  btnCustom.classList.remove("active");
  btnNone.classList.remove("active");

  if (mode === "preset") {
    btnPreset.classList.add("active");
    if (presetWrap) presetWrap.style.display = "block";
    if (customWrap) customWrap.style.display = "block";
    if (noneNotice) noneNotice.style.display = "none";
    var select = document.getElementById("abEditThinkPresetSelect");
    if (select) applyAcadThinkPresetToInput(select.value);
  } else if (mode === "custom") {
    btnCustom.classList.add("active");
    if (presetWrap) presetWrap.style.display = "none";
    if (customWrap) customWrap.style.display = "block";
    if (noneNotice) noneNotice.style.display = "none";
  } else {
    btnNone.classList.add("active");
    if (presetWrap) presetWrap.style.display = "none";
    if (customWrap) customWrap.style.display = "none";
    if (noneNotice) noneNotice.style.display = "block";
    var textarea = document.getElementById("abEditThinkInsert");
    if (textarea) textarea.value = "";
  }
}

function toggleAcadSingleBookCheckbox(isSingle) {
  var seriesInput = document.getElementById("abEditSeries");
  if (seriesInput) {
    seriesInput.disabled = isSingle;
    if (isSingle) {
      seriesInput.value = "";
      seriesInput.placeholder = "단권으로 지정되었습니다.";
    } else {
      seriesInput.placeholder = "예: 해리포터 시리즈, 한국사 편지";
    }
  }
}

// -------------------------------------------------------------
// 학원 도서 관리 코드 자동 채번 (규칙: [Cat2][Cat1][Grade][5자리순번])
// 예: 외서(F) + 소설(A) + 1학년(1) + 첫번째 => FA100001
// 예: 국내서(K) + 인물이야기(B) + 2학년(2) + 두번째 => KB200002
// -------------------------------------------------------------
function generateAcademyBookId() {
  var idInput = document.getElementById("abEditId");
  if (window.NanoPortal && NanoPortal.remote) {
    if (idInput) idInput.value = "";
    return "";
  }
  var cat1El = document.getElementById("abEditCat1");
  var cat2El = document.getElementById("abEditCat2");
  var gradeEl = document.getElementById("abEditGrade");

  var cat1Val = cat1El ? cat1El.value : "소설";
  var cat2Val = cat2El ? cat2El.value : "국내서";
  var gradeVal = gradeEl ? gradeEl.value : "초등 1학년";

  var c2Code = "K";
  if (cat2Val.includes("외서") || cat2Val === "F") c2Code = "F";
  else if (cat2Val.includes("구분") || cat2Val === "N") c2Code = "N";

  var c1Code = "A";
  if (cat1Val.includes("인물") || cat1Val.includes("위인") || cat1Val === "B") c1Code = "B";
  else if (cat1Val.includes("비문학") || cat1Val.includes("정보") || cat1Val === "C") c1Code = "C";

  var gCode = "1";
  if (gradeVal.includes("유치") || gradeVal.includes("미취학")) gCode = "0";
  else if (gradeVal.includes("1학년") && !gradeVal.includes("중등")) gCode = "1";
  else if (gradeVal.includes("2학년") && !gradeVal.includes("중등")) gCode = "2";
  else if (gradeVal.includes("3학년") && !gradeVal.includes("중등")) gCode = "3";
  else if (gradeVal.includes("4학년")) gCode = "4";
  else if (gradeVal.includes("5학년")) gCode = "5";
  else if (gradeVal.includes("6학년")) gCode = "6";
  else if (gradeVal.includes("중등 1학년") || gradeVal.includes("중1")) gCode = "7";
  else if (gradeVal.includes("중등 2학년") || gradeVal.includes("중2")) gCode = "8";
  else if (gradeVal.includes("중등 3학년") || gradeVal.includes("중3")) gCode = "9";
  else {
    var m = gradeVal.match(/\d/);
    if (m) gCode = m[0];
  }

  var prefix = `${c2Code}${c1Code}${gCode}`;
  var maxSeq = 0;

  academyBookList.forEach(function(b) {
    var bCode = String((b && (b.bookNo || b.id)) || '');
    if (bCode.startsWith(prefix)) {
      var numPart = bCode.slice(prefix.length);
      var num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });

  var nextSeq = String(maxSeq + 1).padStart(5, "0");
  var newId = `${prefix}${nextSeq}`;
  if (idInput) idInput.value = newId;
  return newId;
}

// -------------------------------------------------------------
// [서비스 운영 관리 - 테마 관리] 주제 태그 드롭박스 렌더링 (학원 모달용)
// -------------------------------------------------------------
function renderThemeSelectForAcademyBook(selectedTag = "") {
  var select = document.getElementById("abEditThemeTagSelect");
  if (!select) return;

  var currentThemes = [];
  try {
    var raw = localStorage.getItem("NANO_MASTER_THEMES");
    if (raw) {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) currentThemes = parsed;
    }
  } catch(e) {}

  if (currentThemes.length === 0 && typeof window !== "undefined" && window.NANO_SERVER_THEMES && Array.isArray(window.NANO_SERVER_THEMES) && window.NANO_SERVER_THEMES.length > 0) {
    currentThemes = window.NANO_SERVER_THEMES;
  }
  if (currentThemes.length === 0 && typeof themeList !== "undefined" && Array.isArray(themeList) && themeList.length > 0) {
    currentThemes = themeList;
  }

  if (window.NANO_SERVER_DATA && window.NANO_BRAND === 'JD') currentThemes = window.NANO_SERVER_THEMES || [];
  var targetVal = Array.isArray(selectedTag) ? (selectedTag[0] || "") : selectedTag;

  select.innerHTML = currentThemes.map(function(t) {
    var tagVal = t.tag || `#${t.title.replace(/\s+/g, '')}`;
    var isSelected = (targetVal && targetVal === tagVal);
    var label = t.title ? `${tagVal} (${t.title})` : tagVal;
    return `<option value="${tagVal}" ${isSelected ? 'selected' : ''}>${label}</option>`;
  }).join("");
}

// -------------------------------------------------------------
// 학원 세부 태그 동적 입력 슬롯 관리 (디폴트 2칸, 최대 5칸, +추가 및 삭제)
// -------------------------------------------------------------
var acadDetailTagsState = ["", ""];

function initAcadDetailTags(tagStringOrArray) {
  if (Array.isArray(tagStringOrArray)) {
    acadDetailTagsState = tagStringOrArray.filter(function(t) { return t && t.trim() !== ""; });
  } else if (typeof tagStringOrArray === "string" && tagStringOrArray.trim() !== "") {
    var raw = tagStringOrArray.split(/[\s,#]+/).map(function(t) { return t.trim(); }).filter(Boolean);
    acadDetailTagsState = raw;
  } else {
    acadDetailTagsState = ["", ""];
  }

  while (acadDetailTagsState.length < 2) {
    acadDetailTagsState.push("");
  }
  if (acadDetailTagsState.length > 5) {
    acadDetailTagsState = acadDetailTagsState.slice(0, 5);
  }
  renderAcadDetailTagSlots();
}

function renderAcadDetailTagSlots() {
  var container = document.getElementById("abDetailTagsContainer");
  var countEl = document.getElementById("abDetailTagCount");
  var addBtn = document.getElementById("btnAddAcadDetailTagSlot");
  if (!container) return;

  if (countEl) countEl.innerText = acadDetailTagsState.length;
  if (addBtn) addBtn.disabled = acadDetailTagsState.length >= 5;

  var placeholders = ["예: 문해력향상", "예: 세계명작", "예: 창의융합", "예: 감정표현", "예: 성장스토리"];

  container.innerHTML = acadDetailTagsState.map(function(val, idx) {
    var canRemove = acadDetailTagsState.length > 2;
    return `
      <div class="input-group input-group-sm mb-1.5" style="border-radius: 6px; overflow: hidden;">
        <div class="input-group-prepend">
          <span class="input-group-text bg-white font-weight-bold text-muted" style="font-size: 12px; border-color: var(--border-medium); min-width: 82px;">
            <i class="fa-solid fa-hashtag text-warning mr-1"></i>태그 ${idx + 1}
          </span>
        </div>
        <input type="text" class="form-control form-control-beige acad-detail-tag-input" 
               value="${val.replace(/^#/, '')}" 
               placeholder="${placeholders[idx] || '태그 직접 입력'}" 
               oninput="acadDetailTagsState[${idx}] = this.value"
               style="font-size: 12.5px;">
        ${canRemove ? `
          <div class="input-group-append">
            <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeAcadDetailTagSlot(${idx})" title="이 태그 칸 삭제" style="border-color: var(--border-medium); font-size: 11px; padding: 0 10px;">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }).join("");
}

function addAcadDetailTagSlot() {
  if (acadDetailTagsState.length >= 5) {
    showAcademyToast("세부 태그는 최대 5개까지 등록할 수 있습니다.");
    return;
  }
  var inputs = document.querySelectorAll(".acad-detail-tag-input");
  inputs.forEach(function(inp, i) { if (acadDetailTagsState[i] !== undefined) acadDetailTagsState[i] = inp.value; });
  acadDetailTagsState.push("");
  renderAcadDetailTagSlots();
}

function removeAcadDetailTagSlot(idx) {
  if (acadDetailTagsState.length <= 2) {
    showAcademyToast("세부 태그 칸은 최소 2개 이상 유지되어야 합니다.");
    return;
  }
  var inputs = document.querySelectorAll(".acad-detail-tag-input");
  inputs.forEach(function(inp, i) { if (acadDetailTagsState[i] !== undefined) acadDetailTagsState[i] = inp.value; });
  acadDetailTagsState.splice(idx, 1);
  renderAcadDetailTagSlots();
}

function getAcadDetailTagsValue() {
  var inputs = document.querySelectorAll(".acad-detail-tag-input");
  var tags = [];
  inputs.forEach(function(inp) {
    var v = inp.value.trim().replace(/^#/, "");
    if (v) tags.push(`#${v}`);
  });
  return tags.join(" ");
}

// -------------------------------------------------------------
// [학원 도서 지능형 서지 분석 알고리즘]
// -------------------------------------------------------------
function detectAcadBookSeries(title, rawSeries) {
  if (rawSeries && rawSeries.trim() && rawSeries !== "단권") {
    return { isSeries: true, seriesName: rawSeries.trim() };
  }
  if (!title) return { isSeries: false, seriesName: "단권" };

  const clean = title.trim();
  const bracketMatch = clean.match(/^(.*?)\s*[\(\[](.*?(?:권|탄|부|시리즈|편|vol|season|\d+).*?)[\)\]]/i);
  if (bracketMatch) {
    const sName = bracketMatch[1].trim();
    if (sName.length >= 2 && !/^\d+$/.test(sName)) {
      return { isSeries: true, seriesName: sName };
    }
  }

  const endNumMatch = clean.match(/^(.*?)\s+(\d{1,3})\s*(?:권|탄|부|편|화)?$/);
  if (endNumMatch) {
    const sName = endNumMatch[1].trim();
    if (sName.length >= 2 && !/^(19|20)\d\d$/.test(sName)) {
      return { isSeries: true, seriesName: sName };
    }
  }

  if (clean.includes("시리즈") || clean.includes("세트") || clean.includes("전집") || clean.includes("문고")) {
    const sName = clean.replace(/\s*(?:전집|세트|시리즈|문고).*$/, " 시리즈").trim();
    return { isSeries: true, seriesName: sName };
  }

  return { isSeries: false, seriesName: "단권" };
}

function detectAcadBookCategory2(isbn, doc) {
  const isbnStr = (isbn || "").replace(/[^0-9]/g, "");
  if (isbnStr.startsWith("978") && !isbnStr.startsWith("97889")) return "외서";
  if (doc && doc.translators && Array.isArray(doc.translators) && doc.translators.length > 0) return "외서";

  const allText = `${doc ? doc.title || "" : ""} ${doc && Array.isArray(doc.authors) ? doc.authors.join(" ") : (doc ? doc.authors || "" : "")} ${doc ? doc.publisher || "" : ""}`;
  if (!/[ㄱ-ㅎ|ㅏ-ㅣ|가-힣]/.test(allText) && /[a-zA-Z]/.test(allText)) return "외서";

  const authorStr = doc && Array.isArray(doc.authors) ? doc.authors.join(", ") : (doc ? doc.authors || "" : "");
  if (authorStr.includes("·") || authorStr.includes(" 드 ") || authorStr.includes(" 생텍쥐페리") || authorStr.includes(" 롤링") || authorStr.includes(" 셰익스피어") || authorStr.includes(" 톨스토이")) {
    return "외서";
  }
  return "국내서";
}

function detectAcadBookCategory1(doc) {
  const text = `${(doc && doc.title) || ""} ${(doc && doc.contents) || ""}`;
  const bioKws = ["위인", "전기", "평전", "인물 이야기", "위인전", "who?", "Who?", "자서전", "생애", "세종대왕", "이순신", "안중근", "정약용", "헬렌 켈러", "에디슨", "아인슈타인", "스티브 잡스", "마더 테레사", "간디", "링컨", "김구", "유관순", "신사임당"];
  for (const kw of bioKws) {
    if (text.includes(kw)) return "인물 이야기 (위인)";
  }

  const nonFicKws = ["과학", "역사", "한국사", "세계사", "사회", "경제", "수학", "백과", "탐구", "사전", "지식", "정보", "원리", "실험", "우주", "식물", "환경", "철학", "교양", "인문", "상식", "법", "정치", "코딩", "인공지능", "생태", "지리", "설명문"];
  for (const kw of nonFicKws) {
    if (text.includes(kw)) return "비문학/정보글";
  }
  return "소설";
}

function detectAcadBookGrade(doc) {
  const text = `${(doc && doc.title) || ""} ${(doc && doc.contents) || ""}`;
  if (/유아|그림책|보드북|미취학|유치|[3-7]세|누리과정/.test(text)) return "유치부";
  if (/초등\s*1|초1|초등\s*저학년|저학년용/.test(text)) return "초등 1학년";
  if (/초등\s*2|초2/.test(text)) return "초등 2학년";
  if (/초등\s*3|초3|초등\s*중학년|중학년용/.test(text)) return "초등 3학년";
  if (/초등\s*4|초4/.test(text)) return "초등 4학년";
  if (/초등\s*5|초5|초등\s*고학년|고학년용/.test(text)) return "초등 5학년";
  if (/초등\s*6|초6/.test(text)) return "초등 6학년";
  if (/중등\s*1|중1|중학생|청소년\s*초기/.test(text)) return "중등 1학년";
  if (/중등\s*2|중2|청소년\s*문학|청소년용/.test(text)) return "중등 2학년";
  if (/중등\s*3|중3/.test(text)) return "중등 3학년";
  return "초등 5학년";
}

// -------------------------------------------------------------
// ISBN 도서 정보 자동 조회 (학원 모달용)
// -------------------------------------------------------------
// 기등록 학원 도서 편집 시 실수로 ISBN이 수정되지 않도록 잠금 상태를 제어하고, 'ISBN 편집' 버튼으로 잠금을 해제합니다.
function setAcadBookIsbnLocked(locked, formReadOnly) {
  var isbnInput = document.getElementById("abEditIsbn");
  var btn = document.getElementById("btnAcadIsbnFetch");
  var isLocked = Boolean(locked || formReadOnly);
  if (isbnInput) {
    isbnInput.disabled = isLocked;
    isbnInput.readOnly = isLocked;
    isbnInput.style.background = isLocked ? "#f1f5f9" : "";
    isbnInput.style.cursor = isLocked ? "not-allowed" : "";
    isbnInput.style.color = isLocked ? "#475569" : "";
  }
  if (btn) {
    btn.dataset.isbnMode = isLocked ? "edit" : "lookup";
    btn.disabled = Boolean(formReadOnly);
    btn.innerHTML = isLocked
      ? '<i class="fa-solid fa-pen-to-square mr-1"></i>ISBN 편집'
      : '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
  }
}

async function lookupAcademyIsbn() {
  var isbnInput = document.getElementById("abEditIsbn");
  var btn = document.getElementById("btnAcadIsbnFetch");
  if (btn && btn.dataset.isbnMode === "edit") {
    setAcadBookIsbnLocked(false, false);
    if (isbnInput) {
      isbnInput.focus();
      isbnInput.select();
    }
    return;
  }

  var isbn = isbnInput ? isbnInput.value.trim().replace(/[^0-9xX]/g, "") : "";
  if (!isbn) {
    showAcademyToast("ISBN 13자리 번호를 입력해 주세요.", "warning");
    if (isbnInput) isbnInput.focus();
    return;
  }

  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>카카오 조회중...';
    btn.disabled = true;
  }

  const kakaoApiKey = "11d75cc8189f15ddf547b5538827d04d";
  const apiUrl = `https://dapi.kakao.com/v3/search/book?target=isbn&query=${encodeURIComponent(isbn)}`;

  try {
    const res = await fetch(apiUrl, {
      method: "GET",
      headers: {
        "Authorization": `KakaoAK ${kakaoApiKey}`
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }

    const data = await res.json();

    if (data && data.documents && data.documents.length > 0) {
      const doc = data.documents[0];
      const title = doc.title || "";
      let author = Array.isArray(doc.authors) && doc.authors.length > 0
        ? doc.authors.join(", ")
        : (typeof doc.authors === "string" ? doc.authors.trim() : "");
      if (!author && typeof resolveAcadMissingIsbnAuthor === "function") {
        author = await resolveAcadMissingIsbnAuthor(isbn, doc);
      }
      const publisher = doc.publisher || "";
      let cover = doc.thumbnail || "";

      if (cover && cover.includes("R120x174")) {
        cover = cover.replace("R120x174", "R300x0");
      }

      if (document.getElementById("abEditTitle")) document.getElementById("abEditTitle").value = title;
      if (document.getElementById("abEditAuthor")) document.getElementById("abEditAuthor").value = author;
      if (document.getElementById("abEditPublisher")) document.getElementById("abEditPublisher").value = publisher;

      // 지능형 서지 분석 적용
      const seriesInfo = detectAcadBookSeries(title, "");
      const isSingle = !seriesInfo.isSeries;
      const singleCheck = document.getElementById("abEditIsSingle");
      const seriesInput = document.getElementById("abEditSeries");
      if (singleCheck) singleCheck.checked = isSingle;
      if (typeof toggleAcadSingleBookCheckbox === "function") toggleAcadSingleBookCheckbox(isSingle);
      if (seriesInput && !isSingle) seriesInput.value = seriesInfo.seriesName;

      const detectedCat1 = detectAcadBookCategory1(doc);
      const detectedCat2 = detectAcadBookCategory2(isbn, doc);
      const detectedGrade = detectAcadBookGrade(doc);

      if (document.getElementById("abEditCat1")) {
        document.getElementById("abEditCat1").value = detectedCat1;
        if (typeof onAcadCategory1Changed === "function") onAcadCategory1Changed(detectedCat1);
      }
      if (document.getElementById("abEditCat2")) {
        document.getElementById("abEditCat2").value = detectedCat2;
        if (typeof onAcadCategory2Changed === "function") onAcadCategory2Changed(detectedCat2);
      }
      if (document.getElementById("abEditGrade")) {
        document.getElementById("abEditGrade").value = detectedGrade;
        if (typeof onAcadGradeChanged === "function") onAcadGradeChanged(detectedGrade);
      }

      if (cover) {
        if (document.getElementById("abEditCover")) document.getElementById("abEditCover").value = cover;
        updateAcadCoverPreview(cover);
      }

      if (btn) {
        btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>조회 완료';
        btn.disabled = false;
        setTimeout(function() {
          if (btn.dataset.isbnMode === 'lookup') {
            btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
          }
        }, 2000);
      }
      const seriesText = isSingle ? "단권" : `시리즈(${seriesInfo.seriesName})`;
      showAcademyToast(`[ISBN: ${isbn}] '${title}' (${seriesText} / ${detectedCat1} / ${detectedCat2}) 분석 완료!`);
    } else {
      showAcademyToast(`해당 ISBN(${isbn})에 대한 카카오 도서 검색 결과가 없습니다. 직접 입력해주세요.`, "warning");
      if (btn) {
        btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
        btn.disabled = false;
      }
    }
  } catch (err) {
    console.warn("카카오 API 실시간 조회 실패 (오프라인/네트워크 오류), 내장 데이터 백업 적용:", err);

    var isbnMap = {
      "9788932917245": {
        title: "어린 왕자",
        author: "앙투안 드 생텍쥐페리",
        publisher: "열린책들",
        grade: "초등 5학년",
        cat1: "소설",
        cat2: "외서",
        cover: "assets/covers/cover_1001.jpg"
      },
      "9788936434120": {
        title: "아몬드",
        author: "손원평",
        publisher: "창비",
        grade: "중등 2학년",
        cat1: "소설",
        cat2: "국내서",
        cover: "assets/covers/cover_1002.jpg"
      }
    };

    var data = isbnMap[isbn] || {
      title: `[ISBN-${isbn.slice(-4)}] 신규 맞춤 도서`,
      author: "국립중앙도서관 수록 작가",
      publisher: "나노교육출판",
      grade: "초등 5학년",
      cat1: "소설",
      cat2: "국내서",
      cover: "assets/covers/cover_1001.jpg"
    };

    if (document.getElementById("abEditTitle")) document.getElementById("abEditTitle").value = data.title;
    if (document.getElementById("abEditAuthor")) document.getElementById("abEditAuthor").value = data.author;
    if (document.getElementById("abEditPublisher")) document.getElementById("abEditPublisher").value = data.publisher;
    if (document.getElementById("abEditGrade")) document.getElementById("abEditGrade").value = data.grade;
    if (document.getElementById("abEditCat1")) document.getElementById("abEditCat1").value = data.cat1;
    if (document.getElementById("abEditCat2")) document.getElementById("abEditCat2").value = data.cat2;
    if (typeof onAcadCategory1Changed === "function") onAcadCategory1Changed(data.cat1);
    if (typeof onAcadCategory2Changed === "function") onAcadCategory2Changed(data.cat2);
    if (document.getElementById("abEditCover")) document.getElementById("abEditCover").value = data.cover;
    updateAcadCoverPreview(data.cover);

    if (btn) {
      btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>조회 완료';
      btn.disabled = false;
      setTimeout(function() {
        if (btn.dataset.isbnMode === 'lookup') {
          btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
        }
      }, 2000);
    }
    showAcademyToast(`[ISBN: ${isbn}] 서지정보가 자동 입력되었습니다.`);
  }
}

// -------------------------------------------------------------
// 학원 도서 등록 / 편집 / 상세 조회 폼 읽기 전용 상태 제어
// -------------------------------------------------------------
function setAcadBookFormReadOnly(isReadOnly, sourceName) {
  var form = document.getElementById('academyBookOnlyForm');
  if (!form) return;

  // 1. 모든 input, select, textarea 순회하며 disabled 설정
  var inputs = form.querySelectorAll('input, select, textarea');
  inputs.forEach(function(el) {
    if (el.id === 'abEditId') return; // 코드는 항상 readonly
    if (isReadOnly) {
      el.setAttribute('disabled', 'disabled');
    } else {
      el.removeAttribute('disabled');
    }
  });

  // 2. 검색/조회 보조 버튼 제어
  var isbnBtn = document.getElementById('btnAcadIsbnFetch');
  if (isbnBtn) {
    if (isReadOnly) isbnBtn.setAttribute('disabled', 'disabled');
    else isbnBtn.removeAttribute('disabled');
  }

  var btnCoverUrl = document.getElementById('btnAcadCoverModeUrl');
  var btnCoverFile = document.getElementById('btnAcadCoverModeFile');
  if (btnCoverUrl) {
    if (isReadOnly) btnCoverUrl.setAttribute('disabled', 'disabled');
    else btnCoverUrl.removeAttribute('disabled');
  }
  if (btnCoverFile) {
    if (isReadOnly) btnCoverFile.setAttribute('disabled', 'disabled');
    else btnCoverFile.removeAttribute('disabled');
  }

  // 3. 생각담기 세그먼트 버튼 제어
  var thinkSegBtns = document.querySelectorAll('.think-seg-btn');
  thinkSegBtns.forEach(function(btn) {
    if (btn) {
      if (isReadOnly) {
        btn.style.pointerEvents = 'none';
        btn.style.opacity = '0.6';
      } else {
        btn.style.pointerEvents = '';
        btn.style.opacity = '';
      }
    }
  });

  // 4. 모달 상단 읽기 전용 안내 배너 제어
  var alertEl = document.getElementById('acadBookReadOnlyAlert');
  var msgEl = document.getElementById('acadBookReadOnlyMsg');
  if (alertEl) {
    if (isReadOnly) {
      if (msgEl) {
        msgEl.innerHTML = `<strong>${sourceName || '본사 공식 / 타 가맹점'}</strong> 도서입니다. 서지 정보 및 나노시트/생각담기를 안전하게 조회할 수 있으며, 내용 수정은 제한됩니다.`;
      }
      alertEl.style.display = 'flex';
    } else {
      alertEl.style.display = 'none';
    }
  }

  // 5. 모달 푸터 버튼 제어 (읽기 전용 시 저장 버튼 숨김 & 닫기 버튼 전환)
  var submitBtn = document.getElementById('btnSubmitAcadBookOnly');
  var cancelBtn = document.getElementById('btnCancelAcadBookOnly');
  var footerNotice = document.getElementById('acadBookModalFooterNotice');

  if (submitBtn) {
    submitBtn.style.display = isReadOnly ? 'none' : 'inline-block';
  }
  if (cancelBtn) {
    if (isReadOnly) {
      cancelBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>확인 (닫기)';
      cancelBtn.className = 'btn btn-beige-primary px-4 font-weight-bold';
    } else {
      cancelBtn.innerHTML = '취소';
      cancelBtn.className = 'btn btn-beige-secondary px-3 mr-2';
    }
  }
  if (footerNotice) {
    footerNotice.innerHTML = isReadOnly
      ? '<i class="fa-solid fa-circle-info text-info mr-1"></i>도서 서지 정보 상세 조회 모드입니다. (읽기 전용)'
      : '<i class="fa-solid fa-shield-halved text-success mr-1"></i>도서 정보 저장 시 우리 학원의 도서 목록 및 배정 풀에 즉시 반영됩니다.';
  }
}

// -------------------------------------------------------------
// 학원 신규 도서 등록 / 편집 / 상세 조회 모달 열기
// -------------------------------------------------------------
function openAcademyBookOnlyAddModal(id = null) {
  if (document.getElementById('abSheetVisibility')) document.getElementById('abSheetVisibility').value = 'Y';
  var isNew = !id;
  originalEditingAcadBookId = isNew ? null : id;
  var book = isNew ? null : academyBookList.find(function(b) { return b.id === id; });

  // 내가 등록한 도서인지 판별 (false인 경우 상세 조회 전용 모드로 오픈)
  var isReadOnly = false;
  var sourceName = '';
  if (!isNew && book) {
    if (!isBookCreatedByMyAcademy(book)) {
      isReadOnly = true;
      sourceName = (!book.creatorType || book.creatorType === 'HQ' || (book.academyName && book.academyName.includes('본사')))
        ? '본사 직속 공식 도서'
        : (book.academyName ? `[${book.academyName}] 등록 도서` : '타 가맹점 등록 도서');
    }
  }

  // 1. 모달 타이틀 설정
  var titleEl = document.getElementById('acadBookModalTitle');
  if (titleEl) {
    if (isNew) {
      titleEl.innerHTML = '<i class="fa-solid fa-book-medical mr-2 text-warning"></i>학원 신규 도서 등록';
    } else if (isReadOnly) {
      titleEl.innerHTML = `<i class="fa-solid fa-book-open-reader mr-2 text-primary"></i>도서 상세 정보 조회 <span class="badge-soft badge-soft-warning ml-1" style="font-size: 11px;"><i class="fa-solid fa-lock mr-1"></i>읽기 전용 (${sourceName})</span>`;
    } else {
      titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square mr-2 text-warning"></i>학원 도서 서지 정보 편집 <span class="badge-soft badge-soft-neutral ml-1" style="font-size: 11px;">${book.id}</span>`;
    }
  }

  // 폼 필드 읽기 전용/편집 활성화 상태 적용
  setAcadBookFormReadOnly(isReadOnly, sourceName);

  // 2. 카테고리 1, 카테고리 2, 학년 바인딩
  var cat1 = (book && book.cat1) ? book.cat1 : "소설";
  var cat2 = (book && book.cat2) ? book.cat2 : "국내서";
  var grade = (book && book.grade) ? book.grade : "초등 5학년";

  if (document.getElementById('abEditCat1')) document.getElementById('abEditCat1').value = cat1;
  if (document.getElementById('abEditCat2')) document.getElementById('abEditCat2').value = cat2;
  if (document.getElementById('abEditGrade')) document.getElementById('abEditGrade').value = grade;

  // 3. 도서 관리 코드 채번/세팅
  if (isNew) {
    generateAcademyBookId();
  } else {
    if (document.getElementById('abEditId')) document.getElementById('abEditId').value = book.bookNo || book.id;
  }

  // 5. ISBN 바인딩 (신규 도서 등록 시 활성화/조회, 기등록 도서는 비활성화/ISBN 편집 버튼 전환)
  var isbnInput = document.getElementById('abEditIsbn');
  if (isbnInput) {
    var editCoverIsbnMatch = book ? String(book.cover || book.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i) : null;
    isbnInput.value = book ? String(book.isbn || book.isbn13 || (editCoverIsbnMatch ? editCoverIsbnMatch[1] : '') || '').trim() : '';
  }
  setAcadBookIsbnLocked(!isNew, isReadOnly);

  // 6. 기본 서지 정보 바인딩 (신규 등록 시 공란 유지)
  if (document.getElementById('abEditTitle')) document.getElementById('abEditTitle').value = isNew ? '' : book.title;
  if (document.getElementById('abEditAuthor')) document.getElementById('abEditAuthor').value = isNew ? '' : book.author;
  if (document.getElementById('abEditPublisher')) document.getElementById('abEditPublisher').value = isNew ? '' : (book.publisher || '');

  // 7. 시리즈명 & 단권 (시리즈명이 비어있거나 '단권'인 경우 단권 체크박스 자동 체크)
  var hasValidSeries = !!(book && book.series && book.series.trim() !== '' && book.series.trim() !== '단권');
  var isSingle = isNew ? false : (!hasValidSeries || book.isSingle === true || book.series === '단권');
  if (document.getElementById('abEditIsSingle')) document.getElementById('abEditIsSingle').checked = isSingle;
  toggleAcadSingleBookCheckbox(isSingle);
  if (document.getElementById('abEditSeries')) {
    document.getElementById('abEditSeries').value = hasValidSeries ? book.series.trim() : '';
  }

  // 8. 주제 분류 태그 (드롭박스 - 테마 관리 연동)
  var selectedThemeTag = (book && (book.themeTag || book.tag || (book.themeName ? ('#' + book.themeName) : '') || (book.subject ? ('#' + book.subject) : ''))) || ((book && Array.isArray(book.tags) && book.tags[0]) ? book.tags[0] : "");
  renderThemeSelectForAcademyBook(selectedThemeTag);

  // 9. 세부 태그 동적 입력 슬롯 초기화
  initAcadDetailTags((book && book.detailTag) ? book.detailTag : "");

  // 10. 어워드, 줄거리, 생각꺼내기
  if (document.getElementById('abEditAwards')) document.getElementById('abEditAwards').value = (book && book.awards) ? book.awards : '';
  if (document.getElementById('abEditSynopsis')) document.getElementById('abEditSynopsis').value = (book && (book.synopsis || book.description)) ? (book.synopsis || book.description) : '';
  if (document.getElementById('abEditThinkExtract')) document.getElementById('abEditThinkExtract').value = (book && book.thinkExtract) ? book.thinkExtract : '';

  // 11. 생각 담기 (DB 값과 정확히 일치하도록 프리셋 매칭 / 직접입력 / 미등록 구분)
  updateAcadThinkPresets(cat1);
  var savedAcadThink = (book && book.thinkInsert) ? String(book.thinkInsert).trim() : '';
  if (savedAcadThink) {
    var normAcadThink = savedAcadThink.replace(/\s+/g, '');
    var acadPresetSel = document.getElementById('abEditThinkPresetSelect');
    var matchedAcadPreset = '';
    if (acadPresetSel && acadPresetSel.options) {
      for (var pi = 0; pi < acadPresetSel.options.length; pi++) {
        if (String(acadPresetSel.options[pi].value || '').replace(/\s+/g, '') === normAcadThink) {
          matchedAcadPreset = acadPresetSel.options[pi].value;
          break;
        }
      }
    }
    if (matchedAcadPreset && acadPresetSel) {
      acadPresetSel.value = matchedAcadPreset;
      switchAcadThinkMode('preset');
      if (document.getElementById('abEditThinkInsert')) document.getElementById('abEditThinkInsert').value = savedAcadThink;
    } else {
      if (document.getElementById('abEditThinkInsert')) document.getElementById('abEditThinkInsert').value = savedAcadThink;
      switchAcadThinkMode('custom');
    }
  } else if (!isNew && book) {
    // 기존 도서의 DB thinkQuiz가 비어 있으면 1번 제시문으로 오인되지 않도록 '없음(미등록)'으로 정확히 표시합니다.
    switchAcadThinkMode('none');
  } else {
    switchAcadThinkMode('preset');
  }

  // 12. 표지 처리 (신규 등록 시 기본 도서 썸네일 노출)
  var coverUrl = isNew
    ? 'resources/images/book_default.png'
    : (book.cover || 'resources/images/book_default.png');
  if (document.getElementById('abEditCover')) document.getElementById('abEditCover').value = isNew ? '' : (book.cover || '');
  updateAcadCoverPreview(coverUrl);
  switchAcadCoverMode('url');

  // 13. 학습자료 파일 정보 설정
  editingAcadSheetFile = (book && book.materialName) ? {
    name: book.materialName,
    size: book.materialSize || '1.45 MB',
    type: book.materialType || '나노 시트 (PDF)'
  } : {
    name: `${book ? book.title.split('(')[0].trim() : '신규도서'}_나노시트_학습용.pdf`,
    size: '1.45 MB',
    type: '나노 시트 (PDF)'
  };

  var sheetNameEl = document.getElementById('abSheetFileName');
  if (sheetNameEl) sheetNameEl.innerText = editingAcadSheetFile.name;

  // 동적 생성 필드 포함하여 최종 폼 읽기 전용/편집 활성화 상태 적용
  setAcadBookFormReadOnly(isReadOnly, sourceName);

  // 백드롭 정리 및 모달 오픈
  $('.modal-backdrop').remove();
  $('body').removeClass('modal-open');
  var modalEl = document.getElementById('academyBookAddModal');
  if (modalEl) modalEl.style.zIndex = '1060';
  $('#academyBookAddModal').modal({ backdrop: true, show: true });
}

// 하위 호환성용 별칭
function openAcademyBookEditModal(id) {
  openAcademyBookOnlyAddModal(id);
}
function openAcademyBookModal(id) {
  openAcademyBookOnlyAddModal(id);
}

// 표지 입력 모드 전환
function switchAcadCoverMode(mode) {
  var urlWrap = document.getElementById('acadCoverModeUrlWrap');
  var fileWrap = document.getElementById('acadCoverModeFileWrap');
  var btnUrl = document.getElementById('btnAcadCoverModeUrl');
  var btnFile = document.getElementById('btnAcadCoverModeFile');

  if (!urlWrap || !fileWrap) return;
  if (mode === 'url') {
    urlWrap.style.display = 'block';
    fileWrap.style.display = 'none';
    if (btnUrl) btnUrl.classList.add('active');
    if (btnFile) btnFile.classList.remove('active');
  } else {
    urlWrap.style.display = 'none';
    fileWrap.style.display = 'block';
    if (btnUrl) btnUrl.classList.remove('active');
    if (btnFile) btnFile.classList.add('active');
  }
}

// 표지 실시간 미리보기 갱신
function updateAcadCoverPreview(url) {
  var img = document.getElementById('abEditCoverPreview');
  if (!img) return;
  if (!url || url.trim() === '') {
    img.src = 'resources/images/book_default.png';
  } else {
    img.src = url;
  }
}

// 로컬 표지 파일 업로드
var editingAcadCoverFile = null;

function handleAcadCoverFileUpload(event) {
  var file = event.target.files[0];
  if (!file) return;
  editingAcadCoverFile = file;
  var label = document.getElementById('abCoverFileLabel');
  if (label) label.innerText = file.name;

  var reader = new FileReader();
  reader.onload = function(e) {
    var resultUrl = e.target.result;
    if (document.getElementById('abEditCover')) {
      document.getElementById('abEditCover').value = resultUrl;
    }
    updateAcadCoverPreview(resultUrl);
  };
  reader.readAsDataURL(file);
}

// 학습자료 파일 업로드 (실제 PDF File/Blob/DataURL 보관 및 영속화)
function handleAcadSheetFileUpload(event) {
  var file = event.target.files[0];
  if (!file) return;
  var label = document.getElementById('abSheetFileName');
  if (label) label.innerText = file.name;

  var reader = new FileReader();
  reader.onload = function(e) {
    var dataUrl = e.target.result;
    editingAcadSheetFile = {
      name: file.name,
      size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
      type: file.name.endsWith('.pdf') ? '나노 시트 (PDF)' : '문서 자료',
      file: file,
      pdfBlob: file,
      dataUrl: dataUrl
    };
    try {
      sessionStorage.setItem('nano_last_uploaded_pdf', dataUrl);
      sessionStorage.setItem('nano_last_uploaded_pdf_name', file.name);
    } catch(err) {
      console.warn('sessionStorage PDF 캐싱 생략 (대용량):', err);
    }
  };
  reader.readAsDataURL(file);
  showAcademyToast(`[${file.name}] 학습자료(PDF) 파일이 연결되었습니다.`);
}

// 도서 서지 정보 및 표지·나노시트 저장 (서버 DB + Cloudflare R2 영구 반영)
async function handleSaveAcademyBookOnly(event) {
  if (event) event.preventDefault();

  var finalId = document.getElementById('abEditId').value.trim();
  var isbn = document.getElementById('abEditIsbn').value.trim();
  var isPublic = 'Y'; // 도서는 무조건 전체 공개
  var title = document.getElementById('abEditTitle').value.trim();
  var isSingle = document.getElementById('abEditIsSingle') ? document.getElementById('abEditIsSingle').checked : true;
  var series = isSingle ? '단권' : ((document.getElementById('abEditSeries') ? document.getElementById('abEditSeries').value.trim() : '') || '단권');
  var author = document.getElementById('abEditAuthor').value.trim();
  var publisher = document.getElementById('abEditPublisher').value.trim();
  var cat1 = document.getElementById('abEditCat1') ? document.getElementById('abEditCat1').value : '소설';
  var cat2 = document.getElementById('abEditCat2') ? document.getElementById('abEditCat2').value : '국내서';
  var grade = document.getElementById('abEditGrade').value;
  var detailTag = getAcadDetailTagsValue();
  var awards = document.getElementById('abEditAwards') ? document.getElementById('abEditAwards').value.trim() : '';
  var synopsis = document.getElementById('abEditSynopsis') ? document.getElementById('abEditSynopsis').value.trim() : '';
  var thinkExtract = document.getElementById('abEditThinkExtract') ? document.getElementById('abEditThinkExtract').value.trim() : '';
  var thinkInsert = document.getElementById('abEditThinkInsert') ? document.getElementById('abEditThinkInsert').value.trim() : '';
  var cover = (document.getElementById('abEditCover') ? document.getElementById('abEditCover').value.trim() : '') || 'assets/covers/cover_1001.jpg';

  // 선택된 주제 분류 태그 수집 (드롭박스)
  var themeTagEl = document.getElementById('abEditThemeTagSelect');
  var themeTag = themeTagEl ? themeTagEl.value : '#이달의나노북클럽';
  var tags = [themeTag];

  var isNonfiction = (cat1 === '비문학/정보글' || cat1 === '비문학' || cat1 === 'C');
  var category = isNonfiction ? '비문학' : '문학';

  // 나노시트는 목록의 [나노시트 관리]에서 독립 등록/삭제되므로 도서 서지 등록 시 임의 시트 메타데이터를 생성하지 않음
  editingAcadSheetFile = null;

  if (!title || !author) {
    alert('도서명과 저자는 필수 입력 사항입니다.');
    if (!title) {
      var tEl = document.getElementById('abEditTitle');
      if (tEl) tEl.focus();
    } else {
      var aEl = document.getElementById('abEditAuthor');
      if (aEl) aEl.focus();
    }
    return;
  }

  // ISBN 입력 시 형식 및 기등록 도서 중복 사전 검사
  var cleanIsbn = isbn ? isbn.replace(/[-\s]/g, '') : '';
  if (cleanIsbn) {
    if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
      alert('ISBN은 10자리 또는 13자리 숫자여야 합니다.\n(입력된 ISBN: ' + isbn + ')');
      var isbnEl = document.getElementById('abEditIsbn');
      if (isbnEl) { isbnEl.focus(); isbnEl.select(); }
      return;
    }
    var existingIsbnBook = academyBookList.find(function(b) {
      if (originalEditingAcadBookId && (b.id === originalEditingAcadBookId || b.bookNo === originalEditingAcadBookId)) return false;
      var bIsbn = String(b.isbn || '').replace(/[-\s]/g, '');
      return bIsbn && bIsbn === cleanIsbn;
    });
    if (existingIsbnBook) {
      alert('중복된 ISBN 넘버가 이미 등록되어 있습니다.\n\n• 중복 도서명: ' + (existingIsbnBook.title || '무제') + '\n• 도서 코드: ' + (existingIsbnBook.id || existingIsbnBook.bookNo || '') + '\n• ISBN: ' + isbn + '\n\n동일한 ISBN의 도서는 중복 등록할 수 없습니다.');
      var isbnEl = document.getElementById('abEditIsbn');
      if (isbnEl) { isbnEl.focus(); isbnEl.select(); }
      return;
    }
  }

  // 신규 등록 시 로컬 모드에서만 지정 도서 코드 중복 사전 검사 (원격 모드는 서버가 자동 채번)
  if (!originalEditingAcadBookId && finalId && !(window.NanoPortal && NanoPortal.remote)) {
    var existingCodeBook = academyBookList.find(function(b) {
      return b.id === finalId || b.bookNo === finalId;
    });
    if (existingCodeBook) {
      alert('이미 사용 중인 도서 코드입니다.\n\n• 기존 도서명: ' + (existingCodeBook.title || '') + '\n• 도서 코드: ' + finalId + '\n\n다른 도서 코드를 지정해 주세요.');
      var idEl = document.getElementById('abEditId');
      if (idEl) { idEl.focus(); idEl.select(); }
      return;
    }
  }

  var existingIdx = -1;
  if (originalEditingAcadBookId) {
    existingIdx = academyBookList.findIndex(function(b) { return b.id === originalEditingAcadBookId; });
  }

  if (existingIdx >= 0) {
    var b = academyBookList[existingIdx];
    // 타 가맹점 및 본사 도서 저장 시도 2중 방어
    if (!isBookCreatedByMyAcademy(b)) {
      alert('다른 가맹점 또는 본사 공식 도서는 수정할 수 없습니다. (읽기 전용)');
      showAcademyToast('다른 가맹점 또는 본사 공식 도서는 수정할 수 없습니다. (읽기 전용)');
      $('#academyBookAddModal').modal('hide');
      return;
    }
    b.isbn = isbn;
    b.isPublic = isPublic;
    b.title = title;
    b.isSingle = isSingle;
    b.series = series;
    b.author = author;
    b.publisher = publisher;
    b.cat1 = cat1;
    b.cat2 = cat2;
    b.category = category;
    b.grade = grade;
    b.themeTag = themeTag;
    b.tags = tags;
    b.detailTag = detailTag;
    b.awards = awards;
    b.synopsis = synopsis;
    b.description = synopsis;
    b.thinkExtract = thinkExtract;
    b.thinkInsert = thinkInsert;
    b.cover = cover;
    b.coverFile = editingAcadCoverFile || null;
    if (window.NanoPortal && NanoPortal.remote) {
      try {
        await NanoPortal.saveBook(b);
      } catch (err) {
        var errMsg = (err && err.message) ? err.message : '서버 오류가 발생했습니다.';
        alert('도서 수정 저장 실패\n\n' + errMsg);
        showAcademyToast('도서 수정 저장 실패: ' + errMsg);
        return;
      }
    }
    editingAcadCoverFile = null;
    lastAddedBookId = b.id;
    showAcademyToast(`도서 [${title}] 서지 정보 및 학습자료가 성공적으로 수정되었습니다.`);
  } else {
    var isAcadRemote = Boolean(window.NanoPortal && NanoPortal.remote);
    var initAcadId = isAcadRemote ? '' : (finalId || generateAcademyBookId());
    var newBook = {
      id: initAcadId,
      bookNo: initAcadId,
      isbn: isbn,
      isPublic: isPublic,
      title: title,
      subtitle: series && series !== '단권' ? series : '학원 자체 등록 맞춤 도서',
      isSingle: isSingle,
      series: series,
      author: author,
      publisher: publisher,
      cat1: cat1,
      cat2: cat2,
      category: category,
      grade: grade,
      themeTag: themeTag,
      tags: tags,
      detailTag: detailTag,
      awards: awards,
      synopsis: synopsis,
      description: synopsis,
      thinkExtract: thinkExtract,
      thinkInsert: thinkInsert,
      creatorType: 'ACADEMY',
      academyName: (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name) ? currentAcademyInfo.name : '우리 학원',
      academyId: (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.id) ? currentAcademyInfo.id : 'MY_ACAD',
      isMyCreation: true,
      cover: cover,
      coverFile: editingAcadCoverFile || null,
      materialName: null,
      materialSize: null,
      materialType: null,
      hasSheet: false,
      sheet: false,
      worksheetUrl: null,
      worksheetList: [],
      hasCustomSheet: false,
      sheetFile: null,
      pdfBlob: null,
      pdfDataUrl: null,
      hasQuiz: false,
      quizSetCount: 0,
      quizStatus: '미등록',
      readCount: '0회',
      answerGuide: '【나노 시트 핵심 정답】\n교사용 지도 가이드 및 정답안 등록 완료.'
    };
    if (window.NanoPortal && NanoPortal.remote) {
      try {
        await NanoPortal.saveBook(newBook);
      } catch (err) {
        var errMsg = (err && err.message) ? err.message : '서버 오류가 발생했습니다.';
        alert('신규 도서 등록 실패\n\n' + errMsg);
        showAcademyToast('신규 도서 등록 실패: ' + errMsg);
        return;
      }
    }
    editingAcadCoverFile = null;
    academyBookList.unshift(newBook);
    markBookAsMyCreation(newBook.id);
    lastAddedBookId = newBook.id;
    showAcademyToast(`신규 도서 [${title}] (코드: ${newBook.id})이 등록되었습니다.`);
  }

  if (typeof renderCartBookCatalog === 'function') renderCartBookCatalog();
  renderAcademyBookTable();
  if (typeof syncCustomAcademyBooksToStorage === 'function') syncCustomAcademyBooksToStorage();

  $('#academyBookAddModal').modal('hide');
}

// ==============================================================
// 6-B. 학원 북퀴즈 독립 관리 및 가변 보기(2~5지선다) 모달 로직
// ==============================================================
var curQuizTargetBookId = null;

// 학원 북퀴즈 모달 열기 (운영 서버 모드에서는 해당 도서의 실문항을 지연 조회하여 바인딩)
async function openAcademyStandaloneQuizModal(bookId = null) {
  if (!academyBookList || academyBookList.length === 0) {
    showAcademyToast('등록된 도서가 없습니다. 먼저 새 도서를 등록해주세요.');
    return;
  }

  var targetId = bookId || (academyBookList[0] ? academyBookList[0].id : null);
  var book = academyBookList.find(function(b) { return b.id === targetId; }) || academyBookList[0];
  if (!book) return;

  curQuizTargetBookId = book.id;

  // 대상 도서는 모달 내에서 변경할 수 없고 해당 도서 요약 정보만 고정 표시
  bindAcadQuizTargetBookInfo(book);

  // 운영 서버 환경에서 아직 문항이 로드되지 않은 경우 지연 조회(/api/portal?action=quiz) 실행
  if (window.NANO_SERVER_DATA && window.NanoPortal && typeof NanoPortal.api === 'function') {
    try {
      var lookupId = book.serverId || book.bookNo || book.id;
      var res = await NanoPortal.api('/api/portal?action=quiz&bookId=' + encodeURIComponent(lookupId));
      if (Array.isArray(res.quizSets)) {
        syncAcademyBookQuizMeta(book, res.quizSets, { loadedFromServer: true });
      } else {
        book._quizLoadedFromServer = true;
      }
    } catch (err) {
      showAcademyToast(err.message || '퀴즈를 불러오지 못했습니다.'); return;
    }
  }

  // 북퀴즈 데이터 다중 세트 초기화 (미등록 도서는 빈 배열 유지)
  editingAcadQuizSets = ensureAcadBookQuizSets(book);
  currentAcadQuizSetIdx = editingAcadQuizSets.length > 0 ? 0 : -1;
  editingAcadQuizzes = (editingAcadQuizSets.length > 0 && Array.isArray(editingAcadQuizSets[0].questions))
    ? editingAcadQuizSets[0].questions
    : [];
  currentAcadQuizIdx = 0;

  renderAcadQuizSetTabs();
  renderAcadQuizTabs();
  loadAcadQuizForm();

  // 백드롭 정리 및 모달 오픈
  $('.modal-backdrop').remove();
  $('body').removeClass('modal-open');
  var modalEl = document.getElementById('academyQuizManageModal');
  if (modalEl) modalEl.style.zIndex = '1060';
  $('#academyQuizManageModal').modal({ backdrop: true, show: true });
}

function bindAcadQuizTargetBookInfo(book) {
  var coverImg = document.getElementById('aqTargetBookCover');
  if (coverImg) coverImg.src = book.cover || 'assets/covers/cover_1001.jpg';

  var titleEl = document.getElementById('aqTargetBookTitle');
  if (titleEl) titleEl.innerText = book.title;

  var gradeEl = document.getElementById('aqTargetBookGrade');
  if (gradeEl) gradeEl.innerText = book.grade || '초등 5~6학년';

  var authorEl = document.getElementById('aqTargetBookAuthor');
  if (authorEl) authorEl.innerHTML = `저자: ${book.author} | 출판사: ${book.publisher || '열린책들'} | 도서코드: <span id="aqTargetBookId">${book.id}</span>`;
}

// 퀴즈 세트 유무에 따라 편집 워크스페이스 / 빈 상태 안내 / 공개 설정 / 저장 버튼 노출 동기화
function syncAcadQuizWorkspaceVisibility() {
  var hasSets = Array.isArray(editingAcadQuizSets) && editingAcadQuizSets.length > 0;
  var workspace = document.getElementById('abQuizEditorWorkspace');
  var emptyState = document.getElementById('abQuizEmptyState');
  var publicWrap = document.getElementById('abQuizSetPublicWrap');
  var saveBtn = document.getElementById('btnSaveAcadQuizOnly');
  var countBadge = document.getElementById('aqQuizCountBadge');

  if (workspace) workspace.style.display = hasSets ? 'block' : 'none';
  if (emptyState) emptyState.style.display = hasSets ? 'none' : 'block';
  if (publicWrap) publicWrap.style.display = hasSets ? 'flex' : 'none';
  if (saveBtn) saveBtn.style.display = hasSets ? 'inline-block' : 'none';

  if (countBadge) {
    if (!hasSets) {
      countBadge.innerText = '미등록 (0문항)';
      countBadge.style.background = '#f5f0e6';
      countBadge.style.color = '#786d63';
      countBadge.style.borderColor = '#dcd3c4';
    } else {
      countBadge.innerText = `총 ${editingAcadQuizzes.length}문항 구성됨`;
      countBadge.style.background = '#e8f5e9';
      countBadge.style.color = '#1b5e20';
      countBadge.style.borderColor = '#a3d9b8';
    }
  }
}

// 출제 기관 탭 전환
function switchAcadQuizSet(idx) {
  var prevSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  var wasReadOnly = prevSet && !prevSet.isMine && (window.NANO_SERVER_DATA || prevSet.authorType === 'HQ' || prevSet.authorName === '본사' || prevSet.authorName === 'A 학원');

  if (prevSet && !wasReadOnly) {
    saveCurrentAcadQuizInput();
  }

  currentAcadQuizSetIdx = idx;
  currentAcadQuizIdx = 0;
  editingAcadQuizzes = (editingAcadQuizSets[currentAcadQuizSetIdx] && Array.isArray(editingAcadQuizSets[currentAcadQuizSetIdx].questions))
    ? editingAcadQuizSets[currentAcadQuizSetIdx].questions
    : [];

  renderAcadQuizSetTabs();
  renderAcadQuizTabs();
  loadAcadQuizForm();
}

// 새 북퀴즈 세트 추가
function addNewAcadQuizSet() {
  var prevSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  var wasReadOnly = prevSet && !prevSet.isMine && (window.NANO_SERVER_DATA || prevSet.authorType === 'HQ' || prevSet.authorName === '본사' || prevSet.authorName === 'A 학원');
  if (!wasReadOnly) {
    saveCurrentAcadQuizInput();
  }

  var acadName = (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name)
    ? currentAcademyInfo.name
    : '우리 학원';
  var mySets = editingAcadQuizSets.filter(function(s) { return s.isMine || s.authorName === acadName || s.authorName.includes(acadName) || s.authorName.includes('우리 학원'); });
  var setLabel = acadName + (mySets.length > 0 ? ` (세트 ${mySets.length + 1})` : '');

  var newSet = {
    id: 'qs_my_' + Date.now(),
    authorType: 'ACADEMY',
    authorName: setLabel,
    academyName: acadName,
    isMine: true,
    isPublic: 'Y',
    createdAt: new Date().toISOString().slice(0, 10),
    questions: [createBlankAcadQuizQuestion()]
  };

  editingAcadQuizSets.push(newSet);
  switchAcadQuizSet(editingAcadQuizSets.length - 1);
  showAcademyToast(`'${setLabel}' 북퀴즈 세트가 추가되었습니다! 질문과 보기를 작성해주세요.`);
}

// 선택된 퀴즈 세트 삭제
async function deleteCurAcadQuizSet() {
  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  if (!curSet) return;

  var isReadOnly = !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');
  if (isReadOnly) {
    showAcademyToast('타 가맹점이나 본사에서 출제한 북퀴즈 세트는 삭제할 수 없습니다.');
    return;
  }

  if (editingAcadQuizSets.length <= 1) {
    showAcademyToast('최소 1개 이상의 퀴즈 세트가 유지되어야 합니다.');
    return;
  }

  var quizSetDelMsg = `'${curSet.authorName}' 북퀴즈 세트 전체를 삭제하시겠습니까?`;
  if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(quizSetDelMsg) : confirm(quizSetDelMsg))) {
    return;
  }

  editingAcadQuizSets.splice(currentAcadQuizSetIdx, 1);
  currentAcadQuizSetIdx = 0;
  currentAcadQuizIdx = 0;
  editingAcadQuizzes = editingAcadQuizSets[0].questions;

  renderAcadQuizSetTabs();
  renderAcadQuizTabs();
  loadAcadQuizForm();
  showAcademyToast('북퀴즈 세트가 삭제되었습니다.');
}

// 출제 기관별 탭 렌더링
function renderAcadQuizSetTabs() {
  var container = document.getElementById('abQuizSetTabs');
  if (!container) return;

  syncAcadQuizWorkspaceVisibility();

  var hasSets = Array.isArray(editingAcadQuizSets) && editingAcadQuizSets.length > 0;
  var curSet = hasSets ? editingAcadQuizSets[currentAcadQuizSetIdx] : null;
  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');

  if (!hasSets) {
    container.innerHTML = '<span class="text-muted" style="font-size: 12px; font-weight: 500;">등록된 출제 세트가 없습니다.</span>';
  } else {
    container.innerHTML = editingAcadQuizSets.map(function(set, idx) {
      var isActive = idx === currentAcadQuizSetIdx;
      var isHQ = set.authorType === 'HQ' || set.authorName === '본사';
      var isJdSet = set.ownerBrand === 'JD' || /정답이\s*있는\s*독서|정독\s*본사/.test(String(set.authorName || '') + ' ' + String(set.academyName || ''));
      var setDisplayName = isJdSet
        ? (set.authorName || set.academyName || '정답이 있는 독서 본사')
        : (isHQ && (!set.authorName || /^(본사|HQ|나노\s*본사)$/i.test(String(set.authorName).trim())) ? '나노 본사' : set.authorName);
      var icon = isHQ ? 'fa-solid fa-building' : 'fa-solid fa-school';
      var isSetPub = set.isPublic !== 'N';
      var pubBadge = isSetPub
        ? `<span class="badge ${isActive ? 'badge-light text-success' : 'badge-success text-white'}" style="font-size: 10px; padding: 1px 5px; border-radius: 6px; margin-left: 5px; font-weight: 700;">공개</span>`
        : `<span class="badge ${isActive ? 'badge-light text-secondary' : 'badge-secondary text-white'}" style="font-size: 10px; padding: 1px 5px; border-radius: 6px; margin-left: 5px; font-weight: 700;"><i class="fa-solid fa-lock mr-0.5" style="font-size: 9px;"></i>비공개</span>`;

      var tabStyle = isActive
        ? 'background: #2d6a4f; color: #ffffff; border: 1.5px solid #2d6a4f; border-radius: 20px; padding: 6px 14px; font-size: 12.5px; font-weight: 700; box-shadow: 0 2px 6px rgba(45,106,79,0.25);'
        : 'background: #ffffff; color: #5c4f43; border: 1.5px solid #ded6c9; border-radius: 20px; padding: 6px 14px; font-size: 12.5px; font-weight: 600;';

      var badgeStyle = isActive
        ? 'background: rgba(255,255,255,0.25); color: #ffffff; font-size: 11px; padding: 2px 7px; border-radius: 10px; margin-left: 6px; font-weight: 700;'
        : 'background: #ede6dc; color: #786d63; font-size: 11px; padding: 2px 7px; border-radius: 10px; margin-left: 6px; font-weight: 700;';

      return `<button type="button" class="btn btn-xs d-inline-flex align-items-center" onclick="switchAcadQuizSet(${idx})" style="${tabStyle}">
        <i class="${icon} mr-1.5" style="font-size: 12px;"></i>${setDisplayName}
        <span style="${badgeStyle}">${set.questions ? set.questions.length : 0}</span>
        ${pubBadge}
      </button>`;
    }).join('');
  }

  // 퀴즈 공개 상태 라디오 및 권한 제어 (출제 기관만 변경 가능)
  var isPub = curSet && curSet.isPublic !== 'N';
  var radY = document.getElementById('abSetPublicY');
  var radN = document.getElementById('abSetPublicN');
  var lockNotice = document.getElementById('abSetPublicLockNotice');
  if (radY && radN) {
    radY.checked = isPub;
    radN.checked = !isPub;
    radY.disabled = !curSet || isReadOnly;
    radN.disabled = !curSet || isReadOnly;
  }
  if (lockNotice) {
    lockNotice.style.display = (curSet && isReadOnly) ? 'inline-flex' : 'none';
  }

  var noticeEl = document.getElementById('abQuizReadOnlyNotice');
  if (noticeEl) {
    noticeEl.style.display = (curSet && isReadOnly) ? 'block' : 'none';
  }

  var btnDelSet = document.getElementById('btnDeleteAcadQuizSet');
  if (btnDelSet) {
    btnDelSet.style.display = (curSet && !isReadOnly && editingAcadQuizSets.length > 1) ? 'inline-block' : 'none';
  }
}

// 학원 북퀴즈 세트 공개/비공개 변경 핸들러
function onAcadQuizSetPublicChanged(val) {
  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  if (!curSet) return;
  var isReadOnly = !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');
  if (isReadOnly) {
    showAcademyToast('출제 기관(본사 또는 해당 가맹점)만 공개 여부를 변경할 수 있습니다.');
    renderAcadQuizSetTabs();
    return;
  }
  curSet.isPublic = val;
  renderAcadQuizSetTabs();
  showAcademyToast('공개 범위를 변경했습니다. 저장 버튼을 누르면 적용됩니다.');
}

// 북퀴즈 문항 탭 렌더링
function renderAcadQuizTabs() {
  var container = document.getElementById('abQuizTabButtons');
  if (!container) return;

  syncAcadQuizWorkspaceVisibility();

  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  if (!curSet || !Array.isArray(editingAcadQuizzes) || editingAcadQuizzes.length === 0) {
    container.innerHTML = '';
    var btnDelEmpty = document.getElementById('btnDeleteAcadQuiz');
    if (btnDelEmpty) btnDelEmpty.style.display = 'none';
    return;
  }

  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');

  container.innerHTML = editingAcadQuizzes.map(function(q, idx) {
    var mediaBadge = "";
    if (q.mediaType === "image" && q.mediaUrl) {
      mediaBadge = `<span title="이미지(WebP) 첨부됨" style="margin-left: 3px; font-size: 11px;">🖼️</span>`;
    } else if (q.mediaType === "video" && q.mediaUrl) {
      mediaBadge = `<span title="영상(URL) 첨부됨" style="margin-left: 3px; font-size: 11px;">🎬</span>`;
    }

    return `<button type="button" class="quiz-num-pill ${idx === currentAcadQuizIdx ? 'active' : ''}" onclick="switchAcadQuizItem(${idx})">
      ${idx + 1}번 문항${mediaBadge}
    </button>`;
  }).join('');

  var btnDel = document.getElementById('btnDeleteAcadQuiz');
  if (btnDel) {
    btnDel.style.display = (!isReadOnly && editingAcadQuizzes.length > 1) ? 'inline-block' : 'none';
  }
}

// 문항 유형 전환 (객관식 vs 주관식)
function onAcadQuizTypeChanged(type, skipSave) {
  var choiceArea = document.getElementById('abChoiceArea');
  var optCountWrap = document.getElementById('abQuizOptionCountWrap');
  var subjArea = document.getElementById('abSubjectiveArea');

  if (type === 'CHOICE') {
    if (choiceArea) choiceArea.style.display = 'block';
    if (optCountWrap) optCountWrap.style.display = 'flex';
    if (subjArea) subjArea.style.display = 'none';
  } else {
    if (choiceArea) choiceArea.style.display = 'none';
    if (optCountWrap) optCountWrap.style.display = 'none';
    if (subjArea) subjArea.style.display = 'block';
  }

  if (skipSave) return;
  var q = editingAcadQuizzes[currentAcadQuizIdx];
  if (q) q.type = type;
  saveCurrentAcadQuizDraft();
}

// ★ 핵심 요구사항: 북퀴즈 보기 개수 가변 조절 (2~5개 가변, 디폴트 3개)

// ==============================================================
// 학원 북퀴즈 멀티미디어 제어 로직 (WebP 이미지 & 영상 URL)
// ==============================================================
function setAcadQuizMediaType(type) {
  var btnNone = document.getElementById("abMediaBtnNone");
  var btnImg = document.getElementById("abMediaBtnImage");
  var btnVid = document.getElementById("abMediaBtnVideo");
  var areaImg = document.getElementById("abMediaImageArea");
  var areaVid = document.getElementById("abMediaVideoArea");
  var captionWrap = document.getElementById("abMediaCaptionWrap");

  if (btnNone) btnNone.classList.toggle("active", type === "none");
  if (btnImg) btnImg.classList.toggle("active", type === "image");
  if (btnVid) btnVid.classList.toggle("active", type === "video");

  if (areaImg) areaImg.style.display = (type === "image") ? "block" : "none";
  if (areaVid) areaVid.style.display = (type === "video") ? "block" : "none";
  if (captionWrap) captionWrap.style.display = (type !== "none") ? "block" : "none";

  var q = (typeof editingAcadQuizzes !== 'undefined' && editingAcadQuizzes && editingAcadQuizzes[currentAcadQuizIdx]) ? editingAcadQuizzes[currentAcadQuizIdx] : null;
  if (q) {
    q.mediaType = type;
    if (type === "none") {
      q.mediaUrl = "";
      q.mediaName = "";
    }
  }
  if (typeof renderAcadQuizTabs === 'function') renderAcadQuizTabs();
}

function handleAcadQuizImageUpload(input) {
  var file = input.files && input.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("이미지 파일만 업로드할 수 있습니다.");
    input.value = "";
    return;
  }

  var statusEl = document.getElementById("abImageStatusText");
  if (statusEl) {
    statusEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-info mr-1"></i>WebP 고화질 압축 변환 중...`;
  }

  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var maxW = 1280;
      var w = img.width;
      var h = img.height;
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);

      var webpDataUrl = "";
      try {
        webpDataUrl = canvas.toDataURL("image/webp", 0.82);
        if (!webpDataUrl.startsWith("data:image/webp")) {
          webpDataUrl = canvas.toDataURL("image/jpeg", 0.82);
        }
      } catch (err) {
        webpDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      }

      var origKb = Math.round(file.size / 1024);
      var webpKb = Math.round((webpDataUrl.length * 0.75) / 1024);
      var savePercent = origKb > 0 ? Math.max(0, Math.round(((origKb - webpKb) / origKb) * 100)) : 0;

      var q = (typeof editingAcadQuizzes !== 'undefined' && editingAcadQuizzes && editingAcadQuizzes[currentAcadQuizIdx]) ? editingAcadQuizzes[currentAcadQuizIdx] : null;
      if (q) {
        q.mediaType = "image";
        q.mediaUrl = webpDataUrl;
        q.mediaName = file.name;
        q.mediaSizeInfo = `${origKb}KB ➔ ${webpKb}KB (${savePercent}% 절감)`;
      }

      displayAcadQuizImagePreview(webpDataUrl, file.name, q ? q.mediaSizeInfo : '');

      if (statusEl) {
        statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-success mr-1"></i>WebP 변환 완료 (${origKb}KB ➔ <strong>${webpKb}KB</strong>, ${savePercent}% 압축)`;
      }

      if (typeof renderAcadQuizTabs === 'function') renderAcadQuizTabs();
      input.value = "";
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function displayAcadQuizImagePreview(url, name, sizeInfo) {
  var box = document.getElementById("abImagePreviewBox");
  var img = document.getElementById("abImagePreviewImg");
  var meta = document.getElementById("abImageMetaText");
  if (!box || !img) return;

  if (url) {
    img.src = url;
    if (meta) meta.innerText = `${name || '문항 이미지'} · ${sizeInfo || 'WebP 최적화 완료'}`;
    box.style.display = "block";
  } else {
    box.style.display = "none";
  }
}

function handleAcadQuizVideoUrlInput(val) {
  var q = (typeof editingAcadQuizzes !== 'undefined' && editingAcadQuizzes && editingAcadQuizzes[currentAcadQuizIdx]) ? editingAcadQuizzes[currentAcadQuizIdx] : null;
  if (q) {
    q.mediaType = "video";
    q.mediaUrl = val.trim();
  }
  renderAcadQuizVideoPlayer(val);
  if (typeof renderAcadQuizTabs === 'function') renderAcadQuizTabs();
}

function previewAcadQuizVideoUrl() {
  var input = document.getElementById("abVideoUrlInput");
  var val = input ? input.value.trim() : "";
  if (!val) {
    alert("영상 URL을 먼저 입력해주세요.");
    return;
  }
  renderAcadQuizVideoPlayer(val);
}

function renderAcadQuizVideoPlayer(url) {
  var wrap = document.getElementById("abVideoPlayerWrap");
  var box = document.getElementById("abVideoPreviewBox");
  if (!wrap || !box) return;

  if (!url || !url.trim()) {
    box.style.display = "none";
    wrap.innerHTML = "";
    return;
  }

  var trimmed = url.trim();
  var ytMatch = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  var vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?([0-9]+)/i);

  if (ytMatch && ytMatch[1]) {
    wrap.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}?autoplay=0&rel=0" style="width:100%;height:100%;border:none;" allowfullscreen></iframe>`;
    box.style.display = "block";
  } else if (vimeoMatch && vimeoMatch[1]) {
    wrap.innerHTML = `<iframe src="https://player.vimeo.com/video/${vimeoMatch[1]}" style="width:100%;height:100%;border:none;" allowfullscreen></iframe>`;
    box.style.display = "block";
  } else if (/\.(mp4|webm|ogg)($|\?)/i.test(trimmed)) {
    wrap.innerHTML = `<video controls style="width:100%;height:100%;"><source src="${trimmed}"></video>`;
    box.style.display = "block";
  } else if (/^https?:\/\//i.test(trimmed)) {
    wrap.innerHTML = `<iframe src="${trimmed}" style="width:100%;height:100%;border:none;" allowfullscreen></iframe>`;
    box.style.display = "block";
  } else {
    box.style.display = "none";
    wrap.innerHTML = "";
  }
}

function removeAcadQuizMedia() {
  var q = (typeof editingAcadQuizzes !== 'undefined' && editingAcadQuizzes && editingAcadQuizzes[currentAcadQuizIdx]) ? editingAcadQuizzes[currentAcadQuizIdx] : null;
  if (q) {
    q.mediaType = "none";
    q.mediaUrl = "";
    q.mediaName = "";
    q.mediaCaption = "";
  }
  setAcadQuizMediaType("none");
  displayAcadQuizImagePreview("", "", "");
  renderAcadQuizVideoPlayer("");
  var urlInput = document.getElementById("abVideoUrlInput");
  if (urlInput) urlInput.value = "";
  var capInput = document.getElementById("abMediaCaption");
  if (capInput) capInput.value = "";
  var imgInput = document.getElementById("abImageFileInput");
  if (imgInput) imgInput.value = "";
  var statusText = document.getElementById("abImageStatusText");
  if (statusText) statusText.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles text-warning mr-1"></i>업로드 시 고화질 WebP 파일로 자동 변환·경량화되어 초고속 로딩됩니다.`;
  if (typeof renderAcadQuizTabs === 'function') renderAcadQuizTabs();
}

function changeAcadQuizOptionCount(countVal, skipSave) {
  var count = parseInt(countVal, 10);
  if (isNaN(count) || count < 3) count = 3;
  if (count > 5) count = 5;

  var q = editingAcadQuizzes[currentAcadQuizIdx];
  if (q && !skipSave) {
    q.optionCount = count;
  }

  // 보기 1~5 wrapper 노출/숨김
  for (var i = 1; i <= 5; i++) {
    var wrap = document.getElementById('abOptWrap' + i);
    if (wrap) {
      wrap.style.display = (i <= count) ? '' : 'none';
    }
  }

  // 현재 정답 라디오가 숨겨진 번호인지 확인하여 리셋
  var checkedRadio = document.querySelector('input[name="abQuizCorrectAns"]:checked');
  if (checkedRadio) {
    var checkedVal = parseInt(checkedRadio.value, 10);
    if (checkedVal > count) {
      var r1 = document.getElementById('abAnsRadio1');
      if (r1) r1.checked = true;
      if (q && !skipSave) q.ans = '1';
    }
  }

  if (!skipSave) {
    saveCurrentAcadQuizDraft();
  }
}

// 문항 폼 로드
function loadAcadQuizForm() {
  var q = editingAcadQuizzes[currentAcadQuizIdx];
  if (!q) return;

  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');

  var titleEl = document.getElementById('abCurrentQuizTitle');
  if (titleEl) {
    var modeBadge = isReadOnly
      ? '<span class="badge ml-2" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; font-weight: 700;"><i class="fa-solid fa-lock mr-1"></i>읽기 전용</span>'
      : '<span class="badge ml-2" style="background: #e8f5e9; color: #2d6a4f; border: 1px solid #c8e6c9; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; font-weight: 700;"><i class="fa-solid fa-pen mr-1"></i>수정 가능</span>';
    titleEl.innerHTML = `<i class="fa-solid fa-circle-question text-warning mr-2" style="font-size: 17px;"></i>문제 ${currentAcadQuizIdx + 1}번 문항 <span class="text-muted ml-1" style="font-size: 13.5px; font-weight: 500;">(${curSet ? curSet.authorName : '퀴즈'})</span> ${modeBadge}`;
  }

  // 먼저 모든 입력값을 대상 문항 데이터로 채운 뒤 UI 상태를 전환해 이전 DOM 잔존값이 새 문항에 저장되지 않도록 차단합니다.
  var rawQStr = typeof q.question === 'string' ? q.question.trim() : '';
  var isDummyQuestion = rawQStr === '문제를 입력해주세요' || rawQStr === '문제를 입력해 주세요' || /^문제\s*\d+\.\s*지문\s*또는\s*문제\s*내용을\s*입력하세요\.?$/.test(rawQStr);
  var cleanQ = isDummyQuestion ? '' : (q.question || '');
  if (document.getElementById('abQuizQuestion')) document.getElementById('abQuizQuestion').value = cleanQ;

  function cleanOptText(opt) {
    if (opt === null || opt === undefined) return '';
    var str = String(opt);
    return /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(str.trim()) ? '' : str;
  }
  if (document.getElementById('abOpt1')) document.getElementById('abOpt1').value = cleanOptText(q.opt1);
  if (document.getElementById('abOpt2')) document.getElementById('abOpt2').value = cleanOptText(q.opt2);
  if (document.getElementById('abOpt3')) document.getElementById('abOpt3').value = cleanOptText(q.opt3);
  if (document.getElementById('abOpt4')) document.getElementById('abOpt4').value = cleanOptText(q.opt4);
  if (document.getElementById('abOpt5')) document.getElementById('abOpt5').value = cleanOptText(q.opt5);

  if (document.getElementById('abSubjectiveAnswer')) {
    document.getElementById('abSubjectiveAnswer').value = q.subjectiveAnswer || '';
  }

  var ansVal = q.ans || '1';
  var targetRadio = document.querySelector(`input[name="abQuizCorrectAns"][value="${ansVal}"]`);
  if (targetRadio) targetRadio.checked = true;

  var qType = q.type || 'CHOICE';
  if (qType === 'SUBJECTIVE') {
    var rSubj = document.getElementById('abQuizTypeSubjective');
    if (rSubj) rSubj.checked = true;
  } else {
    var rChoice = document.getElementById('abQuizTypeChoice');
    if (rChoice) rChoice.checked = true;
  }
  onAcadQuizTypeChanged(qType, true);

  var optCount = q.optionCount || (q.opt5 ? 5 : (q.opt4 ? 4 : 3));
  var selOptCount = document.getElementById('abQuizOptionCountSelect');
  if (selOptCount) selOptCount.value = String(optCount);
  changeAcadQuizOptionCount(optCount, true);

  // 미디어 데이터 바인딩
  var mediaType = q.mediaType || "none";
  setAcadQuizMediaType(mediaType);

  var capInput = document.getElementById('abMediaCaption');
  if (capInput) capInput.value = q.mediaCaption || '';

  if (mediaType === 'image' && q.mediaUrl) {
    displayAcadQuizImagePreview(q.mediaUrl, q.mediaName || '문제 이미지', q.mediaSizeInfo || 'WebP 최적화');
  } else {
    displayAcadQuizImagePreview('', '', '');
  }

  if (mediaType === 'video' && q.mediaUrl) {
    var urlInput = document.getElementById('abVideoUrlInput');
    if (urlInput) urlInput.value = q.mediaUrl;
    renderAcadQuizVideoPlayer(q.mediaUrl);
  } else {
    var urlInput = document.getElementById('abVideoUrlInput');
    if (urlInput) urlInput.value = '';
    renderAcadQuizVideoPlayer('');
  }

  setAcadQuizFormReadOnly(isReadOnly);
}

// 읽기 전용 폼 제어
function setAcadQuizFormReadOnly(isReadOnly) {
  var fields = ['abQuizQuestion', 'abOpt1', 'abOpt2', 'abOpt3', 'abOpt4', 'abOpt5', 'abVideoUrlInput', 'abMediaCaption', 'abSubjectiveAnswer'];
  fields.forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.disabled = isReadOnly;
  });

  var radios = document.querySelectorAll('input[name="abQuizCorrectAns"], input[name="abQuizQuestionType"]');
  radios.forEach(function(r) { r.disabled = isReadOnly; });

  var selOpt = document.getElementById('abQuizOptionCountSelect');
  if (selOpt) selOpt.disabled = isReadOnly;

  var btnAdd = document.getElementById('btnAddAcadQuizItem');
  if (btnAdd) btnAdd.style.display = isReadOnly ? 'none' : 'inline-block';

  var btnDel = document.getElementById('btnDeleteAcadQuiz');
  if (btnDel) btnDel.style.display = (isReadOnly || editingAcadQuizzes.length <= 1) ? 'none' : 'inline-block';
}

// 현재 퀴즈 입력 임시 저장
function saveCurrentAcadQuizInput() {
  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  if (!curSet) return;
  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');
  if (isReadOnly) return;

  var q = editingAcadQuizzes[currentAcadQuizIdx];
  if (!q) return;

  var qTypeChoice = document.getElementById('abQuizTypeChoice');
  q.type = (qTypeChoice && qTypeChoice.checked) ? 'CHOICE' : 'SUBJECTIVE';

  var selOpt = document.getElementById('abQuizOptionCountSelect');
  if (selOpt) q.optionCount = parseInt(selOpt.value, 10);

  if (document.getElementById('abQuizQuestion')) q.question = document.getElementById('abQuizQuestion').value;
  if (document.getElementById('abOpt1')) q.opt1 = document.getElementById('abOpt1').value;
  if (document.getElementById('abOpt2')) q.opt2 = document.getElementById('abOpt2').value;
  if (document.getElementById('abOpt3')) q.opt3 = document.getElementById('abOpt3').value;
  if (document.getElementById('abOpt4')) q.opt4 = document.getElementById('abOpt4').value;
  if (document.getElementById('abOpt5')) q.opt5 = document.getElementById('abOpt5').value;

  if (document.getElementById('abSubjectiveAnswer')) q.subjectiveAnswer = document.getElementById('abSubjectiveAnswer').value;

  var capInput = document.getElementById('abMediaCaption');
  if (capInput) q.mediaCaption = capInput.value;

  var checkedRadio = document.querySelector('input[name="abQuizCorrectAns"]:checked');
  if (checkedRadio) q.ans = checkedRadio.value;
}

function saveCurrentAcadQuizDraft() {
  saveCurrentAcadQuizInput();
}

// 문항 전환
function switchAcadQuizItem(idx) {
  saveCurrentAcadQuizInput();
  currentAcadQuizIdx = idx;
  renderAcadQuizTabs();
  loadAcadQuizForm();
}

// 문항 추가
function addAcadQuizItem() {
  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');
  if (isReadOnly) {
    showAcademyToast('타 기관 북퀴즈에는 문항을 추가할 수 없습니다.');
    return;
  }

  if (editingAcadQuizzes.length >= 20) {
    showAcademyToast('북퀴즈는 최대 20문항까지 등록할 수 있습니다.');
    return;
  }

  saveCurrentAcadQuizInput();
  editingAcadQuizzes.push(createBlankAcadQuizQuestion());
  currentAcadQuizIdx = editingAcadQuizzes.length - 1;
  renderAcadQuizTabs();
  loadAcadQuizForm();
}

// 문항 삭제
function deleteAcadQuizItem() {
  var curSet = editingAcadQuizSets[currentAcadQuizSetIdx];
  var isReadOnly = curSet && !curSet.isMine && (window.NANO_SERVER_DATA || curSet.authorType === 'HQ' || curSet.authorName === '본사' || curSet.authorName === 'A 학원');
  if (isReadOnly) {
    showAcademyToast('타 기관 북퀴즈 문항은 삭제할 수 없습니다.');
    return;
  }

  if (editingAcadQuizzes.length <= 3) {
    showAcademyToast('북퀴즈는 최소 3문항 이상 유지되어야 합니다.');
    return;
  }
  editingAcadQuizzes.splice(currentAcadQuizIdx, 1);
  if (currentAcadQuizIdx >= editingAcadQuizzes.length) {
    currentAcadQuizIdx = editingAcadQuizzes.length - 1;
  }
  renderAcadQuizTabs();
  loadAcadQuizForm();
  showAcademyToast('문항이 삭제되었습니다.');
}

// 북퀴즈 입력창 기본 더미 텍스트 자동 클리어 헬퍼
function clearDefaultAcadQuizPlaceholder(el) {
  if (!el || typeof el.value !== 'string') return;
  var trimmed = el.value.trim();
  if (trimmed === '문제를 입력해주세요' || trimmed === '문제를 입력해 주세요' ||
      /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(trimmed)) {
    el.value = '';
  }
}

// 특수기호 입력
function setCurAcadQuizInput(el) {
  curActiveAcadQuizInput = el;
  clearDefaultAcadQuizPlaceholder(el);
}

function insertAcadQuizSym(sym) {
  if (!curActiveAcadQuizInput) {
    curActiveAcadQuizInput = document.getElementById('abQuizQuestion');
  }
  if (!curActiveAcadQuizInput) return;

  var el = curActiveAcadQuizInput;
  var start = el.selectionStart || 0;
  var end = el.selectionEnd || 0;
  var val = el.value || '';
  el.value = val.substring(0, start) + sym + val.substring(end);
  el.selectionStart = el.selectionEnd = start + sym.length;
  el.focus();
  saveCurrentAcadQuizDraft();
}

// 학원 북퀴즈 문항 세트 유효성 검증 (엑셀 등록 정책과 100% 동일)
function validateAcadQuizQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 3) {
    showAcademyToast('북퀴즈는 최소 3문항 이상 등록되어야 합니다. (현재: ' + (questions ? questions.length : 0) + '문항)');
    return false;
  }
  if (questions.length > 20) {
    showAcademyToast('북퀴즈는 최대 20문항까지 등록 가능합니다. (현재: ' + questions.length + '문항)');
    return false;
  }

  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    var qNum = i + 1;
    var qText = (q.question || '').trim();
    var isDummyQ = (qText === '문제를 입력해주세요' || qText === '문제를 입력해 주세요');

    if (!qText || isDummyQ) {
      showAcademyToast(qNum + '번 문항의 질문 내용을 입력해 주세요.');
      switchAcadQuizItem(i);
      setTimeout(function() {
        var el = document.getElementById('abQuizQuestion');
        if (el) el.focus();
      }, 100);
      return false;
    }

    var qType = q.type || 'CHOICE';
    if (qType === 'CHOICE') {
      var opt1 = String(q.opt1 == null ? '' : q.opt1).trim();
      var opt2 = String(q.opt2 == null ? '' : q.opt2).trim();
      var opt3 = String(q.opt3 == null ? '' : q.opt3).trim();

      var isDummy1 = /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(opt1);
      var isDummy2 = /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(opt2);
      var isDummy3 = /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(opt3);

      if (!opt1 || isDummy1) {
        showAcademyToast(qNum + '번 문항의 1번 보기를 입력해 주세요. (보기 1~3 필수)');
        switchAcadQuizItem(i);
        setTimeout(function() { var el = document.getElementById('abOpt1'); if (el) el.focus(); }, 100);
        return false;
      }
      if (!opt2 || isDummy2) {
        showAcademyToast(qNum + '번 문항의 2번 보기를 입력해 주세요. (보기 1~3 필수)');
        switchAcadQuizItem(i);
        setTimeout(function() { var el = document.getElementById('abOpt2'); if (el) el.focus(); }, 100);
        return false;
      }
      if (!opt3 || isDummy3) {
        showAcademyToast(qNum + '번 문항의 3번 보기를 입력해 주세요. (보기 1~3 필수)');
        switchAcadQuizItem(i);
        setTimeout(function() { var el = document.getElementById('abOpt3'); if (el) el.focus(); }, 100);
        return false;
      }

      var ansNum = parseInt(q.ans || '0', 10);
      var maxOpt = q.optionCount || 3;
      if (isNaN(ansNum) || ansNum < 1 || ansNum > maxOpt) {
        showAcademyToast(qNum + '번 문항의 정답을 선택해 주세요.');
        switchAcadQuizItem(i);
        return false;
      }
      var targetOpt = q['opt' + ansNum] ? q['opt' + ansNum].trim() : '';
      if (!targetOpt) {
        showAcademyToast(qNum + '번 문항에서 선택된 정답(' + ansNum + '번)의 보기 내용이 비어있습니다.');
        switchAcadQuizItem(i);
        return false;
      }
    } else if (qType === 'SUBJECTIVE') {
      var subjAns = (q.subjectiveAnswer || '').trim();
      if (!subjAns) {
        showAcademyToast(qNum + '번 문항의 주관식 정답을 입력해 주세요.');
        switchAcadQuizItem(i);
        setTimeout(function() {
          var el = document.getElementById('abSubjectiveAnswer');
          if (el) el.focus();
        }, 100);
        return false;
      }
    }
  }

  return true;
}

// 북퀴즈 독립 저장 핸들러
async function handleSaveAcademyQuizOnly(event) {
  if (event) event.preventDefault();

  if (!Array.isArray(editingAcadQuizSets) || editingAcadQuizSets.length === 0) {
    showAcademyToast('먼저 [+ 새 북퀴즈 추가] 버튼을 눌러 북퀴즈를 작성해 주세요.');
    return;
  }

  saveCurrentAcadQuizInput();

  if (!validateAcadQuizQuestions(editingAcadQuizzes)) {
    return;
  }

  var book = academyBookList.find(function(b) { return b.id === curQuizTargetBookId; });
  if (!book) {
    showAcademyToast('대상 도서를 찾을 수 없습니다.');
    return;
  }

  if (window.NanoPortal && NanoPortal.remote) {
    var currentSet = editingAcadQuizSets[currentAcadQuizSetIdx];
    if (!currentSet || !currentSet.isMine) { showAcademyToast('우리 학원에서 등록한 퀴즈만 저장할 수 있습니다.'); return; }
    var saveButton = event && event.submitter;
    if (saveButton) saveButton.disabled = true;
    try {
      await NanoPortal.api('/api/content?action=quiz', { bookId: book.serverId || book.id, seq: currentSet.seq, revision: currentSet.revision || 0, isPublic: currentSet.isPublic || 'Y',
        questions: editingAcadQuizzes.map(function (q) { return { question: q.question, type: q.type || 'CHOICE', options: [q.opt1, q.opt2, q.opt3, q.opt4, q.opt5].map(function (v) { return v == null ? '' : String(v); }).filter(function (v) { return v.trim() !== ''; }), answer: q.type === 'SUBJECTIVE' ? (q.subjectiveAnswer || q.subjectiveAns) : String(q.ans), similarAns: q.similarAns || '', hint: q.hint || '' }; }) });
      var fresh = await NanoPortal.api('/api/portal?action=quiz&bookId=' + encodeURIComponent(book.serverId || book.id));
      syncAcademyBookQuizMeta(book, Array.isArray(fresh.quizSets) ? fresh.quizSets : [], { loadedFromServer: true });
      if (window.ContentSharing && typeof window.ContentSharing.invalidateCache === 'function') {
        window.ContentSharing.invalidateCache();
      }
      renderAcademyBookTable();
      showAcademyToast('선택한 북퀴즈와 공개 범위를 저장했습니다.');
      $('#academyQuizManageModal').modal('hide');
    } catch (err) { showAcademyToast(err.message || '퀴즈를 저장하지 못했습니다.'); }
    finally { if (saveButton) saveButton.disabled = false; }
    return;
  }

  var savedSets = JSON.parse(JSON.stringify(editingAcadQuizSets));
  syncAcademyBookQuizMeta(book, savedSets);
  book.quizList = JSON.parse(JSON.stringify(editingAcadQuizzes));

  renderAcademyBookTable();

  // 원생 화면 동기화 반영
  quizDataList = JSON.parse(JSON.stringify(editingAcadQuizzes));
  if (typeof renderQuizTabs === 'function') renderQuizTabs();
  if (typeof loadCurrentQuizForm === 'function') loadCurrentQuizForm();

  showAcademyToast(`[${book.title}] 북퀴즈 문항 세트(${editingAcadQuizzes.length}문항)가 저장 및 동기화되었습니다!`);
  $('#academyQuizManageModal').modal('hide');
}


// 도서 삭제 함수
async function deleteAcademyBook(id) {
  if (window.NanoPortal && NanoPortal.remote) { showAcademyToast('운영 도서 삭제는 본사 콘텐츠 관리에서 진행해 주세요.'); return; }
  var book = academyBookList.find(function(b) { return b.id === id; });
  var title = book ? book.title : id;
  var bookDelMsg = `[${title}] 도서를 목록에서 삭제하시겠습니까?`;
  if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(bookDelMsg) : confirm(bookDelMsg))) {
    return;
  }
  academyBookList = academyBookList.filter(function(b) { return b.id !== id; });
  renderAcademyBookTable();
  if (typeof renderCartBookCatalog === 'function') renderCartBookCatalog();
  showAcademyToast(`[${title}] 도서가 삭제되었습니다.`);
}
