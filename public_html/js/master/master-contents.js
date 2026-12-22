/**
 * [Nano BookShelf B2B Master] Content Management Module
 * - Central Master Book Library Table Rendering & Pagination
 * - Book Registration & Duplicate Detection (ISBN / Title)
 * - Nanosheet Secure PDF Viewer & Print System
 * - Independent Book Quiz Modal & Multimedia Question Attachment
 * - Excel Bulk Book Registration & Template Download
 * - Book Content Excel Export
 */

// 7. 마스터 콘텐츠 관리 모듈 (Master Content - 15개 페이징 및 신규 서지 스펙)
// ==========================================
let contentCurrentPage = 1;
const contentPageSize = 15;
let masterBookSortMode = 'DATE_DESC'; // 'DATE_DESC' (기본: 등록일 최신순) | 'DATE_ASC' | 'ID_DESC' | 'ID_ASC' | 'TITLE_ASC' | 'GRADE_ASC' | 'likes' | 'recommends' | 'quiz'

// 리스트 정렬 셀렉트박스 변경 핸들러
function changeMasterBookSort(mode) {
  masterBookSortMode = mode || 'DATE_DESC';
  contentCurrentPage = 1;
  updateMasterBookSortUI();
  renderMasterContents();
}

// 찜 / 추천 / 인증 / 등록일 헤더 클릭 시 정렬 토글 함수
function toggleMasterBookSort(mode) {
  if (mode === 'date') {
    masterBookSortMode = (masterBookSortMode === 'DATE_DESC') ? 'DATE_ASC' : 'DATE_DESC';
  } else if (masterBookSortMode === mode) {
    masterBookSortMode = 'DATE_DESC'; // 해제 후 기본 정렬(등록일 최신순)로 복귀
  } else {
    masterBookSortMode = mode;
  }
  contentCurrentPage = 1;
  updateMasterBookSortUI();
  renderMasterContents();
}

function updateMasterBookSortUI() {
  const iconLikes = document.getElementById("sortIconLikes");
  const iconRec = document.getElementById("sortIconRecommends");
  const iconQuiz = document.getElementById("sortIconQuiz");
  const iconDate = document.getElementById("sortIconDate");
  const thLikes = document.getElementById("thSortLikes");
  const thRec = document.getElementById("thSortRecommends");
  const thQuiz = document.getElementById("thSortQuiz");
  const thDate = document.getElementById("thSortDate");
  const selSort = document.getElementById("sortMasterBookSelect");

  if (iconLikes) iconLikes.className = masterBookSortMode === 'likes' ? 'fa-solid fa-arrow-down-wide-short ml-1 text-danger' : 'fa-solid fa-sort ml-1 text-muted';
  if (iconRec) iconRec.className = masterBookSortMode === 'recommends' ? 'fa-solid fa-arrow-down-wide-short ml-1 text-primary' : 'fa-solid fa-sort ml-1 text-muted';
  if (iconQuiz) iconQuiz.className = masterBookSortMode === 'quiz' ? 'fa-solid fa-arrow-down-wide-short ml-1 text-success' : 'fa-solid fa-sort ml-1 text-muted';
  if (iconDate) {
    if (masterBookSortMode === 'DATE_DESC') iconDate.className = 'fa-solid fa-arrow-down-wide-short ml-1 text-primary';
    else if (masterBookSortMode === 'DATE_ASC') iconDate.className = 'fa-solid fa-arrow-up-wide-short ml-1 text-primary';
    else iconDate.className = 'fa-solid fa-sort ml-1 text-muted';
  }

  if (thLikes) thLikes.style.background = masterBookSortMode === 'likes' ? '#fee2e2' : '';
  if (thRec) thRec.style.background = masterBookSortMode === 'recommends' ? '#e0f2fe' : '';
  if (thQuiz) thQuiz.style.background = masterBookSortMode === 'quiz' ? '#dcfce7' : '';
  if (thDate) thDate.style.background = (masterBookSortMode === 'DATE_DESC' || masterBookSortMode === 'DATE_ASC') ? '#e0f2fe' : '';

  if (selSort) {
    if (['DATE_DESC', 'ID_DESC', 'ID_ASC', 'TITLE_ASC', 'GRADE_ASC'].includes(masterBookSortMode)) {
      selSort.value = masterBookSortMode;
    }
  }
}

