/**
 * 나노의 책장 - 초등 문해력 진단 평가 마스터 문항 은행 관리 모듈
 * (Master Literacy Item Bank Controller)
 * 
 * 마스터 관리자에서 표준 진단 문항(기본 341문항 · 2026-12-10 개편) 조회, 검색, 필터링, 신규 등록,
 * 수정, 삭제, 기본 복원 및 엑셀 다운로드를 전담합니다.
 * (운영 서버 API와 로컬 프리뷰 환경 모두에서 100% 실시간 작동 지원)
 */

(function (window, document) {
  'use strict';

  var PER_AREA = { 0: 3, 1: 7, 2: 7 };
  var REQUIRED_BAND_TOTAL = { 0: 15, 1: 35, 2: 35 };
  var AREAS = ['어휘이해력', '학습도구어', '요약', '비교', '추론'];

  function expectedChoiceCount(band, area, stratum) {
    if (Number(band) === 2) return 4;
    if (Number(band) === 1 && area === '학습도구어' && String(stratum) === '3') return 4;
    return 3;
  }

  function hasFullCoverage(items) {
    if (!Array.isArray(items) || !items.length) return false;
    for (var b = 0; b <= 2; b++) {
      for (var i = 0; i < AREAS.length; i++) {
        var area = AREAS[i];
        var sel = items.filter(function (it) {
          return Number(it.band) === b && it.area === area && it.status === '선정';
        }).length;
        if (sel < PER_AREA[b]) return false;
      }
    }
    return true;
  }

  // 내부 상태 관리
  var state = {
    items: [],
    version: '2026-12-10',
    revision: 0,
    isDefault: true,
    coverage: [],
    currentPage: 1,
    pageSize: 15,
    isLoading: false,
    editingItemId: null
  };

  // 스크립트 로드 시 즉시 시드 문항 데이터 사전 탑재 (화면 깜빡임 없는 초고속 로딩)
  function initSeedData() {
    if (window.NANO_LITERACY_SEED_BANK && (!state.items || state.items.length === 0)) {
      var seed = window.NANO_LITERACY_SEED_BANK;
      state.items = Array.isArray(seed.items) ? seed.items.slice() : [];
      state.version = (seed.meta && seed.meta.version) || seed.version || '2026-12-10';
      state.revision = 0;
      state.isDefault = true;
    }
  }
  initSeedData();

  /**
   * 문항 은행 데이터 로드 (서버 API 우선, 로컬 프리뷰 환경 완벽 지원)
   */
  async function loadBankData() {
    state.isLoading = true;
    var loaded = false;

    // 1. 서버 API 호출 시도 (운영 환경)
    try {
      var res = await fetch('/api/literacy?action=bank');
      if (res.ok) {
        var data = await res.json();
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          state.items = data.items;
          state.version = data.version || '2026-12-10';
          state.revision = Number(data.revision) || 0;
          state.isDefault = Boolean(data.isDefault);
          state.coverage = Array.isArray(data.coverage) ? data.coverage : [];
          loaded = true;
        }
      }
    } catch (e) {
      // 로컬 프리뷰나 정적 호스팅 환경일 수 있음
      console.warn('[MasterLiteracy] 서버 API 통신 불가(로컬 프리뷰 모드로 동작):', e);
    }

    // 2. 로컬 프리뷰 모드: 로컬 스토리지 편집본 확인 (개편 전 구버전 캐시면 무시하고 최신 시드 사용)
    if (!loaded) {
      try {
        var localEdited = localStorage.getItem('NANO_LITERACY_BANK_DATA');
        if (localEdited) {
          var parsed = JSON.parse(localEdited);
          if (Array.isArray(parsed.items) && hasFullCoverage(parsed.items)) {
            state.items = parsed.items;
            state.version = parsed.version || '로컬 편집본';
            state.revision = Number(parsed.revision) || 1;
            state.isDefault = false;
            loaded = true;
          }
        }
      } catch (err) {}
    }

    // 3. 로컬 편집본도 없으면 표준 시드 데이터(341문항) 탑재
    if (!loaded) {
      if (window.NANO_LITERACY_SEED_BANK) {
        var seed = window.NANO_LITERACY_SEED_BANK;
        state.items = Array.isArray(seed.items) ? seed.items.slice() : [];
        state.version = (seed.meta && seed.meta.version) || seed.version || '2026-12-10';
        state.revision = 0;
        state.isDefault = true;
        loaded = true;
      }
    }

    state.isLoading = false;
    return state.items;
  }

  /**
   * 상단 통계 카드 및 규정 충족 배지 갱신
   */
  function updateStats() {
    var totalEl = document.getElementById('statLiteracyTotal');
    var totalSub = document.getElementById('statLiteracyTotalSub');
    var b0El = document.getElementById('statLiteracyBand0');
    var b0Sub = document.getElementById('statLiteracyBand0Sub');
    var b1El = document.getElementById('statLiteracyBand1');
    var b1Sub = document.getElementById('statLiteracyBand1Sub');
    var b2El = document.getElementById('statLiteracyBand2');
    var b2Sub = document.getElementById('statLiteracyBand2Sub');
    var badgeEl = document.getElementById('masterLiteracyCoverageBadge');
    var countEl = document.getElementById('masterLiteracyItemCount');

    var all = state.items;
    var selectedCount = all.filter(function (i) { return i.status === '선정'; }).length;
    var reserveCount = all.filter(function (i) { return i.status !== '선정'; }).length;

    var b0 = all.filter(function (i) { return Number(i.band) === 0; });
    var b0Sel = b0.filter(function (i) { return i.status === '선정'; }).length;

    var b1 = all.filter(function (i) { return Number(i.band) === 1; });
    var b1Sel = b1.filter(function (i) { return i.status === '선정'; }).length;

    var b2 = all.filter(function (i) { return Number(i.band) === 2; });
    var b2Sel = b2.filter(function (i) { return i.status === '선정'; }).length;

    if (totalEl) totalEl.innerHTML = all.length + '<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">문항</span>';
    if (totalSub) totalSub.textContent = '선정 ' + selectedCount + '문항 / 예비 ' + reserveCount + '문항';

    if (b0El) b0El.innerHTML = b0.length + '<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">문항</span>';
    if (b0Sub) b0Sub.textContent = '3지선다 · 선정 ' + b0Sel + ' / 출제 ' + REQUIRED_BAND_TOTAL[0];

    if (b1El) b1El.innerHTML = b1.length + '<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">문항</span>';
    if (b1Sub) b1Sub.textContent = '3·4지선다 · 선정 ' + b1Sel + ' / 출제 ' + REQUIRED_BAND_TOTAL[1];

    if (b2El) b2El.innerHTML = b2.length + '<span style="font-size: 14px; font-weight: 600; margin-left: 2px;">문항</span>';
    if (b2Sub) b2Sub.textContent = '4지선다 · 선정 ' + b2Sel + ' / 출제 ' + REQUIRED_BAND_TOTAL[2];

    if (countEl) countEl.textContent = all.length;

    // 출제 충족 여부 점검 (밴드0 영역당 3문항=15, 밴드1·2 영역당 7문항=35 충족 필요)
    var isFullCoverage = hasFullCoverage(all);
    if (badgeEl) {
      if (isFullCoverage) {
        badgeEl.className = 'badge-soft badge-soft-success';
        badgeEl.innerHTML = '<i class="fa-solid fa-circle-check mr-1"></i>출제 규정 충족 (출제 15 / 35 / 35 · 보유 ' + b0Sel + ' / ' + b1Sel + ' / ' + b2Sel + ')';
      } else {
        badgeEl.className = 'badge-soft badge-soft-warn';
        badgeEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation mr-1"></i>출제 문항 부족 경고 (보유 ' + b0Sel + ' / ' + b1Sel + ' / ' + b2Sel + ')';
      }
    }
  }

  // 원칙 준수: 검색바에서는 항상 '검색' 버튼이나 Enter를 눌러야 선택한 조건이 적용되어 검색됨
  var appliedCriteria = {
    band: 'ALL',
    area: 'ALL',
    status: 'ALL',
    keyword: ''
  };

  /**
   * '검색' 버튼 클릭 또는 검색창 엔터 시 호출되어 앞서 선택한 조건들을 확정 반영하여 결과 조회
   */
  function searchMasterLiteracyBank() {
    var bandEl = document.getElementById('masterLiteracyBandFilter');
    var areaEl = document.getElementById('masterLiteracyAreaFilter');
    var statusEl = document.getElementById('masterLiteracyStatusFilter');
    var searchEl = document.getElementById('masterLiteracySearchInput');

    appliedCriteria.band = (bandEl && bandEl.value) ? bandEl.value : 'ALL';
    appliedCriteria.area = (areaEl && areaEl.value) ? areaEl.value : 'ALL';
    appliedCriteria.status = (statusEl && statusEl.value) ? statusEl.value : 'ALL';
    appliedCriteria.keyword = (searchEl && searchEl.value) ? searchEl.value.trim().toLowerCase() : '';

    renderMasterLiteracyBank(1);
  }

  /**
   * 필터링된 문항 목록 산출 (현재 확정 적용된 appliedCriteria 기준)
   */
  function getFilteredItems() {
    var bandVal = appliedCriteria.band;
    var areaVal = appliedCriteria.area;
    var statusVal = appliedCriteria.status;
    var searchVal = appliedCriteria.keyword;

    return state.items.filter(function (it) {
      if (bandVal !== 'ALL' && String(it.band) !== bandVal) return false;
      if (areaVal !== 'ALL' && it.area !== areaVal) return false;
      if (statusVal !== 'ALL' && it.status !== statusVal) return false;

      if (searchVal) {
        var idMatch = String(it.id || '').toLowerCase().indexOf(searchVal) !== -1;
        var qMatch = String(it.question || '').toLowerCase().indexOf(searchVal) !== -1;
        var pMatch = String(it.passage || '').toLowerCase().indexOf(searchVal) !== -1;
        var wMatch = String(it.word || '').toLowerCase().indexOf(searchVal) !== -1;
        if (!idMatch && !qMatch && !pMatch && !wMatch) return false;
      }
      return true;
    });
  }

  /**
   * 테이블 목록 및 페이지네이션 렌더링
   */
  async function renderMasterLiteracyBank(targetPage) {
    if (!state.items || state.items.length === 0) {
      await loadBankData();
    }
    updateStats();

    var filtered = getFilteredItems();
    var total = filtered.length;
    var pageSize = state.pageSize;
    var totalPages = Math.max(1, Math.ceil(total / pageSize));

    var page = Number(targetPage) || state.currentPage || 1;
    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;
    state.currentPage = page;

    var start = (page - 1) * pageSize;
    var paged = filtered.slice(start, start + pageSize);

    var tbody = document.getElementById('masterLiteracyTableBody');
    var countEl = document.getElementById('masterLiteracyItemCount');
    if (countEl) countEl.textContent = total;

    if (!tbody) return;

    if (!paged.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="text-center py-5 text-muted">' +
        '<i class="fa-solid fa-circle-exclamation mr-1" style="font-size: 20px;"></i><br>' +
        '<span style="font-size: 13.5px; font-weight: 600; display: inline-block; margin-top: 6px;">조건에 일치하는 문항이 없습니다.</span>' +
        '</td></tr>';
      renderPagination(0, 1, 1);
      return;
    }

    var html = '';
    paged.forEach(function (item, idx) {
      var rowNum = start + idx + 1;
      var bandBadge = '';
      if (Number(item.band) === 0) bandBadge = '<span class="badge-soft badge-soft-neutral">Band 0 (7세)</span>';
      else if (Number(item.band) === 1) bandBadge = '<span class="badge-soft badge-soft-neutral">Band 1 (초1~2)</span>';
      else bandBadge = '<span class="badge-soft badge-soft-neutral">Band 2 (초3~4)</span>';

      var stratumTag = '';
      if (item.stratum) {
        var stratumText = (item.area === '학습도구어') ? (item.stratum + '층') : item.stratum;
        stratumTag = '<div class="text-muted mt-1" style="font-size:11px;">' + escapeHtml(stratumText) + '</div>';
      }

      var statusBadge = (item.status === '선정')
        ? '<span class="badge-soft badge-soft-success">출제 선정</span>'
        : '<span class="badge-soft badge-soft-neutral">예비 문항</span>';

      var previewText = escapeHtml(item.question || '');
      var passageSnippet = item.passage ? '<div class="text-muted small mt-1" style="font-size: 11.5px; line-height: 1.4; max-height: 38px; overflow: hidden; text-overflow: ellipsis; white-space: normal;"><i class="fa-solid fa-quote-left mr-1 opacity-50"></i>' + escapeHtml(item.passage.slice(0, 90)) + (item.passage.length > 90 ? '...' : '') + '</div>' : '';

      var hasImage = (item.image || (Array.isArray(item.choiceImages) && item.choiceImages.some(Boolean)));
      var imageIcon = hasImage
        ? '<span class="text-success" title="삽화 포함"><i class="fa-solid fa-image"></i></span>'
        : '<span class="text-muted" style="opacity: 0.3;">-</span>';

      var answerDisplay = (Number(item.answer) + 1) + '번';

      html += '<tr style="font-size: 12.5px;">' +
        '<td class="text-center text-muted">' + rowNum + '</td>' +
        '<td class="text-center font-weight-bold font-monospace" style="color: var(--text-main);">' + escapeHtml(item.id) + '</td>' +
        '<td class="text-center">' + bandBadge + '</td>' +
        '<td class="text-center"><span class="badge-soft badge-soft-neutral">' + escapeHtml(item.area) + '</span>' + stratumTag + '</td>' +
        '<td class="text-center">' + statusBadge + '</td>' +
        '<td>' +
          '<div style="font-weight: 600; color: #2c2520;">' + previewText + '</div>' +
          passageSnippet +
        '</td>' +
        '<td class="text-center font-weight-bold" style="color: var(--text-main);">' + answerDisplay + '</td>' +
        '<td class="text-center">' + imageIcon + '</td>' +
        '<td class="text-center">' +
          '<div class="d-inline-flex gap-1">' +
            '<button type="button" class="btn btn-sm btn-beige-secondary" style="font-size: 12px; border-radius: 8px; padding: 5px 10px;" onclick="openMasterLiteracyModal(\'' + escapeHtml(item.id) + '\')">' +
              '<i class="fa-solid fa-pen mr-1"></i>수정' +
            '</button>' +
            '<button type="button" class="btn btn-sm btn-outline-danger ml-1" aria-label="문항 삭제" title="문항 삭제" style="font-size: 12px; border-radius: 8px; padding: 5px 9px;" onclick="deleteMasterLiteracyItem(\'' + escapeHtml(item.id) + '\')">' +
              '<i class="fa-solid fa-trash"></i>' +
            '</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    });

    tbody.innerHTML = html;
    renderPagination(total, page, totalPages);
  }

  /**
   * 하단 정갈한 페이지네이션 렌더링
   */
  function renderPagination(total, page, totalPages) {
    var infoEl = document.getElementById('masterLiteracyPageInfo');
    var navEl = document.getElementById('masterLiteracyPagination');
    if (infoEl) {
      if (total === 0) infoEl.innerHTML = '<span>총 <strong>0</strong>문항</span>';
      else {
        var startNum = (page - 1) * state.pageSize + 1;
        var endNum = Math.min(page * state.pageSize, total);
        infoEl.innerHTML = '<span>총 <strong>' + total.toLocaleString() + '</strong>문항 중 <strong>' + startNum + '–' + endNum + '</strong></span><span class="nano-page-pill">' + page + ' / ' + totalPages + ' 페이지</span>';
      }
    }
    if (!navEl) return;
    if (totalPages <= 1) {
      navEl.innerHTML = '';
      return;
    }

    var html = '<div class="nano-pagination-nav" role="navigation" aria-label="문해력 문항 페이지 이동">';
    // 첫 페이지 / 이전 페이지
    html += '<button type="button" class="nano-page-btn is-nav" onclick="renderMasterLiteracyBank(1)" title="첫 페이지"' + (page === 1 ? ' disabled' : '') + '><i class="fa-solid fa-angles-left"></i></button>';
    html += '<button type="button" class="nano-page-btn is-nav is-nav-prev" onclick="renderMasterLiteracyBank(' + (page - 1) + ')" title="이전 페이지"' + (page === 1 ? ' disabled' : '') + '><i class="fa-solid fa-chevron-left"></i></button>';

    var startP = Math.max(1, page - 3);
    var endP = Math.min(totalPages, page + 3);

    for (var p = startP; p <= endP; p++) {
      if (p === page) {
        html += '<button type="button" class="nano-page-btn is-active" aria-current="page">' + p + '</button>';
      } else {
        html += '<button type="button" class="nano-page-btn" onclick="renderMasterLiteracyBank(' + p + ')">' + p + '</button>';
      }
    }

    // 다음 페이지 / 끝 페이지
    html += '<button type="button" class="nano-page-btn is-nav is-nav-next" onclick="renderMasterLiteracyBank(' + (page + 1) + ')" title="다음 페이지"' + (page === totalPages ? ' disabled' : '') + '><i class="fa-solid fa-chevron-right"></i></button>';
    html += '<button type="button" class="nano-page-btn is-nav" onclick="renderMasterLiteracyBank(' + totalPages + ')" title="마지막 페이지"' + (page === totalPages ? ' disabled' : '') + '><i class="fa-solid fa-angles-right"></i></button>';
    html += '</div>';

    navEl.innerHTML = html;
  }

  /**
   * 필터 리셋
   */
  function resetFilters() {
    var b = document.getElementById('masterLiteracyBandFilter'); if (b) b.value = 'ALL';
    var a = document.getElementById('masterLiteracyAreaFilter'); if (a) a.value = 'ALL';
    var s = document.getElementById('masterLiteracyStatusFilter'); if (s) s.value = 'ALL';
    var q = document.getElementById('masterLiteracySearchInput'); if (q) q.value = '';

    appliedCriteria.band = 'ALL';
    appliedCriteria.area = 'ALL';
    appliedCriteria.status = 'ALL';
    appliedCriteria.keyword = '';

    renderMasterLiteracyBank(1);
  }

  /**
   * 문항 등록/수정 모달 열기
   */
  function openModal(itemId) {
    state.editingItemId = itemId || null;
    var modalTitle = document.getElementById('masterLiteracyModalTitle');
    var formId = document.getElementById('literacyFormItemId');
    var fBand = document.getElementById('literacyFormBand');
    var fArea = document.getElementById('literacyFormArea');
    var fStatus = document.getElementById('literacyFormStatus');
    var fStratum = document.getElementById('literacyFormStratum');
    var fWord = document.getElementById('literacyFormWord');
    var fSetId = document.getElementById('literacyFormSetId');
    var fPassage = document.getElementById('literacyFormPassage');
    var fQuestion = document.getElementById('literacyFormQuestion');
    var fImage = document.getElementById('literacyFormImage');
    var fImageDesc = document.getElementById('literacyFormImageDesc');
    var fRationale = document.getElementById('literacyFormRationale');

    if (itemId) {
      var item = state.items.find(function (i) { return i.id === itemId; });
      if (!item) {
        alert('해당 문항을 찾을 수 없습니다.');
        return;
      }
      if (modalTitle) modalTitle.innerHTML = '<i class="fa-solid fa-pen-to-square mr-2" style="color: var(--text-main);"></i>문항 수정 <span class="badge badge-light border ml-1">' + escapeHtml(item.id) + '</span>';
      if (formId) formId.value = item.id;
      if (fBand) fBand.value = String(item.band);
      if (fArea) fArea.value = item.area;
      if (fStatus) fStatus.value = item.status || '선정';
      if (fStratum) fStratum.value = item.stratum || '0';
      if (fWord) fWord.value = item.word || '';
      if (fSetId) fSetId.value = item.setId || '';
      if (fPassage) fPassage.value = item.passage || '';
      if (fQuestion) fQuestion.value = item.question || '';
      if (fImage) fImage.value = item.image || '';
      if (fImageDesc) fImageDesc.value = item.imageDesc || '';
      if (fRationale) fRationale.value = item.rationale || '';

      var choices = Array.isArray(item.choices) ? item.choices : [];
      for (var i = 0; i < 4; i++) {
        var cInput = document.getElementById('literacyChoice' + i);
        if (cInput) cInput.value = choices[i] || '';
      }
      var ansVal = Number(item.answer);
      var ansRadio = document.querySelector('input[name="literacyAnswerRadio"][value="' + ansVal + '"]');
      if (ansRadio) ansRadio.checked = true;

    } else {
      if (modalTitle) modalTitle.innerHTML = '<i class="fa-solid fa-plus-circle mr-2" style="color: var(--text-main);"></i>신규 문항 등록';
      if (formId) formId.value = '';
      if (fBand) fBand.value = '1';
      if (fArea) fArea.value = '어휘이해력';
      if (fStatus) fStatus.value = '선정';
      if (fStratum) fStratum.value = '0';
      if (fWord) fWord.value = '';
      if (fSetId) fSetId.value = '';
      if (fPassage) fPassage.value = '';
      if (fQuestion) fQuestion.value = '';
      if (fImage) fImage.value = '';
      if (fImageDesc) fImageDesc.value = '';
      if (fRationale) fRationale.value = '';

      for (var j = 0; j < 4; j++) {
        var cInput2 = document.getElementById('literacyChoice' + j);
        if (cInput2) cInput2.value = '';
      }
      var defRadio = document.querySelector('input[name="literacyAnswerRadio"][value="0"]');
      if (defRadio) defRadio.checked = true;
    }

    document.getElementById('literacyImageFile').value = '';
    previewImage();
    syncModalFields(itemId && item ? item.stratum : undefined);

    if (window.jQuery && jQuery('#masterLiteracyItemModal').modal) {
      jQuery('#masterLiteracyItemModal').modal('show');
    } else {
      var modalEl = document.getElementById('masterLiteracyItemModal');
      if (modalEl) modalEl.style.display = 'block';
    }
  }

  /**
   * 밴드/영역/층위에 맞게 층위 선택 목록과 3·4지선다 보기 입력칸을 동기화합니다.
   * (밴드1 학습도구어 3층은 초3 유입 문항이라 4지선다 규격 적용)
   */
  function syncModalFields(preferredStratum) {
    var band = Number((document.getElementById('literacyFormBand') || {}).value || 0);
    var area = (document.getElementById('literacyFormArea') || {}).value || '어휘이해력';
    var stratumWrap = document.getElementById('literacyStratumWrap');
    var stratumLabel = document.getElementById('literacyStratumLabel');
    var fStratum = document.getElementById('literacyFormStratum');
    var activeStratum = '';

    if (fStratum && stratumWrap) {
      var curVal = preferredStratum != null ? String(preferredStratum) : String(fStratum.value || '');
      if (area === '학습도구어') {
        stratumWrap.style.display = 'block';
        if (stratumLabel) stratumLabel.textContent = '학습도구어 층위 (난이도 0~5)';
        var toolOpts = [
          ['0', '0층 (기초)'],
          ['1', '1층 (초1)'],
          ['2', '2층 (초2)'],
          ['3', '3층 (초3 · 4보기)'],
          ['4', '4층 (초4)'],
          ['5', '5층 (초5)']
        ];
        fStratum.innerHTML = toolOpts.map(function (o) {
          return '<option value="' + o[0] + '">' + o[1] + '</option>';
        }).join('');
        var validTool = toolOpts.some(function (o) { return o[0] === curVal; });
        fStratum.value = validTool ? curVal : (band === 0 ? '0' : band === 1 ? '1' : '3');
        activeStratum = fStratum.value;
      } else if (band === 1 || band === 2) {
        stratumWrap.style.display = 'block';
        if (stratumLabel) stratumLabel.textContent = '난이도 층 (쉬움/어려움)';
        var fixedOpts = [
          ['쉬움', '쉬움 (기본)'],
          ['어려움', '어려움 (심화)']
        ];
        fStratum.innerHTML = fixedOpts.map(function (o) {
          return '<option value="' + o[0] + '">' + o[1] + '</option>';
        }).join('');
        var validFixed = fixedOpts.some(function (o) { return o[0] === curVal; });
        fStratum.value = validFixed ? curVal : '쉬움';
        activeStratum = fStratum.value;
      } else {
        stratumWrap.style.display = 'none';
      }
    }

    var choice3Wrap = document.getElementById('literacyChoice3Wrap');
    var choice3Input = document.getElementById('literacyChoice3');
    var expected = expectedChoiceCount(band, area, activeStratum);
    if (choice3Wrap) {
      if (expected === 4) {
        choice3Wrap.style.display = 'flex';
        if (choice3Input) choice3Input.required = true;
      } else {
        choice3Wrap.style.display = 'none';
        if (choice3Input) choice3Input.required = false;
        var ansRadio = document.querySelector('input[name="literacyAnswerRadio"]:checked');
        if (ansRadio && Number(ansRadio.value) === 3) {
          var firstRadio = document.querySelector('input[name="literacyAnswerRadio"][value="0"]');
          if (firstRadio) firstRadio.checked = true;
        }
      }
    }
  }

  function onBandChanged() { syncModalFields(); }
  function onAreaChanged() { syncModalFields(); }
  function onStratumChanged() { syncModalFields(); }

  /**
   * 이미지 주소 미리보기와 파일 업로드
   */
  var uploadingImage = false;
  var imageRequest = 0;
  function previewImage() {
    imageRequest++;
    var url = document.getElementById('literacyFormImage').value.trim();
    var img = document.getElementById('literacyImagePreview');
    var allowed = /^(https:\/\/|resources\/literacy\/|\/api\/literacy\?action=image&id=)/.test(url);
    img.style.display = url && allowed ? 'block' : 'none';
    if (url && allowed) img.src = url; else img.removeAttribute('src');
    document.getElementById('literacyImageStatus').textContent = url && !allowed ? 'https 이미지 주소를 입력해 주세요.' : 'PNG · JPG · WEBP / 최대 500KB';
  }
  function clearImage() {
    document.getElementById('literacyFormImage').value = '';
    document.getElementById('literacyImageFile').value = '';
    previewImage();
  }
  async function uploadImage(input) {
    var file = input.files && input.files[0];
    if (!file || uploadingImage) return;
    var status = document.getElementById('literacyImageStatus');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 500 * 1024) {
      status.textContent = 'PNG, JPG, WEBP 이미지를 500KB 이하로 선택해 주세요.';
      input.value = ''; return;
    }
    var request = ++imageRequest;
    uploadingImage = true; input.disabled = true;
    status.textContent = '이미지를 업로드하고 있습니다…';
    try {
      var data = await new Promise(function(resolve, reject) {
        var reader = new FileReader();
        reader.onload = function() { resolve(String(reader.result).split(',')[1]); };
        reader.onerror = function() { reject(new Error('파일을 읽지 못했습니다. 다시 선택해 주세요.')); };
        reader.readAsDataURL(file);
      });
      var response = await fetch('/api/literacy?action=image_upload', {
        method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mime:file.type,base64:data})
      });
      var result = await response.json();
      if (!response.ok) throw new Error(result.error || '업로드하지 못했습니다.');
      if (request !== imageRequest) return;
      document.getElementById('literacyFormImage').value = result.url;
      previewImage();
      status.textContent = '업로드 완료 · 문항을 저장하면 이미지가 연결됩니다.';
    } catch(e) { if (request === imageRequest) status.textContent = e.message || '업로드하지 못했습니다. 다시 시도해 주세요.'; }
    finally { uploadingImage = false; input.disabled = false; input.value = ''; }
  }

  /**
   * 문항 저장 (API 호출 + 로컬 스토리지 동기화)
   */
  async function saveItem() {
    if (uploadingImage) { alert('이미지 업로드가 끝난 뒤 저장해 주세요.'); return; }
    var fBand = document.getElementById('literacyFormBand');
    var fArea = document.getElementById('literacyFormArea');
    var fStatus = document.getElementById('literacyFormStatus');
    var fStratum = document.getElementById('literacyFormStratum');
    var fWord = document.getElementById('literacyFormWord');
    var fSetId = document.getElementById('literacyFormSetId');
    var fPassage = document.getElementById('literacyFormPassage');
    var fQuestion = document.getElementById('literacyFormQuestion');
    var fImage = document.getElementById('literacyFormImage');
    var fImageDesc = document.getElementById('literacyFormImageDesc');
    var fRationale = document.getElementById('literacyFormRationale');
    var itemId = (document.getElementById('literacyFormItemId') || {}).value || '';

    var band = Number(fBand ? fBand.value : 0);
    var area = fArea ? fArea.value : '어휘이해력';
    var status = fStatus ? fStatus.value : '선정';
    var question = (fQuestion ? fQuestion.value : '').trim();
    var passage = (fPassage ? fPassage.value : '').trim() || null;
    var word = (fWord ? fWord.value : '').trim() || null;
    var setId = (fSetId ? fSetId.value : '').trim() || null;
    var image = (fImage ? fImage.value : '').trim() || null;
    var imageDesc = (fImageDesc ? fImageDesc.value : '').trim() || null;
    var rationale = (fRationale ? fRationale.value : '').trim() || undefined;
    var stratum = (area === '학습도구어')
      ? (fStratum ? fStratum.value : '0')
      : ((band === 1 || band === 2) ? (fStratum ? fStratum.value : '쉬움') : undefined);

    if (!question) {
      alert('문제(발문)를 입력해 주세요.');
      if (fQuestion) fQuestion.focus();
      return;
    }

    var expectedCount = expectedChoiceCount(band, area, stratum);
    var choices = [];
    for (var i = 0; i < expectedCount; i++) {
      var cVal = ((document.getElementById('literacyChoice' + i) || {}).value || '').trim();
      if (!cVal) {
        alert((i + 1) + '번 보기 내용을 입력해 주세요.');
        var cInput = document.getElementById('literacyChoice' + i);
        if (cInput) cInput.focus();
        return;
      }
      choices.push(cVal);
    }

    var checkedRadio = document.querySelector('input[name="literacyAnswerRadio"]:checked');
    var answer = checkedRadio ? Number(checkedRadio.value) : 0;
    if (answer >= expectedCount) answer = 0;

    var existingItem = state.items.find(function(it) { return it.id === itemId; });
    var payloadItem = {
      choiceImages: existingItem ? existingItem.choiceImages : undefined,
      id: itemId || undefined,
      band: band,
      area: area,
      status: status,
      question: question,
      passage: passage,
      word: word,
      setId: setId,
      image: image,
      imageDesc: imageDesc,
      rationale: rationale,
      choices: choices,
      answer: answer,
      stratum: stratum
    };

    try {
      var res = await fetch('/api/literacy?action=bank_save', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: state.revision, item: payloadItem })
      });
      var json = await res.json();
      if (!res.ok) throw new Error(json.error || '문항을 저장하지 못했습니다.');
      if (json.id) payloadItem.id = json.id;
    } catch (e) {
      alert(e.message || '서버에 연결하지 못했습니다. 다시 시도해 주세요.');
      return;
    }

    // 로컬 메모리 및 로컬 스토리지에 즉시 동기화
    var existingIdx = state.items.findIndex(function (it) { return it.id === payloadItem.id; });
    if (existingIdx >= 0) {
      state.items[existingIdx] = payloadItem;
    } else {
      state.items.unshift(payloadItem);
    }
    state.revision += 1;
    state.isDefault = false;

    try {
      localStorage.setItem('NANO_LITERACY_BANK_DATA', JSON.stringify({
        items: state.items,
        version: state.version,
        revision: state.revision
      }));
    } catch (lsErr) {}

    if (window.showMasterToast) showMasterToast('문항이 성공적으로 저장되었습니다!');
    else alert('문항이 성공적으로 저장되었습니다!');

    if (window.jQuery && jQuery('#masterLiteracyItemModal').modal) {
      jQuery('#masterLiteracyItemModal').modal('hide');
    } else {
      var modalEl = document.getElementById('masterLiteracyItemModal');
      if (modalEl) modalEl.style.display = 'none';
    }

    renderMasterLiteracyBank(state.currentPage);
  }

  /**
   * 문항 삭제
   */
  async function deleteItem(itemId) {
    var delItemMsg = '정말 [' + itemId + '] 문항을 삭제하시겠습니까?\n출제 선정 문항 삭제 시 영역별 규정 문항수(밴드0 3문항 · 밴드1·2 7문항)가 부족하면 삭제가 차단될 수 있습니다.';
    if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(delItemMsg) : confirm(delItemMsg))) {
      return;
    }

    try {
      await fetch('/api/literacy?action=bank_delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: state.revision, id: itemId })
      });
    } catch (e) {}

    state.items = state.items.filter(function (it) { return it.id !== itemId; });
    state.revision += 1;
    state.isDefault = false;

    try {
      localStorage.setItem('NANO_LITERACY_BANK_DATA', JSON.stringify({
        items: state.items,
        version: state.version,
        revision: state.revision
      }));
    } catch (lsErr) {}

    if (window.showMasterToast) showMasterToast('문항이 삭제되었습니다.');
    renderMasterLiteracyBank(state.currentPage);
  }

  /**
   * 기본 341문항으로 복원
   */
  async function resetBank() {
    var resetBankMsg = '문항 은행을 초기 표준 341문항으로 되돌리시겠습니까?\n추가하거나 수정한 문항은 모두 기본 상태로 재설정됩니다.';
    if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(resetBankMsg) : confirm(resetBankMsg))) {
      return;
    }

    try {
      await fetch('/api/literacy?action=bank_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
    } catch (e) {}

    try {
      localStorage.removeItem('NANO_LITERACY_BANK_DATA');
    } catch (lsErr) {}

    if (window.NANO_LITERACY_SEED_BANK && Array.isArray(window.NANO_LITERACY_SEED_BANK.items)) {
      var seed = window.NANO_LITERACY_SEED_BANK;
      state.items = seed.items.slice();
      state.version = (seed.meta && seed.meta.version) || seed.version || '2026-12-10';
      state.revision = 0;
      state.isDefault = true;
    } else {
      await loadBankData();
    }

    if (window.showMasterToast) showMasterToast('초기 표준 341문항으로 복원되었습니다.');
    renderMasterLiteracyBank(1);
  }

  /**
   * 엑셀/CSV 다운로드
   */
  function exportToExcel() {
    var items = getFilteredItems();
    if (!items.length) {
      alert('다운로드할 문항이 없습니다.');
      return;
    }

    var headers = ['문항코드', '밴드', '영역', '출제상태', '층위', '어휘', '세트', '지문', '문제(발문)', '보기1', '보기2', '보기3', '보기4', '정답번호(1~4)', '정답보기', '삽화경로', '정답해설'];
    var rows = [headers];

    items.forEach(function (it) {
      var ansNum = (Number(it.answer) + 1);
      var ansText = (Array.isArray(it.choices) && it.choices[it.answer]) || '';
      var c = it.choices || [];
      rows.push([
        it.id || '',
        'Band ' + it.band,
        it.area || '',
        it.status || '',
        it.stratum || '',
        it.word || '',
        it.setId || '',
        it.passage || '',
        it.question || '',
        c[0] || '',
        c[1] || '',
        c[2] || '',
        c[3] || '',
        ansNum,
        ansText,
        it.image || '',
        it.rationale || ''
      ]);
    });

    if (window.XLSX && XLSX.utils && XLSX.writeFile) {
      var ws = XLSX.utils.aoa_to_sheet(rows);
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '문해력문항은행');
      XLSX.writeFile(wb, '초등문해력진단_문항은행_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    } else {
      var csvContent = '\uFEFF' + rows.map(function (row) {
        return row.map(function (field) {
          var s = String(field == null ? '' : field).replace(/"/g, '""');
          return '"' + s + '"';
        }).join(',');
      }).join('\r\n');

      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '초등문해력진단_문항은행_' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  // 전역 노출 API 브릿지
  window.NanoMasterLiteracy = {
    loadBankData: loadBankData,
    renderMasterLiteracyBank: renderMasterLiteracyBank,
    searchMasterLiteracyBank: searchMasterLiteracyBank,
    openModal: openModal,
    saveItem: saveItem,
    deleteItem: deleteItem,
    resetBank: resetBank,
    resetFilters: resetFilters,
    exportToExcel: exportToExcel,
    onBandChanged: onBandChanged,
    onAreaChanged: onAreaChanged,
    onStratumChanged: onStratumChanged,
    previewImage: previewImage, uploadImage: uploadImage, clearImage: clearImage
  };

  // HTML 인라인 이벤트용 글로벌 래퍼
  window.renderMasterLiteracyBank = renderMasterLiteracyBank;
  window.searchMasterLiteracyBank = searchMasterLiteracyBank;
  window.openMasterLiteracyModal = openModal;
  window.saveMasterLiteracyItem = saveItem;
  window.deleteMasterLiteracyItem = deleteItem;
  window.resetMasterLiteracyBank = resetBank;
  window.resetMasterLiteracyFilters = resetFilters;
  window.exportMasterLiteracyToExcel = exportToExcel;
  window.onLiteracyBandChanged = onBandChanged;
  window.onLiteracyAreaChanged = onAreaChanged;
  window.onLiteracyStratumChanged = onStratumChanged;
  window.previewLiteracyImage = previewImage;
  window.uploadLiteracyImage = uploadImage;
  window.clearLiteracyImage = clearImage;

  // DOMContentLoaded 시점에 즉시 시드 데이터 기반 1차 렌더링 준비 (선제적 렌더링)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initSeedData();
      renderMasterLiteracyBank(1);
    });
  } else {
    initSeedData();
    renderMasterLiteracyBank(1);
  }

})(window, document);