// 마스터 콘텐츠 관리 등록처 셀렉트 옵션 바인딩 (전체 도서 및 모든 가맹점 동적 연동)
function populateMasterContentAcademyFilter() {
  const select = document.getElementById("contentAcademyFilter");
  if (!select) return;

  const currentVal = select.value || "ALL";

  // 나노 본사와 정독 본사 출제처 판별 공통 헬퍼
  function isJdHqOriginName(name, academyId, ownerBrand) {
    if (ownerBrand === 'JD' || String(academyId || '').toUpperCase() === 'JD-HQ') return true;
    return /정답이\s*있는\s*독서|정독\s*본사/.test(String(name || '').trim());
  }
  function isGenericNanoHqName(name) {
    var clean = String(name || '').trim();
    if (!clean) return true;
    return /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(clean);
  }

  // 1. 도서 목록 전체에서 고유 등록처(학원명 및 정답이 있는 독서 본사) 수집
  const originSet = new Set();
  const bookList = (typeof masterBooks !== "undefined" && Array.isArray(masterBooks) && masterBooks.length > 0)
    ? masterBooks
    : ((typeof window !== "undefined" && Array.isArray(window.MIGRATED_BOOKS)) ? window.MIGRATED_BOOKS : []);

  bookList.forEach(b => {
    if (!b) return;
    let acad = String(b.academyName || '').trim();
    if (acad.includes('?') || acad.includes('숈썝') || acad.includes('습점') || /^[a-z0-9_]+\s*\?/.test(acad)) {
      acad = '가맹 교육원';
    }
    if (acad && !isGenericNanoHqName(acad)) {
      originSet.add(acad);
    }
  });

  // 2. 가맹점 목록(franchiseList / window.MIGRATED_FRANCHISES)에서도 가맹점 수집
  const franList = (typeof franchiseList !== "undefined" && Array.isArray(franchiseList) && franchiseList.length > 0)
    ? franchiseList
    : ((typeof window !== "undefined" && Array.isArray(window.MIGRATED_FRANCHISES)) ? window.MIGRATED_FRANCHISES : []);

  franList.forEach(f => {
    if (!f) return;
    let fname = String(f.name || f.academyName || '').trim();
    if (fname && !isGenericNanoHqName(fname)) {
      originSet.add(fname);
    }
  });

  // 가나다 오름차순 정렬
  const sortedOrigins = Array.from(originSet).sort((a, b) => a.localeCompare(b, 'ko'));

  let html = `<option value="ALL">등록처 (전체)</option>`;
  html += `<option value="HQ">👑 나노 본사 (공용)</option>`;

  sortedOrigins.forEach(orig => {
    const safeOrig = orig.replace(/"/g, '&quot;');
    html += `<option value="${safeOrig}">🏫 ${orig}</option>`;
  });

  select.innerHTML = html;

  if (currentVal && select.querySelector(`option[value="${currentVal}"]`)) {
    select.value = currentVal;
  } else {
    select.value = "ALL";
  }
}

// 마스터 콘텐츠 관리 주제/태그 셀렉트 옵션 바인딩 (서비스 운영관리 테마 관리 100% 일치 동기화)
function populateMasterContentCategoryOptions() {
  const select = document.getElementById("contentCategoryFilter");
  if (!select) return;

  const currentVal = select.value || "ALL";

  const sourceThemes = (typeof themeList !== "undefined" && Array.isArray(themeList) && themeList.length > 0)
    ? themeList
    : ((typeof window !== "undefined" && Array.isArray(window.NANO_SERVER_THEMES)) ? window.NANO_SERVER_THEMES : []);

  let html = `<option value="ALL">전체 주제 (전체 태그)</option>`;

  // 서비스 운영관리의 테마 순서(order) 오름차순으로 정렬
  const sortedThemes = sourceThemes.slice().sort((a, b) => (a.order || 0) - (b.order || 0));

  const seen = new Set();
  sortedThemes.forEach(t => {
    const cleanTag = String(t.tag || t.title || t.name || '').replace(/^#/, '').trim();
    if (cleanTag && !seen.has(cleanTag)) {
      seen.add(cleanTag);
      html += `<option value="#${cleanTag}">#${cleanTag}</option>`;
    }
  });

  select.innerHTML = html;
  if (currentVal && select.querySelector(`option[value="${currentVal}"]`)) {
    select.value = currentVal;
  } else {
    select.value = "ALL";
  }
}

// 현재 적용된 마스터 콘텐츠 검색 필터 상태 (사용자가 [검색] 버튼을 누르거나 엔터를 칠 때만 갱신)
let appliedMasterContentFilters = {
  query: "",
  academy: "ALL",
  grade: "ALL",
  category: "ALL",
  publicStatus: "ALL",
  dateStart: "",
  dateEnd: ""
};

// [검색] 버튼 클릭 또는 엔터 키 입력 시 현재 검색 폼 조건을 확정 적용
function filterMasterContentList() {
  appliedMasterContentFilters = {
    query: (document.getElementById("contentSearchInput")?.value || "").toLowerCase().trim(),
    academy: document.getElementById("contentAcademyFilter")?.value || "ALL",
    grade: document.getElementById("contentGradeFilter")?.value || "ALL",
    category: document.getElementById("contentCategoryFilter")?.value || "ALL",
    publicStatus: document.getElementById("contentPublicFilter")?.value || "ALL",
    dateStart: document.getElementById("contentDateStart")?.value || "",
    dateEnd: document.getElementById("contentDateEnd")?.value || ""
  };
  contentCurrentPage = 1;
  renderMasterContents();
}

function resetContentFilters() {
  if (document.getElementById("contentSearchInput")) document.getElementById("contentSearchInput").value = "";
  if (document.getElementById("contentAcademyFilter")) document.getElementById("contentAcademyFilter").value = "ALL";
  if (document.getElementById("contentGradeFilter")) document.getElementById("contentGradeFilter").value = "ALL";
  if (document.getElementById("contentCategoryFilter")) document.getElementById("contentCategoryFilter").value = "ALL";
  if (document.getElementById("contentPublicFilter")) document.getElementById("contentPublicFilter").value = "ALL";
  if (document.getElementById("contentDateStart")) document.getElementById("contentDateStart").value = "";
  if (document.getElementById("contentDateEnd")) document.getElementById("contentDateEnd").value = "";
  if (document.getElementById("sortMasterBookSelect")) document.getElementById("sortMasterBookSelect").value = "DATE_DESC";

  appliedMasterContentFilters = {
    query: "",
    academy: "ALL",
    grade: "ALL",
    category: "ALL",
    publicStatus: "ALL",
    dateStart: "",
    dateEnd: ""
  };

  masterBookSortMode = 'DATE_DESC';
  updateMasterBookSortUI();
  contentCurrentPage = 1;
  renderMasterContents();
}

// 도서의 등록된 퀴즈 문항 수 산출 (실데이터 quizSets, MIGRATED_QUIZZES, b.quizzes 전수 반영)
function getBookQuizCount(b) {
  if (!b) return 0;

  // 1. 이미 초기화된 다중 퀴즈 세트(quizSets)가 존재하는 경우
  if (Array.isArray(b.quizSets) && b.quizSets.length > 0) {
    let totalQuestions = 0;
    b.quizSets.forEach(s => {
      if (Array.isArray(s.questions)) totalQuestions += s.questions.length;
      else if (Array.isArray(s.quizzes)) totalQuestions += s.quizzes.length;
    });
    if (totalQuestions > 0) return totalQuestions;
  }

  // 2. MIGRATED_QUIZZES 글로벌 데이터셋에 등록되어 있는 경우
  if (typeof window !== "undefined" && window.MIGRATED_QUIZZES) {
    const list = window.MIGRATED_QUIZZES[b.id] || window.MIGRATED_QUIZZES[b.bookNo] || window.MIGRATED_QUIZZES[b.serverId];
    if (Array.isArray(list) && list.length > 0) {
      let totalQuestions = 0;
      list.forEach(s => {
        if (Array.isArray(s.questions)) totalQuestions += s.questions.length;
        else if (Array.isArray(s.quizzes)) totalQuestions += s.quizzes.length;
      });
      if (totalQuestions > 0) return totalQuestions;
      return list.length;
    }
  }

  // 3. 도서 객체 자체의 quizCount 또는 quizzes 숫자/배열
  if (typeof b.quizCount === "number" && b.quizCount > 0) return b.quizCount;
  if (typeof b.quizzes === "number" && b.quizzes > 0) return b.quizzes;
  if (Array.isArray(b.quizzes) && b.quizzes.length > 0) return b.quizzes.length;
  if (Array.isArray(b.quizList) && b.quizList.length > 0) return b.quizList.length;

  // 4. hasQuiz 플래그
  if (b.hasQuiz === true || b.hasQuiz === "Y") return 5;

  // 5. 기본 탑재 도서 (고양이 목욕탕 FA000001 등)
  if (b.id === "FA000001" || (b.title && b.title.includes("고양이 목욕탕"))) {
    return 5;
  }

  return 0;
}

// getQuizCountForBook 별칭 호환성 보장
function getQuizCountForBook(b) {
  return getBookQuizCount(b);
}

function countValidMasterQuizSets(sets) {
  if (!Array.isArray(sets)) return 0;
  return sets.filter(function(s) {
    if (!s) return false;
    const qLen = Array.isArray(s.questions)
      ? s.questions.length
      : (Array.isArray(s.quizzes) ? s.quizzes.length : 0);
    return qLen > 0;
  }).length;
}

// 나노시트 URL이 실제 PDF 파일 경로인지 검증 (파일명 없는 '/.pdf'·이미지 오등록 등 배제)
function isValidMasterSheetUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url || /^javascript:/i.test(url)) return false;
  if (/^data:application\/pdf/i.test(url) || /^\/api\/(files|content)\?/i.test(url)) return true;
  if (url.startsWith('upload/')) return false;
  const fileName = (url.split(/[?#]/)[0].split('/').pop() || '').trim();
  if (!fileName || !/\.pdf$/i.test(fileName)) return false;
  const baseName = fileName.replace(/\.pdf$/i, '').trim();
  return Boolean(baseName) && !/^(null|undefined|none|nan|\.)$/i.test(baseName);
}

// 도서에 실제 열람 가능한 나노시트가 등록되어 있는지 일관되게 판정 (KPI·테이블·뷰어 공용)
function hasMasterBookSheet(b) {
  if (!b) return false;
  if (typeof window !== 'undefined' && window.NANO_SERVER_DATA === true) {
    if (Array.isArray(b.worksheetList) && b.worksheetList.length > 0) return true;
    return b.hasSheet === true;
  }
  if (b.sheet === false || b.hasSheet === false || b.sheet === 'N' || b.hasSheet === 'N') {
    if (!b.hasCustomSheet && !b.pdfBlob && !b.pdfDataUrl && !(b.sheetFile && (b.sheetFile.file || b.sheetFile.dataUrl))) {
      return false;
    }
  }
  if (Array.isArray(b.worksheetList) && b.worksheetList.length > 0) return true;
  if (b.pdfBlob || b.pdfDataUrl || b.hasCustomSheet === true || (b.sheetFile && (b.sheetFile.file || b.sheetFile.dataUrl))) return true;
  if (b.materialName && typeof b.materialName === 'string' && b.materialName.trim() && !b.materialName.includes('미등록') && !b.materialName.includes('없음')) return true;
  if (isValidMasterSheetUrl(b.pdfUrl) || isValidMasterSheetUrl(b.worksheetUrl)) return true;
  if (b.sheet === true || b.hasSheet === true || b.worksheet === true) return true;
  return false;
}

function buildMasterQuizSetBadgeHtml(setCount) {
  const count = Number(setCount) > 0 ? Number(setCount) : 0;
  if (count > 0) {
    return `<span class="badge-soft badge-soft-success font-weight-bold" style="font-size: 11.5px; padding: 3px 8px; white-space: nowrap;" title="현재 ${count}세트의 북퀴즈가 등록되어 있습니다"><i class="fa-solid fa-circle-check mr-1"></i>${count}세트 등록</span>`;
  }
  return `<span class="badge-soft badge-soft-warn font-weight-bold" style="font-size: 11.5px; padding: 3px 8px; white-space: nowrap;" title="등록된 북퀴즈 세트가 없습니다"><i class="fa-solid fa-circle-xmark mr-1"></i>미등록</span>`;
}

// 도서별 출제 기관(세트) 수 산출 (실제 등록 세트 수 기준: N세트, 없음=0)
function getBookQuizSetCount(b) {
  if (!b) return 0;

  // 0. 서버 지연 조회를 통해 실제 quizSets가 동기화된 경우 최우선 계산
  if (b._quizLoadedFromServer && Array.isArray(b.quizSets)) {
    return countValidMasterQuizSets(b.quizSets);
  }

  // 1. 이미 초기화된 다중 퀴즈 세트(quizSets)가 존재하는 경우 유효 세트 수 계산
  if (Array.isArray(b.quizSets) && b.quizSets.length > 0) {
    const validCount = countValidMasterQuizSets(b.quizSets);
    if (validCount > 0) return validCount;
  }

  // 2. 도서 객체에 백엔드/데이터셋에서 계산된 quizSetCount 속성이 직접 있는 경우 적용 (0 포함)
  if (typeof b.quizSetCount === "number" && b.quizSetCount >= 0) {
    return b.quizSetCount;
  }

  // 3. 어린 왕자 등 로컬 데모 다중 기관(본사 + A 학원) 출제 도서 보장
  if (b.title && b.title.includes("어린 왕자")) {
    return 2;
  }

  // 4. MIGRATED_QUIZZES 글로벌 데이터셋에 등록되어 있는 세트 수
  if (typeof window !== "undefined" && window.MIGRATED_QUIZZES) {
    const list = window.MIGRATED_QUIZZES[b.id] || window.MIGRATED_QUIZZES[b.bookNo] || window.MIGRATED_QUIZZES[b.serverId];
    if (Array.isArray(list) && list.length > 0) {
      if (list[0] && (list[0].questions || list[0].quizzes || list[0].authorName || list[0].authorType)) {
        const validCount = countValidMasterQuizSets(list);
        if (validCount > 0) return validCount;
        return list.length;
      }
      return 1;
    }
  }

  // 5. 단일 퀴즈 문항 목록 또는 플래그가 있는 경우 (1군데 등록 = 1세트)
  if (Array.isArray(b.quizList) && b.quizList.length > 0) return 1;
  if (typeof b.quizCount === "number" && b.quizCount > 0) return 1;
  if (typeof b.quizzes === "number" && b.quizzes > 0) return 1;
  if (Array.isArray(b.quizzes) && b.quizzes.length > 0) return 1;
  if (b.hasQuiz === true || b.hasQuiz === "Y") return 1;
  if (b.id === "FA000001" || (b.title && b.title.includes("고양이 목욕탕"))) return 1;

  return 0;
}

function renderMasterContents() {
  const tbody = document.getElementById("masterContentTableBody");
  if (!tbody) return;

  // 1. 최신 도서 데이터셋 안전 동기화 (0권 비정상 초기화 원천 차단)
  if (typeof window !== "undefined" && Array.isArray(window.MIGRATED_BOOKS) && window.MIGRATED_BOOKS.length > 0) {
    if (!Array.isArray(masterBooks) || masterBooks.length === 0 || masterBooks.length < window.MIGRATED_BOOKS.length) {
      masterBooks = window.MIGRATED_BOOKS.slice();
    }
  }
  if (!Array.isArray(masterBooks) || masterBooks.length === 0) {
    if (typeof window !== "undefined" && Array.isArray(window.MIGRATED_BOOKS) && window.MIGRATED_BOOKS.length > 0) {
      masterBooks = window.MIGRATED_BOOKS.slice();
    } else if (typeof mockBooks !== "undefined" && Array.isArray(mockBooks) && mockBooks.length > 0) {
      masterBooks = mockBooks.slice();
    }
  }
  if (!Array.isArray(masterBooks)) masterBooks = [];

  // 안전 북퀴즈 문항 수 판정 헬퍼
  const safeGetQuizCount = function(b) {
    try {
      if (typeof getBookQuizCount === "function") return getBookQuizCount(b);
      if (typeof getQuizCountForBook === "function") return getQuizCountForBook(b);
      if (typeof b.quizCount === "number") return b.quizCount;
      if (Array.isArray(b.quizSets)) return b.quizSets.length;
      return 0;
    } catch(err) {
      return 0;
    }
  };

  try {
    // 찜(학생 페이지 하트 연동), 추천(북퀴즈 60점 이상 따봉 추천 연동), 인증(북퀴즈 인증 완료 연동) 실시간 동기화
    let localWishMap = {};
    let localRecMap = {};
    let localCertMap = {};
    let localCustomSheets = {};
    try {
      localWishMap = JSON.parse(localStorage.getItem('NANO_BOOK_WISH_COUNTS') || '{}');
      localRecMap = JSON.parse(localStorage.getItem('NANO_BOOK_RECOMMEND_COUNTS') || '{}');
      localCertMap = JSON.parse(localStorage.getItem('NANO_BOOK_CERT_COUNTS') || '{}');
      localCustomSheets = JSON.parse(localStorage.getItem('NANO_CUSTOM_MASTER_SHEETS') || '{}');
    } catch(e) {}

    const isServerMode = typeof window !== 'undefined' && window.NANO_SERVER_DATA === true;

    masterBooks.forEach(b => {
      if (!b) return;
      const k = String(b.bookNo || b.id || '').trim();
      const wishDelta = isServerMode ? 0 : ((localWishMap[k] || 0) + (k !== String(b.id) ? (localWishMap[b.id] || 0) : 0));
      const recDelta = isServerMode ? 0 : ((localRecMap[k] || 0) + (k !== String(b.id) ? (localRecMap[b.id] || 0) : 0));
      const certDelta = isServerMode ? 0 : ((localCertMap[k] || 0) + (k !== String(b.id) ? (localCertMap[b.id] || 0) : 0));

      // 로컬 미리보기 모드에서 사용자가 업로드한 커스텀 나노시트 실시간 복원 (운영 서버 DB 모드에서는 서버 목록 우선)
      const sheetInfo = !isServerMode ? (localCustomSheets[k] || (b.isbn && localCustomSheets[b.isbn]) || (b.id && localCustomSheets[b.id])) : null;
      if (sheetInfo && sheetInfo.hasSheet) {
        b.hasSheet = true;
        b.sheet = true;
        b.hasCustomSheet = true;
        b.materialName = sheetInfo.materialName || b.materialName || `${b.title}_나노시트.pdf`;
        b.materialSize = sheetInfo.materialSize || b.materialSize || "1.45 MB";
        b.materialType = "나노 시트 (PDF)";
        if (sheetInfo.dataUrl && !b.pdfDataUrl) b.pdfDataUrl = sheetInfo.dataUrl;
      }

      // 통계 수치 정규화 (신규 등록 도서 및 실데이터 무결성 보장: 임의 가짜 난수 제거)
      if (b.id === 'KA500161' || b.title === '그래서 학원 마케팅') {
        b.likes = 0;
        b.recommends = 0;
        b.quizCompletions = 0;
      }
      if (typeof b.likes === 'undefined' || b.likes === null) {
        b.likes = 0;
      }
      if (typeof b.recommends === 'undefined' || b.recommends === null) {
        b.recommends = 0;
      }
      if (typeof b.quizCompletions === 'undefined' || b.quizCompletions === null) {
        b.quizCompletions = 0;
      }

      // 탭 재진입 시 로컬 증분 중복 합산 방지 (기준값 보존 후 합산)
      if (typeof b._baseLikes !== 'number') b._baseLikes = Number(b.likes) || 0;
      if (typeof b._baseRecommends !== 'number') b._baseRecommends = Number(b.recommends) || 0;
      if (typeof b._baseCerts !== 'number') b._baseCerts = Number(b.quizCompletions) || 0;

      if (!isServerMode) {
        b.likes = b._baseLikes + wishDelta;
        b.recommends = b._baseRecommends + recDelta;
        b.quizCompletions = b._baseCerts + certDelta;
      }
    });

    // 도서 권장학년 정규화 (유치부/0 -> 유치부 통일, 초1~중3 매핑)
    masterBooks.forEach(b => {
      if (b && b.grade) {
        b.grade = typeof normalizeBookGrade === "function" ? normalizeBookGrade(b.grade) : (b.grade === "미취학" || b.grade === "0" ? "유치부" : b.grade);
      }
    });

    // 마스터 콘텐츠 관리 상단 4개 통계 카드 실시간 연동
    const totalMasterBookCount = masterBooks.length;
    const midBookCount = masterBooks.filter(b => b && String(b.grade || '').includes('중')).length;
    const elemBookCount = totalMasterBookCount - midBookCount;
    let totalQuizQuestions = 0;
    let quizBookCount = 0;
    masterBooks.forEach(b => {
      if (!b) return;
      const qCnt = safeGetQuizCount(b);
      if (qCnt > 0) {
        totalQuizQuestions += qCnt;
        quizBookCount++;
      }
    });
    const sheetBookCount = masterBooks.filter(b => hasMasterBookSheet(b)).length;
    const recBookCount = (typeof recommendedBookIds !== 'undefined' && Array.isArray(recommendedBookIds) && recommendedBookIds.length > 0)
      ? recommendedBookIds.length
      : masterBooks.filter(b => b && (b.isRecommended || b.recommended)).length;

    const statBooksEl = document.getElementById("statMasterBooks");
    const statBooksSubEl = document.getElementById("statMasterBooksSub");
    if (statBooksEl) statBooksEl.innerHTML = `${totalMasterBookCount.toLocaleString()}<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">권</span>`;
    if (statBooksSubEl) statBooksSubEl.innerText = `초등/유치부 ${elemBookCount.toLocaleString()}권 / 중등 ${midBookCount.toLocaleString()}권`;

    const statQuizzesEl = document.getElementById("statMasterQuizzes");
    const statQuizzesSubEl = document.getElementById("statMasterQuizzesSub");
    if (statQuizzesEl) statQuizzesEl.innerHTML = `${totalQuizQuestions.toLocaleString()}<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">문항</span>`;
    if (statQuizzesSubEl) statQuizzesSubEl.innerText = `북퀴즈 탑재 도서 ${quizBookCount.toLocaleString()}권`;

    const statSheetsEl = document.getElementById("statMasterSheets");
    const statSheetsSubEl = document.getElementById("statMasterSheetsSub");
    if (statSheetsEl) statSheetsEl.innerHTML = `${sheetBookCount.toLocaleString()}<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">종</span>`;
    if (statSheetsSubEl) statSheetsSubEl.innerText = `활동지 탑재율 ${totalMasterBookCount > 0 ? Math.round((sheetBookCount / totalMasterBookCount) * 100) : 0}%`;

    const statRecEl = document.getElementById("statMasterRecBooks");
    const statRecSubEl = document.getElementById("statMasterRecBooksSub");
    if (statRecEl) statRecEl.innerHTML = `${recBookCount.toLocaleString()}<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">권</span>`;
    if (statRecSubEl) statRecSubEl.innerText = `서비스 운영 관리 권장도서 연동`;

  // 등록처 및 주제 필터 옵션이 아직 바인딩되지 않았거나 단일 옵션인 경우 동적 채우기
  const acadSel = document.getElementById("contentAcademyFilter");
  if (acadSel && acadSel.options.length <= 1) {
    populateMasterContentAcademyFilter();
  }
  const catSel = document.getElementById("contentCategoryFilter");
  if (catSel && catSel.options.length <= 1) {
    populateMasterContentCategoryOptions();
  }

  // 검색 필터: 사용자가 [검색] 버튼을 클릭(또는 엔터)하여 확정한 조건(appliedMasterContentFilters)만 반영
  const rawQuery = (appliedMasterContentFilters.query || "").toLowerCase().trim();
  const query = rawQuery.replace(/^(코드|도서코드|관리코드|isbn)\s*[:：]?\s*/i, "").trim();
  const compactQuery = query.replace(/[-\s]/g, "");
  const academyFilter = appliedMasterContentFilters.academy || "ALL";
  const gradeFilter = appliedMasterContentFilters.grade || "ALL";
  const catFilter = appliedMasterContentFilters.category || "ALL";
  const publicFilter = appliedMasterContentFilters.publicStatus || "ALL";
  const dateStart = appliedMasterContentFilters.dateStart || "";
  const dateEnd = appliedMasterContentFilters.dateEnd || "";

  const filtered = masterBooks.filter(b => {
    if (!b) return false;
    const bTitle = String(b.title || '');
    const bAuthor = String(b.author || '');
    const bPublisher = String(b.publisher || b.pub || '');
    const bDetailTag = String(b.detailTag || '');
    const bThemeTag = String(b.themeTag || '');
    const bTagsStr = Array.isArray(b.tags) ? b.tags.join(' ') : String(b.tags || '');
    const bSeries = String(b.series || '');
    const bId = String(b.id || '').toLowerCase();
    const bBookNo = String(b.bookNo || '').toLowerCase();
    const coverIsbnMatch = String(b.cover || b.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i);
    const bIsbnRaw = String(b.isbn || b.isbn13 || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').toLowerCase();
    const bIsbnCompact = bIsbnRaw.replace(/[-\s]/g, "");

    const matchQuery = !query ||
      bTitle.toLowerCase().includes(query) ||
      bAuthor.toLowerCase().includes(query) ||
      bPublisher.toLowerCase().includes(query) ||
      bDetailTag.toLowerCase().includes(query) ||
      bThemeTag.toLowerCase().includes(query) ||
      bTagsStr.toLowerCase().includes(query) ||
      bSeries.toLowerCase().includes(query) ||
      bId.includes(query) ||
      bBookNo.includes(query) ||
      bIsbnRaw.includes(query) ||
      (compactQuery.length >= 2 && (
        bId.replace(/[-\s]/g, "").includes(compactQuery) ||
        bBookNo.replace(/[-\s]/g, "").includes(compactQuery) ||
        bIsbnCompact.includes(compactQuery)
      ));

    let matchAcademy = true;
    const isRowJdHq = b.ownerBrand === "JD" || String(b.academyId || "").toUpperCase() === "JD-HQ" || /정답이\s*있는\s*독서|정독\s*본사/.test(String(b.academyName || ""));
    if (academyFilter === "HQ") {
      matchAcademy = !isRowJdHq && (!b.academyId || b.academyId === "HQ" || (b.academyName && b.academyName.includes("본사")));
    } else if (academyFilter !== "ALL") {
      const bAcadName = String(b.academyName || '').trim();
      const bAcadId = String(b.academyId || '').trim();
      matchAcademy = (bAcadName === academyFilter || bAcadId === academyFilter || bAcadName.includes(academyFilter));
    }

    let matchGrade = true;
    if (gradeFilter !== "ALL") {
      const normFilter = typeof normalizeBookGrade === "function" ? normalizeBookGrade(gradeFilter) : gradeFilter;
      const normBookGrade = typeof normalizeBookGrade === "function" ? normalizeBookGrade(b.grade) : (b.grade === "미취학" || b.grade === "0" ? "유치부" : b.grade);
      matchGrade = (normBookGrade === normFilter);
    }

    let matchCat = true;
    if (catFilter !== "ALL") {
      const cleanFilter = catFilter.replace(/^#/, '').trim();
      matchCat = (Array.isArray(b.tags) && b.tags.some(t => {
          const cleanT = String(t || '').replace(/^#/, '').trim();
          return cleanT === cleanFilter || cleanT.includes(cleanFilter);
        })) ||
        (b.themeTag && typeof b.themeTag === 'string' && (b.themeTag.includes(cleanFilter) || b.themeTag.includes(catFilter))) ||
        (b.detailTag && typeof b.detailTag === 'string' && (b.detailTag.includes(cleanFilter) || b.detailTag.includes(catFilter))) ||
        (b.subject && typeof b.subject === 'string' && (b.subject.includes(cleanFilter) || b.subject === cleanFilter)) ||
        (b.themeName && typeof b.themeName === 'string' && (b.themeName.includes(cleanFilter) || b.themeName === cleanFilter)) ||
        (b.category && typeof b.category === 'string' && (b.category.includes(cleanFilter) || b.category === cleanFilter)) ||
        (b.cat1 && typeof b.cat1 === 'string' && b.cat1.includes(cleanFilter)) ||
        (b.cat2 && typeof b.cat2 === 'string' && b.cat2.includes(cleanFilter));
    }

    let matchPublic = true;
    if (publicFilter === "Y") {
      matchPublic = b.isPublic !== "N";
    } else if (publicFilter === "N") {
      matchPublic = b.isPublic === "N";
    }

    let matchDate = true;
    if (dateStart || dateEnd) {
      const bDate = String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10);
      if (dateStart && (!bDate || bDate < dateStart)) {
        matchDate = false;
      }
      if (dateEnd && (!bDate || bDate > dateEnd)) {
        matchDate = false;
      }
    }

    return matchQuery && matchAcademy && matchGrade && matchCat && matchPublic && matchDate;
  });

  // 정렬 처리: 리스트 정렬 셀렉트 및 헤더 토글 연동 (기본: 등록일 최신순 DATE_DESC)
  const curSortMode = masterBookSortMode || (document.getElementById("sortMasterBookSelect")?.value) || 'DATE_DESC';

  if (curSortMode === 'likes') {
    filtered.sort((a, b) => {
      const vA = Number(a.likes) || 0;
      const vB = Number(b.likes) || 0;
      if (vB !== vA) return vB - vA;
      return (Number(b.quizCompletions) || 0) - (Number(a.quizCompletions) || 0);
    });
  } else if (curSortMode === 'recommends') {
    filtered.sort((a, b) => {
      const vA = Number(a.recommends) || 0;
      const vB = Number(b.recommends) || 0;
      if (vB !== vA) return vB - vA;
      return (Number(b.likes) || 0) - (Number(a.likes) || 0);
    });
  } else if (curSortMode === 'quiz') {
    filtered.sort((a, b) => {
      const vA = Number(a.quizCompletions) || 0;
      const vB = Number(b.quizCompletions) || 0;
      if (vB !== vA) return vB - vA;
      return (Number(b.likes) || 0) - (Number(a.likes) || 0);
    });
  } else if (curSortMode === 'DATE_DESC') {
    filtered.sort((a, b) => {
      const da = String(a.createdAt || a.date || a.regDate || a.registeredAt || '').slice(0, 10);
      const db = String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10);
      if (da && db && da !== db) {
        return db.localeCompare(da);
      }
      if (da && !db) return -1;
      if (!da && db) return 1;
      const idA = String(a.id || a.bookNo || '');
      const idB = String(b.id || b.bookNo || '');
      return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
    });
  } else if (curSortMode === 'DATE_ASC') {
    filtered.sort((a, b) => {
      const da = String(a.createdAt || a.date || a.regDate || a.registeredAt || '').slice(0, 10);
      const db = String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10);
      if (da && db && da !== db) {
        return da.localeCompare(db);
      }
      if (da && !db) return 1;
      if (!da && db) return -1;
      const idA = String(a.id || a.bookNo || '');
      const idB = String(b.id || b.bookNo || '');
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
    });
  } else if (curSortMode === 'ID_DESC') {
    filtered.sort((a, b) => {
      const idA = String(a.id || a.bookNo || '');
      const idB = String(b.id || b.bookNo || '');
      return idB.localeCompare(idA, undefined, { numeric: true, sensitivity: 'base' });
    });
  } else if (curSortMode === 'ID_ASC') {
    filtered.sort((a, b) => {
      const idA = String(a.id || a.bookNo || '');
      const idB = String(b.id || b.bookNo || '');
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
    });
  } else if (curSortMode === 'TITLE_ASC') {
    filtered.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ko'));
  } else if (curSortMode === 'GRADE_ASC') {
    filtered.sort((a, b) => String(a.grade || '').localeCompare(String(b.grade || ''), 'ko'));
  }

  updateMasterBookSortUI();

  const countEl = document.getElementById("contentFilteredCount");
  if (countEl) countEl.innerText = filtered.length;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="15" class="text-center py-5 text-muted">일치하는 마스터 도서가 없습니다.</td></tr>`;
    renderContentPagination(0, 1);
    return;
  }

  // 15개씩 페이징 슬라이싱
  const startIndex = (contentCurrentPage - 1) * contentPageSize;
  const pageData = filtered.slice(startIndex, startIndex + contentPageSize);

  tbody.innerHTML = pageData.map((b, idx) => {
    const rowNo = filtered.length - (startIndex + idx);
    const seriesVal = (b.series && b.series !== "단권" && String(b.series).trim()) ? String(b.series).trim() : "";
    const rawTitle = String(b.title || '');
    const cleanTitle = (seriesVal && rawTitle.startsWith("[" + seriesVal + "]")) ? rawTitle.replace("[" + seriesVal + "]", "").trim() : rawTitle;
    const seriesColHtml = seriesVal ? `<span class="badge-soft badge-soft-neutral font-weight-bold" style="font-size: 11.5px; color: #475569; padding: 2px 7px; border-radius: 6px;">${seriesVal}</span>` : `<span class="text-muted font-weight-bold" style="font-size: 12px;">-</span>`;
    const isJdHq = b.ownerBrand === "JD" || String(b.academyId || "").toUpperCase() === "JD-HQ" || /정답이\s*있는\s*독서|정독\s*본사/.test(String(b.academyName || ""));
    const isHq = !isJdHq && (!b.academyId || b.academyId === "HQ" || /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(String(b.academyName || "").trim()));
    const academyName = isJdHq ? "정답이 있는 독서 본사" : (isHq ? "나노 본사" : (b.academyName || "가맹 학원"));
    const badgeHtml = isJdHq
      ? `<span class="badge-soft" style="background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-weight: 700; white-space: nowrap;" title="정답이 있는 독서 본사"><i class="fa-solid fa-crown mr-1"></i>정답이 있는 독서 본사</span>`
      : (isHq
          ? `<span class="badge-soft badge-soft-warning" style="font-weight: 700; white-space: nowrap;" title="나노의 책장 본사"><i class="fa-solid fa-crown mr-1"></i>나노 본사</span>`
          : `<span class="badge-soft badge-soft-primary" style="font-weight: 700; white-space: nowrap;" title="${academyName}"><i class="fa-solid fa-school mr-1"></i>${academyName}</span>`);

    // 북퀴즈 현황 뱃지 (등록된 퀴즈 세트 수 표시)
    const setCount = getBookQuizSetCount(b);
    const hasQuizBadge = buildMasterQuizSetBadgeHtml(setCount);

    // 나노시트 단독 버튼 판정 (실제 등록된 나노시트가 존재하는 도서에만 버튼 표시, 미등록 도서는 버튼 숨김)
    const hasSheet = hasMasterBookSheet(b);
    const pdfBtn = hasSheet
      ? `<button type="button" class="btn-sheet-action btn-sheet-nanosheet w-100" onclick="openMasterPdfModal('${b.id}')" title="나노시트 목록 보기 및 열기" style="padding: 3px 8px; font-size: 11.5px;">
           <i class="fa-solid fa-file-pdf mr-1" style="font-size: 11px;"></i>나노시트
         </button>`
      : `<span style="color: #cbd5e1; font-size: 12px;" title="등록된 나노시트(PDF)가 없는 도서입니다">-</span>`;

    // 시리즈명 표시 및 저자 9자 말줄임 처리
    const seriesLabel = b.series && b.series !== "단권" ? `<span class="badge-soft badge-soft-neutral mr-1" style="font-size: 10.5px;">${b.series}</span>` : '';
    const coverIsbnMatch = String(b.cover || b.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i);
    const displayIsbn = String(b.isbn || b.isbn13 || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').trim();
    const rawAuthor = String(b.author || '-').trim() || '-';
    const displayAuthor = rawAuthor.length > 9 ? (rawAuthor.slice(0, 9) + '...') : rawAuthor;
    const safeAuthorTitle = rawAuthor.replace(/"/g, '&quot;');

    return `
      <tr>
        <td class="text-center"><span class="font-weight-bold" style="color: #64748b; font-size: 12.5px;">${rowNo}</span></td>
        <td class="text-center">
          <img src="${b.cover || 'resources/images/book_default.svg'}" alt="" style="width: 44px; height: 60px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-medium); box-shadow: 0 1px 3px rgba(0,0,0,0.06);" onerror="this.onerror=null; this.src='resources/images/book_default.svg';">
        </td>
        <td>
          <div class="font-weight-bold" style="font-size: 13.5px; color: var(--text-main); margin-left: 5px;">
            ${cleanTitle}
          </div>
          <div class="text-muted font-weight-bold" style="margin-left: 5px; font-size: 11.5px; line-height: 1.45; margin-top: 2px;">
            <div>코드: ${b.id}</div>
            ${displayIsbn ? `<div style="font-weight: 500;">ISBN: ${displayIsbn}</div>` : ''}
          </div>
        </td>
        <td class="text-center">${seriesColHtml}</td>
        <td class="text-center">
          ${badgeHtml}
        </td>
        <td class="text-center">
          <div style="white-space: nowrap;" title="${safeAuthorTitle}">${displayAuthor}</div>
          <small class="text-muted">${b.publisher}</small>
        </td>
        <td class="text-center"><span class="badge-soft badge-soft-neutral font-weight-bold">${b.grade}</span></td>
        <td class="text-center" style="min-width: 120px; white-space: nowrap;">
          <span class="badge-soft badge-soft-primary" style="font-size: 11px;">${b.cat2 || b.category}</span>
          ${b.cat1 ? `<small class="text-muted d-block" style="font-size: 10.5px; white-space: nowrap; margin-top: 2px;">${b.cat1}</small>` : ''}
        </td>
        <td class="text-center">
          ${hasQuizBadge}
        </td>
        <td class="text-center" style="white-space: nowrap;">
          ${pdfBtn}
        </td>
        <!-- 찜 (숫자만 표시, 클릭 시 통계 모달) -->
        <td class="text-center" style="padding-left: 4px; padding-right: 4px; white-space: nowrap;">
          <span class="font-weight-bold text-danger" style="font-size: 13.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px;"
                title="클릭 시 '${b.title}' 찜 학년/성별 통계 모달 열기"
                onclick="openBookStatsModal('${b.id}', 'like')">
            ${b.likes || 0}
          </span>
        </td>
        <!-- 추천 (숫자만 표시, 클릭 시 통계 모달) -->
        <td class="text-center" style="padding-left: 4px; padding-right: 4px; white-space: nowrap;">
          <span class="font-weight-bold text-primary" style="font-size: 13.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px;"
                title="클릭 시 '${b.title}' 추천 학년/성별 통계 모달 열기"
                onclick="openBookStatsModal('${b.id}', 'recommend')">
            ${b.recommends || 0}
          </span>
        </td>
        <!-- 인증 (북퀴즈 완료 - 숫자만 표시, 클릭 시 통계 모달) -->
        <td class="text-center" style="padding-left: 4px; padding-right: 4px; white-space: nowrap;">
          <span class="font-weight-bold text-success" style="font-size: 13.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px;"
                title="클릭 시 '${b.title}' 인증(완료) 학년/성별 통계 모달 열기"
                onclick="openBookStatsModal('${b.id}', 'quiz')">
            ${b.quizCompletions || 0}
          </span>
        </td>
        <!-- [신규] 등록일 컬럼 -->
        <td class="text-center" style="white-space: nowrap; font-size: 11.5px; color: #64748b; font-weight: 600;">
          ${String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10) || '-'}
        </td>
        <!-- 관리 액션: [수정], [삭제] 상단 / [북퀴즈], [나노시트] 하단 4개 버튼 동일 크기 2×2 배치 -->
        <td class="text-center" style="white-space: nowrap; padding: 4px 6px;">
          <div style="display: inline-grid; grid-template-columns: repeat(2, 62px); grid-auto-rows: 25px; gap: 3px; justify-content: center; align-items: center;">
            <button type="button" class="btn btn-xs btn-outline-secondary" ${window.NANO_RESTRICTED_MASTER && !b.canEdit ? 'disabled title="본인이 등록한 도서만 수정할 수 있습니다."' : ''} onclick="openMasterBookAddModal('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; border-radius: 5px; font-size: 10.5px; padding: 0; box-sizing: border-box;" title="도서 서지 정보 수정">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button type="button" class="btn btn-xs btn-outline-danger" ${window.NANO_RESTRICTED_MASTER && !b.canEdit ? 'disabled' : ''} onclick="deleteMasterBook('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; border-radius: 5px; font-size: 10.5px; padding: 0; box-sizing: border-box;" title="도서 삭제">
              <i class="fa-solid fa-trash-can"></i>
            </button>
            <button type="button" class="btn btn-xs btn-outline-warning font-weight-bold" onclick="openMasterQuizModal('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 5px; font-size: 10.5px; padding: 0 3px; color: #855304; border-color: #f1c40f; background: #fffdf5; white-space: nowrap; box-sizing: border-box;" title="해당 도서의 북퀴즈 문항 구성 및 편집">
              <i class="fa-solid fa-clipboard-question"></i>북퀴즈
            </button>
            <button type="button" class="btn btn-xs btn-outline-danger font-weight-bold" onclick="openMasterSheetManageModal('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 5px; font-size: 10.5px; padding: 0 3px; color: #b91c1c; border-color: #fecaca; background: #fff5f5; white-space: nowrap; box-sizing: border-box;" title="해당 도서의 나노시트(PDF) 업로드·공개설정·삭제">
              <i class="fa-solid fa-file-pdf"></i>나노시트
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  renderContentPagination(filtered.length, contentCurrentPage);
  } catch(err) {
    console.error("renderMasterContents error:", err);
    if (tbody && masterBooks && masterBooks.length > 0) {
      const pageData = masterBooks.slice(0, 15);
      tbody.innerHTML = pageData.map((b, idx) => `
        <tr>
          <td class="text-center font-weight-bold">${idx + 1}</td>
          <td class="text-center"><img src="${b.cover || 'resources/images/book_default.svg'}" alt="" style="width:36px;height:48px;object-fit:cover;border-radius:4px;" onerror="this.onerror=null; this.src='resources/images/book_default.svg';"></td>
          <td><div class="font-weight-bold" style="font-size:13.5px;color:var(--text-main);">${b.title}</div><div class="text-muted" style="font-size:11.5px;line-height:1.45;"><div>코드: ${b.id}</div>${b.isbn ? `<div>ISBN: ${b.isbn}</div>` : ''}</div></td>
          <td class="text-center">-</td>
          <td class="text-center"><span class="badge-soft badge-soft-warning font-weight-bold">본사 직속(HQ)</span></td>
          <td class="text-center"><div style="white-space:nowrap;" title="${String(b.author || '-').replace(/"/g, '&quot;')}">${String(b.author || '-').length > 9 ? (String(b.author || '-').slice(0, 9) + '...') : (b.author || '-')}</div><small class="text-muted">${b.publisher || '-'}</small></td>
          <td class="text-center"><span class="badge-soft badge-soft-neutral font-weight-bold">${b.grade || '전체'}</span></td>
          <td class="text-center" style="min-width:120px;white-space:nowrap;"><span class="badge-soft badge-soft-primary" style="font-size:11px;">${b.category || '국내서'}</span></td>
          <td class="text-center">${buildMasterQuizSetBadgeHtml(getBookQuizSetCount(b))}</td>
          <td class="text-center">${hasMasterBookSheet(b) ? `<button type="button" class="btn-sheet-action btn-sheet-nanosheet w-100" onclick="openMasterPdfModal('${b.id}')" style="padding:3px 8px;font-size:11.5px;">나노시트</button>` : `<span style="color:#cbd5e1;font-size:12px;">-</span>`}</td>
          <td class="text-center font-weight-bold text-danger">${b.likes || 12}</td>
          <td class="text-center font-weight-bold text-primary">${b.recommends || 25}</td>
          <td class="text-center font-weight-bold text-success">${b.quizCompletions || 42}</td>
          <td class="text-center" style="font-size: 11.5px; color: #64748b; white-space: nowrap;">${String(b.createdAt || b.date || b.regDate || b.registeredAt || '').slice(0, 10) || '-'}</td>
          <td class="text-center" style="padding: 4px 6px;">
            <div style="display: inline-grid; grid-template-columns: repeat(2, 62px); grid-auto-rows: 25px; gap: 3px; justify-content: center; align-items: center;">
              <button type="button" class="btn btn-xs btn-outline-warning font-weight-bold" onclick="openMasterQuizModal('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 5px; font-size: 10.5px; padding: 0 3px; color: #855304; border-color: #f1c40f; background: #fffdf5; white-space: nowrap; box-sizing: border-box;"><i class="fa-solid fa-clipboard-question"></i>북퀴즈</button>
              <button type="button" class="btn btn-xs btn-outline-danger font-weight-bold" onclick="openMasterSheetManageModal('${b.id}')" style="width: 62px; height: 25px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 5px; font-size: 10.5px; padding: 0 3px; color: #b91c1c; border-color: #fecaca; background: #fff5f5; white-space: nowrap; box-sizing: border-box;"><i class="fa-solid fa-file-pdf"></i>나노시트</button>
            </div>
          </td>
        </tr>
      `).join("");
      renderContentPagination(masterBooks.length, 1);
    }
  }
}

// 마스터 도서 필터링된 총 개수 캐시 (정확한 페이징 네비게이션용)
var lastFilteredContentCount = 0;

// 1~10 단위 블록 페이징 함수 (전국 랭킹 및 타 마스터 페이지와 100% 동일한 규격)
function renderContentPagination(total, page) {
  const container = document.getElementById("contentPagination");
  const infoEl = document.getElementById("contentPageInfo");
  if (!container) return;

  lastFilteredContentCount = total;

  const totalPages = Math.max(1, Math.ceil(total / contentPageSize));
  const start = total === 0 ? 0 : (page - 1) * contentPageSize + 1;
  const end = Math.min(page * contentPageSize, total);

  if (infoEl) {
    infoEl.innerHTML = total === 0
      ? `<span>총 <strong>0</strong>권</span>`
      : `<span>총 <strong>${total.toLocaleString()}</strong>권 중 <strong>${start.toLocaleString()}–${end.toLocaleString()}</strong></span><span class="nano-page-pill">${page} / ${totalPages} 페이지</span>`;
  }

  // 10개 단위 블록(1~10, 11~20...)으로 페이징 버튼 구성
  const blockSize = 10;
  const currentBlock = Math.ceil(page / blockSize);
  const startPage = (currentBlock - 1) * blockSize + 1;
  const endPage = Math.min(startPage + blockSize - 1, totalPages);

  // 이전 블록(10페이지 단위) 및 이전 1페이지
  const prevBlockPage = Math.max(1, startPage - blockSize);
  const nextBlockPage = Math.min(totalPages, startPage + blockSize);

  let html = `
    <div class="nano-pagination-nav" role="navigation" aria-label="도서 목록 페이지 이동">
      <button type="button" class="nano-page-btn is-nav" title="이전 10페이지" onclick="goContentPage(${prevBlockPage})" ${startPage <= 1 ? 'disabled' : ''}>
        <i class="fa-solid fa-angles-left"></i>
      </button>
      <button type="button" class="nano-page-btn is-nav is-nav-prev" title="이전 페이지" onclick="goContentPage(${page - 1})" ${page <= 1 ? 'disabled' : ''}>
        <i class="fa-solid fa-chevron-left"></i>
      </button>
  `;

  for (let i = startPage; i <= endPage; i++) {
    html += `
      <button type="button" class="nano-page-btn ${i === page ? 'is-active' : ''}" onclick="goContentPage(${i})" ${i === page ? 'aria-current="page"' : ''}>
        ${i}
      </button>
    `;
  }

  // 다음 1페이지 및 다음 블록(10페이지 단위)
  html += `
      <button type="button" class="nano-page-btn is-nav is-nav-next" title="다음 페이지" onclick="goContentPage(${page + 1})" ${page >= totalPages ? 'disabled' : ''}>
        <i class="fa-solid fa-chevron-right"></i>
      </button>
      <button type="button" class="nano-page-btn is-nav" title="다음 10페이지" onclick="goContentPage(${nextBlockPage})" ${endPage >= totalPages ? 'disabled' : ''}>
        <i class="fa-solid fa-angles-right"></i>
      </button>
    </div>
  `;

  container.innerHTML = html;
}

function goContentPage(p) {
  const total = (typeof lastFilteredContentCount === 'number' && lastFilteredContentCount >= 0) ? lastFilteredContentCount : (masterBooks ? masterBooks.length : 0);
  const totalPages = Math.max(1, Math.ceil(total / contentPageSize));
  if (p < 1 || p > totalPages) return;
  contentCurrentPage = p;
  renderMasterContents();
}

// 공개 여부 원클릭 토글
function toggleBookPublic(bookId) {
  const book = masterBooks.find(b => b.id === bookId);
  if (!book) return;
  if (window.NanoPortal && NanoPortal.remote) { showMasterToast('운영 도서는 공개 상태 대신 등록·수정·삭제로 관리됩니다.'); return; }

  const currentStatus = book.isPublic !== "N";
  book.isPublic = currentStatus ? "N" : "Y";
  const statusKor = book.isPublic === "Y" ? "공개 (전체 가맹점)" : "비공개 (전체 숨김)";
  showMasterToast(`'${book.title}' 도서가 [${statusKor}] 상태로 전환되었습니다.`);
  renderMasterContents();
}

// ========================================================
// 나노시트 (보안 PDF 웹뷰어 & 인쇄 시스템 - 학원관리자 100% 동일 규격)
// ========================================================
var activeViewingBook = null;
var activePdfDoc = null;
var activePdfPageNum = 1;
var activePdfTotalPages = 1;
var activePdfRenderTask = null;
var activePdfRenderTasks = [];
var activePdfRenderSessionId = 0;
var activePdfRenderPromise = null;

function cancelActivePdfRender() {
  activePdfRenderSessionId++;
  activePdfRenderPromise = null;
  if (activePdfRenderTask) {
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

function escapeMasterHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeMasterWatermarkHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMasterWatermarkAcademyName() {
  var auth = null;
  try {
    if (window.NanoPortal && typeof window.NanoPortal.user === 'function') auth = window.NanoPortal.user();
  } catch (e) {}
  if (!auth) {
    try { auth = JSON.parse(sessionStorage.getItem('nano_auth_user') || 'null'); } catch (e) {}
  }
  var authAcad = (auth && auth.academyName) ? String(auth.academyName).trim() : '';
  if (authAcad && authAcad !== 'HQ' && authAcad !== '본사' && authAcad !== '나노 독서아카데미 목동본원') {
    return authAcad;
  }
  if ((auth && auth.brand === 'JD') || window.NANO_BRAND === 'JD') {
    return '정답이 있는 독서 본사';
  }
  return '나노의 책장 B2B 본사 (HQ)';
}

function getMasterWatermarkClientIp() {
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
  var academyName = getMasterWatermarkAcademyName();
  if (acadElem) acadElem.innerText = academyName;
  if (sheetAcadElem) sheetAcadElem.innerText = academyName;
  if (timeElem) {
    var now = new Date();
    var pad = function(n) { return String(n).padStart(2, '0'); };
    timeElem.innerText = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  if (ipElem) {
    ipElem.innerText = getMasterWatermarkClientIp();
  }
}

function buildMasterRealPdfWatermarkTileHtml() {
  var acadElem = document.getElementById('wmAcademyName');
  var timeElem = document.getElementById('wmPrintTime');
  var ipElem = document.getElementById('wmIpAddress');

  var resolvedAcad = getMasterWatermarkAcademyName();
  var resolvedIp = getMasterWatermarkClientIp();
  var rawAcad = (acadElem && acadElem.innerText && acadElem.innerText.trim()) ? acadElem.innerText.trim() : resolvedAcad;
  var rawTime = (timeElem && timeElem.innerText && timeElem.innerText.trim() && timeElem.innerText.trim() !== '-') ? timeElem.innerText.trim() : new Date().toISOString().slice(0, 16).replace('T', ' ');
  var rawIp = (ipElem && ipElem.innerText && ipElem.innerText.trim() && ipElem.innerText.trim() !== '-') ? ipElem.innerText.trim() : resolvedIp;
  var acad = escapeMasterWatermarkHtml(rawAcad);
  var time = escapeMasterWatermarkHtml(rawTime);
  var ip = escapeMasterWatermarkHtml(rawIp);

  return (
    '<div style="transform: rotate(-28deg); opacity: 0.16; font-weight: 900; text-align: center; color: #000; line-height: 1.4; user-select: none; margin: 0;">' +
      '<div style="font-size: 21px; letter-spacing: -0.5px; color: #1e293b;">' + acad + '</div>' +
      '<div style="font-size: 14.5px; font-family: monospace; color: #334155;">' + time + ' &middot; IP: ' + ip + '</div>' +
      '<div style="font-size: 11px; color: #dc2626; font-weight: 800; margin-top: 2px;">[보안 인가 문서] 무단 복제 및 캡처 배포 금지</div>' +
    '</div>'
  );
}

function updateRealPdfWatermarkOverlay() {
  var tileHtml = buildMasterRealPdfWatermarkTileHtml();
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

  if (book.cover && typeof book.cover === 'string') {
    var coverClean = String(book.cover).split('?')[0];
    var match = coverClean.match(/([0-9]{10,13}|book_[0-9]+)/);
    if (match && match[1]) pushRelAndCloud(match[1]);
  }

  if (book.isbn) {
    var cleanIsbn = String(book.isbn).replace(/[^0-9]/g, '');
    if (cleanIsbn) pushRelAndCloud(cleanIsbn);
  }

  if (book.id) {
    var cleanId = String(book.id).trim();
    if (cleanId) pushRelAndCloud(cleanId);
  }
  if (book.serverId) {
    var cleanSId = String(book.serverId).trim();
    if (cleanSId) pushRelAndCloud(cleanSId);
  }

  return list.filter(function(item, idx) { return list.indexOf(item) === idx; });
}

function tryLoadCandidatePdfs(candidates, index, book) {
  if (!candidates || index >= candidates.length) {
    var loadingInd = document.getElementById('pdfLoadingIndicator');
    if (loadingInd) loadingInd.style.display = 'none';
    if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
      $('#contentPdfPreviewModal').modal('hide');
    }
    showMasterToast(`[${(book && book.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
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
      if (loadingInd) { loadingInd.style.display = 'block'; loadingInd.textContent = '나노시트를 열 수 없습니다. 목록에서 다시 선택해 주세요.'; }
      return;
    }
    if (fallbackBook || activeViewingBook) {
      renderCustomNanoSheetHtml(fallbackBook || activeViewingBook);
    } else {
      showDefaultHtmlSheetView();
    }
  });
}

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
  var coverUrl = (b && b.cover) ? b.cover : 'resources/images/book_default.svg';

  var quizQuestions = [];
  try {
    var qData = (window.MIGRATED_QUIZZES && (MIGRATED_QUIZZES[title] || (b && MIGRATED_QUIZZES[b.id]))) || null;
    if (qData && qData.length > 0 && qData[0].questions) {
      quizQuestions = qData[0].questions;
    }
  } catch(e) {}

  var q1Text = quizQuestions.length > 0 ? ('<strong>Q1. </strong>' + escapeMasterHtml(quizQuestions[0].question)) : '<strong>Q1. </strong>본문의 핵심 사건과 등장인물의 선택을 되짚어보며 내용을 간략히 정리해 보세요.';
  var q2Text = quizQuestions.length > 1 ? ('<strong>Q2. </strong>' + escapeMasterHtml(quizQuestions[1].question)) : '<strong>Q2. </strong>주인공의 가치관이나 행동에 대해 나의 일상생활에 빗대어 느낀 점을 설명해 보세요.';

  var tagBadges = tags.slice(0, 5).map(function(t) {
    return '<span style="display: inline-block; background: #f1f5f9; color: #475569; padding: 2px 8px; border-radius: 4px; font-size: 11px; margin-right: 5px; border: 1px solid #e2e8f0; font-weight: 600;">#' + escapeMasterHtml(t) + '</span>';
  }).join('');

  var wmAcadEl = document.getElementById('wmAcademyName');
  var rawAcadName = (wmAcadEl && wmAcadEl.innerText && wmAcadEl.innerText.trim()) ? wmAcadEl.innerText.trim() : getMasterWatermarkAcademyName();
  var wmTimeEl = document.getElementById('wmPrintTime');
  var rawPrintTime = (wmTimeEl && wmTimeEl.innerText && wmTimeEl.innerText.trim() && wmTimeEl.innerText.trim() !== '-') ? wmTimeEl.innerText.trim() : new Date().toISOString().slice(0, 16).replace('T', ' ');
  var wmIpEl = document.getElementById('wmIpAddress');
  var rawIpAddr = (wmIpEl && wmIpEl.innerText && wmIpEl.innerText.trim() && wmIpEl.innerText.trim() !== '-') ? wmIpEl.innerText.trim() : getMasterWatermarkClientIp();
  var acadName = escapeMasterWatermarkHtml(rawAcadName);
  var printTime = escapeMasterWatermarkHtml(rawPrintTime);
  var ipAddr = escapeMasterWatermarkHtml(rawIpAddr);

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
          '<span class="badge badge-secondary px-2 py-1" style="font-size: 11px;">' + escapeMasterHtml(grade) + '</span>' +
          '<span class="badge badge-light border px-2 py-1" style="font-size: 11px;">' + escapeMasterHtml(category) + '</span>' +
        '</div>' +
        '<h3 class="font-weight-bold mb-1" style="color: #1e293b; font-size: 20px; letter-spacing: -0.5px;">' + escapeMasterHtml(title) + '</h3>' +
        '<div style="font-size: 12px; color: #64748b;">' +
          '<span>지은이: ' + escapeMasterHtml(author) + '</span>' +
          '<span style="margin: 0 6px;">&middot;</span>' +
          '<span>출판사: ' + escapeMasterHtml(publisher) + '</span>' +
        '</div>' +
        '<div class="mt-1">' + tagBadges + '</div>' +
      '</div>' +
      '<div style="width: 70px; height: 95px; border-radius: 4px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 2px 6px rgba(0,0,0,0.08); flex-shrink: 0;">' +
        '<img src="' + coverUrl + '" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src=\'resources/images/book_default.svg\'">' +
      '</div>' +
    '</div>' +

    '<!-- 학생 정보란 -->' +
    '<div class="d-flex justify-content-between align-items-center px-3 py-2 mb-3" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; color: #475569;">' +
      '<div>소속: <strong>' + acadName + '</strong></div>' +
      '<div>날짜: <strong>' + (printTime ? printTime.split(' ')[0] : '2026-10-28') + '</strong></div>' +
      '<div>이름: <span style="display: inline-block; width: 100px; border-bottom: 1px solid #94a3b8; margin-left: 4px;"></span></div>' +
    '</div>' +

    '<!-- STEP 1 -->' +
    '<div class="mb-3">' +
      '<div style="font-size: 13px; font-weight: 800; color: #1e3a8a; margin-bottom: 6px; display: flex; align-items: center;">' +
        '<span style="display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; background: #2563eb; color: #fff; border-radius: 50%; font-size: 11px; margin-right: 6px;">1</span>' +
        '어휘 및 배경지식 탐구' +
      '</div>' +
      '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12px; line-height: 1.6; color: #334155;">' +
        '<strong>&bull; 핵심 키워드:</strong> ' + tags.join(', ') + '<br>' +
        '<strong>&bull; 생각 꺼내기:</strong> ' + escapeMasterHtml(thinkExtract) +
      '</div>' +
    '</div>' +

    '<!-- STEP 2 -->' +
    '<div class="mb-3">' +
      '<div style="font-size: 13px; font-weight: 800; color: #1e3a8a; margin-bottom: 6px; display: flex; align-items: center;">' +
        '<span style="display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; background: #2563eb; color: #fff; border-radius: 50%; font-size: 11px; margin-right: 6px;">2</span>' +
        '본문 이해 및 문해력 다지기' +
      '</div>' +
      '<div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12px; color: #334155; margin-bottom: 6px;">' +
        '<div style="margin-bottom: 4px;">' + q1Text + '</div>' +
        '<div style="min-height: 48px; background: #fdfdfd; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 6px; color: #94a3b8; font-size: 11px;">(학생 작성란)</div>' +
      '</div>' +
      '<div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12px; color: #334155;">' +
        '<div style="margin-bottom: 4px;">' + q2Text + '</div>' +
        '<div style="min-height: 48px; background: #fdfdfd; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 6px; color: #94a3b8; font-size: 11px;">(학생 작성란)</div>' +
      '</div>' +
    '</div>' +

    '<!-- STEP 3 -->' +
    '<div class="mb-2">' +
      '<div style="font-size: 13px; font-weight: 800; color: #1e3a8a; margin-bottom: 6px; display: flex; align-items: center;">' +
        '<span style="display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; background: #2563eb; color: #fff; border-radius: 50%; font-size: 11px; margin-right: 6px;">3</span>' +
        '나노 생각담기 (서술형 논술)' +
      '</div>' +
      '<div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12px; color: #334155;">' +
        '<div style="margin-bottom: 6px; font-weight: 700; color: #0f172a;">논제: ' + escapeMasterHtml(thinkInsert) + '</div>' +
        '<div style="min-height: 120px; background: #fdfdfd; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 8px; color: #94a3b8; font-size: 11px; line-height: 1.8;">' +
          '(200~300자 내외 서술 영역)' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<!-- 교사용 가이드 푸터 -->' +
    '<div class="pt-2 text-right" style="font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; margin-top: 12px;">' +
      '* 나노의 책장 B2B 공식 인증 활동지 &middot; 교사용 평가 가이드라인 준수' +
    '</div>';

  htmlContainer.innerHTML = html;
}

function collectMasterNanoSheetPrintCanvases(realWrapper) {
  var list = [];
  if (realWrapper && typeof realWrapper.querySelectorAll === 'function') {
    var nodes = realWrapper.querySelectorAll('canvas.nano-pdf-page-canvas');
    for (var i = 0; i < nodes.length; i++) list.push(nodes[i]);
  }
  if (list.length === 0) {
    var singleCanvas = document.getElementById('pdfViewerCanvas');
    if (singleCanvas) list.push(singleCanvas);
  }
  return list;
}

function buildMasterNanoSheetPrintHtml(imageList, acadName, printTime, ipAddr) {
  var wmBlock =
    '<div class="wm-block">' +
      '<div class="wm-title">' + acadName + '</div>' +
      '<div class="wm-sub">' + printTime + ' &middot; IP: ' + ipAddr + '</div>' +
      '<div class="wm-warn">[보안 인가 문서] 무단 복제 및 캡처 배포 금지</div>' +
    '</div>';
  // 페이지당 중앙 1회만 워터마크가 표시되도록 단일 블록과 중앙 정렬 사용
  var wmOverlayHtml = '<div class="wm-overlay">' + wmBlock + '</div>';
  var pagesHtml = imageList.map(function(imgData) {
    return (
      '<div class="sheet-wrapper">' +
        '<img src="' + imgData + '" class="sheet-canvas-img" />' +
        wmOverlayHtml +
      '</div>'
    );
  }).join('');

  return '<!DOCTYPE html>' +
    '<html><head><meta charset="utf-8">' +
    '<title>나노 시트 보안 출력 - ' + acadName + '</title>' +
    '<style>' +
      '@page { size: A4 portrait; margin: 0; }' +
      '* { box-sizing: border-box; }' +
      'html, body { margin: 0; padding: 0; background: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }' +
      '.sheet-wrapper { position: relative; width: 210mm; height: 296mm; margin: 0 auto; overflow: hidden; background: #fff; display: flex; justify-content: center; align-items: center; page-break-inside: avoid; break-inside: avoid; page-break-after: always; break-after: page; }' +
      '.sheet-wrapper:last-child { page-break-after: auto; break-after: auto; }' +
      'img.sheet-canvas-img { width: 100%; height: 100%; max-width: 210mm; max-height: 296mm; object-fit: contain; display: block; }' +
      '.wm-overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 10; display: flex; flex-direction: column; justify-content: center; align-items: center; user-select: none; }' +
      '.wm-block { transform: rotate(-28deg); opacity: 0.16; font-weight: 900; text-align: center; color: #000; line-height: 1.4; user-select: none; margin: 0; }' +
      '.wm-title { font-size: 22px; letter-spacing: -0.5px; color: #1e293b; }' +
      '.wm-sub { font-size: 14.5px; font-family: monospace; color: #334155; }' +
      '.wm-warn { font-size: 11px; color: #dc2626; font-weight: 800; margin-top: 2px; }' +
    '</style></head><body>' +
    pagesHtml +
    '<script>' +
      'function triggerNanoSheetPrint() {' +
        'var imgs = Array.prototype.slice.call(document.images || []);' +
        'Promise.all(imgs.map(function(img) {' +
          'if (img.complete) return Promise.resolve();' +
          'return new Promise(function(res) { img.onload = res; img.onerror = res; });' +
        '})).then(function() {' +
          'setTimeout(function() { window.focus(); window.print(); }, 200);' +
        '});' +
      '}' +
      'window.onafterprint = function() { setTimeout(function() { window.close(); }, 300); };' +
      'window.onload = triggerNanoSheetPrint;' +
    '<\/script></body></html>';
}

function printNanoSheetViewer() {
  var realWrapper = document.getElementById('realPdfViewerWrapper');
  var canvases = collectMasterNanoSheetPrintCanvases(realWrapper);

  if (canvases.length === 0 || !realWrapper || realWrapper.style.display === 'none') {
    window.print();
    return;
  }

  var wmAcadEl = document.getElementById('wmAcademyName');
  var rawAcadName = (wmAcadEl && wmAcadEl.innerText && wmAcadEl.innerText.trim()) ? wmAcadEl.innerText.trim() : getMasterWatermarkAcademyName();
  var wmTimeEl = document.getElementById('wmPrintTime');
  var rawPrintTime = (wmTimeEl && wmTimeEl.innerText && wmTimeEl.innerText.trim() && wmTimeEl.innerText.trim() !== '-') ? wmTimeEl.innerText.trim() : new Date().toISOString().slice(0, 16).replace('T', ' ');
  var wmIpEl = document.getElementById('wmIpAddress');
  var rawIpAddr = (wmIpEl && wmIpEl.innerText && wmIpEl.innerText.trim() && wmIpEl.innerText.trim() !== '-') ? wmIpEl.innerText.trim() : getMasterWatermarkClientIp();
  var acadName = escapeMasterWatermarkHtml(rawAcadName);
  var printTime = escapeMasterWatermarkHtml(rawPrintTime);
  var ipAddr = escapeMasterWatermarkHtml(rawIpAddr);

  var printWin = window.open('', '_blank', 'width=850,height=1100');
  if (!printWin) {
    window.print();
    return;
  }

  var flushPrintPages = function() {
    var currentCanvases = collectMasterNanoSheetPrintCanvases(document.getElementById('realPdfViewerWrapper'));
    if (currentCanvases.length === 0) currentCanvases = canvases;
    var imageList = currentCanvases.map(function(canvas) {
      return canvas.toDataURL('image/png');
    });
    printWin.document.open();
    printWin.document.write(buildMasterNanoSheetPrintHtml(imageList, acadName, printTime, ipAddr));
    printWin.document.close();
  };

  var hasPendingRender = (typeof activePdfRenderPromise !== 'undefined' && activePdfRenderPromise)
    || canvases.some(function(c) { return typeof c.getAttribute === 'function' && c.getAttribute('data-rendered') === '0'; });

  if (hasPendingRender && typeof activePdfRenderPromise !== 'undefined' && activePdfRenderPromise) {
    printWin.document.write('<!DOCTYPE html><html><body style="font-family:sans-serif;padding:40px;text-align:center;color:#475569;">전체 나노 시트 페이지를 준비 중입니다...</body></html>');
    printWin.document.close();
    activePdfRenderPromise.then(flushPrintPages, flushPrintPages);
  } else {
    flushPrintPages();
  }
}

// 마스터 관리자 나노시트 모달 열기 (학원관리자와 100% 동일 규격 및 API 연동)
// 마스터 나노시트 독립 관리 모달 열기 (업로드 / 본인 등록 시트 삭제 / 공개·비공개 전환)
function openMasterSheetManageModal(bookId) {
  const b = masterBooks.find(item => item.id === bookId);
  if (!b) return;
  if (!window.ContentSharing || typeof ContentSharing.openSheets !== "function") {
    if (typeof showMasterToast === "function") showMasterToast("나노시트 관리 모듈을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.", "warning");
    return;
  }
  return ContentSharing.openSheets(
    b,
    function (url, sheet) { openMasterPdfModal(bookId, sheet); },
    {
      mode: 'manage',
      onChange: function (items) {
        const list = Array.isArray(items) ? items : [];
        b.worksheetList = list;
        b.hasSheet = list.length > 0;
        b.sheet = list.length > 0;
        b.worksheetUrl = list[0] ? list[0].url : null;
        b.worksheet = list[0] ? list[0].url : null;
        b.pdfUrl = list[0] ? list[0].url : null;
        b.materialName = list[0] ? list[0].name : null;
        if (list.length === 0) {
          b.hasCustomSheet = false;
          b.pdfBlob = null;
          b.pdfDataUrl = null;
          b.sheetFile = null;
        }
        if (typeof renderMasterContents === "function") renderMasterContents();
      }
    }
  );
}

function openMasterPdfModal(bookId, selectedSheet) {
  var b = masterBooks.find(function(item) { return item.id === bookId; });
  if (!b && typeof window !== "undefined" && Array.isArray(window.MIGRATED_BOOKS)) {
    b = window.MIGRATED_BOOKS.find(function(item) { return item.id === bookId; });
  }
  if (window.NANO_SERVER_DATA && !selectedSheet) return ContentSharing.openSheets(b, function (url, sheet) { openMasterPdfModal(bookId, sheet); }, { mode: 'view' });
  if (selectedSheet) b = Object.assign({}, b, { worksheetUrl: selectedSheet.url, pdfUrl: selectedSheet.url, hasSheet: true, sheet: true, materialName: selectedSheet.name, pdfBlob: null, pdfDataUrl: null, sheetFile: null });
  activeViewingBook = b || null;

  var hasSheet = Boolean(selectedSheet) || hasMasterBookSheet(b);

  if (!b || !hasSheet) {
    showMasterToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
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

  if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
    $('#contentPdfPreviewModal').modal('show');
  }

  var directPdf = (b && (b.pdfBlob || b.pdfDataUrl)) || null;
  if (directPdf) {
    renderPdfFileWithWatermark(directPdf, b);
    return;
  }

  if (b && (b.pdfUrl || b.worksheetUrl)) {
    renderPdfFileWithWatermark(b.pdfUrl || b.worksheetUrl, b);
    return;
  }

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
      }
      showMasterToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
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
        var candidates = extractBookPdfCandidates(b);
        if (candidates.length > 0) {
          tryLoadCandidatePdfs(candidates, 0, b);
        } else {
          if (loadingInd) loadingInd.style.display = 'none';
          if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
            $('#contentPdfPreviewModal').modal('hide');
          }
          showMasterToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
        }
      }
    })
    .catch(function(err) {
      console.warn('get_worksheet.php API 조회 실패 또는 로컬 환경, 후보 파일 순차 로드:', err);
      var candidates = extractBookPdfCandidates(b);
      if (candidates.length > 0) {
        tryLoadCandidatePdfs(candidates, 0, b);
      } else {
        if (loadingInd) loadingInd.style.display = 'none';
        if (window.jQuery && typeof $('#contentPdfPreviewModal').modal === 'function') {
          $('#contentPdfPreviewModal').modal('hide');
        }
        showMasterToast(`[${(b && b.title) || '해당 도서'}] 등록된 나노시트(PDF) 파일이 준비되지 않았습니다.`);
      }
    });
}
window.openContentPdfModal = openMasterPdfModal;

// 3. 도서 인터랙션 통계 분석 모달 (찜 / 추천 / 북퀴즈 완료)
function openBookStatsModal(bookId, statType) {
  const book = masterBooks.find(b => b.id === bookId);
  if (!book) return;

  document.getElementById("bookStatsCover").src = book.cover;
  document.getElementById("bookStatsTitle").innerText = book.title;
  document.getElementById("bookStatsCategory").innerText = book.cat2 || book.category;
  document.getElementById("bookStatsAuthorPub").innerText = `${book.author} · ${book.publisher}`;

  let totalCount = 0;
  let typeLabel = "";
  let countTitle = "";

  if (statType === "like") {
    typeLabel = "찜(즐겨찾기) 통계 분석";
    countTitle = "누적 찜 합계";
    totalCount = book.likes || 0;
  } else if (statType === "recommend") {
    typeLabel = "추천(좋아요) 통계 분석";
    countTitle = "누적 추천 합계";
    totalCount = book.recommends || 0;
  } else {
    typeLabel = "인증(북퀴즈 완료) 학생 통계 분석";
    countTitle = "인증 합계";
    totalCount = book.quizCompletions || 0;
  }

  document.getElementById("bookStatsTypeLabel").innerText = typeLabel;
  document.getElementById("bookStatsCountTitle").innerText = countTitle;
  document.getElementById("bookStatsTotalCount").innerText = totalCount;

  // 9개 학년별(초1~초6, 중1~중3) 분포 계산 및 렌더링
  const grades = ["초등 1학년", "초등 2학년", "초등 3학년", "초등 4학년", "초등 5학년", "초등 6학년", "중등 1학년", "중등 2학년", "중등 3학년"];
  
  // 도서 권장학년 기준 가중치 부여
  const targetGrade = book.grade || "초등 5학년";
  const gradeBarsEl = document.getElementById("bookStatsGradeBars");
  
  if (gradeBarsEl) {
    if (totalCount === 0) {
      gradeBarsEl.innerHTML = grades.map(g => `
        <div class="mb-2">
          <div class="d-flex justify-content-between text-muted mb-1" style="font-size: 11.5px;">
            <span>${g}</span>
            <span><strong>0명</strong> (0%)</span>
          </div>
          <div class="progress" style="height: 7px; border-radius: 4px; background: #f0ede6;">
            <div class="progress-bar bg-secondary" role="progressbar" style="width: 0%"></div>
          </div>
        </div>
      `).join("");
    } else {
      const maxVal = Math.max(1, Math.round(totalCount * 0.35));
      let barsHtml = "";

      grades.forEach(g => {
        const isTarget = g === targetGrade;
        const count = isTarget 
          ? Math.round(totalCount * 0.32) 
          : Math.max(0, Math.round(totalCount * (0.05 + Math.random() * 0.1)));
        const pct = Math.min(100, Math.round((count / (totalCount || 1)) * 100));

        barsHtml += `
          <div class="mb-2">
            <div class="d-flex justify-content-between text-muted mb-1" style="font-size: 11.5px;">
              <span class="${isTarget ? 'font-weight-bold text-dark' : ''}">
                ${isTarget ? '<i class="fa-solid fa-star text-warning mr-1"></i>' : ''}${g}
              </span>
              <span><strong>${count}명</strong> (${pct}%)</span>
            </div>
            <div class="progress" style="height: 7px; border-radius: 4px; background: #f0ede6;">
              <div class="progress-bar ${isTarget ? 'bg-warning' : 'bg-secondary'}" role="progressbar" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      });
      gradeBarsEl.innerHTML = barsHtml;
    }
  }

  // 성별 비율 계산 (totalCount === 0일 때는 0%)
  const malePercent = totalCount === 0 ? 0 : Math.min(65, Math.max(35, 48 + (book.title.length % 7) - 3));
  const femalePercent = totalCount === 0 ? 0 : (100 - malePercent);
  const maleCount = Math.round((totalCount * malePercent) / 100);
  const femaleCount = totalCount - maleCount;

  document.getElementById("bookStatsMalePercent").innerText = `${malePercent}%`;
  document.getElementById("bookStatsMaleCount").innerText = `(${maleCount}명)`;
  document.getElementById("bookStatsFemalePercent").innerText = `${femalePercent}%`;
  document.getElementById("bookStatsFemaleCount").innerText = `(${femaleCount}명)`;
  document.getElementById("bookStatsMaleBar").style.width = `${malePercent}%`;
  document.getElementById("bookStatsFemaleBar").style.width = `${femalePercent}%`;

  $('#bookStatsModal').modal('show');
}

// ==========================================
// 도서 등록 및 중복 감지 로직 (신규 서지 스펙)
// ==========================================
var editingBookSheetAddFile = { name: "나노_독서학습시트.pdf", size: "1.2 MB" };
var originalEditingBookIdForAdd = null;
var pendingDuplicateSaveBook = null;

// 생각담기 제시문 세트
var THINK_PROMPTS_NOVEL = [
  "주인공이 옆에 있다면 하고 싶은 이야기를 적어주세요.",
  "이 책을 읽고 가장 많이 떠오른 내 주변의 사람은 누구이며 그 이유는 무엇인가요?",
  "이야기는 끝났지만, 그 이후 어떤 일이 벌어졌는지 상상해서 이야기를 만들어주세요.",
  "기억나는 장면이나 문장을 적어보세요.",
  "이 책에서 얻은 교훈이 있다면?",
  "가장 기억에 남는 등장인물은 누구이며 그 이유는 무엇인가요?",
  "이 책을 친구에게 추천한다면, 뭐라고 소개하고 싶은가요?"
];

var THINK_PROMPTS_NONFICTION = [
  "이 책을 읽고 생각난 사람은 누구이며 이유는 무엇인가요?",
  "이 책에서 가장 기억에 남은 내용은 무엇인가요?",
  "책을 읽고 새롭게 알게된 내용은 무엇인가요?",
  "이 책을 추천한다면 어떻게 설명하고 싶나요?"
];

// 카테고리 1(소설/인물이야기 vs 비문학/정보글)에 따라 생각담기 제시문 동적 갱신
function updateThinkPresets(cat1) {
  const select = document.getElementById("mbAddThinkPresetSelect");
  if (!select) return;

  const isNonfiction = (cat1 === "비문학/정보글" || cat1 === "비문학" || cat1 === "C");
  const prompts = isNonfiction ? THINK_PROMPTS_NONFICTION : THINK_PROMPTS_NOVEL;

  select.innerHTML = prompts.map((p, i) => `
    <option value="${p}">${i + 1}. ${p}</option>
  `).join("");

  const textarea = document.getElementById("mbAddThinkInsert");
  if (textarea && prompts.length > 0) {
    textarea.value = prompts[0];
  }
}

// 생각 담기 모드 전환 (제시문 / 직접입력 / 없음)
function switchThinkMode(mode) {
  var presetWrap = document.getElementById("thinkModePresetWrap");
  var customWrap = document.getElementById("thinkModeCustomWrap");
  var noneNotice = document.getElementById("thinkModeNoneNotice");
  var btnPreset = document.getElementById("btnThinkPromptPreset");
  var btnCustom = document.getElementById("btnThinkPromptCustom");
  var btnNone = document.getElementById("btnThinkPromptNone");

  [btnPreset, btnCustom, btnNone].forEach(function(b) {
    if (b) b.classList.remove("active");
  });

  if (mode === "preset") {
    if (btnPreset) btnPreset.classList.add("active");
    if (presetWrap) presetWrap.style.display = "block";
    if (customWrap) customWrap.style.display = "block";
    if (noneNotice) noneNotice.style.display = "none";
    var sel = document.getElementById("mbAddThinkPresetSelect");
    if (sel && sel.value) {
      applyThinkPresetToInput(sel.value);
    }
  } else if (mode === "custom") {
    if (btnCustom) btnCustom.classList.add("active");
    if (presetWrap) presetWrap.style.display = "none";
    if (customWrap) customWrap.style.display = "block";
    if (noneNotice) noneNotice.style.display = "none";
  } else if (mode === "none") {
    if (btnNone) btnNone.classList.add("active");
    if (presetWrap) presetWrap.style.display = "none";
    if (customWrap) customWrap.style.display = "none";
    if (noneNotice) noneNotice.style.display = "block";
    var textarea = document.getElementById("mbAddThinkInsert");
    if (textarea) textarea.value = "";
  }
}

// 제시문 선택 시 textarea에 반영
function applyThinkPresetToInput(val) {
  var textarea = document.getElementById("mbAddThinkInsert");
  if (textarea) {
    textarea.value = val;
  }
}

function onCategory1Changed(cat1) {
  updateThinkPresets(cat1);
  if (!originalEditingBookIdForAdd) {
    generateNewBookId();
  }
}

function onCategory2Changed(cat2) {
  if (!originalEditingBookIdForAdd) {
    generateNewBookId();
  }
}

function onGradeChanged(grade) {
  if (!originalEditingBookIdForAdd) {
    generateNewBookId();
  }
}

function applyThinkPresetToInput(val) {
  const textarea = document.getElementById("mbAddThinkInsert");
  if (textarea) textarea.value = val;
}

// -------------------------------------------------------------
// 도서 관리 코드(ID) 자동 생성 알고리즘 (규칙: [Cat2][Cat1][Grade][5자리순번])
// 예: 외서(F) + 소설(A) + 1학년(1) + 첫번째 => FA100001
// 예: 국내서(K) + 인물이야기(B) + 2학년(2) + 두번째 => KB200002
// -------------------------------------------------------------
function getBookCodeComponents(isAcademy = false) {
  const cat1El = document.getElementById(isAcademy ? "abEditCat1" : "mbAddCat1");
  const cat2El = document.getElementById(isAcademy ? "abEditCat2" : "mbAddCat2");
  const gradeEl = document.getElementById(isAcademy ? "abEditGrade" : "mbAddGrade");

  const cat1Val = cat1El ? cat1El.value : "소설";
  const cat2Val = cat2El ? cat2El.value : "국내서";
  const gradeVal = gradeEl ? gradeEl.value : "초등 1학년";

  // 1. 카테고리 2 코드 (K: 국내서, F: 외서, N: 구분 없음)
  let c2Code = "K";
  if (cat2Val.includes("외서") || cat2Val === "F") c2Code = "F";
  else if (cat2Val.includes("구분") || cat2Val === "N") c2Code = "N";

  // 2. 카테고리 1 코드 (A: 소설, B: 인물 이야기, C: 비문학/정보글)
  let c1Code = "A";
  if (cat1Val.includes("인물") || cat1Val.includes("위인") || cat1Val === "B") c1Code = "B";
  else if (cat1Val.includes("비문학") || cat1Val.includes("정보") || cat1Val === "C") c1Code = "C";

  // 3. 학년 코드 1자리 (유치부: 0, 초1~초6: 1~6, 중1~중3: 7~9)
  let gCode = "3";
  if (gradeVal.includes("유치") || gradeVal.includes("유아") || gradeVal.includes("미취학") || gradeVal === "0") gCode = "0";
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
    const m = gradeVal.match(/\d/);
    if (m) gCode = m[0];
  }

  return { c2Code, c1Code, gCode, prefix: `${c2Code}${c1Code}${gCode}` };
}

function generateNewBookId() {
  const isRemoteMode = Boolean(window.NanoPortal && NanoPortal.remote);
  const idInput = document.getElementById("mbAddId");
  if (isRemoteMode) {
    // 원격 서버 연동 시 도서 관리 코드는 저장 시점 서버에서 유일 채번하므로 입력칸을 비워둠
    if (idInput) idInput.value = "";
    return "";
  }
  const { prefix } = getBookCodeComponents(false);
  let maxSeq = 0;

  // masterBooks 목록에서 동일 prefix로 시작하는 8자리 ID 순번 계산
  masterBooks.forEach(b => {
    const bCode = String((b && (b.bookNo || b.id)) || "");
    if (bCode.startsWith(prefix)) {
      const numPart = bCode.slice(prefix.length);
      const num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });

  const nextSeq = String(maxSeq + 1).padStart(5, "0");
  const newId = `${prefix}${nextSeq}`;
  if (idInput) idInput.value = newId;
  return newId;
}

// -------------------------------------------------------------
// -------------------------------------------------------------
// [도서 지능형 서지 분석 알고리즘]
// 1. 시리즈 판별: 권수, 괄호, 권차 표기 감지 -> 시리즈명 자동 추출 / 아니면 단권 판별
// 2. 카테고리 2: 영미/해외 ISBN, 영문 저자/출판사, 번역자 유무 기반 국내서 vs 외서 자동 판별
// 3. 카테고리 1: 줄거리/제목 키워드 분석 (소설 vs 인물 이야기 vs 비문학)
// 4. 권장 학년: 학년/연령 키워드 감지
// -------------------------------------------------------------
function detectBookSeries(title, rawSeries) {
  if (rawSeries && rawSeries.trim() && rawSeries !== "단권") {
    return { isSeries: true, seriesName: rawSeries.trim() };
  }
  if (!title) return { isSeries: false, seriesName: "단권" };

  const clean = title.trim();

  // (1) 괄호 안 시리즈/권수 감지: "해리포터 (1권)", "마법천자문 [3권]", "용선생 (1)"
  const bracketMatch = clean.match(/^(.*?)\s*[\(\[](.*?(?:권|탄|부|시리즈|편|vol|season|\d+).*?)[\)\]]/i);
  if (bracketMatch) {
    const sName = bracketMatch[1].trim();
    if (sName.length >= 2 && !/^\d+$/.test(sName)) {
      return { isSeries: true, seriesName: sName };
    }
  }

  // (2) 제목 끝 숫자 또는 권 표기: "놓지 마 과학! 14", "마법천자문 53권", "아홉 살 마음 사전 2"
  const endNumMatch = clean.match(/^(.*?)\s+(\d{1,3})\s*(?:권|탄|부|편|화)?$/);
  if (endNumMatch) {
    const sName = endNumMatch[1].trim();
    if (sName.length >= 2 && !/^(19|20)\d\d$/.test(sName)) {
      return { isSeries: true, seriesName: sName };
    }
  }

  // (3) 명시적 시리즈 키워드: "... 시리즈", "... 세트", "... 전집"
  if (clean.includes("시리즈") || clean.includes("세트") || clean.includes("전집") || clean.includes("문고")) {
    const sName = clean.replace(/\s*(?:전집|세트|시리즈|문고).*$/, " 시리즈").trim();
    return { isSeries: true, seriesName: sName };
  }

  return { isSeries: false, seriesName: "단권" };
}

function detectBookCategory2(isbn, doc) {
  const isbnStr = (isbn || "").replace(/[^0-9]/g, "");

  // (1) 한국 출판 ISBN(978-89...)이 아닌 해외 ISBN 접두어 (예: 978-1, 978-0 등)
  if (isbnStr.startsWith("978") && !isbnStr.startsWith("97889")) {
    return "외서";
  }

  // (2) 번역자(translators)가 존재하는 경우 (외국 도서 번역 출간)
  if (doc && doc.translators && Array.isArray(doc.translators) && doc.translators.length > 0) {
    return "외서";
  }

  // (3) 한글이 전혀 없고 영문/외국어로만 구성된 도서 (예: 원서)
  const allText = `${doc ? doc.title || "" : ""} ${doc && Array.isArray(doc.authors) ? doc.authors.join(" ") : (doc ? doc.authors || "" : "")} ${doc ? doc.publisher || "" : ""}`;
  const hasKorean = /[ㄱ-ㅎ|ㅏ-ㅣ|가-힣]/.test(allText);
  if (!hasKorean && /[a-zA-Z]/.test(allText)) {
    return "외서";
  }

  // (4) 외국인 저자 표기점(·) 또는 대표적인 외국인 이름 패턴
  const authorStr = doc && Array.isArray(doc.authors) ? doc.authors.join(", ") : (doc ? doc.authors || "" : "");
  if (authorStr.includes("·") || authorStr.includes(" 드 ") || authorStr.includes(" 생텍쥐페리") || authorStr.includes(" 롤링") || authorStr.includes(" 셰익스피어") || authorStr.includes(" 톨스토이") || authorStr.includes(" 앤더슨")) {
    return "외서";
  }

  return "국내서";
}

function detectBookCategory1(doc) {
  const title = (doc && doc.title) ? doc.title : "";
  const contents = (doc && doc.contents) ? doc.contents : "";
  const text = `${title} ${contents}`;

  // (1) 인물 이야기 (위인) 키워드
  const biographyKeywords = [
    "위인", "전기", "평전", "인물 이야기", "위인전", "who?", "Who?", "자서전", "생애",
    "세종대왕", "이순신", "안중근", "정약용", "헬렌 켈러", "에디슨", "아인슈타인",
    "스티브 잡스", "마더 테레사", "간디", "링컨", "김구", "유관순", "신사임당", "장영실"
  ];
  for (const kw of biographyKeywords) {
    if (text.includes(kw)) {
      return "인물 이야기 (위인)";
    }
  }

  // (2) 비문학/정보글 키워드
  const nonFictionKeywords = [
    "과학", "역사", "한국사", "세계사", "사회", "경제", "수학", "백과", "탐구", "사전",
    "지식", "정보", "원리", "실험", "우주", "식물", "환경", "철학", "교양", "인문",
    "상식", "법", "정치", "코딩", "인공지능", "생태", "지리", "설명문", "논픽션"
  ];
  for (const kw of nonFictionKeywords) {
    if (text.includes(kw)) {
      return "비문학/정보글";
    }
  }

  // (3) 기본 문학/스토리
  return "소설";
}

function detectBookGrade(doc) {
  const text = `${(doc && doc.title) || ""} ${(doc && doc.contents) || ""}`;

  if (/유아|그림책|보드북|미취학|유치부|[3-7]세|누리과정/.test(text)) return "유치부";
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
// [서비스 운영 관리 - 테마 관리]와 100% 일치하는 도서 주제 분류 태그 드롭박스 동적 렌더링
// 디폴트값: '선택' (사용자가 직접 선택하도록 유도)
// -------------------------------------------------------------
function renderThemeSelectForMasterBook(selectedTag = "") {
  const select = document.getElementById("mbAddThemeTagSelect");
  if (!select) return;

  const currentThemes = (typeof themeList !== "undefined" && themeList.length > 0)
    ? themeList
    : [
        { tag: "#이야기", title: "이야기" },
        { tag: "#인간", title: "인간" },
        { tag: "#생활", title: "생활" },
        { tag: "#자연", title: "자연" },
        { tag: "#과학", title: "과학" },
        { tag: "#역사", title: "역사" }
      ];

  const targetVal = Array.isArray(selectedTag) ? (selectedTag[0] || "") : (selectedTag || "");
  const cleanTarget = String(targetVal).replace(/^#/, "").trim().toLowerCase();

  let html = `<option value="" ${!cleanTarget ? 'selected' : ''}>선택 (주제 분류 태그를 선택해주세요)</option>`;
  html += currentThemes.map(t => {
    const tagVal = t.tag || `#${t.title.replace(/\s+/g, '')}`;
    const cleanTag = tagVal.replace(/^#/, "").trim().toLowerCase();
    const cleanTitle = (t.title || "").trim().toLowerCase();
    const isSelected = !!cleanTarget && (cleanTarget === cleanTag || cleanTarget === cleanTitle);
    const label = t.title ? `${tagVal} (${t.title})` : tagVal;
    return `<option value="${tagVal}" ${isSelected ? 'selected' : ''}>${label}</option>`;
  }).join("");

  select.innerHTML = html;
}

// -------------------------------------------------------------
// 세부 태그 동적 입력칸 로직 (기본 2칸, 최대 5칸, +버튼 추가 및 삭제)
// -------------------------------------------------------------
let masterDetailTagsState = ["", ""];

function initMasterDetailTags(tagStringOrArray) {
  if (Array.isArray(tagStringOrArray)) {
    masterDetailTagsState = tagStringOrArray
      .filter(t => t && String(t).trim() !== "")
      .map(t => String(t).replace(/^#/, "").trim());
  } else if (typeof tagStringOrArray === "string" && tagStringOrArray.trim() !== "") {
    let raw = [];
    if (tagStringOrArray.includes(",")) {
      raw = tagStringOrArray.split(",").map(t => t.trim().replace(/^#/, "")).filter(Boolean);
    } else {
      raw = tagStringOrArray.split(/[\s,#]+/).map(t => t.trim().replace(/^#/, "")).filter(Boolean);
    }
    masterDetailTagsState = raw;
  } else {
    masterDetailTagsState = ["", ""];
  }

  while (masterDetailTagsState.length < 2) {
    masterDetailTagsState.push("");
  }
  if (masterDetailTagsState.length > 5) {
    masterDetailTagsState = masterDetailTagsState.slice(0, 5);
  }
  renderMasterDetailTagSlots();
}

function renderMasterDetailTagSlots() {
  const container = document.getElementById("mbDetailTagsContainer");
  const countEl = document.getElementById("mbDetailTagCount");
  const addBtn = document.getElementById("btnAddDetailTagSlot");
  if (!container) return;

  if (countEl) countEl.innerText = masterDetailTagsState.length;
  if (addBtn) addBtn.disabled = masterDetailTagsState.length >= 5;

  const placeholders = ["예: 문해력향상", "예: 세계명작", "예: 창의융합", "예: 감정표현", "예: 성장스토리"];

  container.innerHTML = masterDetailTagsState.map((val, idx) => {
    const canRemove = masterDetailTagsState.length > 2;
    return `
      <div class="input-group input-group-sm mb-1.5" style="border-radius: 6px; overflow: hidden;">
        <div class="input-group-prepend">
          <span class="input-group-text bg-white font-weight-bold text-muted" style="font-size: 12px; border-color: var(--border-medium); min-width: 82px;">
            <i class="fa-solid fa-hashtag text-warning mr-1"></i>태그 ${idx + 1}
          </span>
        </div>
        <input type="text" class="form-control form-control-beige master-detail-tag-input" 
               value="${val.replace(/^#/, '')}" 
               placeholder="${placeholders[idx] || '태그 직접 입력'}" 
               oninput="masterDetailTagsState[${idx}] = this.value"
               style="font-size: 12.5px;">
        ${canRemove ? `
          <div class="input-group-append">
            <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeMasterDetailTagSlot(${idx})" title="이 태그 칸 삭제" style="border-color: var(--border-medium); font-size: 11px; padding: 0 10px;">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }).join("");
}

function addMasterDetailTagSlot() {
  if (masterDetailTagsState.length >= 5) {
    showMasterToast("세부 태그는 최대 5개까지 등록할 수 있습니다.");
    return;
  }
  const inputs = document.querySelectorAll(".master-detail-tag-input");
  inputs.forEach((inp, i) => { if (masterDetailTagsState[i] !== undefined) masterDetailTagsState[i] = inp.value; });
  masterDetailTagsState.push("");
  renderMasterDetailTagSlots();
}

function removeMasterDetailTagSlot(idx) {
  if (masterDetailTagsState.length <= 2) {
    showMasterToast("세부 태그 칸은 최소 2개 이상 유지되어야 합니다.");
    return;
  }
  const inputs = document.querySelectorAll(".master-detail-tag-input");
  inputs.forEach((inp, i) => { if (masterDetailTagsState[i] !== undefined) masterDetailTagsState[i] = inp.value; });
  masterDetailTagsState.splice(idx, 1);
  renderMasterDetailTagSlots();
}

function getMasterDetailTagsValue() {
  const inputs = document.querySelectorAll(".master-detail-tag-input");
  const tags = [];
  inputs.forEach(inp => {
    const v = inp.value.trim().replace(/^#/, "");
    if (v) tags.push(`#${v}`);
  });
  return tags.join(" ");
}

function switchAddCoverMode(mode) {
  const urlWrap = document.getElementById("addCoverUrlWrap");
  const fileWrap = document.getElementById("addCoverFileWrap");
  const btnUrl = document.getElementById("btnAddCoverUrl");
  const btnFile = document.getElementById("btnAddCoverFile");

  if (mode === "url") {
    urlWrap.style.display = "block";
    fileWrap.style.display = "none";
    btnUrl.classList.add("active");
    btnFile.classList.remove("active");
  } else {
    urlWrap.style.display = "none";
    fileWrap.style.display = "block";
    btnUrl.classList.remove("active");
    btnFile.classList.add("active");
  }
}

function updateAddCoverPreview(url) {
  const img = document.getElementById("mbAddCoverPreview");
  if (!img) return;
  img.src = (url && url.trim()) ? url : "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=150&q=80";
}

var editingBookCoverAddFile = null;

function handleAddCoverFileUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  editingBookCoverAddFile = file;

  const reader = new FileReader();
  reader.onload = function(evt) {
    const dataUrl = evt.target.result;
    document.getElementById("mbAddCover").value = dataUrl;
    updateAddCoverPreview(dataUrl);
    const label = document.getElementById("mbAddCoverFileLabel");
    if (label) label.innerText = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    showMasterToast(`[${file.name}] 표지 이미지가 준비되었습니다. 저장 시 클라우드에 업로드됩니다.`);
  };
  reader.readAsDataURL(file);
}

let editingBookSheetDeleted = false;

function handleAddSheetFileUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  editingBookSheetDeleted = false;
  const sizeText = (file.size / 1024).toFixed(1) + " KB";
  editingBookSheetAddFile = {
    name: file.name,
    size: sizeText,
    type: file.type || "application/pdf",
    file: file,
    blob: file,
    dataUrl: null
  };

  const nameEl = document.getElementById("mbAddSheetFileName");
  if (nameEl) nameEl.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-file-pdf mr-1"></i>${file.name} (${sizeText})</span>`;
  const label = document.getElementById("mbAddSheetFileLabel");
  if (label) label.innerText = file.name;
  const delBtn = document.getElementById("btnDeleteMasterBookSheet");
  if (delBtn) delBtn.style.display = "inline-block";

  const reader = new FileReader();
  reader.onload = function(evt) {
    if (editingBookSheetAddFile) {
      editingBookSheetAddFile.dataUrl = evt.target.result;
    }
  };
  reader.readAsDataURL(file);

  showMasterToast(`[${file.name}] 나노시트 학습자료 파일이 업로드되었습니다.`);
}

// 등록된 나노시트 파일 삭제 처리
function handleRemoveMasterBookSheet() {
  editingBookSheetAddFile = null;
  editingBookSheetDeleted = true;

  const sheetInput = document.getElementById("mbAddSheetFileInput");
  if (sheetInput) sheetInput.value = "";
  const nameEl = document.getElementById("mbAddSheetFileName");
  if (nameEl) {
    nameEl.innerHTML = '<span class="text-danger font-weight-bold"><i class="fa-solid fa-trash-can mr-1"></i>기존 나노시트가 삭제 대기 상태입니다. (도서 등록 완료 시 영구 반영)</span>';
  }
  const label = document.getElementById("mbAddSheetFileLabel");
  if (label) label.innerText = "파일 선택 (.pdf)";
  const delBtn = document.getElementById("btnDeleteMasterBookSheet");
  if (delBtn) delBtn.style.display = "none";

  showMasterToast("나노시트 파일이 삭제 대기 처리되었습니다. 하단 [도서 등록 완료]를 누르면 영구 삭제됩니다.");
}

// 출판사 제공 줄거리 HTML 특수문자 및 불필요한 태그 완벽 정제
function cleanRawSynopsisText(raw) {
  if (!raw) return "";
  let text = String(raw);
  text = text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ");
  text = text.replace(/<[^>]*>/g, " ");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

// Google Gemini API를 활용한 줄거리 3문장 스마트 요약
async function summarizeSynopsisWithGemini(rawText, title, author) {
  const cleaned = cleanRawSynopsisText(rawText);
  if (!cleaned) return "";

  // 1. 서버 엔드포인트(/api/manage?entity=summarize_synopsis) 우선 호출
  if (window.NanoPortal && NanoPortal.remote) {
    try {
      const res = await NanoPortal.api('/api/manage?entity=summarize_synopsis', {
        rawText: cleaned,
        title: title || '',
        author: author || ''
      }, 15000);
      if (res && res.summary) {
        return res.summary;
      }
    } catch (apiErr) {
      console.warn('[summarizeSynopsis] 서버 Gemini 요약 호출 실패, 브라우저 직접 호출 시도:', apiErr);
    }
  }

  // 2. 브라우저 로컬 저장소 Gemini API 키로 직접 호출
  const localKey = localStorage.getItem('NANO_GEMINI_API_KEY') || '';
  if (localKey && !localKey.startsWith('sk-')) {
    const model = (localStorage.getItem('NANO_GEMINI_MODEL') || 'gemini-2.5-flash').trim().replace(/^models\//i, '') || 'gemini-2.5-flash';
    const prompt = `당신은 어린이·청소년 독서교육 전문가입니다.
다음 도서의 출판사 소개/줄거리 정보를 바탕으로, 학생과 지도교사가 도서의 핵심 내용과 흥미를 쉽게 파악할 수 있도록 정확히 3문장 이내의 읽기 쉬운 줄거리(도서 소개)로 재구성하여 요약해 주세요.

[도서 정보]
- 도서명: ${title || '도서'}
- 저자: ${author || '저자'}

[출판사 제공 원문]
${cleaned}

[작성 규칙]
1. 홍보 문구, 권수/시리즈 소개 등은 제외하고 이야기의 중심 줄거리와 핵심 배경 위주로 서술하세요.
2. 따뜻하고 정돈된 문체(~합니다, ~이야기입니다)로 작성하세요.
3. 반드시 2~3개의 완성된 문장으로만 작성하고, 번호 매김이나 불릿 없이 하나의 자연스러운 문단으로 작성하세요.`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': localKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1024 }
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const geminiText = (((data.candidates || [])[0] || {}).content || {}).parts?.[0]?.text || '';
        const trimmed = geminiText.trim().replace(/^["']|["']$/g, '');
        if (trimmed) return trimmed;
      }
    } catch (e) {
      console.warn('[summarizeSynopsis] 브라우저 Gemini 직접 호출 실패:', e);
    }
  }

  // 3. API 키가 없거나 실패 시: 정제된 문장 3문장 슬라이싱 스마트 폴백
  const sentences = cleaned.split(/(?<=[.?!])\s+/).filter(Boolean);
  return sentences.slice(0, 3).join(' ') || cleaned.slice(0, 200);
}

// 사용자가 수동으로 [AI 3문장 요약] 버튼 클릭 시
async function triggerAiSynopsisSummary() {
  const synopsisEl = document.getElementById("mbAddSynopsis");
  if (!synopsisEl) return;
  const raw = synopsisEl.value.trim();
  if (!raw) {
    showMasterToast("요약할 줄거리 또는 도서 소개 정보가 없습니다.", "warning");
    synopsisEl.focus();
    return;
  }

  const btn = document.getElementById("btnAiSummarizeSynopsis");
  const origHtml = btn ? btn.innerHTML : "";
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>AI 요약중...';
    btn.disabled = true;
  }

  const title = (document.getElementById("mbAddTitle") ? document.getElementById("mbAddTitle").value : "").trim();
  const author = (document.getElementById("mbAddAuthor") ? document.getElementById("mbAddAuthor").value : "").trim();

  try {
    const summary = await summarizeSynopsisWithGemini(raw, title, author);
    if (summary) {
      synopsisEl.value = summary;
      showMasterToast("Gemini AI를 통해 줄거리가 3문장으로 깔끔하게 요약되었습니다!");
    }
  } catch (err) {
    showMasterToast("줄거리 요약 중 오류가 발생했습니다: " + err.message, "error");
  } finally {
    if (btn) {
      btn.innerHTML = origHtml;
      btn.disabled = false;
    }
  }
}

// 기등록 도서 편집 시 실수로 ISBN이 수정되지 않도록 잠금 상태를 제어하고, 'ISBN 편집' 버튼으로 잠금을 해제할 수 있습니다.
function setMasterBookIsbnLocked(locked) {
  const isbnInput = document.getElementById("mbAddIsbn");
  const btn = document.getElementById("btnIsbnFetchAdd");
  if (isbnInput) {
    isbnInput.disabled = Boolean(locked);
    isbnInput.readOnly = Boolean(locked);
    isbnInput.style.background = locked ? "#f1f5f9" : "";
    isbnInput.style.cursor = locked ? "not-allowed" : "";
    isbnInput.style.color = locked ? "#475569" : "";
  }
  if (btn) {
    btn.dataset.isbnMode = locked ? "edit" : "lookup";
    btn.disabled = false;
    btn.innerHTML = locked
      ? '<i class="fa-solid fa-pen-to-square mr-1"></i>ISBN 편집'
      : '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
  }
}

async function fetchMasterBookByIsbnForAdd() {
  const isbnInput = document.getElementById("mbAddIsbn");
  const btn = document.getElementById("btnIsbnFetchAdd");
  if (btn && btn.dataset.isbnMode === "edit") {
    setMasterBookIsbnLocked(false);
    if (isbnInput) {
      isbnInput.focus();
      isbnInput.select();
    }
    return;
  }

  let isbn = (isbnInput ? isbnInput.value : "").replace(/[^0-9xX]/g, "").trim();

  if (!isbn) {
    isbn = "9788932917245";
    if (isbnInput) isbnInput.value = isbn;
    showMasterToast("ISBN 미입력으로 테스트용 예시 ISBN(9788932917245)을 조회합니다.", "info");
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
      if (!author && typeof resolveMissingIsbnAuthor === "function") {
        author = await resolveMissingIsbnAuthor(isbn, doc);
      }
      const publisher = doc.publisher || "";
      let cover = doc.thumbnail || "";

      // 카카오 썸네일 고화질 지원 (R120x174 -> R300x0)
      if (cover && cover.includes("R120x174")) {
        cover = cover.replace("R120x174", "R300x0");
      }

      if (document.getElementById("mbAddTitle")) document.getElementById("mbAddTitle").value = title;
      if (document.getElementById("mbAddAuthor")) document.getElementById("mbAddAuthor").value = author;
      if (document.getElementById("mbAddPublisher")) document.getElementById("mbAddPublisher").value = publisher;
      if (doc.contents && document.getElementById("mbAddSynopsis")) {
        const cleanedContents = cleanRawSynopsisText(doc.contents);
        document.getElementById("mbAddSynopsis").value = cleanedContents;

        // Gemini AI를 통해 3문장 스마트 요약 자동 실행
        summarizeSynopsisWithGemini(cleanedContents, title, author).then(summary => {
          if (summary && document.getElementById("mbAddSynopsis")) {
            document.getElementById("mbAddSynopsis").value = summary;
            showMasterToast(`[${title}] 줄거리가 Gemini AI 3문장으로 요약되었습니다!`);
          }
        }).catch(err => {
          console.warn('AI 줄거리 자동 요약 실패:', err);
        });
      }

      // 1. 시리즈 vs 단권 지능형 판별
      const seriesInfo = detectBookSeries(title, "");
      const isSingleBook = !seriesInfo.isSeries;
      const singleCheck = document.getElementById("mbAddIsSingle");
      const seriesInput = document.getElementById("mbAddSeries");
      if (singleCheck) singleCheck.checked = isSingleBook;
      toggleSingleBookCheckbox(isSingleBook);
      if (seriesInput && !isSingleBook) {
        seriesInput.value = seriesInfo.seriesName;
      }

      // 2. 카테고리 1, 카테고리 2, 권장 학년 지능형 판별
      const detectedCat1 = detectBookCategory1(doc);
      const detectedCat2 = detectBookCategory2(isbn, doc);
      const detectedGrade = detectBookGrade(doc);

      const cat1El = document.getElementById("mbAddCat1");
      const cat2El = document.getElementById("mbAddCat2");
      const gradeEl = document.getElementById("mbAddGrade");

      if (cat1El) {
        cat1El.value = detectedCat1;
        onCategory1Changed(detectedCat1);
      }
      if (cat2El) {
        cat2El.value = detectedCat2;
        onCategory2Changed(detectedCat2);
      }
      if (gradeEl) {
        gradeEl.value = detectedGrade;
        onGradeChanged(detectedGrade);
      }

      if (cover) {
        if (document.getElementById("mbAddCover")) document.getElementById("mbAddCover").value = cover;
        updateAddCoverPreview(cover);
      }

      // 중복 도서 체크
      const dup = checkDuplicateBook(title, originalEditingBookIdForAdd);
      if (dup) {
        showMasterToast(`[주의] 이미 등록된 도서 '${dup.title}'와 유사합니다.`, "warning");
      } else {
        const seriesText = isSingleBook ? "단권" : `시리즈(${seriesInfo.seriesName})`;
        showMasterToast(`[ISBN: ${isbn}] '${title}' (${seriesText} / ${detectedCat1} / ${detectedCat2}) 분석 완료!`);
      }

      if (btn) {
        btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>조회 완료';
        btn.disabled = false;
        setTimeout(() => {
          if (btn.dataset.isbnMode === 'lookup') {
            btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
          }
        }, 2000);
      }
    } else {
      showMasterToast(`해당 ISBN(${isbn})에 대한 카카오 도서 검색 결과가 없습니다. 직접 정보를 입력해주세요.`, "warning");
      if (btn) {
        btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
        btn.disabled = false;
      }
    }
  } catch (err) {
    console.warn("카카오 API 실시간 조회 실패 (오프라인/네트워크 오류), 내장 데이터 백업 적용:", err);

    // 내장 오프라인 백업 데이터
    const isbnMap = {
      "9788932917245": {
        title: "어린 왕자",
        author: "앙투안 드 생텍쥐페리",
        publisher: "열린책들",
        grade: "초등 5학년",
        cat1: "소설",
        cat2: "외서",
        cover: "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=150&q=80"
      },
      "9788936434120": {
        title: "아몬드",
        author: "손원평",
        publisher: "창비",
        grade: "중등 2학년",
        cat1: "소설",
        cat2: "국내서",
        cover: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=150&q=80"
      }
    };

    const data = isbnMap[isbn] || {
      title: `[ISBN-${isbn.slice(-4)}] 신규 도서`,
      author: "국립중앙도서관 수록 작가",
      publisher: "나노교육출판",
      grade: "초등 5학년",
      cat1: "소설",
      cat2: "국내서",
      cover: "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=150&q=80"
    };

    if (document.getElementById("mbAddTitle")) document.getElementById("mbAddTitle").value = data.title;
    if (document.getElementById("mbAddAuthor")) document.getElementById("mbAddAuthor").value = data.author;
    if (document.getElementById("mbAddPublisher")) document.getElementById("mbAddPublisher").value = data.publisher;
    if (document.getElementById("mbAddGrade")) document.getElementById("mbAddGrade").value = data.grade;
    if (document.getElementById("mbAddCat1")) document.getElementById("mbAddCat1").value = data.cat1;
    if (document.getElementById("mbAddCat2")) document.getElementById("mbAddCat2").value = data.cat2;
    onCategory1Changed(data.cat1);
    onCategory2Changed(data.cat2);
    if (document.getElementById("mbAddCover")) document.getElementById("mbAddCover").value = data.cover;
    updateAddCoverPreview(data.cover);

    if (btn) {
      btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>조회 완료';
      btn.disabled = false;
      setTimeout(() => {
        if (btn.dataset.isbnMode === 'lookup') {
          btn.innerHTML = '<i class="fa-solid fa-magnifying-glass mr-1"></i>ISBN 조회';
        }
      }, 2000);
    }
    showMasterToast(`[ISBN: ${isbn}] 서지정보가 자동 입력되었습니다.`);
  }
}

// 중복 도서 의심 검사 알고리즘
function checkDuplicateBook(title, excludeId = null) {
  if (!title) return null;
  const cleanTitle = title.replace(/\s+/g, "").toLowerCase();

  return masterBooks.find(b => {
    if (excludeId && b.id === excludeId) return false;
    const cleanExisting = b.title.replace(/\s+/g, "").toLowerCase();
    return cleanExisting === cleanTitle || cleanExisting.includes(cleanTitle) || cleanTitle.includes(cleanExisting);
  }) || null;
}

// 단권 체크박스 토글 함수
function toggleSingleBookCheckbox(isSingle) {
  var seriesInput = document.getElementById("mbAddSeries");
  if (!seriesInput) return;
  if (isSingle) {
    seriesInput.value = "단권";
    seriesInput.disabled = true;
    seriesInput.style.backgroundColor = "#f0ece4";
  } else {
    if (seriesInput.value === "단권") seriesInput.value = "";
    seriesInput.disabled = false;
    seriesInput.style.backgroundColor = "";
  }
}

// 신규 마스터 도서 등록 / 편집 모달 열기
function openMasterBookAddModal(id = null) {
  const isNew = !id;
  originalEditingBookIdForAdd = isNew ? null : id;
  const book = isNew ? null : masterBooks.find(b => b.id === id);

  const titleEl = document.getElementById("masterBookAddModalTitle");
  if (titleEl) {
    titleEl.innerHTML = isNew
      ? '<i class="fa-solid fa-book-medical mr-2 text-warning"></i>신규 마스터 도서 등록'
      : `<i class="fa-solid fa-pen-to-square mr-2 text-warning"></i>마스터 도서 서지 정보 편집 <span class="badge-soft badge-soft-neutral ml-1" style="font-size: 11px;">${book.id}</span>`;
  }

  // 카테고리 1 (A: 소설, B: 인물 이야기 (위인), C: 비문학/정보글)
  let cat1 = "소설";
  if (book && book.cat1) {
    if (book.cat1 === "B" || book.cat1.includes("인물")) cat1 = "인물 이야기 (위인)";
    else if (book.cat1 === "C" || book.cat1.includes("비문학")) cat1 = "비문학/정보글";
    else cat1 = "소설";
  }

  // 카테고리 2 (K: 국내서, F: 외서, N: 구분 없음)
  let cat2 = "국내서";
  if (book && book.cat2) {
    if (book.cat2 === "F" || book.cat2 === "외서") cat2 = "외서";
    else if (book.cat2 === "N" || book.cat2.includes("구분")) cat2 = "구분 없음";
    else cat2 = "국내서";
  }

  // 권장 학년 정규화 (유치부, 초등 1학년 ~ 중등 3학년)
  let grade = "초등 5학년";
  if (book && book.grade) {
    const rawG = String(book.grade).trim();
    if (rawG === "유치부" || rawG === "0" || rawG === "미취학") grade = "유치부";
    else if (rawG.startsWith("초") && !rawG.includes("학년")) grade = `초등 ${rawG.replace("초", "")}학년`;
    else if (rawG.startsWith("중") && !rawG.includes("학년")) grade = `중등 ${rawG.replace("중", "")}학년`;
    else grade = rawG;
  }

  document.getElementById("mbAddCat1").value = cat1;
  document.getElementById("mbAddCat2").value = cat2;
  document.getElementById("mbAddGrade").value = grade;

  // ID 세팅 (신규 등록 시 원격 모드에서는 저장 시 서버에서 자동 생성)
  if (isNew) {
    generateNewBookId();
  } else {
    document.getElementById("mbAddId").value = book.bookNo || book.id;
  }

  // ISBN (기등록 도서 편집 시 DB값 또는 표지 파일명의 ISBN을 함께 표시하고 기본 비활성화 + ISBN 편집 버튼으로 전환)
  const coverIsbnMatch = book ? String(book.cover || book.coverUrl || '').match(/\/(\d{10,13})\.(jpg|jpeg|png|webp|gif)/i) : null;
  document.getElementById("mbAddIsbn").value = book ? String(book.isbn || book.isbn13 || (coverIsbnMatch ? coverIsbnMatch[1] : '') || '').trim() : "";
  setMasterBookIsbnLocked(!isNew);

  // 도서명, 저자, 출판사
  document.getElementById("mbAddTitle").value = isNew ? "" : book.title;
  document.getElementById("mbAddAuthor").value = isNew ? "" : book.author;
  document.getElementById("mbAddPublisher").value = isNew ? "" : book.publisher;

  // 시리즈명 & 단권 (시리즈명이 비어있거나 '단권'이면 단권 체크박스 자동 체크)
  const hasSeries = !!(book && book.series && book.series.trim() !== "" && book.series.trim() !== "단권");
  const isSingle = isNew ? false : (!hasSeries || book.isSingle === true || book.series === "단권");
  if (document.getElementById("mbAddIsSingle")) document.getElementById("mbAddIsSingle").checked = isSingle;
  toggleSingleBookCheckbox(isSingle);
  if (document.getElementById("mbAddSeries")) {
    document.getElementById("mbAddSeries").value = hasSeries ? book.series.trim() : "";
  }

  // 주제 분류 태그 (드롭박스 - 테마 관리 연동) 렌더링
  // 서버(bootstrap.ts)가 내려주는 themeTag / tag / themeName / subject 필드를 모두 인식합니다.
  let selectedThemeTag = "";
  if (book) {
    selectedThemeTag = book.themeTag
      || book.tag
      || (book.themeName ? `#${book.themeName}` : "")
      || (book.subject ? `#${book.subject}` : "")
      || (Array.isArray(book.tags) ? book.tags[0] : "");
  }
  renderThemeSelectForMasterBook(selectedThemeTag);

  // 세부 태그 동적 입력 슬롯 초기화 (DB tags 컬럼 값 우선)
  let detailTagSource = "";
  if (book) {
    if (book.rawTags) {
      detailTagSource = book.rawTags;
    } else if (book.detailTag) {
      detailTagSource = book.detailTag;
    } else if (Array.isArray(book.tags)) {
      detailTagSource = book.tags.filter(t => !t.startsWith("#")).join(", ");
    }
  }
  initMasterDetailTags(detailTagSource);

  // 어워드, 줄거리, 생각꺼내기
  document.getElementById("mbAddAwards").value = (book && book.awards) ? book.awards : "";
  if (document.getElementById("mbAddSynopsis")) {
    document.getElementById("mbAddSynopsis").value = (book && (book.synopsis || book.description)) ? (book.synopsis || book.description) : "";
  }
  document.getElementById("mbAddThinkExtract").value = (book && book.thinkExtract) ? book.thinkExtract : "";

  // 생각 담기 (DB 값과 정확히 일치하도록 프리셋 매칭 / 직접입력 / 미등록 구분)
  updateThinkPresets(cat1);
  const savedThink = book && book.thinkInsert ? String(book.thinkInsert).trim() : "";
  if (savedThink) {
    const normThink = savedThink.replace(/\s+/g, "");
    const presetSel = document.getElementById("mbAddThinkPresetSelect");
    let matchedPresetVal = "";
    if (presetSel && presetSel.options) {
      for (let i = 0; i < presetSel.options.length; i++) {
        if (String(presetSel.options[i].value || "").replace(/\s+/g, "") === normThink) {
          matchedPresetVal = presetSel.options[i].value;
          break;
        }
      }
    }
    if (matchedPresetVal && presetSel) {
      presetSel.value = matchedPresetVal;
      switchThinkMode("preset");
      document.getElementById("mbAddThinkInsert").value = savedThink;
    } else {
      document.getElementById("mbAddThinkInsert").value = savedThink;
      switchThinkMode("custom");
    }
  } else if (book) {
    // 기존 도서의 DB thinkQuiz가 비어 있으면 1번 제시문으로 오인되지 않도록 '없음(미등록)'으로 정확히 표시합니다.
    switchThinkMode("none");
  } else {
    switchThinkMode("preset");
  }

  // 표지
  editingBookCoverAddFile = null;
  const coverUrl = (book && book.cover) ? book.cover : "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=150&q=80";
  document.getElementById("mbAddCover").value = (book && book.cover) ? book.cover : "";
  updateAddCoverPreview(coverUrl);
  switchAddCoverMode("url");

  // 나노 시트 / 지도안은 목록의 [나노시트 관리]에서 독립 관리하므로 도서 서지 모달에서는 초기화만 수행
  editingBookSheetDeleted = false;
  editingBookSheetAddFile = null;

  $('#masterBookAddModal').modal('show');
}

// 신규 도서 등록/수정 폼 제출 처리 (중복 감지 적용)
function handleSaveMasterBookOnly(e) {
  e.preventDefault();

  const id = document.getElementById("mbAddId").value.trim();
  const isbn = document.getElementById("mbAddIsbn").value.trim();
  const isPublic = "Y"; // 도서는 무조건 전체 공개
  const title = document.getElementById("mbAddTitle").value.trim();
  const isSingle = document.getElementById("mbAddIsSingle").checked;
  const series = isSingle ? "단권" : (document.getElementById("mbAddSeries").value.trim() || "단권");
  const author = document.getElementById("mbAddAuthor").value.trim();
  const publisher = document.getElementById("mbAddPublisher").value.trim();
  const cat1 = document.getElementById("mbAddCat1").value;
  const cat2 = document.getElementById("mbAddCat2").value;
  const grade = document.getElementById("mbAddGrade").value;
  const detailTag = getMasterDetailTagsValue();
  const awards = document.getElementById("mbAddAwards").value.trim();
  const synopsis = document.getElementById("mbAddSynopsis") ? document.getElementById("mbAddSynopsis").value.trim() : "";
  const thinkExtract = document.getElementById("mbAddThinkExtract").value.trim();
  const thinkInsert = document.getElementById("mbAddThinkInsert").value.trim();
  let cover = document.getElementById("mbAddCover").value.trim();

  // 선택된 주제 분류 태그 수집 (드롭박스)
  const themeTagEl = document.getElementById("mbAddThemeTagSelect");
  const themeTag = themeTagEl ? themeTagEl.value.trim() : "";
  if (!themeTag) {
    showMasterToast("주제 분류 태그를 선택해주세요.", "warning");
    if (themeTagEl) themeTagEl.focus();
    return;
  }
  const tags = [themeTag];

  if (!cover) {
    cover = "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=150&q=80";
  }

  const isNonfiction = (cat1 === "비문학/정보글" || cat1 === "비문학" || cat1 === "C");
  const resolvedId = originalEditingBookIdForAdd
    ? id
    : ((window.NanoPortal && NanoPortal.remote) ? "" : generateNewBookId());

  const bookData = {
    id: resolvedId,
    bookNo: resolvedId,
    isbn: isbn,
    isPublic: isPublic,
    title: title,
    isSingle: isSingle,
    series: series,
    author: author,
    publisher: publisher,
    cat1: cat1,
    cat2: cat2,
    category: isNonfiction ? "비문학" : "문학",
    grade: grade,
    themeTag: themeTag,
    tag: themeTag,
    themeName: themeTag.replace(/^#/, ""),
    subject: themeTag.replace(/^#/, ""),
    tags: tags,
    detailTag: detailTag,
    awards: awards,
    synopsis: synopsis,
    description: synopsis,
    thinkExtract: thinkExtract,
    thinkInsert: thinkInsert,
    cover: cover,
    coverFile: editingBookCoverAddFile || null,
    academyId: "HQ",
    academyName: "본사 직속 (공용)",
    creatorType: "HQ",
    sheet: false,
    hasSheet: false,
    worksheet: null,
    worksheetUrl: null,
    worksheetList: [],
    hasCustomSheet: false,
    materialName: null,
    materialSize: null,
    materialType: null,
    sheetFile: null,
    pdfBlob: null,
    pdfDataUrl: null,
    hasQuiz: false,
    quizzes: 0,
    quizSetCount: 0,
    likes: 0,
    recommends: 0,
    quizCompletions: 0,
    createdAt: new Date().toISOString(),
    date: new Date().toISOString().split("T")[0]
  };

  // 중복 도서 검사 (신규 등록 시 또는 제목 변경 시)
  const duplicate = checkDuplicateBook(title, originalEditingBookIdForAdd);
  if (duplicate) {
    // 중복 의심 경고 모달 띄우기
    pendingDuplicateSaveBook = bookData;
    document.getElementById("dupExistingCover").src = duplicate.cover;
    document.getElementById("dupExistingTitle").innerText = duplicate.title;
    document.getElementById("dupExistingMeta").innerText = `저자: ${duplicate.author} | 출판사: ${duplicate.publisher} | 권장학년: ${duplicate.grade}`;
    document.getElementById("dupExistingCode").innerText = `관리코드: ${duplicate.id}`;
    document.getElementById("dupNewTitle").innerText = title;
    $('#duplicateWarningModal').modal('show');
    return;
  }

  saveBookDataDirectly(bookData);
}

// 중복 경고 모달에서 [중복 무시하고 계속 등록] 승인 시
function confirmProceedDuplicateSave() {
  $('#duplicateWarningModal').modal('hide');
  if (pendingDuplicateSaveBook) {
    saveBookDataDirectly(pendingDuplicateSaveBook);
    pendingDuplicateSaveBook = null;
  }
}

async function saveBookDataDirectly(bookData) {
  let nextBook = bookData;
  let editIndex = -1;
  if (originalEditingBookIdForAdd) {
    editIndex = masterBooks.findIndex(b => b.id === originalEditingBookIdForAdd);
    if (editIndex !== -1) {
      const prevBook = masterBooks[editIndex];
      nextBook = {
        ...prevBook,
        ...bookData,
        id: originalEditingBookIdForAdd,
        // 나노시트는 목록의 [나노시트 관리]에서 독립 관리되므로 도서 서지 수정 시 기존 시트 상태를 보존합니다.
        sheet: prevBook.sheet,
        hasSheet: prevBook.hasSheet,
        worksheet: prevBook.worksheet || null,
        worksheetUrl: prevBook.worksheetUrl || null,
        worksheetList: Array.isArray(prevBook.worksheetList) ? prevBook.worksheetList : [],
        hasCustomSheet: prevBook.hasCustomSheet,
        materialName: prevBook.materialName || null,
        materialSize: prevBook.materialSize || null,
        materialType: prevBook.materialType || null,
        sheetFile: prevBook.sheetFile || null,
        pdfBlob: prevBook.pdfBlob || null,
        pdfDataUrl: prevBook.pdfDataUrl || null,
        hasQuiz: prevBook.hasQuiz,
        quizzes: prevBook.quizzes,
        quizCount: prevBook.quizCount,
        quizSetCount: prevBook.quizSetCount,
        quizSets: prevBook.quizSets,
        _quizLoadedFromServer: prevBook._quizLoadedFromServer
      };
    }
  }

  if (window.NanoPortal && NanoPortal.remote) {
    try {
      await NanoPortal.saveBook(nextBook);
    } catch (error) {
      var errMsg = (error && error.message) ? error.message : '서버 오류가 발생했습니다.';
      alert('도서 저장 실패\n\n' + errMsg);
      showMasterToast('도서를 저장하지 못했습니다: ' + errMsg);
      return;
    }
  }

  // 업로드된 나노시트 정보 로컬 저장소 실시간 영구 동기화 (서버 채번 완료 후 확정 코드 기준 반영)
  try {
    const customSheets = JSON.parse(localStorage.getItem('NANO_CUSTOM_MASTER_SHEETS') || '{}');
    if (nextBook.hasSheet && nextBook.id) {
      customSheets[nextBook.id] = {
        hasSheet: true,
        materialName: nextBook.materialName || `${nextBook.title}_나노시트.pdf`,
        materialSize: nextBook.materialSize || "1.45 MB",
        dataUrl: nextBook.pdfDataUrl || (customSheets[nextBook.id] && customSheets[nextBook.id].dataUrl) || null
      };
      if (nextBook.isbn) customSheets[nextBook.isbn] = customSheets[nextBook.id];
      if (nextBook.bookNo) customSheets[nextBook.bookNo] = customSheets[nextBook.id];
    } else if (nextBook.id) {
      delete customSheets[nextBook.id];
      if (nextBook.isbn) delete customSheets[nextBook.isbn];
      if (nextBook.bookNo) delete customSheets[nextBook.bookNo];
    }
    localStorage.setItem('NANO_CUSTOM_MASTER_SHEETS', JSON.stringify(customSheets));
  } catch(e) {}

  if (editIndex !== -1) {
    masterBooks[editIndex] = nextBook;
    showMasterToast(`[${bookData.title}] 도서 서지 정보 및 나노시트가 성공적으로 수정되었습니다.`);
  } else {
    masterBooks.unshift(nextBook);
    showMasterToast(`신규 도서 [${nextBook.title}] (코드: ${nextBook.bookNo || nextBook.id})이 등록되었습니다!`);
  }

  $('#masterBookAddModal').modal('hide');
  renderMasterContents();
}

async function deleteMasterBook(id) {
  const book = masterBooks.find(b => b.id === id);
  const name = book ? book.title : "도서";
  if (!book) return;
  const delMsg = `'${name}' (${book.bookNo || book.id}) 도서를 정말 삭제하시겠습니까?\n삭제된 도서는 복구할 수 없습니다.`;
  if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(delMsg) : confirm(delMsg))) {
    return;
  }
  if (window.NanoPortal && NanoPortal.remote) {
    try { await NanoPortal.deleteBook(book); }
    catch (error) { showMasterToast('도서를 삭제하지 못했습니다: ' + error.message); return; }
  }
  masterBooks = masterBooks.filter(b => b.id !== id);
  showMasterToast(`'${name}' 도서가 라이브러리에서 삭제되었습니다.`);
  renderMasterContents();
}

// ==========================================
// 독립 북퀴즈 모달 제어 로직 (출제처별 퀴즈 세트 & 문항별 객관식 / 주관식 지원)
// ==========================================
let curQuizTargetBookId = null;
let curQuizSetIdx = 0;
let currentQuizQuestions = [];
let curQuizQuestionIdx = 0;
let curQuizTargetInput = null;

// 북퀴즈 입력창 기본 더미 텍스트 자동 클리어 헬퍼
function clearDefaultQuizPlaceholder(el) {
  if (!el || typeof el.value !== "string") return;
  const trimmed = el.value.trim();
  if (trimmed === "문제를 입력해주세요" || trimmed === "문제를 입력해 주세요" ||
      /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(trimmed)) {
    el.value = "";
  }
}

function setCurrentQuizTargetInput(el) {
  curQuizTargetInput = el;
  clearDefaultQuizPlaceholder(el);
}

function insertQuizSymbol(sym) {
  if (!curQuizTargetInput) {
    curQuizTargetInput = document.getElementById("mqQuestionText");
  }
  if (!curQuizTargetInput) return;

  const start = curQuizTargetInput.selectionStart || 0;
  const end = curQuizTargetInput.selectionEnd || 0;
  const val = curQuizTargetInput.value;
  curQuizTargetInput.value = val.substring(0, start) + sym + val.substring(end);
  curQuizTargetInput.focus();
  curQuizTargetInput.setSelectionRange(start + sym.length, start + sym.length);
  saveCurrentQuizDraft();
}

// 빈 북퀴즈 문항 기본 템플릿 (하드코딩 예시 문구 없이 placeholder만 표시)
function createBlankMasterQuizQuestion() {
  return {
    type: "CHOICE",
    question: "",
    mediaType: "none",
    mediaUrl: "",
    mediaCaption: "",
    mediaName: "",
    mediaSizeInfo: "",
    choices: ["", "", ""],
    opt1: "",
    opt2: "",
    opt3: "",
    ans: "1",
    hint: ""
  };
}

// 도서별 다중 퀴즈 세트 무결성 보장 함수 (본사 출제 + 가맹점 출제 세트 구성)
function ensureMasterQuizSets(book) {
  if (!book.quizSets || !Array.isArray(book.quizSets) || book.quizSets.length === 0) {
    // 0. MIGRATED_QUIZZES 실데이터 세트 매핑 우선 확인
    if (typeof window !== "undefined" && window.MIGRATED_QUIZZES) {
      const migrated = window.MIGRATED_QUIZZES[book.id] || window.MIGRATED_QUIZZES[book.bookNo] || window.MIGRATED_QUIZZES[book.serverId];
      if (Array.isArray(migrated) && migrated.length > 0) {
        book.quizSets = JSON.parse(JSON.stringify(migrated));
        return;
      }
    }

    const isLiveServer = typeof window !== "undefined" && (window.NANO_SERVER_DATA || (window.NanoPortal && window.NanoPortal.remote));
    let defaultHQQuestions = [];
    if (!isLiveServer && book.title && book.title.includes("어린 왕자")) {
      // 어린 왕자: 스크린샷과 100% 일치하는 질문 및 이미지·영상 미디어 탑재 샘플 (로컬 미리보기 전용)
      defaultHQQuestions = [
        {
          type: "CHOICE",
          question: "어린 왕자가 자신의 별을 떠나 여행을 시작하게 된 결정적인 이유는 무엇인가요?",
          mediaType: "image",
          mediaUrl: "assets/covers/cover_1001.jpg",
          mediaCaption: "[도서 삽화] 소행성 B-612를 떠나는 어린 왕자와 장미꽃",
          mediaName: "little_prince_b612.webp",
          mediaSizeInfo: "520KB ➔ 45KB (91% WebP 압축)",
          opt1: "오만하고 변덕스러운 장미와의 갈등 때문에",
          opt2: "더 넓은 우주를 정복하고 싶어서",
          opt3: "별에 화산이 폭발한 위험이 있어서",
          opt4: "비행사 아저씨를 만나기 위해",
          ans: "1",
          hint: "장미의 투정과 거짓말에 실망한 어린 왕자의 심정을 생각해보세요."
        },
        {
          type: "CHOICE",
          question: "영상 자료를 참고할 때, 어린 왕자가 살던 고향 별 소행성 B-612에 대한 설명으로 올바른 것은?",
          mediaType: "video",
          mediaUrl: "https://www.youtube.com/watch?v=kYJ5bK_j09g",
          mediaCaption: "[영상 자료] 생텍쥐페리의 『어린 왕자』 북트레일러 클립 (YouTube URL 연동)",
          opt1: "집채보다 커다란 바오바브나무가 울창하게 자라있는 별",
          opt2: "의자를 조금만 뒤로 물리면 하루에 마흔네 번도 해지는 것을 볼 수 있는 아주 작은 별",
          opt3: "수많은 사람들이 모여 사는 시끌벅적한 대도시 별",
          opt4: "단 한 송이의 꽃도 피지 않는 메마른 얼음 행성",
          ans: "2",
          hint: "어린 왕자는 슬플 때 해지는 모습을 바라보는 것을 좋아했습니다."
        },
        {
          type: "SUBJECTIVE",
          question: "어린 왕자가 사막여우를 만나 깨달은 가치 — '서로에게 특별한 존재가 되어 책임을 지는 것'을 뜻하는 세 글자 낱말은?",
          mediaType: "none",
          mediaUrl: "",
          mediaCaption: "",
          subjectiveAns: "길들임",
          similarAns: "길들인다, 길들이기, 길들임의 의미",
          hint: "여우가 어린 왕자에게 가르쳐 준 관계의 비밀입니다."
        },
        {
          type: "CHOICE",
          question: "어른들이 그저 '평범한 모자'로만 오해했던 비행사의 그림 1호는 실제 무엇을 그린 것이었나요?",
          mediaType: "none",
          mediaUrl: "",
          mediaCaption: "",
          opt1: "코끼리를 삼켜 소화시키고 있는 보아뱀",
          opt2: "사막 한가운데 불시착한 경비행기",
          opt3: "상자 속에 얌전히 누워 잠든 어린 양",
          opt4: "유리 덮개 속에 핀 붉은 장미꽃",
          ans: "1",
          hint: "어른들은 겉모습만 보고 모자라고 생각했습니다."
        },
        {
          type: "CHOICE",
          question: "사막여우가 어린 왕자에게 전별 선물로 건넨 마지막 비밀로 가장 알맞은 교훈은 무엇인가요?",
          mediaType: "none",
          mediaUrl: "",
          mediaCaption: "",
          opt1: "가장 중요한 것은 눈에 보이지 않고 오로지 마음으로만 볼 수 있다",
          opt2: "친구는 많을수록 좋으니 세상 모든 사람과 사귀어라",
          opt3: "자신의 별을 떠난 것은 돌이킬 수 없는 잘못이다",
          opt4: "지구의 장미 오천 송이가 내 별의 장미 한 송이보다 훨씬 값지다",
          ans: "1",
          hint: "마음의 눈으로 볼 때에만 진정한 가치를 발견할 수 있습니다."
        }
      ];
    } else {
      defaultHQQuestions = (book.quizList && Array.isArray(book.quizList) && book.quizList.length > 0)
        ? JSON.parse(JSON.stringify(book.quizList))
        : [createBlankMasterQuizQuestion()];
    }

    book.quizSets = [
      {
        id: `qs_hq_${book.id}`,
        authorType: "HQ",
        authorName: "본사",
        academyName: "본사 직속 (공용)",
        createdAt: "2025-01-10",
        isPublic: "Y",
        questions: defaultHQQuestions
      }
    ];

    // '어린 왕자' 등 주요 도서에 가맹점(A 학원) 출제 퀴즈 세트 기본 탑재
    if (book.title && book.title.includes("어린 왕자")) {
      book.quizSets.push({
        id: `qs_acad_014_${book.id}`,
        authorType: "ACADEMY",
        authorName: "A 학원",
        academyName: "울산 삼산 인재리딩캠퍼스",
        createdAt: "2025-02-15",
        isPublic: "Y",
        questions: [
          {
            type: "CHOICE",
            question: "[A 학원 특화 1번] 어린 왕자가 살던 고향 별의 명칭으로 알맞은 것은 무엇인가요?",
            opt1: "A-101 소행성",
            opt2: "B-612 소행성",
            opt3: "C-303 소행성",
            opt4: "B-128 소행성",
            ans: "2",
            hint: "소행성 B-612호입니다."
          },
          {
            type: "CHOICE",
            question: "[A 학원 특화 2번] 여우가 어린 왕자에게 알려준 '길들인다'의 참된 의미로 가장 알맞은 것은?",
            opt1: "상대방을 내 뜻대로 복종시키는 것",
            opt2: "서로에게 특별한 관계를 맺고 끝까지 책임을 지는 것",
            opt3: "매일 정해진 시간에 먹이를 주는 것",
            opt4: "필요할 때만 연락을 주고받는 사이가 되는 것",
            ans: "2",
            hint: "세상에서 오직 하나뿐인 특별한 존재가 되는 과정입니다."
          },
          {
            type: "SUBJECTIVE",
            question: "[A 학원 특화 3번] 어린 왕자가 지구 사막에 도착하여 비행사에게 처음으로 그려달라고 부탁한 동물은 무엇인가요?",
            subjectiveAns: "양",
            similarAns: "어린 양, 작은 양",
            hint: "상자에 구멍을 뚫어 넣어주었던 순하고 작은 동물입니다."
          }
        ]
      });
    }
  }
}

// 북퀴즈 모달 열기 (운영 서버 모드에서는 해당 도서의 실문항을 지연 조회하여 바인딩)
async function openMasterQuizModal(bookId) {
  const book = masterBooks.find(b => b.id === bookId);
  if (!book) return;

  curQuizTargetBookId = bookId;

  // 도서 기본 정보 바인딩
  document.getElementById("mqTargetBookCover").src = book.cover;
  document.getElementById("mqTargetBookTitle").innerText = book.title;
  document.getElementById("mqTargetBookGrade").innerText = book.grade || "권장 학년";
  document.getElementById("mqTargetBookAuthor").innerHTML = `저자: ${book.author} | 출판사: ${book.publisher} | 관리코드: <span id="mqTargetBookId">${book.id}</span>`;

  // 운영 서버 환경에서 서버 최신 세트(seq·revision·공개여부·문항)를 한 번 동기화
  if (window.NANO_SERVER_DATA && !book._quizLoadedFromServer && window.NanoPortal && typeof NanoPortal.api === 'function') {
    try {
      const lookupId = book.serverId || book.bookNo || book.id || bookId;
      const res = await NanoPortal.api('/api/portal?action=quiz&bookId=' + encodeURIComponent(lookupId));
      book._quizLoadedFromServer = true;
      if (Array.isArray(res.quizSets) && res.quizSets.length > 0) {
        book.quizSets = res.quizSets;
        book.quizSetCount = countValidMasterQuizSets(res.quizSets);
        book.hasQuiz = book.quizSetCount > 0;
        if (!window.MIGRATED_QUIZZES) window.MIGRATED_QUIZZES = {};
        window.MIGRATED_QUIZZES[book.id] = res.quizSets;
      } else if (Array.isArray(res.quizSets)) {
        book.quizSets = [];
        book.quizSetCount = 0;
        book.hasQuiz = false;
      }
    } catch (err) {
      console.warn('마스터 북퀴즈 지연 조회 실패:', err);
    }
  }

  // 퀴즈 세트 다중 관리 초기화
  ensureMasterQuizSets(book);
  curQuizSetIdx = 0;
  curQuizQuestionIdx = 0;

  renderQuizSetTabs();
  loadCurrentQuizSet();

  $('#masterQuizModal').modal('show');
}

// 최고 마스터 계정(master00)은 타 가맹 학원(및 타 기관)이 출제한 북퀴즈도 출제처를 유지한 채 수정·삭제·공개전환할 수 있습니다.
function isSuperContentMasterClient() {
  if (typeof window !== "undefined" && window.NANO_SUPER_CONTENT_MASTER === true) return true;
  try {
    const u = window.NanoPortal && typeof window.NanoPortal.user === "function" ? window.NanoPortal.user() : null;
    if (
      u &&
      (u.superContentMaster === true ||
        (String(u.role || "").toLowerCase() === "master" &&
          !window.NANO_RESTRICTED_MASTER &&
          String(u.id || "").trim().toLowerCase() === "master00"))
    ) {
      return true;
    }
  } catch (_e) {}
  return false;
}

function canMasterManageQuizSet(set) {
  if (!set) return false;
  if (isSuperContentMasterClient()) return true;
  if (!isMasterQuizServerMode()) return set.authorType !== "ACADEMY";
  return set.authorType !== "ACADEMY" && set.isMine !== false;
}

// 출제 기관별(본사, A 학원 등) 탭 렌더링
function renderQuizSetTabs() {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets) return;

  const container = document.getElementById("mqQuizSetTabs");
  if (!container) return;

  const isJdSet = (s) => Boolean(s && (s.ownerBrand === "JD" || /정답이\s*있는\s*독서|정독\s*본사/.test(String(s.authorName || "") + " " + String(s.academyName || ""))));
  const formatSetTabLabel = (s) => {
    if (!s) return "나노 본사";
    if (isJdSet(s)) return s.authorName || s.academyName || "정답이 있는 독서 본사";
    if (s.authorType === "HQ" && (!s.authorName || /^(본사|HQ|나노\s*본사)$/i.test(String(s.authorName).trim()))) return "나노 본사";
    return s.authorName || "가맹 학원";
  };

  container.innerHTML = book.quizSets.map((set, idx) => {
    const isActive = idx === curQuizSetIdx;
    const isHQ = set.authorType === "HQ";
    const icon = isHQ ? "fa-solid fa-building-columns" : "fa-solid fa-school";
    const count = (set.questions && Array.isArray(set.questions)) ? set.questions.length : 0;
    const isSetPub = set.isPublic !== "N";
    const tabLabel = formatSetTabLabel(set);
    const pubBadge = isSetPub
      ? `<span class="badge ${isActive ? 'badge-light text-primary' : 'badge-success text-white'}" style="font-size: 10px; padding: 1px 5px; border-radius: 6px; font-weight: 700;">공개</span>`
      : `<span class="badge ${isActive ? 'badge-light text-secondary' : 'badge-secondary text-white'}" style="font-size: 10px; padding: 1px 5px; border-radius: 6px; font-weight: 700;"><i class="fa-solid fa-lock mr-0.5" style="font-size: 9px;"></i>비공개</span>`;

    const btnStyle = isActive
      ? "background: #2563eb; color: #ffffff; border: 1px solid #1d4ed8; padding: 6px 14px; font-size: 12.5px; font-weight: 700; border-radius: 8px; box-shadow: 0 2px 6px rgba(37,99,235,0.25); display: inline-flex; align-items: center; gap: 7px; cursor: pointer; transition: all 0.15s ease;"
      : "background: #f8fafc; color: #475569; border: 1px solid #cbd5e1; padding: 6px 14px; font-size: 12.5px; font-weight: 600; border-radius: 8px; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; transition: all 0.15s ease;";

    const badgeStyle = isActive
      ? "background: rgba(255, 255, 255, 0.28); color: #ffffff; padding: 1px 7px; border-radius: 10px; font-size: 11px; font-weight: 800; min-width: 18px; text-align: center;"
      : "background: #e2e8f0; color: #475569; padding: 1px 7px; border-radius: 10px; font-size: 11px; font-weight: 700; min-width: 18px; text-align: center;";

    return `
      <button type="button" class="btn btn-xs" onclick="switchMasterQuizSet(${idx})" style="${btnStyle}">
        <i class="${icon}" style="font-size: 12px;"></i>
        <span>${tabLabel}</span>
        <span style="${badgeStyle}">${count}</span>
        ${pubBadge}
      </button>
    `;
  }).join("");

  const curSet = book.quizSets[curQuizSetIdx] || book.quizSets[0];
  const curTabLabel = formatSetTabLabel(curSet);
  const curAcademyLabel = isJdSet(curSet)
    ? "정답이 있는 독서 본사"
    : (curSet.authorType === "HQ" && (!curSet.academyName || /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ)$/i.test(String(curSet.academyName).trim()))
        ? "나노의 책장 본사"
        : (curSet.academyName || "기관"));
  const authorText = document.getElementById("mqCurAuthorText");
  if (authorText) {
    authorText.innerHTML = `<strong>선택된 출제 기관:</strong> ${curTabLabel} <span class="text-slate-500 font-normal">(${curAcademyLabel})</span>`;
  }

  // 퀴즈 공개 상태 라디오 동기화 (타 브랜드 본사·가맹점 등 소유권 없는 세트는 변경 비활성화, 단 master00은 모두 제어 가능)
  const isReadOnlySet = isMasterQuizServerMode() && !canMasterManageQuizSet(curSet);
  const isPub = curSet.isPublic !== "N";
  const radY = document.getElementById("mqSetPublicY");
  const radN = document.getElementById("mqSetPublicN");
  if (radY && radN) {
    radY.checked = isPub;
    radN.checked = !isPub;
    radY.disabled = isReadOnlySet;
    radN.disabled = isReadOnlySet;
  }

  const badgeEl = document.getElementById("mqAuthorTypeBadge");
  if (badgeEl) {
    if (isJdSet(curSet)) {
      badgeEl.className = "badge text-white px-2 py-0.5";
      badgeEl.style.background = "#1d4ed8";
      badgeEl.innerText = "정독 본사";
    } else if (curSet.authorType === "HQ") {
      badgeEl.className = "badge badge-indigo text-white px-2 py-0.5";
      badgeEl.style.background = "#4f46e5";
      badgeEl.innerText = "나노 본사";
    } else {
      badgeEl.className = "badge badge-success text-white px-2 py-0.5";
      badgeEl.style.background = "#10b981";
      badgeEl.innerText = "가맹점 자체 출제";
    }
  }

  const btnDelSet = document.getElementById("btnDeleteQuizSet");
  if (btnDelSet) {
    const canDeleteCurSet = canMasterManageQuizSet(curSet) && (book.quizSets.length > 1 || Number.isInteger(curSet.seq));
    btnDelSet.style.display = canDeleteCurSet ? "inline-block" : "none";
  }
}

// 마스터 관리자 북퀴즈 세트 공개/비공개 토글 (서버 모드에서는 즉시 DB 반영, 원래 출제자 유지)
async function onMasterQuizSetPublicChanged(val) {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets || !book.quizSets[curQuizSetIdx]) return;

  const targetIsPublic = val === 'N' ? 'N' : 'Y';
  const curSet = book.quizSets[curQuizSetIdx];
  const prevIsPublic = curSet.isPublic === 'N' ? 'N' : 'Y';

  if (!canMasterManageQuizSet(curSet)) {
    renderQuizSetTabs();
    showMasterToast('타 브랜드(또는 가맹 학원)에서 출제한 북퀴즈 세트는 공개 범위를 변경할 수 없습니다.');
    return;
  }

  if (typeof saveCurrentQuizDraft === 'function') {
    saveCurrentQuizDraft();
  }

  if (!isMasterQuizServerMode()) {
    curSet.isPublic = targetIsPublic;
    renderQuizSetTabs();
    showMasterToast(`선택된 북퀴즈 세트가 [${targetIsPublic === 'Y' ? '공개 (전체 공유)' : '비공개 (출제처 전용)'}] 상태로 설정되었습니다.`);
    return;
  }

  const hasSavedSeq = Number.isInteger(curSet.seq);
  if (!canQuickPersistMasterQuiz(currentQuizQuestions) && !hasSavedSeq) {
    curSet.isPublic = targetIsPublic;
    renderQuizSetTabs();
    showMasterToast(`선택된 북퀴즈 세트가 [${targetIsPublic === 'Y' ? '공개' : '비공개'}] 상태로 선택되었습니다. 문항 작성 후 저장 완료 버튼을 눌러 주세요.`);
    return;
  }

  const radY = document.getElementById('mqSetPublicY');
  const radN = document.getElementById('mqSetPublicN');
  if (radY) radY.disabled = true;
  if (radN) radN.disabled = true;
  try {
    if (canQuickPersistMasterQuiz(currentQuizQuestions)) {
      const savedSet = await persistMasterQuizToServer(book, curSet, targetIsPublic, currentQuizQuestions);
      if (savedSet && Array.isArray(savedSet.questions)) {
        currentQuizQuestions = savedSet.questions;
      }
    } else {
      const targetBookId = book.serverId || book.id || book.bookNo || curQuizTargetBookId;
      const visRes = await NanoPortal.api('/api/content?action=visibility', {
        type: 'quiz',
        bookId: targetBookId,
        seq: curSet.seq,
        isPublic: targetIsPublic,
        revision: Number.isInteger(curSet.revision) ? curSet.revision : undefined
      });
      curSet.isPublic = targetIsPublic;
      const updatedItem = visRes && Array.isArray(visRes.updated) ? visRes.updated[0] : null;
      if (updatedItem && Number.isInteger(updatedItem.revision)) {
        curSet.revision = updatedItem.revision;
      }
      if (window.ContentSharing && typeof ContentSharing.refresh === 'function') {
        try { ContentSharing.refresh(); } catch (_e) {}
      }
    }
    renderQuizSetTabs();
    renderMasterContents();
    showMasterToast(`북퀴즈 세트가 [${targetIsPublic === 'Y' ? '공개 (전체 공유)' : '비공개 (출제처 전용)'}] 상태로 저장되었습니다.`);
  } catch (error) {
    curSet.isPublic = prevIsPublic;
    renderQuizSetTabs();
    showMasterToast('공개 상태 변경을 저장하지 못했습니다: ' + (error.message || '서버 오류'));
  } finally {
    if (radY) radY.disabled = false;
    if (radN) radN.disabled = false;
  }
}

// 출제 기관 탭 전환
function switchMasterQuizSet(idx) {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets[idx]) return;

  saveCurrentQuizDraft();
  curQuizSetIdx = idx;
  curQuizQuestionIdx = 0;

  renderQuizSetTabs();
  loadCurrentQuizSet();
}

// 현재 선택된 퀴즈 세트 데이터 로드
function loadCurrentQuizSet() {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets[curQuizSetIdx]) return;

  const set = book.quizSets[curQuizSetIdx];
  currentQuizQuestions = set.questions;

  renderQuizTabButtons();
  loadCurrentQuizQuestionForm();
}

// 마스터 관리자 새 북퀴즈 세트 추가 (별도 모달 없이 '본사' 명의로 즉시 직접 생성)
function openNewQuizSetModal() {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book) return;

  saveCurrentQuizDraft();

  // 현재 로그인한 마스터 브랜드(나노 vs 정독)에 맞춰 새 세트 출제자 명칭 부여
  const isCurrentJdMaster = Boolean((typeof window !== "undefined") && (window.NANO_RESTRICTED_MASTER || window.NANO_BRAND === "JD"));
  const sameBrandHqSets = (book.quizSets || []).filter(s => {
    const sIsJd = Boolean(s && (s.ownerBrand === "JD" || /정답이\s*있는\s*독서|정독\s*본사/.test(String(s.authorName || "") + " " + String(s.academyName || ""))));
    return (s.authorType === "HQ" || String(s.authorName || "").includes("본사")) && sIsJd === isCurrentJdMaster;
  });
  const setSeq = sameBrandHqSets.length > 0 ? ` (세트 ${sameBrandHqSets.length + 1})` : "";
  const baseBrandLabel = isCurrentJdMaster ? "정답이 있는 독서 본사" : "나노 본사";
  const authorName = `${baseBrandLabel}${setSeq}`;

  const newSet = {
    id: `qs_hq_${Date.now()}`,
    authorType: "HQ",
    ownerBrand: isCurrentJdMaster ? "JD" : "NANO",
    authorName: authorName,
    academyName: isCurrentJdMaster ? "정답이 있는 독서 본사" : "나노의 책장 본사",
    isMine: true,
    createdAt: new Date().toISOString().slice(0, 10),
    isPublic: "Y",
    questions: [createBlankMasterQuizQuestion()]
  };

  if (!book.quizSets) book.quizSets = [];
  book.quizSets.push(newSet);
  switchMasterQuizSet(book.quizSets.length - 1);
  showMasterToast(`'${authorName}' 새 북퀴즈 세트가 추가되었습니다. 질문과 보기를 입력해주세요.`);
}

function confirmAddNewQuizSet() {
  openNewQuizSetModal();
}

function promptAddNewQuizSet() {
  openNewQuizSetModal();
}

// 현재 선택된 퀴즈 세트 삭제 (운영 DB 동기화 지원 — master00은 타 학원 출제 세트 및 단일 세트도 완전 삭제 가능)
async function deleteCurQuizSet() {
  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets || !book.quizSets[curQuizSetIdx]) return;

  const curSet = book.quizSets[curQuizSetIdx];
  if (!canMasterManageQuizSet(curSet)) {
    showMasterToast("타 브랜드(또는 가맹 학원)에서 출제한 북퀴즈 세트는 삭제할 수 없습니다.");
    return;
  }

  const isPersistedServerSet = isMasterQuizServerMode() && Number.isInteger(curSet.seq);
  if (!isPersistedServerSet && book.quizSets.length <= 1) {
    showMasterToast("삭제할 등록된 북퀴즈 세트가 없습니다.");
    return;
  }

  const originLabel = curSet.authorName || curSet.academyName || "선택한 기관";
  const quizSetDelMsg = `'${originLabel}'에서 출제한 북퀴즈 세트 전체를 삭제하시겠습니까?\n삭제 후에는 복구할 수 없습니다.`;
  if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(quizSetDelMsg) : confirm(quizSetDelMsg))) {
    return;
  }

  const btnDelSet = document.getElementById("btnDeleteQuizSet");
  if (btnDelSet) btnDelSet.disabled = true;
  try {
    if (isPersistedServerSet) {
      const targetBookId = book.serverId || book.id || book.bookNo || curQuizTargetBookId;
      await NanoPortal.api('/api/content?action=quiz', {
        operation: 'delete',
        bookId: targetBookId,
        seq: curSet.seq
      });
      const refreshed = await NanoPortal.api('/api/portal?action=quiz&bookId=' + encodeURIComponent(targetBookId));
      const nextSets = (refreshed && Array.isArray(refreshed.quizSets)) ? refreshed.quizSets : [];
      book._quizLoadedFromServer = true;
      book.quizSets = nextSets;
      if (!window.MIGRATED_QUIZZES) window.MIGRATED_QUIZZES = {};
      window.MIGRATED_QUIZZES[book.id] = nextSets;
      if (book.bookNo) window.MIGRATED_QUIZZES[book.bookNo] = nextSets;
      if (book.serverId) window.MIGRATED_QUIZZES[book.serverId] = nextSets;

      if (window.ContentSharing && typeof ContentSharing.refresh === 'function') {
        try { ContentSharing.refresh(); } catch (_e) {}
      }

      if (nextSets.length === 0) {
        book.quizList = [];
        book.quizzes = 0;
        book.quizCount = 0;
        book.quizSetCount = 0;
        book.hasQuiz = false;
        $('#masterQuizModal').modal('hide');
        renderMasterContents();
        showMasterToast(`'${originLabel}' 북퀴즈 세트가 삭제되었습니다.`);
        return;
      }

      const primaryQuestions = Array.isArray(nextSets[0].questions) ? nextSets[0].questions : [];
      book.quizList = JSON.parse(JSON.stringify(primaryQuestions));
      book.quizzes = primaryQuestions.length;
      book.quizCount = nextSets.reduce((n, s) => n + (Array.isArray(s.questions) ? s.questions.length : 0), 0);
      book.quizSetCount = countValidMasterQuizSets(nextSets);
      book.hasQuiz = book.quizSetCount > 0;
    } else {
      book.quizSets.splice(curQuizSetIdx, 1);
      book.quizCount = book.quizSets.reduce((n, s) => n + (Array.isArray(s.questions) ? s.questions.length : 0), 0);
      book.quizSetCount = countValidMasterQuizSets(book.quizSets);
      book.hasQuiz = book.quizSetCount > 0;
    }

    curQuizSetIdx = 0;
    curQuizQuestionIdx = 0;
    renderQuizSetTabs();
    loadCurrentQuizSet();
    renderMasterContents();
    showMasterToast(`'${originLabel}' 북퀴즈 세트가 삭제되었습니다.`);
  } catch (error) {
    showMasterToast("북퀴즈 세트를 삭제하지 못했습니다: " + (error.message || "서버 오류"));
  } finally {
    if (btnDelSet) btnDelSet.disabled = false;
  }
}

function renderQuizTabButtons() {
  const container = document.getElementById("mqTabButtons");
  if (!container) return;

  const badge = document.getElementById("mqQuizCountBadge");
  if (badge) badge.innerText = `총 ${currentQuizQuestions.length}문항 구성됨`;

  container.innerHTML = currentQuizQuestions.map((q, idx) => {
    const isChoice = (q.type || "CHOICE") === "CHOICE";
    const typeIcon = isChoice ? "🎯" : "✍️";
    
    // 미디어 첨부 여부 시각적 뱃지 (이미지: 🖼️, 영상: 🎬)
    let mediaBadge = "";
    if (q.mediaType === "image" && q.mediaUrl) {
      mediaBadge = `<span title="이미지(WebP) 첨부됨" style="margin-left: 3px; font-size: 11px;">🖼️</span>`;
    } else if (q.mediaType === "video" && q.mediaUrl) {
      mediaBadge = `<span title="영상(URL) 첨부됨" style="margin-left: 3px; font-size: 11px;">🎬</span>`;
    }

    return `
      <button type="button" class="quiz-num-pill ${idx === curQuizQuestionIdx ? 'active' : ''}" onclick="switchQuizQuestionItem(${idx})">
        ${typeIcon} ${idx + 1}번 문항${mediaBadge}
      </button>
    `;
  }).join("");

  const btnDel = document.getElementById("btnDeleteQuizQuestion");
  if (btnDel) {
    btnDel.style.display = currentQuizQuestions.length > 1 ? "inline-block" : "none";
  }
}

// ==============================================================
// 북퀴즈 문항 멀티미디어 제어 로직 (모달 기반 첨부: WebP 이미지 & 영상 URL)
// ==============================================================

let curModalMediaType = "image"; // 'image' | 'video'
let curModalMediaData = {
  type: "none",
  url: "",
  name: "",
  caption: "",
  sizeInfo: ""
};

// 미디어 모달 열기
function openQuizMediaModal() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  // 현재 문항의 미디어 정보 복사
  curModalMediaData = {
    type: q.mediaType || "none",
    url: q.mediaUrl || "",
    name: q.mediaName || "",
    caption: q.mediaCaption || "",
    sizeInfo: q.mediaSizeInfo || ""
  };

  curModalMediaType = (curModalMediaData.type === "video") ? "video" : "image";
  switchMediaModalTab(curModalMediaType);

  // 캡션 바인딩
  const cap = document.getElementById("mqModalCaption");
  if (cap) cap.value = curModalMediaData.caption || "";

  // 미리보기 초기화
  if (curModalMediaData.type === "image" && curModalMediaData.url) {
    displayModalImagePreview(curModalMediaData.url, curModalMediaData.name, curModalMediaData.sizeInfo);
  } else {
    displayModalImagePreview("", "", "");
  }

  if (curModalMediaData.type === "video" && curModalMediaData.url) {
    const vInput = document.getElementById("mqModalVideoUrl");
    if (vInput) vInput.value = curModalMediaData.url;
    renderModalVideoPlayer(curModalMediaData.url);
  } else {
    const vInput = document.getElementById("mqModalVideoUrl");
    if (vInput) vInput.value = "";
    renderModalVideoPlayer("");
  }

  $('#quizMediaModal').modal('show');
}

// 모달 내 탭 전환 (이미지 vs 영상)
function switchMediaModalTab(type) {
  curModalMediaType = type;
  const btnImg = document.getElementById("btnMediaTabImage");
  const btnVid = document.getElementById("btnMediaTabVideo");
  const tabImg = document.getElementById("mediaModalImageTab");
  const tabVid = document.getElementById("mediaModalVideoTab");

  if (btnImg && btnVid) {
    btnImg.classList.toggle("active", type === "image");
    btnVid.classList.toggle("active", type === "video");
    if (type === "image") {
      btnImg.style.background = "#e0f2fe";
      btnImg.style.borderColor = "#38bdf8";
      btnVid.style.background = "#fff";
      btnVid.style.borderColor = "var(--border-medium)";
    } else {
      btnVid.style.background = "#fee2e2";
      btnVid.style.borderColor = "#f87171";
      btnImg.style.background = "#fff";
      btnImg.style.borderColor = "var(--border-medium)";
    }
  }
  if (tabImg) tabImg.style.display = (type === "image") ? "block" : "none";
  if (tabVid) tabVid.style.display = (type === "video") ? "block" : "none";
}

// 모달 내 이미지 파일 선택 시 WebP 포맷 자동 변환 압축
function handleModalImageUpload(input) {
  const file = input.files && input.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("이미지 파일(JPG, PNG, GIF 등)만 업로드할 수 있습니다.");
    input.value = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const maxW = 1280;
      let w = img.width;
      let h = img.height;
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);

      let webpDataUrl = "";
      try {
        webpDataUrl = canvas.toDataURL("image/webp", 0.82);
        if (!webpDataUrl.startsWith("data:image/webp")) {
          webpDataUrl = canvas.toDataURL("image/jpeg", 0.82);
        }
      } catch (err) {
        webpDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      }

      const origKb = Math.round(file.size / 1024);
      const webpKb = Math.round((webpDataUrl.length * 0.75) / 1024);
      const savePercent = origKb > 0 ? Math.max(0, Math.round(((origKb - webpKb) / origKb) * 100)) : 0;

      curModalMediaData = {
        type: "image",
        url: webpDataUrl,
        name: file.name,
        sizeInfo: `${origKb}KB ➔ ${webpKb}KB (${savePercent}% 절감)`
      };

      displayModalImagePreview(webpDataUrl, file.name, curModalMediaData.sizeInfo);
      input.value = "";
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function displayModalImagePreview(url, name, sizeInfo) {
  const box = document.getElementById("mqModalImagePreview");
  const img = document.getElementById("mqModalImageImg");
  const info = document.getElementById("mqModalImageInfo");
  const saving = document.getElementById("mqModalImageSaving");
  if (!box || !img) return;

  if (url) {
    img.src = url;
    if (info) info.innerText = name || "문항 이미지";
    if (saving) saving.innerText = sizeInfo || "WebP 압축 완료";
    box.style.display = "block";
  } else {
    box.style.display = "none";
  }
}

function handleModalVideoInput(val) {
  curModalMediaData.type = "video";
  curModalMediaData.url = (val || "").trim();
  curModalMediaData.name = "동영상 자료";
  renderModalVideoPlayer((val || "").trim());
}

function previewModalVideoUrl() {
  const input = document.getElementById("mqModalVideoUrl");
  if (!input) return;
  const val = input.value.trim();
  if (!val) {
    alert("미리보기할 영상 URL(YouTube, Vimeo, MP4 등)을 입력하세요.");
    input.focus();
    return;
  }
  handleModalVideoInput(val);
}

function renderModalVideoPlayer(url) {
  const box = document.getElementById("mqModalVideoPreview");
  const wrap = document.getElementById("mqModalVideoPlayerWrap");
  if (!box || !wrap) return;

  const parsed = parseVideoEmbedUrl(url);
  if (!parsed) {
    box.style.display = "none";
    wrap.innerHTML = "";
    return;
  }

  if (parsed.type === "direct") {
    wrap.innerHTML = `<video src="${parsed.embedUrl}" controls style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain; background: #000;"></video>`;
  } else {
    wrap.innerHTML = `<iframe src="${parsed.embedUrl}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none;"></iframe>`;
  }
  box.style.display = "block";
}

// 비디오 URL 스마트 파싱
function parseVideoEmbedUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  let ytMatch = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    return {
      type: "youtube",
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=0&rel=0`,
      originalUrl: trimmed
    };
  }

  let vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?([0-9]+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      originalUrl: trimmed
    };
  }

  if (/\.(mp4|webm|ogg)($|\?)/i.test(trimmed)) {
    return {
      type: "direct",
      embedUrl: trimmed,
      originalUrl: trimmed
    };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return {
      type: "iframe",
      embedUrl: trimmed,
      originalUrl: trimmed
    };
  }

  return null;
}

// 모달에서 작성한 미디어 적용
function applyModalMedia() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  const caption = document.getElementById("mqModalCaption")?.value || "";

  if (curModalMediaType === "image") {
    if (curModalMediaData.url && curModalMediaData.type === "image") {
      q.mediaType = "image";
      q.mediaUrl = curModalMediaData.url;
      q.mediaName = curModalMediaData.name;
      q.mediaSizeInfo = curModalMediaData.sizeInfo;
      q.mediaCaption = caption;
    }
  } else if (curModalMediaType === "video") {
    const url = document.getElementById("mqModalVideoUrl")?.value.trim() || curModalMediaData.url;
    if (url) {
      q.mediaType = "video";
      q.mediaUrl = url;
      q.mediaName = "동영상 자료";
      q.mediaSizeInfo = "URL 스트리밍";
      q.mediaCaption = caption;
    }
  }

  updateQuizMediaUI();
  renderQuizTabButtons();
  $('#quizMediaModal').modal('hide');
  showMasterToast("문항 멀티미디어 자료가 적용되었습니다.");
}

// 미디어 삭제 (모달 또는 폼에서 호출)
function clearModalMedia() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (q) {
    q.mediaType = "none";
    q.mediaUrl = "";
    q.mediaName = "";
    q.mediaCaption = "";
    q.mediaSizeInfo = "";
  }
  curModalMediaData = { type: "none", url: "", name: "", caption: "", sizeInfo: "" };
  displayModalImagePreview("", "", "");
  renderModalVideoPlayer("");
  const vInput = document.getElementById("mqModalVideoUrl");
  if (vInput) vInput.value = "";
  const cap = document.getElementById("mqModalCaption");
  if (cap) cap.value = "";

  updateQuizMediaUI();
  renderQuizTabButtons();
  $('#quizMediaModal').modal('hide');
  showMasterToast("멀티미디어 자료가 삭제되었습니다.");
}

function removeQuizMedia() {
  clearModalMedia();
}

// 퀴즈 폼 내 미디어 뱃지 및 요약 칩 동기화
function updateQuizMediaUI() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  const badge = document.getElementById("mqMediaBadgeIndicator");
  const badgeText = document.getElementById("mqMediaBadgeIndicatorText");
  const summaryBox = document.getElementById("mqMediaSummaryBox");
  const summaryIcon = document.getElementById("mqMediaSummaryIcon");
  const summaryTitle = document.getElementById("mqMediaSummaryTitle");
  const summaryDesc = document.getElementById("mqMediaSummaryDesc");

  if (!q || !q.mediaType || q.mediaType === "none" || !q.mediaUrl) {
    if (badge) badge.style.display = "none";
    if (summaryBox) summaryBox.style.display = "none";
    return;
  }

  const isImg = q.mediaType === "image";
  if (badge) {
    badge.style.display = "inline-block";
    if (badgeText) badgeText.innerText = isImg ? "이미지 첨부됨" : "영상 첨부됨";
  }
  if (summaryBox) {
    summaryBox.style.display = "flex";
    if (summaryIcon) summaryIcon.innerText = isImg ? "🖼️" : "🎬";
    if (summaryTitle) summaryTitle.innerText = isImg ? (q.mediaName || "WebP 이미지 첨부 완료") : "동영상 첨부 완료";
    if (summaryDesc) summaryDesc.innerText = q.mediaCaption ? `(${q.mediaCaption})` : (q.mediaSizeInfo || "");
  }
}

// ==============================================================
// 객관식 보기 동적 제어 (3~5개, 기본 3개, 하단 추가, 우측 삭제)
// ==============================================================

function getChoicesFromQuestion(q) {
  if (Array.isArray(q.choices) && q.choices.length >= 2) {
    return q.choices.slice(0, 5);
  }
  if (Array.isArray(q.options) && q.options.length >= 2) {
    return q.options.slice(0, 5);
  }
  const list = [q.opt1, q.opt2, q.opt3, q.opt4, q.opt5].filter(x => x !== undefined && x !== "");
  if (list.length < 2) {
    return [q.opt1 || "", q.opt2 || "", q.opt3 || ""];
  }
  return list.slice(0, 5);
}

function syncQuestionChoicesProps(q) {
  const list = q.choices || [];
  q.opt1 = list[0] || "";
  q.opt2 = list[1] || "";
  q.opt3 = list[2] || "";
  q.opt4 = list[3] || "";
  q.opt5 = list[4] || "";
}

function renderDynamicChoices(choices, ans) {
  const container = document.getElementById("mqDynamicChoicesContainer");
  if (!container) return;

  if (!Array.isArray(choices) || choices.length < 2) {
    choices = ["", "", ""];
  }
  if (choices.length > 5) {
    choices = choices.slice(0, 5);
  }

  const circleNums = ["①", "②", "③", "④", "⑤"];
  const currentAns = parseInt(ans || "1", 10);

  container.innerHTML = choices.map((optText, idx) => {
    const num = idx + 1;
    const circle = circleNums[idx] || `${num}`;
    const isChecked = currentAns === num;
    const canDelete = choices.length > 3;
    const rawOptStr = (optText === null || optText === undefined) ? "" : String(optText);
    const isDummy = /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(rawOptStr.trim());
    const cleanVal = isDummy ? "" : rawOptStr;

    return `
      <div class="input-group choice-option-row">
        <div class="input-group-prepend">
          <div class="input-group-text bg-light border-right-0" style="border-radius: 8px 0 0 8px; cursor: pointer;" onclick="onQuizChoiceRadioChanged(${num})">
            <input type="radio" name="mqChoiceCorrect" id="mqRadio${num}" value="${num}" ${isChecked ? 'checked' : ''} onchange="onQuizChoiceRadioChanged(${num})" style="cursor: pointer;">
            <label for="mqRadio${num}" class="mb-0 ml-1 font-weight-bold text-dark" style="font-size: 12.5px; cursor: pointer;">${circle}번</label>
          </div>
        </div>
        <input type="text" class="form-control form-control-beige choice-opt-input" id="mqOpt${num}" data-opt-idx="${idx}" value="${cleanVal.replace(/"/g, '&quot;')}" placeholder="예: ${num}번 선택지 내용을 입력하세요" onfocus="setCurrentQuizTargetInput(this)" oninput="saveCurrentQuizDraft()" style="${canDelete ? 'border-radius: 0;' : 'border-radius: 0 8px 8px 0;'}">
        ${canDelete ? `
        <div class="input-group-append">
          <button type="button" class="btn btn-outline-danger" onclick="deleteQuizChoiceOption(${idx})" title="보기 삭제" style="border-radius: 0 8px 8px 0; font-size: 12px; padding: 0 10px;">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        ` : ''}
      </div>
    `;
  }).join("");

  // 하단 보기 추가 버튼 표시 및 카운트
  const countBadge = document.getElementById("mqChoiceCountBadge");
  if (countBadge) countBadge.innerText = choices.length;

  const addBtn = document.getElementById("btnAddChoiceOption");
  if (addBtn) {
    if (choices.length >= 5) {
      addBtn.disabled = true;
      addBtn.classList.add("disabled");
      addBtn.innerHTML = `<i class="fa-solid fa-check mr-1 text-muted"></i>보기 최대치 도달 (5/5)`;
    } else {
      addBtn.disabled = false;
      addBtn.classList.remove("disabled");
      addBtn.innerHTML = `<i class="fa-solid fa-plus mr-1 text-primary"></i>보기 추가하기 (${choices.length}/5)`;
    }
  }
}

function addQuizChoiceOption() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  saveCurrentQuizDraft();
  let choices = getChoicesFromQuestion(q);
  if (choices.length >= 5) {
    showMasterToast("객관식 보기는 최대 5개까지 지정할 수 있습니다.");
    return;
  }

  choices.push("");
  q.choices = choices;
  syncQuestionChoicesProps(q);

  renderDynamicChoices(choices, q.ans || "1");
  saveCurrentQuizDraft();
  showMasterToast(`보기 ${choices.length}번이 추가되었습니다.`);
}

function deleteQuizChoiceOption(idx) {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  saveCurrentQuizDraft();
  let choices = getChoicesFromQuestion(q);
  if (choices.length <= 3) {
    showMasterToast("객관식 보기는 최소 3개 이상이어야 합니다.");
    return;
  }

  choices.splice(idx, 1);
  q.choices = choices;

  let curAns = parseInt(q.ans || "1", 10);
  if (curAns > choices.length) {
    curAns = choices.length;
    q.ans = String(curAns);
  }
  syncQuestionChoicesProps(q);

  renderDynamicChoices(choices, q.ans);
  saveCurrentQuizDraft();
  showMasterToast("보기가 삭제되었습니다.");
}

function onQuizChoiceRadioChanged(ansNum) {
  const radio = document.getElementById(`mqRadio${ansNum}`);
  if (radio) radio.checked = true;
  saveCurrentQuizDraft();
}

// 문항 폼 로드
function loadCurrentQuizQuestionForm() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  const isChoice = (q.type || "CHOICE") === "CHOICE";

  // 라디오 체크
  if (isChoice) {
    document.getElementById("mqTypeChoice").checked = true;
  } else {
    document.getElementById("mqTypeSubjective").checked = true;
  }

  const titleEl = document.getElementById("mqCurrentQuestionTitle");
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-circle-question text-warning mr-1"></i>문제 ${curQuizQuestionIdx + 1}번 문항 설정 (${isChoice ? '객관식' : '주관식 단답/서술'})`;
  }

  const rawQ = q.question || "";
  const trimmedQ = rawQ.trim();
  const isDummyQ = (trimmedQ === "문제를 입력해주세요" || trimmedQ === "문제를 입력해 주세요" || /^문제\s*\d+\.\s*지문\s*또는\s*문제\s*내용을\s*입력하세요\.?$/.test(trimmedQ));
  document.getElementById("mqQuestionText").value = isDummyQ ? "" : rawQ;
  if (document.getElementById("mqQuizHint")) {
    document.getElementById("mqQuizHint").value = q.hint || "";
  }

  if (isChoice) {
    const subjAnsEl = document.getElementById("mqSubjectiveAns");
    const subjSimEl = document.getElementById("mqSubjectiveSimilar");
    if (subjAnsEl) subjAnsEl.value = "";
    if (subjSimEl) subjSimEl.value = "";
    const choices = getChoicesFromQuestion(q);
    q.choices = choices;
    renderDynamicChoices(choices, q.ans || "1");
  } else {
    document.getElementById("mqSubjectiveAns").value = q.subjectiveAns || "";
    document.getElementById("mqSubjectiveSimilar").value = q.similarAns || "";
  }

  // 미디어 UI 동기화 및 유형 전환 (모든 입력 DOM 동기화 완료 후 실행)
  updateQuizMediaUI();
  onQuizTypeChanged(q.type || "CHOICE");
}

function onQuizTypeChanged(type) {
  const choiceWrap = document.getElementById("mqChoiceFormWrap");
  const subjWrap = document.getElementById("mqSubjectiveFormWrap");
  if (!choiceWrap || !subjWrap) return;

  if (type === "CHOICE") {
    choiceWrap.style.display = "block";
    subjWrap.style.display = "none";
  } else {
    choiceWrap.style.display = "none";
    subjWrap.style.display = "block";
  }

  if (currentQuizQuestions[curQuizQuestionIdx]) {
    currentQuizQuestions[curQuizQuestionIdx].type = type;
  }
  renderQuizTabButtons();
}

function saveCurrentQuizDraft() {
  const q = currentQuizQuestions[curQuizQuestionIdx];
  if (!q) return;

  const qType = document.querySelector('input[name="mqQuestionType"]:checked')?.value || "CHOICE";
  q.type = qType;
  q.question = document.getElementById("mqQuestionText")?.value || "";
  q.hint = document.getElementById("mqQuizHint")?.value || "";

  if (qType === "CHOICE") {
    const choiceInputs = document.querySelectorAll(".choice-opt-input");
    if (choiceInputs.length > 0) {
      const choices = [];
      choiceInputs.forEach(input => choices.push(input.value));
      q.choices = choices;
      syncQuestionChoicesProps(q);
    }
    const checkedRadio = document.querySelector('input[name="mqChoiceCorrect"]:checked');
    q.ans = checkedRadio ? checkedRadio.value : "1";
  } else {
    q.subjectiveAns = document.getElementById("mqSubjectiveAns")?.value || "";
    q.similarAns = document.getElementById("mqSubjectiveSimilar")?.value || "";
  }
}

function switchQuizQuestionItem(idx) {
  saveCurrentQuizDraft();
  curQuizQuestionIdx = idx;
  renderQuizTabButtons();
  loadCurrentQuizQuestionForm();
}

function addNewQuizQuestion() {
  saveCurrentQuizDraft();
  if (currentQuizQuestions.length >= 20) {
    showMasterToast("북퀴즈는 최대 20문항까지 등록할 수 있습니다.");
    return;
  }
  currentQuizQuestions.push(createBlankMasterQuizQuestion());
  curQuizQuestionIdx = currentQuizQuestions.length - 1;
  renderQuizTabButtons();
  loadCurrentQuizQuestionForm();
}

function deleteCurQuizQuestion() {
  if (currentQuizQuestions.length <= 3) {
    showMasterToast("북퀴즈는 최소 3문항 이상 유지되어야 합니다.");
    return;
  }
  currentQuizQuestions.splice(curQuizQuestionIdx, 1);
  if (curQuizQuestionIdx >= currentQuizQuestions.length) {
    curQuizQuestionIdx = currentQuizQuestions.length - 1;
  }
  renderQuizTabButtons();
  loadCurrentQuizQuestionForm();
  showMasterToast("문항이 삭제되었습니다.");
}

// 북퀴즈 문항 세트 유효성 검증 (엑셀 등록 정책과 100% 동일)
function validateMasterQuizQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 3) {
    showMasterToast(`북퀴즈는 최소 3문항 이상 등록되어야 합니다. (현재: ${questions ? questions.length : 0}문항)`);
    return false;
  }
  if (questions.length > 20) {
    showMasterToast(`북퀴즈는 최대 20문항까지 등록 가능합니다. (현재: ${questions.length}문항)`);
    return false;
  }

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const qNum = i + 1;
    const qText = (q.question || "").trim();
    const isDummyQ = (qText === "문제를 입력해주세요" || qText === "문제를 입력해 주세요");

    if (!qText || isDummyQ) {
      showMasterToast(`${qNum}번 문항의 질문 내용을 입력해 주세요.`);
      switchQuizQuestionItem(i);
      setTimeout(() => {
        document.getElementById("mqQuestionText")?.focus();
      }, 100);
      return false;
    }

    const qType = q.type || "CHOICE";
    if (qType === "CHOICE") {
      const choices = (q.choices && Array.isArray(q.choices)) ? q.choices : [q.opt1, q.opt2, q.opt3, q.opt4, q.opt5].filter(x => x !== undefined && x !== "");
      if (choices.length < 3) {
        showMasterToast(`${qNum}번 문항의 객관식 보기는 최소 3개 이상이어야 합니다.`);
        switchQuizQuestionItem(i);
        return false;
      }
      for (let cIdx = 0; cIdx < 3; cIdx++) {
        const cVal = String(choices[cIdx] || "").trim();
        const isDummyOpt = /^[1-5]번\s*선택지를\s*입력해\s*주세요$/.test(cVal);
        if (!cVal || isDummyOpt) {
          showMasterToast(`${qNum}번 문항의 ${cIdx + 1}번 보기를 입력해 주세요. (보기 1~3 필수)`);
          switchQuizQuestionItem(i);
          setTimeout(() => {
            document.getElementById(`mqOpt${cIdx + 1}`)?.focus();
          }, 100);
          return false;
        }
      }

      const ansNum = parseInt(q.ans || "0", 10);
      if (isNaN(ansNum) || ansNum < 1 || ansNum > choices.length) {
        showMasterToast(`${qNum}번 문항의 정답을 선택해 주세요.`);
        switchQuizQuestionItem(i);
        return false;
      }
      const ansChoiceText = String(choices[ansNum - 1] || "").trim();
      if (!ansChoiceText) {
        showMasterToast(`${qNum}번 문항에서 선택된 정답(${ansNum}번)의 보기 내용이 비어있습니다.`);
        switchQuizQuestionItem(i);
        return false;
      }
    } else if (qType === "SUBJECTIVE") {
      const subjAns = (q.subjectiveAns || "").trim();
      if (!subjAns) {
        showMasterToast(`${qNum}번 문항의 주관식 정답을 입력해 주세요.`);
        switchQuizQuestionItem(i);
        setTimeout(() => {
          document.getElementById("mqSubjectiveAns")?.focus();
        }, 100);
        return false;
      }
    }
  }

  return true;
}

function isMasterQuizServerMode() {
  return Boolean(window.NanoPortal && (NanoPortal.remote || window.NANO_SERVER_DATA) && typeof NanoPortal.api === 'function');
}

function buildMasterQuizApiPayload(questions) {
  // 객관식(빈 보기 제거) 및 주관식(유사답안/힌트) 모두 /api/content?action=quiz 스키마로 정규화
  return (Array.isArray(questions) ? questions : []).map(q => {
    const qType = (q.type || 'CHOICE') === 'SUBJECTIVE' ? 'SUBJECTIVE' : 'CHOICE';
    const hint = String(q.hint || '').trim();
    if (qType === 'SUBJECTIVE') {
      const subjectiveVal = (q.subjectiveAns !== undefined && q.subjectiveAns !== '')
        ? q.subjectiveAns
        : (q.ans || '');
      const similarRaw = q.similarAns || (Array.isArray(q.similarAnswers) ? q.similarAnswers.join(', ') : '') || '';
      return {
        type: 'SUBJECTIVE',
        question: String(q.question || '').trim(),
        answer: String(subjectiveVal || '').trim(),
        similarAns: String(similarRaw || '').trim(),
        hint
      };
    }
    const options = getChoicesFromQuestion(q)
      .map(opt => String(opt || '').trim())
      .filter(Boolean);
    return {
      type: 'CHOICE',
      question: String(q.question || '').trim(),
      options,
      answer: String(q.ans || '1').trim(),
      hint
    };
  });
}

function canQuickPersistMasterQuiz(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 100) return false;
  return buildMasterQuizApiPayload(questions).every(item => {
    if (!item.question || item.question === '문제를 입력해주세요' || item.question === '문제를 입력해 주세요') {
      return false;
    }
    if (item.type === 'SUBJECTIVE') {
      return Boolean(item.answer);
    }
    const ansNum = Number(item.answer);
    return item.options.length >= 2 && item.options.length <= 5 && Number.isInteger(ansNum) && ansNum >= 1 && ansNum <= item.options.length;
  });
}

async function persistMasterQuizToServer(book, curSet, targetIsPublic, questions) {
  const targetBookId = book.serverId || book.id || book.bookNo || curQuizTargetBookId;
  const payloadQuestions = buildMasterQuizApiPayload(questions);
  const saveRes = await NanoPortal.api('/api/content?action=quiz', {
    bookId: targetBookId,
    seq: Number.isInteger(curSet.seq) ? curSet.seq : undefined,
    revision: Number.isInteger(curSet.revision) ? curSet.revision : 0,
    isPublic: targetIsPublic,
    questions: payloadQuestions
  });
  const savedSeq = (saveRes && Number.isInteger(saveRes.seq))
    ? saveRes.seq
    : (Number.isInteger(curSet.seq) ? curSet.seq : null);

  const refreshed = await NanoPortal.api('/api/portal?action=quiz&bookId=' + encodeURIComponent(targetBookId));
  if (refreshed && Array.isArray(refreshed.quizSets) && refreshed.quizSets.length > 0) {
    book.quizSets = refreshed.quizSets;
    book._quizLoadedFromServer = true;
    if (!window.MIGRATED_QUIZZES) window.MIGRATED_QUIZZES = {};
    window.MIGRATED_QUIZZES[book.id] = refreshed.quizSets;
    if (book.bookNo) window.MIGRATED_QUIZZES[book.bookNo] = refreshed.quizSets;
    if (book.serverId) window.MIGRATED_QUIZZES[book.serverId] = refreshed.quizSets;
  } else {
    curSet.isPublic = targetIsPublic;
    curSet.questions = JSON.parse(JSON.stringify(questions));
  }

  const savedIdx = book.quizSets.findIndex(s => savedSeq !== null && s.seq === savedSeq);
  if (savedIdx >= 0) {
    curQuizSetIdx = savedIdx;
  }
  const savedSet = book.quizSets[curQuizSetIdx] || book.quizSets[0] || curSet;
  const primarySet = book.quizSets[0] || savedSet;
  const primaryQuestions = Array.isArray(primarySet.questions) ? primarySet.questions : questions;

  // 기본 목록 표시용 하위 호환 및 세트 수 동기화
  book.quizList = JSON.parse(JSON.stringify(primaryQuestions));
  book.quizzes = primaryQuestions.length;
  book.quizCount = book.quizSets.reduce((n, s) => n + (Array.isArray(s.questions) ? s.questions.length : 0), 0);
  book.quizSetCount = typeof countValidMasterQuizSets === 'function'
    ? countValidMasterQuizSets(book.quizSets)
    : book.quizSets.filter(s => s && Array.isArray(s.questions) && s.questions.length > 0).length;
  book.hasQuiz = book.quizSetCount > 0;

  if (window.ContentSharing && typeof ContentSharing.refresh === 'function') {
    try { ContentSharing.refresh(); } catch (_e) {}
  }
  return savedSet;
}

async function handleSaveMasterQuizOnly() {
  saveCurrentQuizDraft();

  if (!validateMasterQuizQuestions(currentQuizQuestions)) {
    return;
  }

  const book = masterBooks.find(b => b.id === curQuizTargetBookId);
  if (!book || !book.quizSets[curQuizSetIdx]) return;

  const curSet = book.quizSets[curQuizSetIdx];
  // 모달 상단 라디오 상태를 기준으로 공개/비공개 여부 확정
  const checkedPublic = document.querySelector('input[name="mqSetIsPublic"]:checked');
  if (checkedPublic && (checkedPublic.value === 'Y' || checkedPublic.value === 'N')) {
    curSet.isPublic = checkedPublic.value;
  }
  const targetIsPublic = curSet.isPublic === 'N' ? 'N' : 'Y';
  curSet.isPublic = targetIsPublic;

  let savedSet = curSet;

  if (isMasterQuizServerMode()) {
    if (!canMasterManageQuizSet(curSet)) {
      showMasterToast('타 브랜드(또는 가맹 학원)에서 출제한 북퀴즈 세트는 덮어쓸 수 없습니다. [새 북퀴즈 추가]를 이용해 주세요.');
      return;
    }

    const saveBtn = document.querySelector('#masterQuizModal button[onclick*="handleSaveMasterQuizOnly"]');
    const origBtnHtml = saveBtn ? saveBtn.innerHTML : '';
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>저장 중...';
    }
    try {
      savedSet = await persistMasterQuizToServer(book, curSet, targetIsPublic, currentQuizQuestions);
    } catch (error) {
      showMasterToast('북퀴즈를 저장하지 못했습니다: ' + (error.message || '서버 오류'));
      return;
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = origBtnHtml;
      }
    }
  } else {
    curSet.questions = JSON.parse(JSON.stringify(currentQuizQuestions));
    const primarySet = book.quizSets[0] || savedSet;
    const primaryQuestions = Array.isArray(primarySet.questions) ? primarySet.questions : currentQuizQuestions;
    book.quizList = JSON.parse(JSON.stringify(primaryQuestions));
    book.quizzes = primaryQuestions.length;
    book.quizCount = book.quizSets.reduce((n, s) => n + (Array.isArray(s.questions) ? s.questions.length : 0), 0);
    book.quizSetCount = typeof countValidMasterQuizSets === 'function'
      ? countValidMasterQuizSets(book.quizSets)
      : book.quizSets.filter(s => s && Array.isArray(s.questions) && s.questions.length > 0).length;
    book.hasQuiz = book.quizSetCount > 0;
    if (window.ContentSharing && typeof ContentSharing.refresh === 'function') {
      try { ContentSharing.refresh(); } catch (_e) {}
    }
  }

  showMasterToast(`'${book.title}' [${savedSet.authorName || curSet.authorName}] 북퀴즈(${currentQuizQuestions.length}문항 · ${targetIsPublic === 'N' ? '비공개' : '전체 공개'}) 저장이 완료되었습니다!`);
  $('#masterQuizModal').modal('hide');
  renderMasterContents();
}

// ==============================================================
// 시리즈명 자동완성 추천 (타이핑 시 등록 권수 표시 드롭박스)
// ==============================================================
function handleSeriesInput(val) {
  const container = document.getElementById("mbSeriesSuggestions");
  if (!container) return;

  const isSingle = document.getElementById("mbAddIsSingle")?.checked;
  if (isSingle) {
    container.style.display = "none";
    return;
  }

  // 등록되어 있는 시리즈 통계 집계
  const seriesMap = {};
  if (typeof masterBooks !== "undefined" && Array.isArray(masterBooks)) {
    masterBooks.forEach(b => {
      if (b.series && b.series.trim() && b.series !== "단권") {
        const s = b.series.trim();
        seriesMap[s] = (seriesMap[s] || 0) + 1;
      }
    });
  }

  const query = (val || "").trim().toLowerCase();
  const matched = Object.keys(seriesMap).filter(s => {
    if (!query) return true; // 포커스 시 전체 등록 시리즈 추천
    return s.toLowerCase().includes(query);
  });

  if (matched.length === 0) {
    if (query) {
      container.innerHTML = `
        <div class="p-2.5 text-muted text-center" style="font-size: 12px;">
          <i class="fa-solid fa-circle-info mr-1"></i>'<strong>${val}</strong>' 신규 시리즈로 자동 등록됩니다.
        </div>
      `;
      container.style.display = "block";
    } else {
      container.style.display = "none";
    }
    return;
  }

  container.innerHTML = `
    <div class="p-1.5 px-2 bg-light border-bottom text-muted font-weight-bold d-flex justify-content-between align-items-center" style="font-size: 11px;">
      <span><i class="fa-solid fa-bookmark text-warning mr-1"></i>등록된 시리즈 추천 (${matched.length}개)</span>
      <span style="cursor: pointer;" onclick="document.getElementById('mbSeriesSuggestions').style.display='none'"><i class="fa-solid fa-xmark"></i></span>
    </div>
  ` + matched.map(s => `
    <div class="series-suggestion-item p-2 px-3 border-bottom d-flex justify-content-between align-items-center" style="cursor: pointer; transition: background 0.15s ease;" onmouseover="this.style.background='#f8f5f0'" onmouseout="this.style.background='#fff'" onclick="selectSeriesSuggestion('${s.replace(/'/g, "\\'")}')">
      <span class="font-weight-bold text-dark" style="font-size: 12.5px;"><i class="fa-solid fa-book-bookmark text-primary mr-1.5"></i>${s}</span>
      <span class="badge badge-pill badge-primary font-weight-bold" style="font-size: 11px;">${seriesMap[s]}권 등록됨</span>
    </div>
  `).join("");

  container.style.display = "block";
}

function selectSeriesSuggestion(seriesName) {
  const input = document.getElementById("mbAddSeries");
  if (input) {
    input.value = seriesName;
  }
  const singleChk = document.getElementById("mbAddIsSingle");
  if (singleChk) {
    singleChk.checked = false;
  }
  const container = document.getElementById("mbSeriesSuggestions");
  if (container) {
    container.style.display = "none";
  }
}

// 윈도우 클릭 시 자동완성 닫기
document.addEventListener("click", (e) => {
  const container = document.getElementById("mbSeriesSuggestions");
  const input = document.getElementById("mbAddSeries");
  if (container && input && !container.contains(e.target) && e.target !== input) {
    container.style.display = "none";
  }
});

// ==============================================================
// 엑셀 대량 도서 등록 모달 & 샘플 다운로드 & 업로드
// ==============================================================
function openExcelUploadModal() {
  const nameEl = document.getElementById("masterBookExcelFileName");
  if (nameEl) nameEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
  const fileInp = document.getElementById("masterBookExcelFileInput");
  if (fileInp) fileInp.value = "";
  $("#masterBookExcelModal").modal("show");
}

// 권장 학년 코드/텍스트 표준 변환 헬퍼 (a:유치부, 1~6:초1~6, 7~9:중1~3, b:중등)
function normalizeGradeInput(raw) {
  if (!raw) return "초등 1학년";
  let s = String(raw).trim().toLowerCase().replace(/["']/g, "");

  // 1. 단일 코드 매핑
  if (s === "a" || s === "0") return "유치부";
  if (s === "1") return "초등 1학년";
  if (s === "2") return "초등 2학년";
  if (s === "3") return "초등 3학년";
  if (s === "4") return "초등 4학년";
  if (s === "5") return "초등 5학년";
  if (s === "6") return "초등 6학년";
  if (s === "7") return "중등 1학년";
  if (s === "8") return "중등 2학년";
  if (s === "9") return "중등 3학년";
  if (s === "b") return "중등";

  // 2. 한글 표기 유연 매핑
  if (s.includes("미취학") || s.includes("유치")) return "유치부";
  if (s.includes("초1") || s.includes("초등 1") || s.includes("초등1")) return "초등 1학년";
  if (s.includes("초2") || s.includes("초등 2") || s.includes("초등2")) return "초등 2학년";
  if (s.includes("초3") || s.includes("초등 3") || s.includes("초등3")) return "초등 3학년";
  if (s.includes("초4") || s.includes("초등 4") || s.includes("초등4")) return "초등 4학년";
  if (s.includes("초5") || s.includes("초등 5") || s.includes("초등5")) return "초등 5학년";
  if (s.includes("초6") || s.includes("초등 6") || s.includes("초등6")) return "초등 6학년";
  if (s.includes("중1") || s.includes("중등 1") || s.includes("중등1") || s.includes("중학 1")) return "중등 1학년";
  if (s.includes("중2") || s.includes("중등 2") || s.includes("중등2") || s.includes("중학 2")) return "중등 2학년";
  if (s.includes("중3") || s.includes("중등 3") || s.includes("중등3") || s.includes("중학 3")) return "중등 3학년";
  if (s.includes("중등") || s.includes("중학교")) return "중등";
  if (s.includes("고등") || s.includes("고등학교")) return "고등";

  return null;
}

// 카테고리 1 검증 및 정규화 (A: 소설, B: 인물 이야기, C: 비문학/정보글)
function validateAndNormalizeCat1(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase().replace(/["']/g, "");

  if (s === "A" || s === "소설") return "소설";
  if (s === "B" || s.includes("인물")) return "인물 이야기 (위인)";
  if (s === "C" || s.includes("비문학") || s.includes("정보글")) return "비문학/정보글";

  return null;
}

// 카테고리 2 검증 및 정규화 (K: 국내서, F: 외서, N: 구분 없음)
function validateAndNormalizeCat2(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase().replace(/["']/g, "");

  if (s === "K" || s.includes("국내")) return "국내서";
  if (s === "F" || s.includes("외서") || s.includes("해외")) return "외서";
  if (s === "N" || s.includes("구분") || s.includes("기타") || s === "-") return "구분 없음";

  return null;
}

// ISBN 정제 헬퍼 (지수 표기 9.78E+12 복원 및 엑셀 수식 ="..." 제거)
function sanitizeIsbnString(raw) {
  if (!raw) return "";
  let s = String(raw).trim().replace(/["']/g, "").replace(/^=/, "").trim().replace(/["']/g, "");

  // 엑셀 지수 표기(9.78E+12) 감지 시 정수 문자열로 복원
  if (/^[0-9.]+[eE]\+[0-9]+$/i.test(s)) {
    try {
      s = BigInt(Math.round(Number(s))).toString();
    } catch(e) {
      try {
        s = Number(s).toLocaleString('fullwide', { useGrouping: false });
      } catch(e2) {}
    }
  }
  // 하이픈, 특수기호 제거 후 숫자만 추출
  return s.replace(/[^0-9]/g, "");
}

// CSV 1행 파서
function parseCSVRow(text) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

// 생각 담기 7대 표준 제시문 목록
const THINK_PROMPTS_7_PRESETS = [
  "주인공이 옆에 있다면 하고 싶은 이야기를 적어주세요.", // 1
  "이 책을 읽고 가장 많이 떠오른 내 주변의 사람은 누구이며 그 이유는 무엇인가요?", // 2
  "이야기는 끝났지만, 그 이후 어떤 일이 벌어졌는 지 상상해서 이야기를 만들어주세요.", // 3
  "기억나는 장면이나 문장을 적어보세요.", // 4
  "이 책에서 얻은 교훈이 있다면?", // 5
  "가장 기억에 남는 등장인물은 누구이며 그 이유는 무엇인가요?", // 6
  "이 책을 친구에게 추천한다면, 뭐라고 소개하고 싶은가요?" // 7
];

// 새로운 표준 도서 등록 서식(XLSX) 다운로드
function downloadBookExcelTemplate() {
  const fileName = "나노의책장_개편_책등록_양식_v1.xlsx";
  const filePath = "resources/" + encodeURIComponent(fileName);

  fetch(filePath)
    .then(res => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    })
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    })
    .catch(() => {
      const a = document.createElement("a");
      a.href = filePath;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

  if (typeof showMasterToast === "function") {
    showMasterToast(`표준 도서 등록 엑셀 양식(${fileName}) 다운로드가 시작되었습니다.`);
  }
}

function handleMasterBookExcelFileSelect(input) {
  if (input.files && input.files[0]) {
    selectedMasterBookExcelFile = input.files[0];
    const el = document.getElementById("masterBookExcelFileName");
    if (el) el.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-file-excel mr-1"></i>${input.files[0].name} (${Math.round(input.files[0].size / 1024)}KB)</span>`;
  }
}

// 카카오 API에 저자 배열이 비어 있는 신간 도서용 서버 보조 저자 조회 헬퍼 (Yes24/알라딘 → 역자 순 폴백)
async function resolveMissingIsbnAuthor(isbn, doc) {
  if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.lookupIsbnAuthor === "function") {
    try {
      const fallback = await NanoPortal.lookupIsbnAuthor(isbn);
      if (fallback && typeof fallback.author === "string" && fallback.author.trim()) {
        return fallback.author.trim();
      }
    } catch (_) {}
  }
  if (doc && Array.isArray(doc.translators) && doc.translators.length > 0) {
    return doc.translators.join(", ");
  }
  return "";
}

// 카카오 도서 검색 비동기 헬퍼 (대량 등록 전용)
async function fetchKakaoBookMetadata(isbn) {
  if (!isbn) return null;
  const kakaoApiKey = "11d75cc8189f15ddf547b5538827d04d";
  const apiUrl = `https://dapi.kakao.com/v3/search/book?target=isbn&query=${encodeURIComponent(isbn)}`;
  try {
    const res = await fetch(apiUrl, {
      method: "GET",
      headers: { "Authorization": `KakaoAK ${kakaoApiKey}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && Array.isArray(data.documents) && data.documents.length > 0) {
      const doc = data.documents[0];
      const hasAuthors = Array.isArray(doc.authors) ? doc.authors.some(a => String(a || "").trim()) : Boolean(String(doc.authors || "").trim());
      if (!hasAuthors) {
        const fallbackAuthor = await resolveMissingIsbnAuthor(isbn, doc);
        if (fallbackAuthor) doc.authors = [fallbackAuthor];
      }
      return doc;
    }
  } catch (err) {
    console.warn("Kakao book fetch failed for ISBN " + isbn, err);
  }
  return null;
}

// 생각 담기 코드(1~7, 0, 직접입력) 해석 헬퍼
function resolveThinkInsertValue(rawVal) {
  if (!rawVal) return "";
  const s = String(rawVal).trim();
  if (s === "0" || s === "없음" || s.toUpperCase() === "NONE") {
    return "";
  }
  const codeNum = parseInt(s, 10);
  if (!isNaN(codeNum) && codeNum >= 1 && codeNum <= 7) {
    return THINK_PROMPTS_7_PRESETS[codeNum - 1];
  }
  return s; // 직접 입력한 문자열 그대로 보존
}

// 업로드된 파일(.xlsx, .xls, .csv)을 2차원 배열로 안전하게 파싱 (입력 시트 우선)
function parseMasterSpreadsheetFile(file) {
  return new Promise((resolve, reject) => {
    const ext = String(file.name || '').split('.').pop().toLowerCase();
    const reader = new FileReader();

    if (ext === 'csv') {
      reader.onload = e => {
        try {
          if (typeof XLSX !== 'undefined') {
            const wb = XLSX.read(e.target.result, { type: 'string' });
            const sheetName = wb.SheetNames.find(n => n.trim() === '입력') || wb.SheetNames[0];
            const ws = wb.Sheets[sheetName];
            resolve(XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }));
          } else {
            const lines = e.target.result.split(/\r?\n/).filter(l => l.trim().length > 0);
            resolve(lines.map(line => parseCSVRow(line)));
          }
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsText(file, 'UTF-8');
    } else if (ext === 'xlsx' || ext === 'xls') {
      if (typeof XLSX === 'undefined') {
        reject(new Error('엑셀 파싱 라이브러리(SheetJS)가 아직 로드되지 않았습니다. 잠시 후 다시 시도해주세요.'));
        return;
      }
      reader.onload = e => {
        try {
          const data = new Uint8Array(e.target.result);
          const wb = XLSX.read(data, { type: 'array' });
          // 시트가 두 개 있는데, '입력' 시트만 읽음
          const targetSheetName = wb.SheetNames.find(n => n.trim() === '입력') || wb.SheetNames[0];
          const ws = wb.Sheets[targetSheetName];
          if (!ws) {
            reject(new Error("엑셀 파일 내에서 '입력' 시트를 찾을 수 없습니다."));
            return;
          }
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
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

// 유효한 주제분류태그 검증 헬퍼 ('참고' 시트 및 시스템 테마 기준)
function isAllowedMasterTheme(rawTheme) {
  if (!rawTheme) return false;
  const clean = String(rawTheme).replace(/^#/, '').trim().toLowerCase();
  if (!clean) return false;

  const validThemeList = [
    '인간', '생활', '자연', '생물', '기술', '과학', '역사', '이야기',
    '건강', '음식', '요리', '학습', '수학', '기타', '사회', '철학', '예술', '문화', '환경', '감정'
  ];
  if (validThemeList.some(t => t.toLowerCase() === clean)) return true;

  const activeThemes = (typeof themeList !== 'undefined' && Array.isArray(themeList)) ? themeList :
    ((typeof window !== 'undefined' && Array.isArray(window.NANO_SERVER_THEMES)) ? window.NANO_SERVER_THEMES : []);
  for (let i = 0; i < activeThemes.length; i++) {
    const th = activeThemes[i];
    if (!th) continue;
    const tTitle = String(th.title || '').replace(/^#/, '').trim().toLowerCase();
    const tTag = String(th.tag || '').replace(/^#/, '').trim().toLowerCase();
    if (tTitle === clean || tTag === clean) return true;
  }
  return false;
}

// 이미 등록된 ISBN인지 확인하는 헬퍼
function findExistingMasterBookByIsbn(cleanIsbn) {
  if (!cleanIsbn) return null;
  if (typeof masterBooks !== 'undefined' && Array.isArray(masterBooks)) {
    const found = masterBooks.find(b => b && b.isbn && sanitizeIsbnString(b.isbn) === cleanIsbn);
    if (found) return found;
  }
  if (typeof window !== 'undefined' && Array.isArray(window.MIGRATED_BOOKS)) {
    const found2 = window.MIGRATED_BOOKS.find(b => b && b.isbn && sanitizeIsbnString(b.isbn) === cleanIsbn);
    if (found2) return found2;
  }
  return null;
}

var selectedMasterBookExcelFile = null;
var selectedMasterQuizExcelFile = null;

// 마스터 엑셀 드래그 앤 드롭 영역 호버/이탈 시각 피드백 공통 헬퍼
function handleMasterExcelDragOver(e, zoneEl, activeBorderColor, activeBgColor) {
  e.preventDefault();
  e.stopPropagation();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  if (zoneEl) {
    zoneEl.style.borderColor = activeBorderColor || "#16a34a";
    zoneEl.style.backgroundColor = activeBgColor || "#f0fdf4";
  }
}

function handleMasterExcelDragLeave(e, zoneEl, defaultBorderColor, defaultBgColor) {
  e.preventDefault();
  e.stopPropagation();
  if (zoneEl) {
    zoneEl.style.borderColor = defaultBorderColor || "var(--border-medium)";
    zoneEl.style.backgroundColor = defaultBgColor || "#ffffff";
  }
}

function handleMasterBookExcelFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  const zoneEl = document.getElementById("masterBookExcelDropZone") || e.currentTarget;
  if (zoneEl) {
    zoneEl.style.borderColor = "var(--border-medium)";
    zoneEl.style.backgroundColor = "#ffffff";
  }
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
    const droppedFile = e.dataTransfer.files[0];
    const ext = String(droppedFile.name || "").split(".").pop().toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(ext)) {
      alert("지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.");
      return;
    }
    selectedMasterBookExcelFile = droppedFile;
    const fileInput = document.getElementById("masterBookExcelFileInput");
    if (fileInput) {
      try {
        const dt = new DataTransfer();
        dt.items.add(droppedFile);
        fileInput.files = dt.files;
      } catch (err) {}
    }
    const el = document.getElementById("masterBookExcelFileName");
    if (el) {
      el.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-file-excel mr-1"></i>${droppedFile.name} (${Math.max(1, Math.round(droppedFile.size / 1024))}KB)</span>`;
    }
  }
}

function handleMasterQuizExcelFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  const zoneEl = document.getElementById("masterQuizExcelDropZone") || e.currentTarget;
  if (zoneEl) {
    zoneEl.style.borderColor = "#f59e0b";
    zoneEl.style.backgroundColor = "#fffdfa";
  }
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
    const droppedFile = e.dataTransfer.files[0];
    const ext = String(droppedFile.name || "").split(".").pop().toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(ext)) {
      alert("지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.");
      return;
    }
    selectedMasterQuizExcelFile = droppedFile;
    const fileInput = document.getElementById("masterQuizExcelFileInput");
    if (fileInput) {
      try {
        const dt = new DataTransfer();
        dt.items.add(droppedFile);
        fileInput.files = dt.files;
      } catch (err) {}
    }
    const el = document.getElementById("masterQuizExcelFileName");
    if (el) {
      el.innerHTML = `<span class="text-warning font-weight-bold" style="color: #d97706 !important;"><i class="fa-solid fa-file-excel mr-1"></i>${droppedFile.name} (${Math.max(1, Math.round(droppedFile.size / 1024))}KB)</span>`;
    }
  }
}

// 마스터 대량 등록용 도서 관리 코드 자동 채번 ([Cat2][Cat1][Grade][5자리순번])
function generateNextMasterBookCode(cat1Val, cat2Val, gradeVal, reservedSet) {
  let c2Code = "K";
  const c2Str = String(cat2Val || "국내서");
  if (c2Str.includes("외서") || c2Str === "F") c2Code = "F";
  else if (c2Str.includes("구분") || c2Str === "N") c2Code = "N";

  let c1Code = "A";
  const c1Str = String(cat1Val || "소설");
  if (c1Str.includes("인물") || c1Str.includes("위인") || c1Str === "B") c1Code = "B";
  else if (c1Str.includes("비문학") || c1Str.includes("정보") || c1Str === "C") c1Code = "C";

  let gCode = "3";
  const gStr = String(gradeVal || "초등 3학년");
  if (gStr.includes("유치") || gStr.includes("유아") || gStr.includes("미취학") || gStr === "0") gCode = "0";
  else if (gStr.includes("1학년") && !gStr.includes("중등")) gCode = "1";
  else if (gStr.includes("2학년") && !gStr.includes("중등")) gCode = "2";
  else if (gStr.includes("3학년") && !gStr.includes("중등")) gCode = "3";
  else if (gStr.includes("4학년")) gCode = "4";
  else if (gStr.includes("5학년")) gCode = "5";
  else if (gStr.includes("6학년")) gCode = "6";
  else if (gStr.includes("중등 1학년") || gStr.includes("중1")) gCode = "7";
  else if (gStr.includes("중등 2학년") || gStr.includes("중2")) gCode = "8";
  else if (gStr.includes("중등 3학년") || gStr.includes("중3")) gCode = "9";
  else {
    const m = gStr.match(/\d/);
    if (m) gCode = m[0];
  }

  const prefix = `${c2Code}${c1Code}${gCode}`;
  let maxSeq = 0;
  const checkCode = code => {
    if (!code || typeof code !== "string") return;
    if (code.startsWith(prefix)) {
      const num = parseInt(code.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  };
  if (Array.isArray(masterBooks)) {
    masterBooks.forEach(b => {
      if (b) {
        checkCode(b.id);
        checkCode(b.bookNo);
      }
    });
  }
  if (reservedSet) {
    reservedSet.forEach(checkCode);
  }
  const candidate = `${prefix}${String(maxSeq + 1).padStart(5, "0")}`;
  if (reservedSet) reservedSet.add(candidate);
  return candidate;
}

// 엑셀 도서 등록 시 '나노시트' 컬럼에 입력된 파일명(확장자 포함)이 R2 서버에 존재하는지 일괄 조회하는 헬퍼
async function resolveMasterNanoSheetFiles(fileNames) {
  const unique = Array.from(
    new Set(
      (Array.isArray(fileNames) ? fileNames : [])
        .map(n => String(n || "").trim())
        .filter(n => n && n !== "-" && n !== "0" && n !== "없음")
    )
  );
  const resolvedMap = {};
  if (unique.length === 0) return resolvedMap;

  // 1) 서버 API(/api/files resolve-sheets)를 통한 R2 버킷 실시간 조회
  try {
    let apiRes = null;
    if (typeof window !== "undefined" && window.NanoPortal && typeof NanoPortal.api === "function") {
      apiRes = await NanoPortal.api(
        "/api/files",
        {
          scope: "media",
          operation: "resolve-sheets",
          fileNames: unique
        },
        20000
      );
    } else if (typeof fetch === "function") {
      const resp = await fetch("/api/files", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "media", operation: "resolve-sheets", fileNames: unique })
      });
      if (resp.ok) apiRes = await resp.json();
    }
    if (apiRes && apiRes.items) {
      Object.keys(apiRes.items).forEach(k => {
        if (apiRes.items[k] && apiRes.items[k].exists && apiRes.items[k].publicUrl) {
          resolvedMap[k] = apiRes.items[k].publicUrl;
        }
      });
    }
  } catch (e) {
    console.warn("[resolveMasterNanoSheetFiles] /api/files R2 조회 폴백:", e);
  }

  // 2) 미확인 항목에 대해 AVAILABLE_SHEETS 및 R2 공개 CDN HEAD 요청 폴백 확인
  const availSet = new Set(
    typeof window !== "undefined" && Array.isArray(window.AVAILABLE_SHEETS)
      ? window.AVAILABLE_SHEETS.map(s => String(s || "").trim())
      : []
  );

  for (let i = 0; i < unique.length; i++) {
    const rawName = unique[i];
    if (resolvedMap[rawName]) continue;
    const cleanInput = rawName.replace(/^\/+/, "").trim();
    const baseName = (cleanInput.split("/").pop() || cleanInput).trim();
    if (!baseName || !/\.[A-Za-z0-9]{2,5}$/.test(baseName)) continue;

    if (availSet.has(baseName)) {
      resolvedMap[rawName] = "https://media.nanosbook.co.kr/upload/book/" + encodeURIComponent(baseName);
      continue;
    }

    if (typeof fetch === "function") {
      const candidateUrls = [
        "https://media.nanosbook.co.kr/upload/book/" + encodeURIComponent(baseName),
        "https://media.nanosbook.co.kr/" + encodeURIComponent(baseName),
        "upload/book/" + encodeURIComponent(baseName)
      ];
      for (let c = 0; c < candidateUrls.length; c++) {
        try {
          const headResp = await fetch(candidateUrls[c], { method: "HEAD", cache: "no-store" });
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

async function handleMasterBookExcelUpload() {
  const fileInput = document.getElementById("masterBookExcelFileInput");
  const file = selectedMasterBookExcelFile || (fileInput && fileInput.files && fileInput.files[0]) || null;
  if (!file) {
    alert("업로드할 엑셀/CSV 파일을 먼저 선택해주세요.");
    return;
  }

  const fileName = file.name;
  const progressEl = document.getElementById("masterBookExcelFileName");

  try {
    const rawRows = await parseMasterSpreadsheetFile(file);
    if (!rawRows || rawRows.length < 2) {
      alert("등록할 도서 데이터 행이 존재하지 않습니다. (헤더만 있거나 빈 파일)");
      return;
    }

    // 헤더 행 및 데이터 시작 행 감지
    // 1행이랑, 2행은 컬럼이랑 설명이고 실제 값은 3행부터 들어가 있음 (신규 양식: headerRow = index 1, startRow = index 2)
    let headerRowIndex = 1;
    let startRowIndex = 2;

    const row0Str = (rawRows[0] || []).map(c => String(c || '').toLowerCase()).join(',');
    const row1Str = (rawRows[1] || []).map(c => String(c || '').toLowerCase()).join(',');

    if (row1Str.includes('isbn')) {
      headerRowIndex = 1;
      startRowIndex = 2; // 3행부터 시작
    } else if (row0Str.includes('isbn')) {
      headerRowIndex = 0;
      startRowIndex = 1; // 1행 헤더 양식인 경우 2행부터
    }

    const headerRow = rawRows[headerRowIndex] || [];
    const colMap = {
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

    headerRow.forEach((h, idx) => {
      const text = String(h || '').replace(/[\s_\-()（）[\]/]/g, '').toLowerCase();
      if (text.includes('isbn')) colMap.isbn = idx;
      else if (text.includes('주제분류') || text.includes('주제명')) colMap.theme = idx;
      else if (text.includes('세부태그1')) colMap.detail1 = idx;
      else if (text.includes('세부태그2')) colMap.detail2 = idx;
      else if (text.includes('세부태그3')) colMap.detail3 = idx;
      else if (text.includes('세부태그4')) colMap.detail4 = idx;
      else if (text.includes('세부태그5')) colMap.detail5 = idx;
      else if (text.includes('어워드') || text.includes('추천')) colMap.awards = idx;
      else if (text.includes('생각꺼내기')) colMap.thinkExtract = idx;
      else if (text.includes('생각담기')) colMap.thinkInsert = idx;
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

    const parsedRows = [];
    const validationErrors = [];
    const seenIsbnInFile = new Set();

    for (let i = startRowIndex; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = i + 1; // 1-based 사용자 표시용 행 번호

      const rawIsbn = String(row[colMap.isbn] ?? '').trim();
      const rawTheme = String(row[colMap.theme] ?? '').trim();
      const detail1 = String(row[colMap.detail1] ?? '').trim();
      const detail2 = String(row[colMap.detail2] ?? '').trim();
      const detail3 = String(row[colMap.detail3] ?? '').trim();
      const detail4 = String(row[colMap.detail4] ?? '').trim();
      const detail5 = String(row[colMap.detail5] ?? '').trim();
      const awards = String(row[colMap.awards] ?? '').trim();
      const thinkExtract = String(row[colMap.thinkExtract] ?? '').trim();
      const rawThinkInsert = String(row[colMap.thinkInsert] ?? '').trim();

      // '순번', '책 제목' 컬럼은 무시하며, 읽는 대상 컬럼이 전부 비어있는 템플릿 빈 행은 skip
      const hasAnyData = rawIsbn || rawTheme || detail1 || detail2 || detail3 || detail4 || detail5 || awards || thinkExtract || rawThinkInsert;
      if (!hasAnyData) {
        continue;
      }

      // 1. ISBN 필수 및 형식 검증
      if (!rawIsbn) {
        validationErrors.push(`[${rowNum}행] ISBN이 비어있습니다. (필수 입력 항목)`);
        continue;
      }
      const cleanIsbn = sanitizeIsbnString(rawIsbn);
      if (!cleanIsbn || (cleanIsbn.length !== 10 && cleanIsbn.length !== 13)) {
        validationErrors.push(`[${rowNum}행] 유효하지 않은 ISBN 넘버입니다. (입력값: '${rawIsbn}'): 10자리 또는 13자리 숫자로 입력해주세요.`);
        continue;
      }

      // 2. 파일 내 ISBN 중복 검증
      if (seenIsbnInFile.has(cleanIsbn)) {
        validationErrors.push(`[${rowNum}행] 업로드 파일 내에 중복된 ISBN이 존재합니다. (ISBN: ${cleanIsbn})`);
        continue;
      }
      seenIsbnInFile.add(cleanIsbn);

      // 3. 기존에 이미 등록되어 있는 ISBN 넘버 검증
      const existingBook = findExistingMasterBookByIsbn(cleanIsbn);
      if (existingBook) {
        const existingTitle = existingBook.title || '등록 도서';
        validationErrors.push(`[${rowNum}행] 이미 등록되어 있는 ISBN 넘버입니다. (ISBN: ${cleanIsbn}, 도서명: '${existingTitle}')`);
        continue;
      }

      // 4. 주제분류태그(필수) 검증
      if (!rawTheme) {
        validationErrors.push(`[${rowNum}행: ISBN ${cleanIsbn}] 주제분류태그가 비어있습니다. (필수 입력 항목)`);
        continue;
      }
      const cleanTheme = rawTheme.replace(/^#/, '').trim();
      if (!isAllowedMasterTheme(cleanTheme)) {
        validationErrors.push(`[${rowNum}행: ISBN ${cleanIsbn}] 유효하지 않은 주제분류태그입니다. (입력값: '${rawTheme}'): '참고' 시트의 표준 주제명(인간, 생활, 자연, 생물, 기술, 과학, 역사, 이야기, 건강, 음식, 학습, 수학, 기타 등)을 입력해주세요.`);
        continue;
      }

      // 5. 생각담기(필수) 검증 (1~7 코드, 직접 입력, 또는 0/없음 필수 입력)
      if (!rawThinkInsert) {
        validationErrors.push(`[${rowNum}행: ISBN ${cleanIsbn}] 생각담기가 비어있습니다. (필수 입력 항목: 1~7 코드, 직접 입력 또는 0 입력)`);
        continue;
      }

      const themeTag = `#${cleanTheme}`;
      const detailList = [detail1, detail2, detail3, detail4, detail5]
        .filter(t => t && t.length > 0)
        .map(t => t.startsWith('#') ? t : `#${t}`);
      const detailTag = detailList.join(' ');
      const thinkInsert = resolveThinkInsertValue(rawThinkInsert);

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
      const errorMsg = `[엑셀 도서 등록 검증 오류]\n총 ${validationErrors.length}건의 규격 오류가 발견되어 도서 등록이 중단되었습니다.\n엑셀 파일 내용을 확인 후 수정하여 다시 업로드해주세요.\n\n` +
        validationErrors.slice(0, 8).join('\n\n') +
        (validationErrors.length > 8 ? `\n\n... 외 ${validationErrors.length - 8}건 추가 오류` : '');
      alert(errorMsg);
      return;
    }

    if (parsedRows.length === 0) {
      alert("등록 가능한 유효 도서 데이터 행이 없습니다. (3행부터 작성된 도서 데이터를 확인해주세요.)");
      return;
    }

    // 2단계: ISBN 기반 도서 메타데이터 자동 수집 및 도서 객체 생성
    const totalCount = parsedRows.length;
    const reservedCodes = new Set();
    let finalBooks = [];

    for (let idx = 0; idx < parsedRows.length; idx++) {
      const item = parsedRows[idx];
      if (progressEl) {
        progressEl.innerHTML = `<span class="text-primary font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>[${idx + 1}/${totalCount}] ISBN(${item.isbn}) 정보 자동 수집 중...</span>`;
      }

      const doc = await fetchKakaoBookMetadata(item.isbn);

      let title = "";
      let author = "작자 미상";
      let publisher = "출판사 미상";
      let cover = "upload/banner/banner_reading_king.jpg";
      let synopsis = "";
      let cat1 = "소설";
      let cat2 = (item.isbn.startsWith("97889") || item.isbn.startsWith("97911")) ? "국내서" : "외서";
      let grade = "초등 3학년";
      let series = "단권";
      let isSingle = true;

      if (doc) {
        title = doc.title || "";
        author = Array.isArray(doc.authors) && doc.authors.length > 0
          ? doc.authors.join(", ")
          : (typeof doc.authors === "string" && doc.authors.trim() ? doc.authors.trim() : author);
        publisher = doc.publisher || publisher;
        if (doc.thumbnail) {
          cover = doc.thumbnail.includes("R120x174") ? doc.thumbnail.replace("R120x174", "R300x0") : doc.thumbnail;
        }
        synopsis = doc.contents || "";
        if (typeof detectBookSeries === "function") {
          const sInfo = detectBookSeries(title, "");
          isSingle = !sInfo.isSeries;
          series = isSingle ? "단권" : sInfo.seriesName;
        }
        if (typeof detectBookCategory1 === "function") cat1 = detectBookCategory1(doc);
        if (typeof detectBookCategory2 === "function") cat2 = detectBookCategory2(item.isbn, doc);
        if (typeof detectBookGrade === "function") grade = detectBookGrade(doc);
      } else {
        title = `신규 등록 도서 (ISBN: ${item.isbn})`;
      }

      const isNonfiction = (cat1 === "비문학/정보글" || cat1 === "비문학" || cat1 === "C");
      const newBookCode = generateNextMasterBookCode(cat1, cat2, grade, reservedCodes);
      const tags = [item.themeTag].concat(item.detailList || []);

      finalBooks.push({
        id: newBookCode,
        bookNo: newBookCode,
        isbn: item.isbn,
        title: title,
        author: author,
        publisher: publisher,
        grade: grade,
        cat1: cat1,
        cat2: cat2,
        category: isNonfiction ? "비문학" : "문학",
        series: series,
        isSingle: isSingle,
        themeTag: item.themeTag,
        tags: tags,
        detailTag: item.detailTag,
        awards: item.awards || "",
        thinkExtract: item.thinkExtract || "",
        thinkInsert: item.thinkInsert || "",
        synopsis: synopsis,
        description: synopsis,
        cover: cover,
        coverUrl: cover,
        isPublic: "Y",
        hasQuiz: false,
        quizzes: 0,
        quizSetCount: 0,
        likes: 0,
        recommends: 0,
        quizCompletions: 0,
        academyId: "HQ",
        academyName: "본사 직속 (공용)",
        creatorType: "HQ",
        sheet: false,
        hasSheet: false,
        createdAt: new Date().toISOString(),
        date: new Date().toISOString().split("T")[0],
        quizSets: []
      });
    }

    // 운영 서버 연동 시 백엔드 DB에 실제 도서 저장
    if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.saveBook === "function") {
      const savedServerBooks = [];
      const serverErrors = [];
      for (let sIdx = 0; sIdx < finalBooks.length; sIdx++) {
        const targetBook = finalBooks[sIdx];
        if (progressEl) {
          progressEl.innerHTML = `<span class="text-success font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>[${sIdx + 1}/${finalBooks.length}] 서버 DB 저장 중: ${targetBook.title}</span>`;
        }
        try {
          await NanoPortal.saveBook(targetBook);
          savedServerBooks.push(targetBook);
        } catch (saveErr) {
          console.error("마스터 도서 서버 저장 실패:", targetBook.title, saveErr);
          serverErrors.push(`[${targetBook.title}] ${saveErr.message || "저장 실패"}`);
        }
      }
      if (savedServerBooks.length === 0 && serverErrors.length > 0) {
        alert("[도서 일괄 서버 저장 오류]\n" + serverErrors.slice(0, 5).join("\n"));
        return;
      }
      finalBooks = savedServerBooks;
    }

    // 도서 라이브러리 목록 최상단에 일괄 추가
    finalBooks.forEach(b => masterBooks.unshift(b));

    selectedMasterBookExcelFile = null;
    if (fileInput) fileInput.value = "";
    $("#masterBookExcelModal").modal("hide");
    if (progressEl) progressEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
    renderMasterContents();
    showMasterToast(`[${fileName}] 엑셀 등록 완료: 총 ${finalBooks.length}권의 도서가 ISBN 자동 채우기 및 상세 정보 연동으로 성공적으로 등록되었습니다!`);
  } catch (err) {
    console.error("도서 엑셀 업로드 처리 실패:", err);
    alert("도서 엑셀 파일을 읽고 처리하는 중 오류가 발생했습니다: " + (err.message || err));
  }
}

// ==============================================================
// 엑셀 대량 나노시트 등록 모달 & 샘플 다운로드 & 업로드
// ==============================================================
let selectedMasterSheetExcelFile = null;

function openSheetExcelUploadModal() {
  selectedMasterSheetExcelFile = null;
  const nameEl = document.getElementById("masterSheetExcelFileName");
  if (nameEl) nameEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
  const fileInp = document.getElementById("masterSheetExcelFileInput");
  if (fileInp) fileInp.value = "";
  $("#masterSheetExcelModal").modal("show");
}

function handleMasterSheetExcelFileSelect(input) {
  if (input && input.files && input.files[0]) {
    selectedMasterSheetExcelFile = input.files[0];
    const el = document.getElementById("masterSheetExcelFileName");
    if (el) {
      el.innerHTML = `<span class="font-weight-bold" style="color: #be123c;"><i class="fa-solid fa-file-excel mr-1"></i>${input.files[0].name} (${Math.max(1, Math.round(input.files[0].size / 1024))}KB)</span>`;
    }
  }
}

function handleMasterSheetExcelFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  const zone = document.getElementById("masterSheetExcelDropZone");
  if (zone) {
    zone.style.borderColor = "var(--border-medium)";
    zone.style.backgroundColor = "#ffffff";
  }
  const files = e.dataTransfer && e.dataTransfer.files;
  if (!files || !files.length) return;
  const file = files[0];
  if (!/\.(xlsx|xls|csv)$/i.test(file.name || "")) {
    alert("지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.");
    return;
  }
  selectedMasterSheetExcelFile = file;
  const fileInp = document.getElementById("masterSheetExcelFileInput");
  if (fileInp) {
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInp.files = dt.files;
    } catch (_) {}
  }
  const el = document.getElementById("masterSheetExcelFileName");
  if (el) {
    el.innerHTML = `<span class="font-weight-bold" style="color: #be123c;"><i class="fa-solid fa-file-excel mr-1"></i>${file.name} (${Math.max(1, Math.round(file.size / 1024))}KB)</span>`;
  }
}

// 나노시트 일괄 등록 샘플 엑셀 다운로드 (정적 XLSX 우선, 실패 시 SheetJS 즉석 생성 폴백)
function downloadSheetExcelTemplate() {
  const fileName = "나노의책장_나노시트_일괄등록_양식.xlsx";
  const filePath = "resources/" + encodeURIComponent(fileName);

  const fallbackGenerate = () => {
    if (typeof XLSX === "undefined") {
      alert("엑셀 생성 라이브러리가 아직 로드되지 않았습니다. 잠시 후 다시 시도해 주세요.");
      return;
    }
    const wb = XLSX.utils.book_new();
    const inputRows = [
      [
        "순번 기입용 (선택)",
        "기존 등록된 도서의 도서 코드 (필수, 예: KA100001)",
        "학원장 아이디 입력 시 해당 가맹점 등록 처리 / 본사는 '본사' 입력 (필수)",
        "DB/R2 서버에 올라간 나노시트 파일명, 확장자 포함 (필수, 예: 9788932902708.pdf)"
      ],
      ["NO.", "도서 코드(필수)", "출제처(필수)", "나노시트(필수)"],
      [1, "KA100001", "director01", "9788932902708.pdf"],
      [2, "KA100001", "본사", "9788932902708_hq.pdf"]
    ];
    const ws = XLSX.utils.aoa_to_sheet(inputRows);
    ws["!cols"] = [{ wch: 10 }, { wch: 24 }, { wch: 28 }, { wch: 42 }];
    XLSX.utils.book_append_sheet(wb, ws, "입력");
    XLSX.writeFile(wb, fileName);
  };

  fetch(filePath)
    .then(res => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    })
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    })
    .catch(fallbackGenerate);

  if (typeof showMasterToast === "function") {
    showMasterToast(`나노시트 일괄 등록 샘플 엑셀(${fileName}) 다운로드가 시작되었습니다.`);
  }
}

// 나노시트 일괄 등록 헤더 컬럼 위치 자동 매핑
function parseSheetExcelHeaderIndices(headerRow) {
  const map = { no: -1, bookCode: -1, authorId: -1, fileName: -1 };
  (headerRow || []).forEach((cell, idx) => {
    const norm = String(cell ?? "").replace(/[\s_\-()（）[\]./]/g, "").toLowerCase();
    if (!norm) return;
    if (norm === "no" || norm === "순번" || norm === "번호") {
      if (map.no === -1) map.no = idx;
    } else if (norm.includes("도서코드") || norm.includes("도서번호") || norm.includes("관리코드") || norm === "bookno" || norm === "bookcode") {
      map.bookCode = idx;
    } else if (norm.includes("출제처") || norm.includes("출제기관") || norm.includes("가맹점") || norm.includes("학원장아이디") || norm.includes("원장아이디") || norm === "author" || norm === "origin") {
      map.authorId = idx;
    } else if (norm.includes("나노시트") || norm.includes("워크시트") || norm.includes("파일명") || norm === "nanosheet" || norm === "worksheet" || norm === "filename") {
      map.fileName = idx;
    }
  });
  return map;
}

// 엑셀 나노시트 일괄 업로드 실행
async function handleMasterSheetExcelUpload() {
  const fileInput = document.getElementById("masterSheetExcelFileInput");
  const file = selectedMasterSheetExcelFile || (fileInput && fileInput.files && fileInput.files[0]) || null;
  if (!file) {
    alert("업로드할 엑셀/CSV 파일을 먼저 선택해주세요.");
    return;
  }

  const fileName = file.name;
  const progressEl = document.getElementById("masterSheetExcelFileName");
  const submitBtn = document.getElementById("btnMasterSheetExcelSubmit");
  if (submitBtn) submitBtn.disabled = true;

  try {
    const rawRows = await parseMasterSpreadsheetFile(file);
    if (!rawRows || rawRows.length < 2) {
      alert("등록할 나노시트 데이터 행이 존재하지 않습니다. (헤더만 있거나 빈 파일)");
      return;
    }

    // 헤더 행 자동 감지 (기본 양식: 1행 설명, 2행 헤더, 3행부터 데이터 / 1행 헤더 양식도 지원)
    let headerRowIdx = -1;
    for (let r = 0; r < Math.min(5, rawRows.length); r++) {
      const m = parseSheetExcelHeaderIndices(rawRows[r]);
      if (m.bookCode !== -1 && m.authorId !== -1 && m.fileName !== -1) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      alert("[엑셀 서식 헤더 오류]\n필수 컬럼이 인식되지 않았습니다.\n샘플 양식의 '도서 코드(필수)', '출제처(필수)', '나노시트(필수)' 컬럼명이 포함되어 있는지 확인해 주세요.");
      return;
    }

    const colMap = parseSheetExcelHeaderIndices(rawRows[headerRowIdx]);
    const startRowIdx = headerRowIdx + 1;

    const payloadRows = [];
    const clientErrors = [];

    for (let i = startRowIdx; i < rawRows.length; i++) {
      const row = rawRows[i] || [];
      const rowNum = i + 1; // 1-based 엑셀 행 번호

      const rawNo = colMap.no >= 0 ? String(row[colMap.no] ?? "").trim() : "";
      const bookCode = String(row[colMap.bookCode] ?? "").trim();
      const authorId = String(row[colMap.authorId] ?? "").trim();
      const sheetFile = String(row[colMap.fileName] ?? "").trim();

      // NO.만 있거나 완전히 빈 행은 무시
      if (!bookCode && !authorId && !sheetFile) {
        if (!rawNo) continue;
        // NO.만 적고 필수값 3개가 전부 비어 있는 템플릿 여유 행도 무시
        continue;
      }

      const rowErrs = [];
      if (!bookCode) rowErrs.push("도서 코드가 비어있습니다. (필수)");
      if (!authorId) rowErrs.push("출제처(학원장 아이디)가 비어있습니다. (필수)");
      if (!sheetFile) {
        rowErrs.push("나노시트 파일명이 비어있습니다. (필수)");
      } else {
        const baseName = (sheetFile.replace(/^\/+/, "").split("/").pop() || sheetFile).trim();
        if (!/\.[A-Za-z0-9]{2,5}$/.test(baseName)) {
          rowErrs.push(`나노시트 파일명 '${sheetFile}'에 확장자(예: .pdf)가 누락되었습니다.`);
        }
      }

      if (rowErrs.length > 0) {
        clientErrors.push(`[${rowNum}행] ${rowErrs.join(" / ")}`);
        continue;
      }

      payloadRows.push({
        rowNum: rowNum,
        bookCode: bookCode,
        authorId: authorId,
        fileName: sheetFile
      });
    }

    if (clientErrors.length > 0) {
      alert(
        `[엑셀 나노시트 등록 검증 오류]\n총 ${clientErrors.length}건의 오류가 발견되어 등록이 중단되었습니다.\n오류 내용을 수정한 뒤 다시 업로드해 주세요.\n\n` +
        clientErrors.slice(0, 12).join("\n") +
        (clientErrors.length > 12 ? `\n\n... 외 ${clientErrors.length - 12}건 추가 오류` : "")
      );
      return;
    }

    if (payloadRows.length === 0) {
      alert("등록 가능한 나노시트 데이터 행이 없습니다. (3행부터 데이터를 입력해 주세요.)");
      return;
    }

    // 1) 운영 서버 모드: /api/content?action=bulk-worksheets에서 도서·출제처(학원장 아이디)·서버 파일명 일치 전수 검증 후 트랜잭션 저장
    if (window.NanoPortal && NanoPortal.remote && typeof NanoPortal.api === "function") {
      if (progressEl) {
        progressEl.innerHTML = `<span class="text-primary font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>도서 코드 · 출제처 · 서버 나노시트 파일 일치 검증 및 등록 중... (${payloadRows.length}건)</span>`;
      }
      const res = await NanoPortal.api("/api/content?action=bulk-worksheets", { rows: payloadRows }, 290000);
      const savedItems = Array.isArray(res && res.items) ? res.items : [];

      // 마스터 도서 캐시에 즉시 반영 (새로고침 없이 나노시트 버튼·카운트 갱신)
      const bookByCode = new Map();
      if (Array.isArray(masterBooks)) {
        masterBooks.forEach(b => {
          if (b && b.bookNo) bookByCode.set(String(b.bookNo).trim().toUpperCase(), b);
          if (b && b.id) bookByCode.set(String(b.id).trim().toUpperCase(), b);
          if (b && b.serverId) bookByCode.set(String(b.serverId).trim().toUpperCase(), b);
        });
      }
      savedItems.forEach(item => {
        const target = bookByCode.get(String(item.bookNo || "").trim().toUpperCase()) ||
          bookByCode.get(String(item.bookId || "").trim().toUpperCase());
        if (!target) return;
        target.hasSheet = true;
        target.sheet = true;
        if (!target.worksheetUrl && item.url) target.worksheetUrl = item.url;
        const list = Array.isArray(target.worksheetList) ? target.worksheetList.slice() : [];
        const existIdx = list.findIndex(s => s && s.id === item.id);
        if (existIdx >= 0) list[existIdx] = item;
        else list.push(item);
        target.worksheetList = list;
      });

      selectedMasterSheetExcelFile = null;
      if (fileInput) fileInput.value = "";
      $("#masterSheetExcelModal").modal("hide");
      if (progressEl) progressEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
      if (typeof renderMasterContents === "function") renderMasterContents();

      const createdCount = Number(res && res.createdCount) || 0;
      const updatedCount = Number(res && res.updatedCount) || 0;
      const detailNote = updatedCount > 0 ? ` (신규 ${createdCount}건, 동일 파일 갱신 ${updatedCount}건)` : ` (신규 ${createdCount}건)`;
      showMasterToast(`[${fileName}] 엑셀 나노시트 등록 완료: 총 ${payloadRows.length}건이 정상 등록되었습니다!${detailNote}`);
      return;
    }

    // 2) 로컬 미리보기 모드 폴백 검증 및 반영
    const localErrors = [];
    const bookMap = new Map();
    (Array.isArray(masterBooks) ? masterBooks : []).forEach(b => {
      if (b && b.bookNo) bookMap.set(String(b.bookNo).trim().toUpperCase(), b);
      if (b && b.id) bookMap.set(String(b.id).trim().toUpperCase(), b);
    });
    const memberPool = (typeof masterMembers !== "undefined" && Array.isArray(masterMembers) ? masterMembers : [])
      .concat(Array.isArray(window.MIGRATED_MEMBERS) ? window.MIGRATED_MEMBERS : []);
    const directorByUsername = new Map();
    memberPool.forEach(m => {
      if (!m || !m.username) return;
      const roleStr = String(m.role || "").toUpperCase();
      if (roleStr === "DIRECTOR" || roleStr === "ADMIN" || roleStr === "MASTER") {
        directorByUsername.set(String(m.username).trim().toLowerCase(), m);
      }
    });

    if (progressEl) {
      progressEl.innerHTML = `<span class="text-primary font-weight-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>나노시트 파일 일치 확인 중...</span>`;
    }
    const resolvedMap = await resolveMasterNanoSheetFiles(payloadRows.map(r => r.fileName));
    const hqAliases = new Set(["본사", "hq", "본사직속", "본사(hq)", "본사 직속"]);
    const localValidated = [];

    payloadRows.forEach(row => {
      const errs = [];
      const book = bookMap.get(row.bookCode.toUpperCase());
      if (!book) errs.push(`도서 코드 '${row.bookCode}'에 해당하는 등록 도서가 없습니다.`);

      let academyName = "";
      if (hqAliases.has(row.authorId.toLowerCase())) {
        academyName = "본사";
      } else {
        const dir = directorByUsername.get(row.authorId.toLowerCase());
        if (!dir) errs.push(`출제처 '${row.authorId}'에 해당하는 학원장(또는 본사) 아이디를 찾을 수 없습니다.`);
        else academyName = dir.academyName || dir.academy || dir.name || row.authorId;
      }

      const fileUrl = resolvedMap[row.fileName] || "";
      if (!fileUrl) errs.push(`나노시트 파일 '${row.fileName}'이(가) 서버에 존재하지 않습니다.`);

      if (errs.length > 0) localErrors.push(`[${row.rowNum}행] ${errs.join(" / ")}`);
      else localValidated.push({ book, academyName, fileName: row.fileName, fileUrl });
    });

    if (localErrors.length > 0) {
      alert(
        `[엑셀 나노시트 등록 검증 오류]\n총 ${localErrors.length}건의 오류가 발견되어 등록이 중단되었습니다.\n\n` +
        localErrors.slice(0, 12).join("\n")
      );
      return;
    }

    localValidated.forEach(item => {
      item.book.hasSheet = true;
      item.book.sheet = true;
      if (!item.book.worksheetUrl) item.book.worksheetUrl = item.fileUrl;
      const list = Array.isArray(item.book.worksheetList) ? item.book.worksheetList.slice() : [];
      list.push({
        id: "local_sheet_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        bookId: item.book.id,
        name: item.fileName,
        academyName: item.academyName,
        isPublic: "Y",
        url: item.fileUrl
      });
      item.book.worksheetList = list;
    });

    selectedMasterSheetExcelFile = null;
    if (fileInput) fileInput.value = "";
    $("#masterSheetExcelModal").modal("hide");
    if (progressEl) progressEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
    if (typeof renderMasterContents === "function") renderMasterContents();
    showMasterToast(`[${fileName}] 엑셀 나노시트 등록 완료: 총 ${localValidated.length}건이 등록되었습니다.`);
  } catch (err) {
    console.error("나노시트 엑셀 업로드 처리 실패:", err);
    alert(err && err.message ? err.message : "나노시트 엑셀 파일을 처리하는 중 오류가 발생했습니다.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
    if (progressEl && selectedMasterSheetExcelFile) {
      progressEl.innerHTML = `<span class="font-weight-bold" style="color: #be123c;"><i class="fa-solid fa-file-excel mr-1"></i>${selectedMasterSheetExcelFile.name} (${Math.max(1, Math.round(selectedMasterSheetExcelFile.size / 1024))}KB)</span>`;
    }
  }
}

// ==========================================

// ==============================================================
// 엑셀 대량 북퀴즈 등록 모달 & 샘플 다운로드 & 업로드
// ==============================================================
function openQuizExcelUploadModal() {
  selectedMasterQuizExcelFile = null;
  const nameEl = document.getElementById("masterQuizExcelFileName");
  if (nameEl) nameEl.innerHTML = "클릭하여 엑셀 파일 선택 또는 드래그 앤 드롭";
  const fileInp = document.getElementById("masterQuizExcelFileInput");
  if (fileInp) fileInp.value = "";
  $("#masterQuizExcelModal").modal("show");
}

function handleMasterQuizExcelFileSelect(input) {
  if (input.files && input.files[0]) {
    selectedMasterQuizExcelFile = input.files[0];
    const el = document.getElementById("masterQuizExcelFileName");
    if (el) el.innerHTML = `<span class="text-warning font-weight-bold" style="color: #d97706 !important;"><i class="fa-solid fa-file-excel mr-1"></i>${input.files[0].name} (${Math.round(input.files[0].size / 1024)}KB)</span>`;
  }
}

// RFC 4180 완벽 호환 다중행 CSV 파서 (쌍따옴표 내 쉼표, 큰따옴표 이스케이프 "", 줄바꿈 완벽 처리)
function parseRobustCSV(text) {
  const clean = text.replace(/^\uFEFF/, ""); // UTF-8 BOM 제거
  const rows = [];
  let curRow = [];
  let curCell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    const next = clean[i + 1];

    if (c === '"') {
      if (inQuotes && next === '"') {
        curCell += '"';
        i++; // 이스케이프된 쌍따옴표 스킵
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      curRow.push(curCell.trim());
      curCell = "";
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') i++; // CRLF 처리
      curRow.push(curCell.trim());
      if (curRow.some(cell => cell.length > 0)) {
        rows.push(curRow);
      }
      curRow = [];
      curCell = "";
    } else {
      curCell += c;
    }
  }

  // 마지막 행 처리
  curRow.push(curCell.trim());
  if (curRow.some(cell => cell.length > 0)) {
    rows.push(curRow);
  }

  return rows;
}

// 북퀴즈 엑셀 헤더 유연 인식 (공백 제거 및 별칭 매핑, 보기1~5 및 유사인정정답 지원)
function parseQuizHeaderIndices(headerRow) {
  const map = {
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

  headerRow.forEach((col, idx) => {
    if (!col) return;
    const s = String(col).toLowerCase().replace(/[\s_\-()（）[\]/]/g, "");

    if (s.includes("도서코드") || s.includes("관리코드") || s === "bookno" || s === "code" || s === "도서번호") {
      map.bookNo = idx;
    } else if (s.includes("도서명") || s === "제목" || s === "booktitle" || s === "title") {
      map.title = idx;
    } else if (s.includes("문항번호") || s.includes("문제번호") || s === "순번" || s === "no" || s === "questionno") {
      map.questionNo = idx;
    } else if (s.includes("문항유형") || s.includes("문제유형") || s === "유형" || s === "quiztype" || s === "type") {
      map.quizType = idx;
    } else if (s.includes("문항내용") || s.includes("질문") || s === "문제" || s === "문항" || s === "question") {
      map.question = idx;
    } else if (s.includes("보기1") || s.includes("선택지1") || s === "opt1" || s === "option1") {
      map.opt1 = idx;
    } else if (s.includes("보기2") || s.includes("선택지2") || s === "opt2" || s === "option2") {
      map.opt2 = idx;
    } else if (s.includes("보기3") || s.includes("선택지3") || s === "opt3" || s === "option3") {
      map.opt3 = idx;
    } else if (s.includes("보기4") || s.includes("선택지4") || s === "opt4" || s === "option4") {
      map.opt4 = idx;
    } else if (s.includes("보기5") || s.includes("선택지5") || s === "opt5" || s === "option5") {
      map.opt5 = idx;
    } else if (s.includes("유사인정") || s.includes("유사정답") || s.includes("인정정답") || s.includes("similarans") || s.includes("similaranswer") || s.includes("similar")) {
      map.similarAns = idx;
    } else if (s.includes("정답") || s.includes("정답번호") || s === "답" || s === "ans" || s === "answer" || s === "correctanswer") {
      map.ans = idx;
    } else if (s.includes("공개비공개") || s.includes("공개여부") || s === "공개" || s === "ispublic" || s === "public" || s === "visibility") {
      map.isPublic = idx;
    } else if (s.includes("해설") || s.includes("힌트") || s === "설명" || s === "hint" || s === "explanation") {
      map.hint = idx;
    } else if (s.includes("배점") || s === "점수" || s === "score") {
      map.score = idx;
    }
  });

  return map;
}

// 북퀴즈 정답 정규화 헬퍼 (숫자 1~5, 원문자 ①~⑤, 보기 텍스트 일치 처리)
function normalizeQuizAnswerVal(rawAns, options, isSubjective) {
  if (rawAns === null || rawAns === undefined) return null;
  const s = String(rawAns).trim();
  if (!s) return null;

  if (isSubjective) {
    // 주관식: 쉼표로 나열된 경우 첫 번째 단어를 대표 정답으로 취급
    const parts = s.split(/[,/|]/).map(p => p.trim()).filter(Boolean);
    return parts[0] || s;
  }

  // 원문자 및 일반 표기 정규화 (①~⑤)
  const circleMap = { "①": "1", "②": "2", "③": "3", "④": "4", "⑤": "5" };
  if (circleMap[s]) {
    const num = Number(circleMap[s]);
    if (num >= 1 && num <= options.length) return String(num);
  }

  // 숫자만 추출 (예: '1번' -> '1', '보기 3' -> '3')
  const numMatch = s.match(/^[보기\s]*([1-5])[번]?$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= options.length) return String(n);
  }

  // 순수 숫자 확인
  const pureNum = Number(s);
  if (Number.isInteger(pureNum) && pureNum >= 1 && pureNum <= options.length) {
    return String(pureNum);
  }

  // 보기 텍스트와 정확히 일치하는 경우 해당 보기 번호로 변환
  const matchIdx = options.findIndex(o => o.trim() === s);
  if (matchIdx >= 0) {
    return String(matchIdx + 1);
  }

  return null;
}

// 표준 북퀴즈 개편 서식(XLSX) 다운로드
function downloadQuizExcelTemplate() {
  const fileName = "나노의책장_개편_퀴즈등록_양식_v1.xlsx";
  const filePath = "resources/" + encodeURIComponent(fileName);

  fetch(filePath)
    .then(res => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    })
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    })
    .catch(() => {
      const a = document.createElement("a");
      a.href = filePath;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

  if (typeof showMasterToast === "function") {
    showMasterToast(`표준 북퀴즈 등록 엑셀 양식(${fileName}) 다운로드가 시작되었습니다.`);
  }
}

// 엑셀 대량 북퀴즈 업로드 실행 핸들러 (개편 서식 v1 대응: 4행부터 데이터, 객관식/주관식, 3~20문항)
async function handleMasterQuizExcelUpload() {
  const fileInput = document.getElementById("masterQuizExcelFileInput");
  const file = selectedMasterQuizExcelFile || (fileInput && fileInput.files && fileInput.files[0]) || null;
  if (!file) {
    alert("업로드할 엑셀/CSV 파일을 먼저 선택해주세요.");
    return;
  }

  const fileName = file.name;
  const ext = fileName.split(".").pop().toLowerCase();

  if (!["csv", "xlsx", "xls"].includes(ext)) {
    alert("지원하지 않는 파일 형식입니다. .xlsx, .xls, .csv 파일만 업로드할 수 있습니다.");
    return;
  }

  // 2차원 배열 데이터 추출 함수
  function parseFileToRows() {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      if (ext === "csv") {
        reader.onload = e => {
          try {
            const rows = parseRobustCSV(e.target.result);
            resolve(rows);
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = reject;
        reader.readAsText(file, "UTF-8");
      } else {
        // xlsx, xls
        if (typeof XLSX === "undefined") {
          reject(new Error("엑셀 파싱 라이브러리가 아직 로드되지 않았습니다. 잠시 후 다시 시도하거나 CSV 파일을 이용해주세요."));
          return;
        }
        reader.onload = e => {
          try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: "array" });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
            resolve(rows);
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      }
    });
  }

  try {
    const rawRows = await parseFileToRows();
    if (!rawRows || rawRows.length <= 1) {
      alert("등록할 북퀴즈 데이터 행이 존재하지 않습니다. (헤더만 있거나 빈 파일)");
      return;
    }

    // 1. 헤더 행 인덱스 동적 감지 (개편 서식은 3행(인덱스 2), 구 서식은 1행(인덱스 0))
    // 셀 단위로 '도서코드' 및 '문항내용/질문' 컬럼이 독립적으로 존재하는 행을 헤더로 정확히 식별
    let headerRowIdx = -1;
    for (let r = 0; r < Math.min(6, rawRows.length); r++) {
      const row = rawRows[r] || [];
      const hasExactCodeCol = row.some(cell => {
        const s = String(cell ?? '').trim().replace(/[\s_\-()（）[\]]/g, '');
        return s === '도서코드' || s === '도서번호' || s === 'bookno' || s === 'code';
      });
      const hasQuestionCol = row.some(cell => {
        const s = String(cell ?? '').trim().replace(/[\s_\-()（）[\]]/g, '');
        return s.includes('문항내용') || s.includes('질문') || s === 'question';
      });
      if (hasExactCodeCol && hasQuestionCol) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      headerRowIdx = 0;
    }

    const header = rawRows[headerRowIdx];
    const colMap = parseQuizHeaderIndices(header);

    // 필수 헤더 검증 ('도서코드', '문항내용(질문)', '정답')
    if (colMap.bookNo === -1 || colMap.question === -1 || colMap.ans === -1) {
      alert("[엑셀 서식 헤더 오류]\n필수 컬럼이 인식되지 않았습니다.\n'도서코드', '문항내용(질문)', '정답' 컬럼명이 포함되어 있는지 확인해주세요.");
      return;
    }

    const validationErrors = [];
    const parsedQuestions = []; // 행 단위 문항 데이터

    // 도서 매칭 맵 구축 (대소문자/트림 정규화)
    const bookLookup = new Map();
    if (typeof masterBooks !== "undefined" && Array.isArray(masterBooks)) {
      masterBooks.forEach(b => {
        if (b.bookNo) bookLookup.set(String(b.bookNo).trim().toUpperCase(), b);
        if (b.id) bookLookup.set(String(b.id).trim().toUpperCase(), b);
      });
    }

    // 데이터 행 파싱 (headerRowIdx + 1 부터 시작, 개편 양식은 4행(인덱스 3)부터)
    for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = i + 1; // 엑셀 행 번호 (1-based)
      if (!row || !row.some(cell => String(cell ?? "").trim().length > 0)) continue;

      const rawBookCode = String(row[colMap.bookNo] ?? "").trim();
      const rawQNo = colMap.questionNo !== -1 ? String(row[colMap.questionNo] ?? "").trim() : "";
      const rawType = colMap.quizType !== -1 ? String(row[colMap.quizType] ?? "").trim() : "";
      const rawQuestion = String(row[colMap.question] ?? "").trim();
      const opt1 = colMap.opt1 !== -1 ? String(row[colMap.opt1] ?? "").trim() : "";
      const opt2 = colMap.opt2 !== -1 ? String(row[colMap.opt2] ?? "").trim() : "";
      const opt3 = colMap.opt3 !== -1 ? String(row[colMap.opt3] ?? "").trim() : "";
      const opt4 = colMap.opt4 !== -1 ? String(row[colMap.opt4] ?? "").trim() : "";
      const opt5 = colMap.opt5 !== -1 ? String(row[colMap.opt5] ?? "").trim() : "";
      const rawAns = String(row[colMap.ans] ?? "").trim();
      const rawSimilarAns = colMap.similarAns !== -1 ? String(row[colMap.similarAns] ?? "").trim() : "";
      const rawIsPublic = colMap.isPublic !== -1 ? String(row[colMap.isPublic] ?? "").trim() : "";
      const hint = colMap.hint !== -1 ? String(row[colMap.hint] ?? "").trim() : "";
      const rawScore = colMap.score !== -1 ? String(row[colMap.score] ?? "").trim() : "";

      // 1. 도서코드 필수 검증
      if (!rawBookCode) {
        validationErrors.push(`[${rowNum}행] 도서코드가 비어있습니다.`);
        continue;
      }

      // 2. 도서 존재 여부 검증
      const matchedBook = bookLookup.get(rawBookCode.toUpperCase());
      if (!matchedBook) {
        validationErrors.push(`[${rowNum}행] 도서코드 '${rawBookCode}'에 해당하는 등록 도서가 없습니다.`);
        continue;
      }

      const bookTitle = matchedBook.title || rawBookCode;

      // 3. 문항번호 검증 (1부터 20 사이 정수)
      let questionNo = null;
      if (rawQNo) {
        const numQNo = Number(rawQNo);
        if (isNaN(numQNo) || !Number.isInteger(numQNo) || numQNo < 1 || numQNo > 20) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 문항번호는 1번부터 20번 사이의 정수여야 합니다. (입력값: '${rawQNo}')`);
          continue;
        }
        questionNo = numQNo;
      } else {
        // 문항번호 미입력 시 해당 도서의 다음 순번 자동 부여
        questionNo = parsedQuestions.filter(q => q.bookCode.toUpperCase() === rawBookCode.toUpperCase()).length + 1;
        if (questionNo > 20) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 문항번호는 최대 20번까지만 등록할 수 있습니다. (현재 계산된 문항순번: ${questionNo})`);
          continue;
        }
      }

      // 4. 문항유형 검증 ('객관식' 혹은 '주관식' 둘 중에 하나만 인정)
      if (rawType !== '객관식' && rawType !== '주관식') {
        validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 문항유형은 '객관식' 또는 '주관식' 중 하나여야 합니다. (입력값: '${rawType || '미입력'}')`);
        continue;
      }

      // 5. 문항 질문(내용) 필수 검증
      if (!rawQuestion) {
        validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 문항내용(질문)이 비어있습니다.`);
        continue;
      }

      // 6. 유형별 상세 검증 (객관식 vs 주관식)
      let finalOptions = [];
      let finalOpt1 = "";
      let finalOpt2 = "";
      let finalOpt3 = "";
      let finalOpt4 = "";
      let finalOpt5 = "";
      let normalizedAns = "";
      let finalSimilarAns = "";
      let finalSimilarAnswers = [];

      if (rawType === '객관식') {
        // 객관식: 보기1~3 필수, 보기4, 보기5 선택
        if (!opt1 || !opt2 || !opt3) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 객관식 문항은 '보기1', '보기2', '보기3'을 필수로 입력해야 합니다.`);
          continue;
        }

        finalOpt1 = opt1;
        finalOpt2 = opt2;
        finalOpt3 = opt3;
        finalOpt4 = opt4 || "";
        finalOpt5 = opt5 || "";

        // 보기 목록 (3~5개)
        finalOptions = [finalOpt1, finalOpt2, finalOpt3];
        if (finalOpt4) finalOptions.push(finalOpt4);
        if (finalOpt5) finalOptions.push(finalOpt5);

        // 정답 검증: 정답은 번호가 아닌 보기에 있는 값 중 동일한 값
        if (!rawAns) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 객관식 문항의 '정답'이 비어있습니다. 보기(보기1~${finalOptions.length}) 중 정답 내용과 동일하게 입력해주세요.`);
          continue;
        }

        // 보기에 있는 값과 정확히 일치하는지 비교 (트림 기준)
        const matchedIndex = finalOptions.findIndex(o => o.trim() === rawAns.trim());
        if (matchedIndex === -1) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 객관식 '정답'('${rawAns}')이 입력된 보기(보기1~${finalOptions.length}) 내용과 일치하지 않습니다. 보기 내용과 동일한 값을 입력해주세요.`);
          continue;
        }

        // 내부 1-based 번호 문자열 ("1", "2", ...) 매핑 (시스템 퀴즈 풀이 및 렌더링 호환)
        normalizedAns = String(matchedIndex + 1);

      } else {
        // 주관식: '보기'를 채우지 않고도 등록되어야 함. '정답'만 들어가 있으면 됨. '보기'에 뭘 채워 넣고 업로드 하더라도 그냥 무시
        finalOptions = [];
        finalOpt1 = "";
        finalOpt2 = "";
        finalOpt3 = "";
        finalOpt4 = "";
        finalOpt5 = "";

        if (!rawAns) {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 주관식 문항은 '정답'을 필수로 입력해야 합니다.`);
          continue;
        }

        normalizedAns = rawAns.trim();

        // 유사인정정답(선택): 각 값을 콤마로 구분해서 입력
        if (rawSimilarAns) {
          finalSimilarAnswers = rawSimilarAns
            .split(',')
            .map(s => s.trim())
            .filter(token => token.length > 0 && token !== normalizedAns);
          // 중복 제거
          finalSimilarAnswers = Array.from(new Set(finalSimilarAnswers));
          finalSimilarAns = finalSimilarAnswers.join(', ');
        }
      }

      // 6-2. 공개/비공개 검증 (Y: 공개, N: 비공개, 미입력: '' — 도서코드별 일치 여부는 그룹 검증에서 재확인)
      let normalizedVisibility = "";
      if (rawIsPublic) {
        const upperVis = rawIsPublic.toUpperCase();
        if (upperVis === "Y" || upperVis === "공개") {
          normalizedVisibility = "Y";
        } else if (upperVis === "N" || upperVis === "비공개") {
          normalizedVisibility = "N";
        } else {
          validationErrors.push(`[${rowNum}행: 도서 ${bookTitle}] 공개/비공개 값은 'Y'(공개) 또는 'N'(비공개)만 입력할 수 있습니다. (입력값: '${rawIsPublic}')`);
          continue;
        }
      }

      const score = Number(rawScore) || 20;

      parsedQuestions.push({
        rowNum,
        bookCode: rawBookCode,
        matchedBook,
        questionNo,
        type: rawType === '주관식' ? "SUBJECTIVE" : "CHOICE",
        quizType: rawType === '주관식' ? "SHORT_ANSWER" : "MULTIPLE_CHOICE",
        question: rawQuestion,
        opt1: finalOpt1,
        opt2: finalOpt2,
        opt3: finalOpt3,
        opt4: finalOpt4,
        opt5: finalOpt5,
        options: finalOptions,
        ans: normalizedAns,
        subjectiveAns: rawType === '주관식' ? normalizedAns : "",
        similarAns: finalSimilarAns,
        similarAnswers: finalSimilarAnswers,
        correctAnswer: normalizedAns,
        rawVisibility: normalizedVisibility,
        hint,
        score
      });
    }

    if (parsedQuestions.length === 0 && validationErrors.length === 0) {
      alert("등록 가능한 유효 북퀴즈 문항이 없습니다.");
      return;
    }

    // 도서별 그룹핑
    const groupedMap = new Map();
    parsedQuestions.forEach(q => {
      const key = q.matchedBook.id || q.matchedBook.bookNo;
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
    groupedMap.forEach((group) => {
      if (group.questions.length < 3) {
        validationErrors.push(`[도서: ${group.book.title} (${group.bookNo})] 등록된 문항 수가 ${group.questions.length}개로 부족합니다. 도서코드 당 최소 3문항 이상 등록해야 합니다. (1~2문항 등록 불가)`);
      }
      if (group.questions.length > 20) {
        validationErrors.push(`[도서: ${group.book.title} (${group.bookNo})] 등록된 문항 수가 ${group.questions.length}개로 20개를 초과했습니다. 도서코드 당 최대 20문항까지만 등록할 수 있습니다.`);
      }

      const seenNos = new Set();
      const visRowMap = new Map();
      group.questions.forEach(q => {
        if (seenNos.has(q.questionNo)) {
          validationErrors.push(`[도서: ${group.book.title} (${group.bookNo})] 문항번호 ${q.questionNo}번이 중복되었습니다. (${q.rowNum}행)`);
        }
        seenNos.add(q.questionNo);
        const visKey = q.rawVisibility || "";
        if (!visRowMap.has(visKey)) visRowMap.set(visKey, []);
        visRowMap.get(visKey).push(q.rowNum);
      });

      if (visRowMap.size > 1) {
        const detail = Array.from(visRowMap.entries())
          .map(([k, rNums]) => `${k ? k : "미입력"}(${rNums.slice(0, 3).map(n => n + "행").join(",")}${rNums.length > 3 ? " 등" : ""})`)
          .join(" / ");
        validationErrors.push(`[도서: ${group.book.title} (${group.bookNo})] 동일 도서코드의 '공개/비공개' 값이 행마다 일치하지 않습니다. (${detail}) 모든 문항 행을 동일한 값(Y 또는 N)으로 통일해주세요.`);
      } else {
        const onlyVis = Array.from(visRowMap.keys())[0] || "";
        group.isPublic = onlyVis === "N" ? "N" : "Y";
      }
    });

    // 유효성 오류 발견 시 전체 등록 중단 및 안내
    if (validationErrors.length > 0) {
      const errorMsg = `[북퀴즈 엑셀 업로드 유효성 검사 실패]\n총 ${validationErrors.length}건의 규격 오류가 발견되어 등록이 중단되었습니다.\n엑셀 서식을 수정한 후 다시 업로드해주세요.\n\n` +
        validationErrors.slice(0, 6).join("\n\n") +
        (validationErrors.length > 6 ? `\n\n... 외 ${validationErrors.length - 6}건 추가 오류` : "");
      alert(errorMsg);
      return;
    }

    const groups = Array.from(groupedMap.values());

    let bulkQuizSetCounts = null;
    let bulkUploadedAcademyName = "";
    // 1. 서버 연동 환경인 경우 백엔드 API 일괄 저장 실행 (/api/manage?entity=quizzes)
    if (window.NanoPortal && typeof NanoPortal.api === "function" && window.NANO_SERVER_DATA) {
      try {
        const payload = {
          operation: "bulk_import",
          items: groups.map(g => ({
            bookNo: g.bookNo,
            isPublic: g.isPublic || "Y",
            questions: g.questions.map(q => ({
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
            }))
          }))
        };
        const bulkRes = await NanoPortal.api("/api/manage?entity=quizzes", payload);
        if (bulkRes && bulkRes.bookQuizSetCounts && typeof bulkRes.bookQuizSetCounts === "object") {
          bulkQuizSetCounts = bulkRes.bookQuizSetCounts;
        }
        if (bulkRes && bulkRes.academyName) {
          bulkUploadedAcademyName = bulkRes.academyName;
        }
      } catch (apiErr) {
        console.error("서버 북퀴즈 일괄 저장 오류:", apiErr);
        alert(`[서버 북퀴즈 저장 오류]\n${apiErr.message || "서버 통신 중 오류가 발생했습니다."}`);
        return;
      }
    }

    // 2. 프론트엔드 캐시 및 도서 객체 상태 실시간 업데이트
    const today = new Date().toISOString().split("T")[0];
    if (!window.MIGRATED_QUIZZES) window.MIGRATED_QUIZZES = {};

    groups.forEach(g => {
      const book = g.book;
      const formattedQuestions = g.questions.map(q => ({
        type: q.type,
        question: q.question,
        mediaType: "none",
        mediaUrl: "",
        mediaCaption: "",
        opt1: q.opt1,
        opt2: q.opt2,
        opt3: q.opt3,
        opt4: q.opt4,
        opt5: q.opt5,
        ans: q.ans,
        subjectiveAns: q.subjectiveAns,
        similarAns: q.similarAns,
        similarAnswers: q.similarAnswers,
        hint: q.hint,
        score: q.score
      }));

      // 본사 퀴즈 세트로 구성 (가맹점 세트 및 JD 전용 마스터 업로드 시 타 본사 세트는 보존)
      const isRestrictedJd = Boolean(window.NANO_RESTRICTED_MASTER);
      const preservedOtherSets = Array.isArray(book.quizSets)
        ? book.quizSets.filter(s => s && (s.authorType === "ACADEMY" || (isRestrictedJd && s.id !== `qs_jd_${book.id}`)))
        : [];
      book.hasQuiz = true;
      book.quizzes = formattedQuestions.length;
      book._quizLoadedFromServer = false;
      book.quizSets = [
        {
          id: isRestrictedJd ? `qs_jd_${book.id}` : `qs_hq_${book.id}`,
          authorType: "HQ",
          authorName: isRestrictedJd ? (bulkUploadedAcademyName || "정답이 있는 독서 본사") : "본사",
          academyName: bulkUploadedAcademyName || (isRestrictedJd ? "정답이 있는 독서 본사" : "본사 직속 (공용)"),
          isPublic: g.isPublic || "Y",
          createdAt: today,
          questions: formattedQuestions
        },
        ...preservedOtherSets
      ];
      const serverCount = bulkQuizSetCounts
        ? (bulkQuizSetCounts[book.serverId] ?? bulkQuizSetCounts[book.bookNo] ?? bulkQuizSetCounts[book.id])
        : undefined;
      book.quizSetCount = typeof serverCount === "number"
        ? serverCount
        : countValidMasterQuizSets(book.quizSets);

      // MIGRATED_QUIZZES 동기화
      window.MIGRATED_QUIZZES[book.id] = book.quizSets;
      if (book.bookNo) window.MIGRATED_QUIZZES[book.bookNo] = book.quizSets;
      if (book.serverId) window.MIGRATED_QUIZZES[book.serverId] = book.quizSets;
    });

    // 모달 닫기 및 렌더링 갱신
    selectedMasterQuizExcelFile = null;
    if (fileInput) fileInput.value = "";
    $("#masterQuizExcelModal").modal("hide");
    if (typeof renderMasterContents === "function") {
      renderMasterContents();
    }
    showMasterToast(`[${fileName}] 북퀴즈 대량 등록 완료: 총 ${groups.length}권의 도서에 ${parsedQuestions.length}문항이 성공적으로 등록되었습니다!`);

  } catch (err) {
    console.error("북퀴즈 파일 처리 오류:", err);
    alert(`파일을 읽고 처리하는 중 오류가 발생했습니다: ${err.message || err}`);
  }
}
