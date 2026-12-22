/* ============================================================
 * 콘텐츠 공유 관리 & 보안 나노시트 선택 모달 (Admin & Master 공용)
 * ============================================================ */
(function (global) {
  var state = {
    items: [],
    received: [],
    catalog: [],
    loading: false,
    error: '',
    // 내가 등록한 북퀴즈·나노시트 공개/비공개 관리 상태 (초기 진입 시 기본 접힘)
    myExpanded: false,
    myItems: [],
    mySummary: {
      total: 0,
      quizTotal: 0,
      quizPublic: 0,
      quizPrivate: 0,
      sheetTotal: 0,
      sheetPublic: 0,
      sheetPrivate: 0,
      publicTotal: 0,
      privateTotal: 0
    },
    myFilteredTotal: 0,
    myPage: 1,
    myPageSize: 15,
    myTotalPages: 1,
    myType: 'all',       // 'all' | 'quiz' | 'sheet'
    myVisibility: 'all', // 'all' | 'Y' | 'N'
    mySort: 'RECENT',    // 'RECENT' | 'PRIVATE_FIRST' | 'TITLE'
    myQuery: '',
    myAppliedQuery: '',
    myLoading: false,
    myError: '',
    mySelected: {},
    myBusy: {},
    // 다수의 공유 폴더를 효율적으로 탐색·관리하기 위한 UI 상태
    ownQuery: '',
    ownSort: 'RECENT', // 'RECENT' | 'NAME' | 'BOOKS' | 'ACADEMIES'
    ownView: 'list',   // 'list' (컴팩트 목록형 기본) | 'grid' (다열 카드형)
    ownLimit: 15,
    expandedOwnIds: {},
    receivedQuery: '',
    receivedLimit: 15
  };
  var FOLDER_PAGE_SIZE = 15;
  var MY_CONTENT_PAGE_SIZE = 15;
  var CHUNK_SIZE = 750000;

  // 공개/비공개 라디오 버튼 공통 렌더러 (내 콘텐츠 공개 설정 및 나노시트 모달 공용)
  function renderVisRadios(inputName, selectedVal, extraAttr, ariaLabel) {
    var isPub = selectedVal !== 'N';
    return (
      '<div class="sharing-vis-radio-group" role="radiogroup" aria-label="' + esc(ariaLabel || '공개 여부') + '">' +
        '<label class="sharing-vis-radio-option' + (isPub ? ' is-selected is-public' : '') + '">' +
          '<input type="radio" name="' + inputName + '" value="Y"' + (extraAttr ? ' ' + extraAttr : '') + (isPub ? ' checked' : '') + '>' +
          '<span>공개</span>' +
        '</label>' +
        '<label class="sharing-vis-radio-option' + (!isPub ? ' is-selected is-private' : '') + '">' +
          '<input type="radio" name="' + inputName + '" value="N"' + (extraAttr ? ' ' + extraAttr : '') + (!isPub ? ' checked' : '') + '>' +
          '<span>비공개</span>' +
        '</label>' +
      '</div>'
    );
  }

  function syncRadioGroupStyles(groupEl, activeVal) {
    if (!groupEl) return;
    groupEl.querySelectorAll('.sharing-vis-radio-option').forEach(function (labelEl) {
      var r = labelEl.querySelector('input[type="radio"]');
      var isMatch = Boolean(r && r.value === activeVal);
      labelEl.className = 'sharing-vis-radio-option' + (isMatch ? (' is-selected ' + (activeVal === 'Y' ? 'is-public' : 'is-private')) : '');
    });
  }

  // 나노 본사와 정독 본사 출제처 명칭을 화면에서 구분 표시합니다.
  function formatOriginBadgeName(rawName, ownerBrand) {
    var clean = String(rawName || '').trim();
    if (ownerBrand === 'JD' || /정답이\s*있는\s*독서|정독\s*본사/.test(clean)) {
      return (clean && !/^(본사|HQ)$/i.test(clean)) ? clean : '정답이 있는 독서 본사';
    }
    if (!clean || /^(본사|본사\s*직속(\s*\((공용|HQ)\))?|HQ|나노\s*본사|나노의\s*책장\s*본사)$/i.test(clean)) {
      return '나노 본사';
    }
    return clean;
  }

  // XSS 방지를 위한 HTML 이스케이프
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 안전한 이미지 경로만 허용
  function safeImg(url) {
    var raw = String(url || '').trim();
    if (!raw || /^javascript:/i.test(raw)) return '';
    if (/^(https?:\/\/|\/|\.\/|resources\/|assets\/|images\/|data:image\/)/i.test(raw)) return raw;
    return '';
  }

  // 호스트 포털 토스트 또는 기본 알림 호출
  function notify(message) {
    if (typeof global.showAcademyToast === 'function') return global.showAcademyToast(message);
    if (typeof global.showMasterToast === 'function') return global.showMasterToast(message);
    alert(message);
  }

  // 공통 JSON 요청 (세션 쿠키 + JSON 본문)
  async function request(url, body) {
    var options = { credentials: 'same-origin' };
    if (body !== undefined) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(body);
    }
    var response = await fetch(url, options);
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || ('요청을 처리하지 못했습니다. (' + response.status + ')'));
    return data;
  }

  // 모달 <dialog> 생성 헬퍼
  function openModal(html, extraClass) {
    var old = document.getElementById('nanoContentSharingDialog');
    if (old) old.remove();
    var dialog = document.createElement('dialog');
    dialog.id = 'nanoContentSharingDialog';
    dialog.className = extraClass ? ('sharing-dialog ' + extraClass) : 'sharing-dialog';
    dialog.innerHTML = html;
    dialog.addEventListener('close', function () {
      dialog.remove();
    });
    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', 'open');
    }
    return dialog;
  }

  // PDF 파일 Base64 분할 업로드 (최대 25MB)
  async function uploadFile(file, onProgress) {
    if (!file || file.size > 25 * 1024 * 1024) throw new Error('25MB 이하의 PDF 파일을 선택해 주세요.');
    var header = await file.slice(0, 5).text();
    if (header !== '%PDF-') throw new Error('유효한 PDF 파일만 등록할 수 있습니다.');
    var ids = [];
    for (var offset = 0, index = 0; offset < file.size; offset += CHUNK_SIZE, index++) {
      var chunk = file.slice(offset, offset + CHUNK_SIZE);
      var bytes = new Uint8Array(await chunk.arrayBuffer());
      var binary = '';
      for (var i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      }
      var res = await request('/api/content?action=sheet-chunk', {
        name: file.name,
        index: index,
        base64: btoa(binary)
      });
      ids.push(res.id);
      if (onProgress) onProgress(Math.min(100, Math.round(((offset + chunk.size) / file.size) * 100)));
    }
    return ids;
  }

  async function saveSheet(book, file, isPublic, existing, onProgress, customName) {
    var trimmedName = customName !== undefined && customName !== null ? String(customName).trim() : '';
    var payload = {
      id: existing && existing.id,
      revision: existing ? existing.revision : 0,
      bookId: book.serverId || book.id || book.bookNo,
      name: trimmedName || (file && file.name) || (existing && existing.name) || ((book.title || 'book') + '_나노시트.pdf'),
      isPublic: isPublic
    };
    if (file) payload.fileIds = await uploadFile(file, onProgress);
    return request('/api/content?action=worksheet', payload);
  }

  // 로컬 미리보기(비서버) 환경 여부 판별
  function isServerMode() {
    if (typeof global === 'undefined') return false;
    if (global.NANO_SERVER_DATA === true) return true;
    return !!(global.NanoPortal && global.NanoPortal.remote);
  }

  // 나노시트 목록 확인(view) / 업로드·공개설정·삭제(manage) 공용 모달
  async function openSheets(book, openPdf, opts) {
    if (!book) return;
    opts = opts || {};
    var mode = opts.mode === 'manage' ? 'manage' : 'view';
    var onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
    var bookId = book.serverId || book.bookNo || book.id;

    async function fetchSheetState() {
      if (isServerMode()) {
        return request('/api/content?action=worksheets&bookId=' + encodeURIComponent(bookId));
      }
      // 오프라인/정적 미리보기 모드 로컬 fallback
      var list = Array.isArray(book.worksheetList) ? book.worksheetList.slice() : [];
      if (list.length === 0 && (book.hasSheet || book.sheet || book.pdfBlob || book.pdfDataUrl || book.worksheetUrl)) {
        list = [{
          id: 'local-' + book.id,
          bookId: book.id,
          name: book.materialName || ((book.title || '도서') + '_나노시트.pdf'),
          academyName: book.academyName || '본사',
          isPublic: 'Y',
          isMine: true,
          revision: 0,
          url: book.worksheetUrl || book.pdfUrl || book.pdfDataUrl || ''
        }];
      }
      book.worksheetList = list;
      return { canUpload: true, items: list };
    }

    var data;
    try {
      data = await fetchSheetState();
    } catch (err) {
      notify((err && err.message) || '나노시트 목록을 불러오지 못했습니다.');
      return;
    }
    data.items = Array.isArray(data.items) ? data.items : [];
    var canUpload = data.canUpload !== false;

    function syncBookMeta() {
      book.worksheetList = data.items.slice();
      book.hasSheet = data.items.length > 0;
      book.sheet = data.items.length > 0;
      book.worksheetUrl = data.items[0] ? data.items[0].url : null;
      book.pdfUrl = data.items[0] ? data.items[0].url : null;
      book.materialName = data.items[0] ? data.items[0].name : null;
      // 콘텐츠 관리에서 시트를 변경한 뒤 콘텐츠 공유 탭으로 돌아갈 때 최신 목록이 반영되도록 캐시 만료
      state.loadedAt = 0;
      if (onChange) onChange(data.items, book);
    }

    function buildBodyHtml(statusMsg, isError) {
      var sheetRows = data.items.map(function (s, idx) {
        var isPublic = s.isPublic !== 'N';
        var visClass = isPublic ? 'is-public' : 'is-private';
        var visLabel = isPublic ? '공개' : '비공개';
        var itemCls = 'sharing-sheet-item' + (s.isMine ? ' is-mine' : '');
        var controlsHtml = '';
        if (mode === 'manage') {
          if (s.isMine) {
            controlsHtml =
              '<div class="sharing-sheet-controls">' +
                renderVisRadios('sharingSheetVis_' + idx, isPublic ? 'Y' : 'N', 'data-vis-radio="' + idx + '"', '나노시트 공개 여부') +
                '<button type="button" class="btn-beige-secondary sharing-btn-sm" data-edit-toggle="' + idx + '" style="height: 34px; padding: 0 11px;">' +
                  '<i class="fa-solid fa-pen-to-square"></i> 수정' +
                '</button>' +
                '<button type="button" class="sharing-btn-danger-outline" data-delete="' + idx + '" style="height: 34px; padding: 0 11px;">' +
                  '<i class="fa-solid fa-trash-can"></i> 삭제' +
                '</button>' +
              '</div>' +
              '<div class="sharing-sheet-edit-box" data-edit-box="' + idx + '" style="display: none; margin-top: 10px; padding: 12px; border-radius: 10px; border: 1px solid var(--border-medium, #e2d9cc); background: #faf7f2;">' +
                '<div style="font-size: 12px; font-weight: 700; color: #475569; margin-bottom: 6px;">' +
                  '<i class="fa-solid fa-pen-to-square text-primary"></i> 나노시트 수정 (기존 출제처: ' + esc(formatOriginBadgeName(s.academyName, s.ownerBrand)) + ' 유지)' +
                '</div>' +
                '<div style="display: flex; flex-direction: column; gap: 8px;">' +
                  '<input type="text" class="sharing-input" data-edit-name="' + idx + '" maxlength="200" value="' + esc(s.name) + '" placeholder="자료명 입력 (예: 도서명_나노시트.pdf)">' +
                  '<input type="file" class="sharing-input" data-edit-file="' + idx + '" accept=".pdf,application/pdf" style="height: auto; padding: 6px 10px;">' +
                  '<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">' +
                    '<span style="font-size: 11.5px; color: #64748b;" data-edit-status="' + idx + '">새 PDF를 선택하지 않으면 기존 파일을 유지하고 자료명만 수정합니다.</span>' +
                    '<div style="display: flex; gap: 6px; margin-left: auto;">' +
                      '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-edit-cancel="' + idx + '">취소</button>' +
                      '<button type="button" class="btn-beige-primary sharing-btn-xs" data-edit-save="' + idx + '"><i class="fa-solid fa-check"></i> 변경 저장</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>';
          } else {
            controlsHtml =
              '<div class="sharing-sheet-readonly">' +
                '<i class="fa-solid fa-lock mr-1"></i>타 기관(또는 본사)이 등록한 나노시트입니다. 본인이 등록한 시트만 수정·삭제할 수 있습니다.' +
              '</div>';
          }
        }

        return (
          '<div class="' + itemCls + '">' +
            '<div class="sharing-sheet-top">' +
              '<div class="sharing-sheet-info">' +
                '<div class="sharing-sheet-name">' +
                  '<i class="fa-solid fa-file-pdf text-danger"></i>' +
                  '<span>' + esc(s.name) + '</span>' +
                '</div>' +
                '<div class="sharing-sheet-meta">' +
                  '<span class="sharing-sheet-badge">' + esc(formatOriginBadgeName(s.academyName, s.ownerBrand)) + '</span>' +
                  '<span class="sharing-sheet-badge ' + visClass + '">' + visLabel + '</span>' +
                  (s.isMine && !s.isExternalManaged ? '<span class="sharing-sheet-badge is-mine"><i class="fa-solid fa-user-check"></i> 내 등록</span>' : '') +
                '</div>' +
              '</div>' +
              '<button type="button" class="btn-beige-primary sharing-btn-sm" data-open="' + idx + '">' +
                '<i class="fa-solid fa-eye"></i> ' + (mode === 'manage' ? '미리보기' : '열람하기') +
              '</button>' +
            '</div>' +
            controlsHtml +
          '</div>'
        );
      }).join('');

      var listSectionTitle =
        '<div class="sharing-sheet-section-title">' +
          '<span>등록된 나노시트 (' + data.items.length + '건)</span>' +
          (mode === 'view' ? '<span style="font-size: 11.5px; font-weight: 600; color: var(--text-muted, #786d63);">원하는 나노시트를 선택해 열람하세요.</span>' : '') +
        '</div>';

      var listHtml = sheetRows
        ? '<div class="sharing-sheet-list">' + sheetRows + '</div>'
        : (mode === 'manage'
            ? '<div class="sharing-empty-state"><i class="fa-regular fa-file-pdf sharing-empty-icon"></i><p>아직 등록된 나노시트가 없습니다.</p><small>아래에서 새 PDF 나노시트를 업로드하고 공개/비공개 여부를 선택할 수 있습니다.</small></div>'
            : '<div class="sharing-empty-state"><i class="fa-regular fa-file-pdf sharing-empty-icon"></i><p>열람할 수 있는 나노시트가 없습니다.</p><small>관리 컬럼의 [나노시트 관리] 버튼에서 새 나노시트를 등록해 주세요.</small></div>');

      var uploadSection = (mode === 'manage' && canUpload) ? (
        '<div class="sharing-sheet-upload-box">' +
          '<div style="font-weight: 800; font-size: 13.5px; display: flex; align-items: center; gap: 6px;">' +
            '<i class="fa-solid fa-cloud-arrow-up text-primary"></i> 새 나노시트 PDF 업로드' +
          '</div>' +
          '<input type="file" id="sharingNewSheetFile" accept=".pdf,application/pdf" class="sharing-input" style="height: auto; padding: 8px 10px;">' +
          '<div class="sharing-sheet-upload-row">' +
            renderVisRadios('sharingNewSheetVis', 'Y', '', '새 나노시트 공개 여부') +
            '<button type="button" class="btn-beige-primary sharing-btn-sm" id="sharingUploadBtn" style="margin-left: auto;">' +
              '<i class="fa-solid fa-upload"></i> 나노시트 등록' +
            '</button>' +
          '</div>' +
          '<p class="sharing-status-text' + (isError ? ' is-error' : '') + '" id="sharingUploadStatus">' + esc(statusMsg || '') + '</p>' +
        '</div>'
      ) : (statusMsg ? '<p class="sharing-status-text' + (isError ? ' is-error' : '') + '" id="sharingUploadStatus">' + esc(statusMsg) + '</p>' : '');

      return listSectionTitle + listHtml + uploadSection;
    }

    var headTitle = mode === 'manage' ? (esc(book.title) + ' — 나노시트 관리') : (esc(book.title) + ' — 나노시트 선택');
    var headDesc = mode === 'manage'
      ? '나노시트(PDF) 업로드, 공개/비공개 설정 변경 및 본인 등록 시트 삭제를 관리합니다.'
      : '등록된 나노시트 목록에서 열람할 자료를 선택하세요.';

    var dialog = openModal(
      '<form class="sharing-dialog-form" method="dialog">' +
        '<div class="sharing-dialog-head">' +
          '<div>' +
            '<h3><i class="fa-solid fa-file-pdf text-danger"></i> ' + headTitle + '</h3>' +
            '<p>' + headDesc + '</p>' +
          '</div>' +
          '<button type="button" class="sharing-close-icon" value="close" id="sharingSheetCloseBtn" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="sharing-dialog-body" id="sharingSheetBody">' +
          buildBodyHtml('', false) +
        '</div>' +
        '<div class="sharing-dialog-foot">' +
          '<button type="button" class="btn-beige-secondary" id="sharingSheetFootClose">닫기</button>' +
        '</div>' +
      '</form>'
    );

    dialog.querySelector('#sharingSheetCloseBtn').onclick = function () { dialog.close(); };
    dialog.querySelector('#sharingSheetFootClose').onclick = function () { dialog.close(); };

    function renderAndBindBody(statusMsg, isError) {
      var bodyEl = dialog.querySelector('#sharingSheetBody');
      if (bodyEl) bodyEl.innerHTML = buildBodyHtml(statusMsg, isError);
      bindBodyEvents();
    }

    function bindBodyEvents() {
      dialog.querySelectorAll('[data-open]').forEach(function (button) {
        button.onclick = function () {
          var sheet = data.items[Number(button.dataset.open)];
          if (!sheet) return;
          dialog.close();
          openPdf(sheet.url, sheet);
        };
      });

      // 공개/비공개 라디오 선택 시 즉시 저장 반영
      dialog.querySelectorAll('input[data-vis-radio]').forEach(function (radio) {
        radio.onchange = async function () {
          if (!radio.checked) return;
          var index = Number(radio.dataset.visRadio);
          var target = data.items[index];
          var nextVis = radio.value === 'N' ? 'N' : 'Y';
          if (!target || (target.isPublic !== 'N' ? 'Y' : 'N') === nextVis) return;

          var groupEl = radio.closest('.sharing-vis-radio-group');
          var peerRadios = groupEl ? groupEl.querySelectorAll('input[type="radio"]') : [radio];
          peerRadios.forEach(function (el) { el.disabled = true; });
          syncRadioGroupStyles(groupEl, nextVis);
          try {
            if (isServerMode()) {
              await saveSheet(book, null, nextVis, target);
              data = await fetchSheetState();
              data.items = Array.isArray(data.items) ? data.items : [];
            } else {
              target.isPublic = nextVis;
            }
            syncBookMeta();
            var labelText = nextVis === 'Y' ? '공개' : '비공개';
            notify('나노시트를 ' + labelText + ' 상태로 변경했습니다.');
            renderAndBindBody('[' + labelText + '] 상태로 변경되었습니다.', false);
          } catch (err) {
            notify(err.message);
            renderAndBindBody(err.message || '공개 설정 변경에 실패했습니다.', true);
          }
        };
      });

      dialog.querySelectorAll('input[name="sharingNewSheetVis"]').forEach(function (radio) {
        radio.onchange = function () {
          if (radio.checked) syncRadioGroupStyles(radio.closest('.sharing-vis-radio-group'), radio.value);
        };
      });

      dialog.querySelectorAll('[data-edit-toggle]').forEach(function (button) {
        button.onclick = function () {
          var idx = button.dataset.editToggle;
          var box = dialog.querySelector('[data-edit-box="' + idx + '"]');
          if (!box) return;
          box.style.display = box.style.display === 'none' ? 'block' : 'none';
        };
      });

      dialog.querySelectorAll('[data-edit-cancel]').forEach(function (button) {
        button.onclick = function () {
          var idx = button.dataset.editCancel;
          var box = dialog.querySelector('[data-edit-box="' + idx + '"]');
          if (box) box.style.display = 'none';
        };
      });

      dialog.querySelectorAll('[data-edit-save]').forEach(function (button) {
        button.onclick = async function () {
          var index = Number(button.dataset.editSave);
          var target = data.items[index];
          if (!target) return;
          var nameInput = dialog.querySelector('[data-edit-name="' + index + '"]');
          var fileInput = dialog.querySelector('[data-edit-file="' + index + '"]');
          var statusEl = dialog.querySelector('[data-edit-status="' + index + '"]');
          var nextName = nameInput ? String(nameInput.value || '').trim() : '';
          var nextFile = fileInput && fileInput.files && fileInput.files[0];
          if (!nextName && !nextFile) {
            if (statusEl) {
              statusEl.style.color = '#b91c1c';
              statusEl.textContent = '자료명을 입력하거나 교체할 PDF 파일을 선택해 주세요.';
            }
            return;
          }
          var finalName = nextName || (nextFile && nextFile.name) || target.name;
          if (!/\.pdf$/i.test(finalName)) finalName += '.pdf';
          var currentVis = target.isPublic === 'N' ? 'N' : 'Y';
          button.disabled = true;
          try {
            if (isServerMode()) {
              await saveSheet(book, nextFile || null, currentVis, target, function (pct) {
                if (statusEl) {
                  statusEl.style.color = '#2563eb';
                  statusEl.textContent = '교체 PDF 업로드 중... ' + pct + '%';
                }
              }, finalName);
              data = await fetchSheetState();
              data.items = Array.isArray(data.items) ? data.items : [];
            } else {
              target.name = finalName;
              if (nextFile) target.url = URL.createObjectURL(nextFile);
            }
            syncBookMeta();
            notify('나노시트 수정 내용을 저장했습니다.');
            renderAndBindBody('나노시트가 수정되었습니다. (기존 출제처 유지)', false);
          } catch (err) {
            notify(err.message);
            if (statusEl) {
              statusEl.style.color = '#b91c1c';
              statusEl.textContent = err.message || '나노시트 수정에 실패했습니다.';
            }
          } finally {
            button.disabled = false;
          }
        };
      });

      dialog.querySelectorAll('[data-delete]').forEach(function (button) {
        button.onclick = async function () {
          var index = Number(button.dataset.delete);
          var target = data.items[index];
          if (!target) return;
          var deleteSheetMsg = '[' + target.name + '] 나노시트를 삭제하시겠습니까?\n삭제 후에는 복구할 수 없습니다.';
          if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(deleteSheetMsg) : confirm(deleteSheetMsg))) return;
          button.disabled = true;
          try {
            if (isServerMode()) {
              await request('/api/content?action=worksheet', {
                operation: 'delete',
                bookId: bookId,
                id: target.id
              });
              data = await fetchSheetState();
              data.items = Array.isArray(data.items) ? data.items : [];
            } else {
              data.items.splice(index, 1);
            }
            syncBookMeta();
            notify('나노시트를 삭제했습니다.');
            renderAndBindBody('선택한 나노시트가 삭제되었습니다.', false);
          } catch (err) {
            notify(err.message);
            renderAndBindBody(err.message || '나노시트 삭제에 실패했습니다.', true);
          } finally {
            button.disabled = false;
          }
        };
      });

      var uploadBtn = dialog.querySelector('#sharingUploadBtn');
      if (uploadBtn) {
        uploadBtn.onclick = async function () {
          var input = dialog.querySelector('#sharingNewSheetFile');
          var visEl = dialog.querySelector('input[name="sharingNewSheetVis"]:checked');
          var status = dialog.querySelector('#sharingUploadStatus');
          var file = input && input.files && input.files[0];
          if (!file) {
            if (status) {
              status.className = 'sharing-status-text is-error';
              status.textContent = 'PDF 파일을 먼저 선택해 주세요.';
            }
            return;
          }
          uploadBtn.disabled = true;
          try {
            var visVal = visEl ? visEl.value : 'Y';
            if (isServerMode()) {
              await saveSheet(book, file, visVal, null, function (pct) {
                if (status) {
                  status.className = 'sharing-status-text';
                  status.textContent = '파일 업로드 중... ' + pct + '%';
                }
              });
              data = await fetchSheetState();
              data.items = Array.isArray(data.items) ? data.items : [];
            } else {
              var localUrl = URL.createObjectURL(file);
              data.items.push({
                id: 'local-' + Date.now(),
                bookId: book.id,
                name: file.name,
                academyName: (typeof currentAcademyInfo !== 'undefined' && currentAcademyInfo && currentAcademyInfo.name) ? currentAcademyInfo.name : '본사',
                isPublic: visVal,
                isMine: true,
                revision: 0,
                url: localUrl
              });
            }
            syncBookMeta();
            notify('새 나노시트를 등록했습니다.');
            renderAndBindBody('새 나노시트가 등록되었습니다.', false);
          } catch (err) {
            if (status) {
              status.className = 'sharing-status-text is-error';
              status.textContent = err.message || '업로드 중 오류가 발생했습니다.';
            }
          } finally {
            uploadBtn.disabled = false;
          }
        };
      }
    }

    bindBodyEvents();
  }

  // 폴더 칩 목록 렌더링 (최대 maxCount권 미리보기 + 나머지 권수 배지)
  function renderFolderBookChips(books, maxCount) {
    var list = Array.isArray(books) ? books : [];
    if (list.length === 0) {
      return '<span class="sharing-card-hint">선택된 도서가 없습니다.</span>';
    }
    var limit = typeof maxCount === 'number' && maxCount > 0 ? maxCount : 6;
    var visible = list.slice(0, limit);
    var html = visible.map(function (b) {
      return '<span class="sharing-chip"><i class="fa-solid fa-book" style="font-size: 10px; opacity: 0.6;"></i>' + esc(b.title) + '</span>';
    }).join('');
    if (list.length > limit) {
      html += '<span class="sharing-chip is-more">외 ' + (list.length - limit) + '권</span>';
    }
    return html;
  }

  // 수신 학원 표시 라벨 생성
  function formatRecipientLabel(r) {
    if (!r) return '';
    return r.directorName
      ? (String(r.academyName || '') + ' · ' + String(r.directorName) + ' (' + String(r.username || '') + ')')
      : (String(r.academyName || '') + ' (' + String(r.username || '') + ')');
  }

  // 수신 학원 칩 목록 렌더링
  function renderRecipientChips(recipients, maxCount) {
    var list = Array.isArray(recipients) ? recipients : [];
    if (list.length === 0) {
      return '<span class="sharing-card-hint">등록된 수신 학원이 없습니다.</span>';
    }
    var limit = typeof maxCount === 'number' && maxCount > 0 ? maxCount : list.length;
    var visible = list.slice(0, limit);
    var html = visible.map(function (r) {
      return '<span class="sharing-chip is-academy"><i class="fa-solid fa-school" style="font-size: 10px;"></i>' + esc(formatRecipientLabel(r)) + '</span>';
    }).join('');
    if (list.length > limit) {
      html += '<span class="sharing-chip is-more">외 ' + (list.length - limit) + '곳</span>';
    }
    return html;
  }

  // 컴팩트 행용 포함 도서 1줄 요약 생성
  function summarizeFolderBooks(folder) {
    var list = Array.isArray(folder && folder.books) ? folder.books : [];
    var count = list.length > 0 ? list.length : (Array.isArray(folder && folder.bookIds) ? folder.bookIds.length : 0);
    if (count === 0) {
      return { count: 0, summary: '선택된 도서 없음', tooltip: '선택된 도서가 없습니다.' };
    }
    if (list.length === 0) {
      return { count: count, summary: '도서 ' + count + '권', tooltip: '도서 ' + count + '권' };
    }
    var firstTitle = String((list[0] && list[0].title) || '').trim() || '제목 없음';
    var summary = count > 1 ? (firstTitle + ' 외 ' + (count - 1) + '권') : firstTitle;
    var tooltip = list.map(function (b) { return String((b && b.title) || '').trim(); }).filter(Boolean).join(', ');
    return { count: count, summary: summary, tooltip: tooltip };
  }

  // 컴팩트 행용 공유 학원 1줄 요약 생성
  function summarizeFolderRecipients(folder) {
    var recs = Array.isArray(folder && folder.recipients) ? folder.recipients : [];
    var count = recs.length;
    if (count === 0) {
      return { count: 0, summary: '미지정', tooltip: '등록된 수신 학원이 없습니다.' };
    }
    var firstName = String((recs[0] && recs[0].academyName) || (recs[0] && recs[0].username) || '').trim();
    var summary = count === 1
      ? formatRecipientLabel(recs[0])
      : (firstName + ' 외 ' + (count - 1) + '곳');
    var tooltip = recs.map(formatRecipientLabel).filter(Boolean).join('\n');
    return { count: count, summary: summary, tooltip: tooltip };
  }

  // 내가 공유한 폴더 검색 및 정렬 필터 적용
  function getFilteredOwnFolders() {
    var source = Array.isArray(state.items) ? state.items : [];
    var q = String(state.ownQuery || '').trim().toLowerCase();
    var filtered = q
      ? source.filter(function (folder) {
          if (String((folder && folder.name) || '').toLowerCase().indexOf(q) !== -1) return true;
          var books = Array.isArray(folder && folder.books) ? folder.books : [];
          for (var i = 0; i < books.length; i += 1) {
            var b = books[i] || {};
            if (String(b.title || '').toLowerCase().indexOf(q) !== -1) return true;
            if (String(b.bookNo || '').toLowerCase().indexOf(q) !== -1) return true;
          }
          var recs = Array.isArray(folder && folder.recipients) ? folder.recipients : [];
          for (var j = 0; j < recs.length; j += 1) {
            var r = recs[j] || {};
            if (String(r.academyName || '').toLowerCase().indexOf(q) !== -1) return true;
            if (String(r.directorName || '').toLowerCase().indexOf(q) !== -1) return true;
            if (String(r.username || '').toLowerCase().indexOf(q) !== -1) return true;
          }
          return false;
        })
      : source.slice();

    if (state.ownSort === 'NAME') {
      filtered.sort(function (a, b) {
        return String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'ko', { numeric: true });
      });
    } else if (state.ownSort === 'BOOKS') {
      filtered.sort(function (a, b) {
        var diff = summarizeFolderBooks(b).count - summarizeFolderBooks(a).count;
        if (diff !== 0) return diff;
        return String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'ko', { numeric: true });
      });
    } else if (state.ownSort === 'ACADEMIES') {
      filtered.sort(function (a, b) {
        var diff = ((b && b.recipients && b.recipients.length) || 0) - ((a && a.recipients && a.recipients.length) || 0);
        if (diff !== 0) return diff;
        return String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'ko', { numeric: true });
      });
    }
    return filtered;
  }

  // 공유받은 폴더 검색 필터 적용
  function getFilteredReceivedFolders() {
    var source = Array.isArray(state.received) ? state.received : [];
    var q = String(state.receivedQuery || '').trim().toLowerCase();
    if (!q) return source.slice();
    return source.filter(function (folder) {
      if (String((folder && folder.name) || '').toLowerCase().indexOf(q) !== -1) return true;
      if (String((folder && folder.ownerAcademyName) || '').toLowerCase().indexOf(q) !== -1) return true;
      var books = Array.isArray(folder && folder.books) ? folder.books : [];
      for (var i = 0; i < books.length; i += 1) {
        var b = books[i] || {};
        if (String(b.title || '').toLowerCase().indexOf(q) !== -1) return true;
        if (String(b.bookNo || '').toLowerCase().indexOf(q) !== -1) return true;
      }
      return false;
    });
  }

  // 내가 공유한 폴더 목록 영역 마크업 생성 (컴팩트 목록형 / 다열 카드형 전환 + 점진적 더보기 지원)
  function buildOwnFoldersBodyHtml() {
    var myFolders = Array.isArray(state.items) ? state.items : [];
    if (state.loading) {
      return '<div class="sharing-empty-state"><i class="fa-solid fa-spinner fa-spin sharing-empty-icon"></i><p>공유 폴더 목록을 불러오는 중입니다...</p></div>';
    }
    if (myFolders.length === 0) {
      return (
        '<div class="sharing-empty-state">' +
          '<i class="fa-regular fa-folder-open sharing-empty-icon"></i>' +
          '<p>아직 생성한 공유 폴더가 없습니다.</p>' +
          '<small>직접 등록한 비공개 북퀴즈나 나노시트가 포함된 도서를 묶어 다른 학원장님에게 공유해 보세요.</small>' +
          '<button type="button" class="btn-beige-primary sharing-btn-sm" id="sharingEmptyCreateBtn">' +
            '<i class="fa-solid fa-folder-plus"></i> 첫 공유 폴더 만들기' +
          '</button>' +
        '</div>'
      );
    }

    var filtered = getFilteredOwnFolders();
    if (filtered.length === 0) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-solid fa-magnifying-glass sharing-empty-icon"></i>' +
          '<p>검색 조건과 일치하는 공유 폴더가 없습니다.</p>' +
          '<small>폴더명, 포함 도서명, 공유 학원명 또는 원장 ID로 다시 검색해 보세요.</small>' +
          '<button type="button" class="btn-beige-secondary sharing-btn-sm" id="sharingOwnResetSearchBtn">' +
            '<i class="fa-solid fa-rotate-left"></i> 검색 초기화' +
          '</button>' +
        '</div>'
      );
    }

    var visible = filtered.slice(0, state.ownLimit);
    var remaining = filtered.length - visible.length;
    var listHtml = '';

    if (state.ownView === 'grid') {
      // 다열(2~3열) 컴팩트 카드 그리드 뷰
      listHtml =
        '<div class="sharing-folder-grid">' +
          visible.map(function (folder) {
            var bookSum = summarizeFolderBooks(folder);
            var recSum = summarizeFolderRecipients(folder);
            return (
              '<div class="sharing-folder-card">' +
                '<div class="sharing-folder-card-top">' +
                  '<div class="sharing-folder-name-wrap">' +
                    '<div class="sharing-folder-icon-sm"><i class="fa-solid fa-folder"></i></div>' +
                    '<div class="sharing-folder-title-box">' +
                      '<div class="sharing-folder-name" title="' + esc(folder.name) + '">' + esc(folder.name) + '</div>' +
                      '<div class="sharing-folder-meta">도서 <strong>' + bookSum.count + '권</strong> · 공유 학원 <strong>' + recSum.count + '곳</strong></div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="sharing-folder-card-tags">' +
                  '<div class="sharing-tag-group is-compact">' +
                    '<span class="sharing-tag-label">포함 도서</span>' +
                    '<div class="sharing-chip-wrap">' + renderFolderBookChips(folder.books, 3) + '</div>' +
                  '</div>' +
                  '<div class="sharing-tag-group is-compact">' +
                    '<span class="sharing-tag-label">공유 학원</span>' +
                    '<div class="sharing-chip-wrap">' + renderRecipientChips(folder.recipients, 2) + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="sharing-folder-card-actions">' +
                  '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-edit-folder="' + esc(folder.id) + '">' +
                    '<i class="fa-solid fa-book-open"></i> 공유 도서 설정' +
                  '</button>' +
                  '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-recipients-folder="' + esc(folder.id) + '">' +
                    '<i class="fa-solid fa-users"></i> 공유 대상 설정' +
                  '</button>' +
                  '<button type="button" class="sharing-btn-danger-outline sharing-btn-xs" data-delete-folder="' + esc(folder.id) + '" aria-label="' + esc(folder.name) + ' 삭제">' +
                    '<i class="fa-solid fa-trash-can"></i> 삭제' +
                  '</button>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>';
    } else {
      // 기본 뷰: 고밀도 컴팩트 테이블형 행 목록 (클릭 시 포함 도서·공유 학원 상세 펼치기)
      listHtml =
        '<div class="sharing-folder-table">' +
          '<div class="sharing-table-head" aria-hidden="true">' +
            '<span>폴더명</span>' +
            '<span>포함 도서</span>' +
            '<span>공유 학원</span>' +
            '<span class="is-right">관리</span>' +
          '</div>' +
          visible.map(function (folder) {
            var bookSum = summarizeFolderBooks(folder);
            var recSum = summarizeFolderRecipients(folder);
            var isExpanded = Boolean(state.expandedOwnIds && state.expandedOwnIds[folder.id]);
            var drawerHtml = isExpanded
              ? '<div class="sharing-folder-detail-drawer">' +
                  '<div class="sharing-tag-group">' +
                    '<span class="sharing-tag-label">포함 도서 (' + bookSum.count + '권)</span>' +
                    '<div class="sharing-chip-wrap">' + renderFolderBookChips(folder.books, 24) + '</div>' +
                  '</div>' +
                  '<div class="sharing-tag-group">' +
                    '<span class="sharing-tag-label">공유 학원 (' + recSum.count + '곳)</span>' +
                    '<div class="sharing-chip-wrap">' + renderRecipientChips(folder.recipients, 30) + '</div>' +
                  '</div>' +
                '</div>'
              : '';
            return (
              '<div class="sharing-folder-row-wrap' + (isExpanded ? ' is-expanded' : '') + '">' +
                '<div class="sharing-folder-row">' +
                  '<div class="sharing-col-name" data-toggle-folder-detail="' + esc(folder.id) + '">' +
                    '<button type="button" class="sharing-expand-btn" data-toggle-folder-detail="' + esc(folder.id) + '" aria-expanded="' + (isExpanded ? 'true' : 'false') + '" title="' + (isExpanded ? '상세 접기' : '포함 도서·공유 학원 상세 펼치기') + '">' +
                      '<i class="fa-solid ' + (isExpanded ? 'fa-chevron-down' : 'fa-chevron-right') + '"></i>' +
                    '</button>' +
                    '<span class="sharing-folder-icon-sm"><i class="fa-solid fa-folder"></i></span>' +
                    '<span class="sharing-folder-row-title" title="' + esc(folder.name) + '">' + esc(folder.name) + '</span>' +
                  '</div>' +
                  '<div class="sharing-col-summary" data-toggle-folder-detail="' + esc(folder.id) + '" title="' + esc(bookSum.tooltip) + '">' +
                    '<span class="sharing-count-pill' + (bookSum.count === 0 ? ' is-empty' : '') + '">' + bookSum.count + '권</span>' +
                    '<span class="sharing-row-preview' + (bookSum.count === 0 ? ' is-muted' : '') + '">' + esc(bookSum.summary) + '</span>' +
                  '</div>' +
                  '<div class="sharing-col-summary" data-toggle-folder-detail="' + esc(folder.id) + '" title="' + esc(recSum.tooltip) + '">' +
                    '<span class="sharing-count-pill is-academy' + (recSum.count === 0 ? ' is-empty' : '') + '">' + recSum.count + '곳</span>' +
                    '<span class="sharing-row-preview' + (recSum.count === 0 ? ' is-muted' : '') + '">' + esc(recSum.summary) + '</span>' +
                  '</div>' +
                  '<div class="sharing-col-actions">' +
                    '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-edit-folder="' + esc(folder.id) + '">' +
                      '<i class="fa-solid fa-book-open"></i> 공유 도서 설정' +
                    '</button>' +
                    '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-recipients-folder="' + esc(folder.id) + '">' +
                      '<i class="fa-solid fa-users"></i> 공유 대상 설정' +
                    '</button>' +
                    '<button type="button" class="sharing-btn-danger-outline sharing-btn-xs" data-delete-folder="' + esc(folder.id) + '" aria-label="' + esc(folder.name) + ' 삭제">' +
                      '<i class="fa-solid fa-trash-can"></i> 삭제' +
                    '</button>' +
                  '</div>' +
                '</div>' +
                drawerHtml +
              '</div>'
            );
          }).join('') +
        '</div>';
    }

    var paginationHtml = remaining > 0
      ? '<div class="sharing-load-more-bar">' +
          '<span class="sharing-load-more-meta">총 <strong>' + filtered.length + '</strong>개 중 <strong>' + visible.length + '</strong>개 표시 중</span>' +
          '<div class="sharing-load-more-actions">' +
            '<button type="button" class="btn-beige-secondary sharing-btn-xs" id="sharingOwnLoadMoreBtn">' +
              '<i class="fa-solid fa-chevron-down"></i> 더 보기 (+' + Math.min(FOLDER_PAGE_SIZE, remaining) + '개)' +
            '</button>' +
            '<button type="button" class="sharing-text-btn" id="sharingOwnShowAllBtn">전체 보기 (' + filtered.length + '개)</button>' +
          '</div>' +
        '</div>'
      : '';

    return listHtml + paginationHtml;
  }

  // 공유받은 폴더 목록 영역 마크업 생성 (컴팩트 테이블형 + 점진적 더보기)
  function buildReceivedFoldersBodyHtml() {
    var receivedFolders = Array.isArray(state.received) ? state.received : [];
    if (state.loading) {
      return '<div class="sharing-empty-state"><i class="fa-solid fa-spinner fa-spin sharing-empty-icon"></i><p>공유받은 폴더를 불러오는 중입니다...</p></div>';
    }
    if (receivedFolders.length === 0) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-solid fa-inbox sharing-empty-icon"></i>' +
          '<p>아직 공유받은 폴더가 없습니다.</p>' +
          '<small>다른 가맹 학원이나 본사에서 우리 학원장 ID로 공유하면 이곳에 표시되며, 콘텐츠 관리에서 바로 열람할 수 있습니다.</small>' +
        '</div>'
      );
    }

    var filtered = getFilteredReceivedFolders();
    if (filtered.length === 0) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-solid fa-magnifying-glass sharing-empty-icon"></i>' +
          '<p>검색 조건과 일치하는 공유받은 폴더가 없습니다.</p>' +
          '<button type="button" class="btn-beige-secondary sharing-btn-sm" id="sharingReceivedResetSearchBtn">' +
            '<i class="fa-solid fa-rotate-left"></i> 검색 초기화' +
          '</button>' +
        '</div>'
      );
    }

    var visible = filtered.slice(0, state.receivedLimit);
    var remaining = filtered.length - visible.length;

    var listHtml =
      '<div class="sharing-folder-table is-received">' +
        '<div class="sharing-table-head is-received" aria-hidden="true">' +
          '<span>폴더명</span>' +
          '<span>공유 제공 학원</span>' +
          '<span>포함 도서</span>' +
          '<span class="is-right">열람</span>' +
        '</div>' +
        visible.map(function (folder) {
          var bookSum = summarizeFolderBooks(folder);
          return (
            '<div class="sharing-folder-row-wrap">' +
              '<div class="sharing-folder-row is-received is-clickable" data-received-folder="' + esc(folder.id) + '" role="button" tabindex="0" aria-label="' + esc(folder.name) + ' 도서 목록 보기">' +
                '<div class="sharing-col-name">' +
                  '<span class="sharing-folder-icon-sm"><i class="fa-solid fa-share-nodes"></i></span>' +
                  '<span class="sharing-folder-row-title" title="' + esc(folder.name) + '">' + esc(folder.name) + '</span>' +
                '</div>' +
                '<div class="sharing-col-provider">' +
                  '<span class="sharing-chip is-academy"><i class="fa-solid fa-school" style="font-size: 10px;"></i>' + esc(formatOriginBadgeName(folder.ownerAcademyName, folder.ownerBrand)) + '</span>' +
                '</div>' +
                '<div class="sharing-col-summary" title="' + esc(bookSum.tooltip) + '">' +
                  '<span class="sharing-count-pill' + (bookSum.count === 0 ? ' is-empty' : '') + '">' + bookSum.count + '권</span>' +
                  '<span class="sharing-row-preview' + (bookSum.count === 0 ? ' is-muted' : '') + '">' + esc(bookSum.summary) + '</span>' +
                '</div>' +
                '<div class="sharing-col-actions">' +
                  '<span class="badge-soft badge-soft-success"><i class="fa-solid fa-circle-check"></i> 열람 가능</span>' +
                  '<button type="button" class="btn-beige-secondary sharing-btn-xs" data-received-folder-btn="' + esc(folder.id) + '">' +
                    '<i class="fa-solid fa-book-open"></i> 도서 목록 (' + bookSum.count + '권)' +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>';

    var paginationHtml = remaining > 0
      ? '<div class="sharing-load-more-bar">' +
          '<span class="sharing-load-more-meta">총 <strong>' + filtered.length + '</strong>개 중 <strong>' + visible.length + '</strong>개 표시 중</span>' +
          '<div class="sharing-load-more-actions">' +
            '<button type="button" class="btn-beige-secondary sharing-btn-xs" id="sharingReceivedLoadMoreBtn">' +
              '<i class="fa-solid fa-chevron-down"></i> 더 보기 (+' + Math.min(FOLDER_PAGE_SIZE, remaining) + '개)' +
            '</button>' +
            '<button type="button" class="sharing-text-btn" id="sharingReceivedShowAllBtn">전체 보기 (' + filtered.length + '개)</button>' +
          '</div>' +
        '</div>'
      : '';

    return listHtml + paginationHtml;
  }

  // 내가 공유한 폴더 목록 영역만 부분 재렌더링 (검색 입력 포커스 유지)
  function updateOwnListView() {
    var container = document.getElementById('sharingOwnListBody');
    if (!container) return;
    container.innerHTML = buildOwnFoldersBodyHtml();
    var filtered = getFilteredOwnFolders();
    var countLabel = document.getElementById('sharingOwnFilterCount');
    if (countLabel) {
      var hasQuery = Boolean(String(state.ownQuery || '').trim());
      countLabel.textContent = hasQuery
        ? ('검색 결과 ' + filtered.length + ' / ' + state.items.length + '개')
        : ('전체 ' + state.items.length + '개');
    }
    bindOwnListEvents(container);
  }

  // 공유받은 폴더 목록 영역만 부분 재렌더링
  function updateReceivedListView() {
    var container = document.getElementById('sharingReceivedListBody');
    if (!container) return;
    container.innerHTML = buildReceivedFoldersBodyHtml();
    var filtered = getFilteredReceivedFolders();
    var countLabel = document.getElementById('sharingReceivedFilterCount');
    if (countLabel) {
      var hasQuery = Boolean(String(state.receivedQuery || '').trim());
      countLabel.textContent = hasQuery
        ? ('검색 결과 ' + filtered.length + ' / ' + state.received.length + '개')
        : ('전체 ' + state.received.length + '개');
    }
    bindReceivedListEvents(container);
  }

  // 내가 공유한 폴더 내부 버튼 및 펼치기 이벤트 바인딩
  function bindOwnListEvents(scopeEl) {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;
    var emptyCreateBtn = document.getElementById('sharingEmptyCreateBtn');
    if (emptyCreateBtn) emptyCreateBtn.onclick = function () { openCreateFolderModal(); };

    var resetSearchBtn = document.getElementById('sharingOwnResetSearchBtn');
    if (resetSearchBtn) {
      resetSearchBtn.onclick = function () {
        state.ownQuery = '';
        state.ownLimit = FOLDER_PAGE_SIZE;
        var input = document.getElementById('sharingOwnSearchInput');
        if (input) input.value = '';
        updateOwnListView();
      };
    }

    var loadMoreBtn = document.getElementById('sharingOwnLoadMoreBtn');
    if (loadMoreBtn) {
      loadMoreBtn.onclick = function () {
        state.ownLimit += FOLDER_PAGE_SIZE;
        updateOwnListView();
      };
    }

    var showAllBtn = document.getElementById('sharingOwnShowAllBtn');
    if (showAllBtn) {
      showAllBtn.onclick = function () {
        state.ownLimit = Math.max(state.items.length, FOLDER_PAGE_SIZE);
        updateOwnListView();
      };
    }

    scopeEl.querySelectorAll('[data-toggle-folder-detail]').forEach(function (el) {
      el.onclick = function (event) {
        if (event && event.stopPropagation) event.stopPropagation();
        var folderId = el.dataset.toggleFolderDetail;
        if (!folderId) return;
        if (state.expandedOwnIds[folderId]) {
          delete state.expandedOwnIds[folderId];
        } else {
          state.expandedOwnIds[folderId] = true;
        }
        updateOwnListView();
      };
    });

    scopeEl.querySelectorAll('[data-recipients-folder]').forEach(function (button) {
      button.onclick = function (event) {
        if (event && event.stopPropagation) event.stopPropagation();
        openRecipientsModal(button.dataset.recipientsFolder);
      };
    });
    scopeEl.querySelectorAll('[data-edit-folder]').forEach(function (button) {
      button.onclick = function (event) {
        if (event && event.stopPropagation) event.stopPropagation();
        openFolderBooksModal(button.dataset.editFolder);
      };
    });
    scopeEl.querySelectorAll('[data-delete-folder]').forEach(function (button) {
      button.onclick = function (event) {
        if (event && event.stopPropagation) event.stopPropagation();
        deleteFolder(button.dataset.deleteFolder);
      };
    });
  }

  // 공유받은 폴더 내부 클릭 및 더보기 이벤트 바인딩
  function bindReceivedListEvents(scopeEl) {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;
    var resetBtn = document.getElementById('sharingReceivedResetSearchBtn');
    if (resetBtn) {
      resetBtn.onclick = function () {
        state.receivedQuery = '';
        state.receivedLimit = FOLDER_PAGE_SIZE;
        var input = document.getElementById('sharingReceivedSearchInput');
        if (input) input.value = '';
        updateReceivedListView();
      };
    }

    var loadMoreBtn = document.getElementById('sharingReceivedLoadMoreBtn');
    if (loadMoreBtn) {
      loadMoreBtn.onclick = function () {
        state.receivedLimit += FOLDER_PAGE_SIZE;
        updateReceivedListView();
      };
    }

    var showAllBtn = document.getElementById('sharingReceivedShowAllBtn');
    if (showAllBtn) {
      showAllBtn.onclick = function () {
        state.receivedLimit = Math.max(state.received.length, FOLDER_PAGE_SIZE);
        updateReceivedListView();
      };
    }

    scopeEl.querySelectorAll('[data-received-folder]').forEach(function (card) {
      card.onclick = function () { openReceivedFolderModal(card.dataset.receivedFolder); };
      card.onkeydown = function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openReceivedFolderModal(card.dataset.receivedFolder);
        }
      };
    });
    scopeEl.querySelectorAll('[data-received-folder-btn]').forEach(function (button) {
      button.onclick = function (event) {
        event.stopPropagation();
        openReceivedFolderModal(button.dataset.receivedFolderBtn);
      };
    });
  }

  // 메인 화면(#view-content-sharing) 렌더링
  function emptyMySummary() {
    return {
      total: 0,
      quizTotal: 0,
      quizPublic: 0,
      quizPrivate: 0,
      sheetTotal: 0,
      sheetPublic: 0,
      sheetPrivate: 0,
      publicTotal: 0,
      privateTotal: 0
    };
  }

  // 다른 탭(콘텐츠 관리 등)에서 북퀴즈/시트가 저장되었을 때 3분 캐시를 즉시 무효화합니다.
  function invalidateCache() {
    state.loadedAt = 0;
  }

  // 공개/비공개 변경 직후 현재 브라우저의 콘텐츠 관리 메모리(academyBookList / masterBooks / MIGRATED_*)를 즉시 동기화합니다.
  function syncVisibilityToPortalCaches(updatedList) {
    if (!Array.isArray(updatedList) || updatedList.length === 0) return;

    var bookPools = [];
    if (typeof academyBookList !== 'undefined' && Array.isArray(academyBookList)) bookPools.push(academyBookList);
    else if (Array.isArray(global.academyBookList)) bookPools.push(global.academyBookList);
    if (typeof masterBooks !== 'undefined' && Array.isArray(masterBooks)) bookPools.push(masterBooks);
    else if (Array.isArray(global.masterBooks)) bookPools.push(global.masterBooks);
    if (typeof MIGRATED_BOOKS !== 'undefined' && Array.isArray(MIGRATED_BOOKS)) bookPools.push(MIGRATED_BOOKS);
    else if (Array.isArray(global.MIGRATED_BOOKS)) bookPools.push(global.MIGRATED_BOOKS);

    var quizMap = (typeof MIGRATED_QUIZZES !== 'undefined' && MIGRATED_QUIZZES && typeof MIGRATED_QUIZZES === 'object')
      ? MIGRATED_QUIZZES
      : (global.MIGRATED_QUIZZES && typeof global.MIGRATED_QUIZZES === 'object' ? global.MIGRATED_QUIZZES : null);

    var touchesQuiz = false;
    var touchesSheet = false;

    function isSameBook(book, item) {
      if (!book || !item) return false;
      var bid = String(item.bookId || '');
      var bno = String(item.bookNo || '');
      if (bid && (String(book.serverId || '') === bid || String(book.id || '') === bid)) return true;
      if (bno && (String(book.bookNo || '') === bno || String(book.id || '') === bno)) return true;
      return false;
    }

    function applyToQuizSets(sets, item) {
      if (!Array.isArray(sets)) return;
      var targetSeq = Number(item.seq);
      sets.forEach(function (set) {
        if (set && Number(set.seq) === targetSeq) {
          set.isPublic = item.isPublic;
          if (typeof item.revision === 'number') set.revision = item.revision;
        }
      });
    }

    updatedList.forEach(function (item) {
      if (!item) return;
      if (item.type === 'quiz') touchesQuiz = true;
      if (item.type === 'sheet') touchesSheet = true;

      var matchedKeys = [item.bookId, item.bookNo].filter(Boolean);
      bookPools.forEach(function (pool) {
        pool.forEach(function (book) {
          if (!isSameBook(book, item)) return;
          if (book.id) matchedKeys.push(book.id);
          if (book.bookNo) matchedKeys.push(book.bookNo);
          if (book.serverId) matchedKeys.push(book.serverId);

          if (item.type === 'sheet' && Array.isArray(book.worksheetList)) {
            book.worksheetList.forEach(function (s) {
              if (s && s.id === item.sheetId) {
                s.isPublic = item.isPublic;
                if (typeof item.revision === 'number') s.revision = item.revision;
              }
            });
          } else if (item.type === 'quiz') {
            // 다음 모달 오픈 시 최신 revision·문항을 다시 확인하도록 캐시 플래그를 초기화합니다.
            book._quizLoadedFromServer = false;
            applyToQuizSets(book.quizSets, item);
          }
        });
      });

      if (item.type === 'quiz' && quizMap) {
        Array.from(new Set(matchedKeys)).forEach(function (k) {
          if (Array.isArray(quizMap[k])) applyToQuizSets(quizMap[k], item);
        });
      }
    });

    if (touchesQuiz || touchesSheet) {
      try {
        if (typeof global.renderAcademyBookTable === 'function') global.renderAcademyBookTable();
        else if (typeof renderAcademyBookTable === 'function') renderAcademyBookTable();
      } catch (_e) {}
      try {
        if (typeof global.renderMasterContents === 'function') global.renderMasterContents();
        else if (typeof renderMasterContents === 'function') renderMasterContents();
      } catch (_e) {}
    }
  }

  function buildMyContentsQueryUrl() {
    var parts = [
      'action=my-contents',
      'type=' + encodeURIComponent(state.myType || 'all'),
      'visibility=' + encodeURIComponent(state.myVisibility || 'all'),
      'sort=' + encodeURIComponent(state.mySort || 'RECENT'),
      'page=' + encodeURIComponent(String(state.myPage || 1)),
      'pageSize=' + encodeURIComponent(String(state.myPageSize || MY_CONTENT_PAGE_SIZE))
    ];
    if (String(state.myAppliedQuery || '').trim()) {
      parts.push('q=' + encodeURIComponent(String(state.myAppliedQuery).trim()));
    }
    return '/api/content?' + parts.join('&');
  }

  function buildMySummaryBadgesHtml() {
    var s = state.mySummary || emptyMySummary();
    return (
      '<span class="badge-soft badge-soft-neutral">전체 ' + s.total + '건</span>' +
      '<span class="sharing-my-stat-chip">북퀴즈 <strong>' + s.quizTotal + '</strong></span>' +
      '<span class="sharing-my-stat-chip">나노시트 <strong>' + s.sheetTotal + '</strong></span>' +
      '<span class="sharing-my-stat-chip is-public">공개 <strong>' + s.publicTotal + '</strong></span>' +
      '<span class="sharing-my-stat-chip is-private">비공개 <strong>' + s.privateTotal + '</strong></span>'
    );
  }

  function getSelectedMyItems() {
    var map = state.mySelected || {};
    return (state.myItems || []).filter(function (item) {
      return item && map[item.itemKey];
    });
  }

  function buildMyBulkBarHtml() {
    var selected = getSelectedMyItems();
    if (selected.length === 0) return '';
    return (
      '<div class="sharing-my-bulk-bar">' +
        '<span class="sharing-my-bulk-count"><i class="fa-solid fa-square-check"></i> 현재 페이지에서 <strong>' + selected.length + '건</strong> 선택됨</span>' +
        '<div class="sharing-my-bulk-actions">' +
          '<button type="button" class="btn-beige-primary sharing-btn-xs" id="sharingMyBulkPublicBtn">' +
            '<i class="fa-solid fa-globe"></i> 선택 일괄 공개' +
          '</button>' +
          '<button type="button" class="btn-beige-secondary sharing-btn-xs" id="sharingMyBulkPrivateBtn">' +
            '<i class="fa-solid fa-lock"></i> 선택 일괄 비공개' +
          '</button>' +
          '<button type="button" class="sharing-text-btn" id="sharingMyBulkClearBtn">선택 해제</button>' +
        '</div>' +
      '</div>'
    );
  }

  function buildMyPaginationHtml() {
    var total = Number(state.myFilteredTotal) || 0;
    var page = Number(state.myPage) || 1;
    var pageSize = Number(state.myPageSize) || MY_CONTENT_PAGE_SIZE;
    var totalPages = Number(state.myTotalPages) || 1;
    if (total === 0) return '';

    var startNum = (page - 1) * pageSize + 1;
    var endNum = Math.min(total, page * pageSize);

    var buttonsHtml = '';
    if (totalPages > 1) {
      var windowSize = 5;
      var startPage = Math.max(1, page - Math.floor(windowSize / 2));
      var endPage = Math.min(totalPages, startPage + windowSize - 1);
      if (endPage - startPage + 1 < windowSize) {
        startPage = Math.max(1, endPage - windowSize + 1);
      }

      buttonsHtml += '<button type="button" class="sharing-page-btn" data-my-page="' + Math.max(1, page - 1) + '"' + (page <= 1 ? ' disabled' : '') + ' aria-label="이전 페이지"><i class="fa-solid fa-chevron-left"></i></button>';
      if (startPage > 1) {
        buttonsHtml += '<button type="button" class="sharing-page-btn" data-my-page="1">1</button>';
        if (startPage > 2) buttonsHtml += '<span class="sharing-page-ellipsis">…</span>';
      }
      for (var p = startPage; p <= endPage; p++) {
        buttonsHtml += '<button type="button" class="sharing-page-btn' + (p === page ? ' is-active' : '') + '" data-my-page="' + p + '">' + p + '</button>';
      }
      if (endPage < totalPages) {
        if (endPage < totalPages - 1) buttonsHtml += '<span class="sharing-page-ellipsis">…</span>';
        buttonsHtml += '<button type="button" class="sharing-page-btn" data-my-page="' + totalPages + '">' + totalPages + '</button>';
      }
      buttonsHtml += '<button type="button" class="sharing-page-btn" data-my-page="' + Math.min(totalPages, page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + ' aria-label="다음 페이지"><i class="fa-solid fa-chevron-right"></i></button>';
    }

    return (
      '<div class="sharing-my-pagination">' +
        '<span class="sharing-load-more-meta">검색 결과 총 <strong>' + total + '</strong>건 중 <strong>' + startNum + '–' + endNum + '</strong>건 표시 (' + page + ' / ' + totalPages + ' 페이지)</span>' +
        (buttonsHtml ? '<div class="sharing-page-controls">' + buttonsHtml + '</div>' : '') +
      '</div>'
    );
  }

  function buildMyContentsBodyHtml() {
    if (state.loading || state.myLoading) {
      return '<div class="sharing-empty-state is-compact"><i class="fa-solid fa-spinner fa-spin sharing-empty-icon"></i><p>내가 등록한 북퀴즈·나노시트를 불러오는 중입니다...</p></div>';
    }
    if (state.myError) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-solid fa-circle-exclamation sharing-empty-icon" style="color: #b5453d; opacity: 0.8;"></i>' +
          '<p>' + esc(state.myError) + '</p>' +
          '<button type="button" class="btn-beige-secondary sharing-btn-sm" id="sharingMyRetryBtn"><i class="fa-solid fa-rotate-right"></i> 다시 불러오기</button>' +
        '</div>'
      );
    }

    var summary = state.mySummary || emptyMySummary();
    if (summary.total === 0) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-regular fa-rectangle-list sharing-empty-icon"></i>' +
          '<p>직접 등록한 북퀴즈나 나노시트가 아직 없습니다.</p>' +
          '<small>콘텐츠 관리에서 북퀴즈 또는 나노시트(PDF)를 등록하면 이곳에서 공개·비공개를 한 번에 설정할 수 있습니다.</small>' +
        '</div>'
      );
    }

    var items = Array.isArray(state.myItems) ? state.myItems : [];
    if (items.length === 0) {
      return (
        '<div class="sharing-empty-state is-compact">' +
          '<i class="fa-solid fa-magnifying-glass sharing-empty-icon"></i>' +
          '<p>선택한 조건과 일치하는 내 등록 콘텐츠가 없습니다.</p>' +
          '<small>유형·공개상태 필터 또는 검색어를 초기화해 보세요.</small>' +
          '<button type="button" class="btn-beige-secondary sharing-btn-sm" id="sharingMyEmptyResetBtn">' +
            '<i class="fa-solid fa-rotate-left"></i> 필터 초기화' +
          '</button>' +
        '</div>'
      );
    }

    var allSelected = items.length > 0 && items.every(function (it) { return Boolean(state.mySelected && state.mySelected[it.itemKey]); });
    var rowsHtml = items.map(function (item, idx) {
      var isPub = item.isPublic !== 'N';
      var isBusy = Boolean(state.myBusy && state.myBusy[item.itemKey]);
      var isChecked = Boolean(state.mySelected && state.mySelected[item.itemKey]);
      var typeBadgeHtml = item.type === 'quiz'
        ? '<span class="sharing-type-badge is-quiz"><i class="fa-solid fa-circle-question"></i> 북퀴즈 · ' + (Number(item.questionCount) || 0) + '문항</span>'
        : '<span class="sharing-type-badge is-sheet"><i class="fa-solid fa-file-pdf"></i> 나노시트</span>';

      var originBadgeText = item.academyName ? formatOriginBadgeName(item.academyName, item.ownerBrand) : '';
      var subMetaParts = [originBadgeText, item.bookNo, item.bookAuthor, item.grade].filter(Boolean);
      var extraDetailHtml = item.type === 'sheet'
        ? '<div class="sharing-my-file-row">' +
            '<span class="sharing-my-file-name" title="' + esc(item.sheetName) + '"><i class="fa-regular fa-file-pdf"></i> ' + esc(item.sheetName) + '</span>' +
            '<a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer" class="sharing-my-file-link"><i class="fa-solid fa-arrow-up-right-from-square"></i> 열기</a>' +
          '</div>'
        : '';

      var folderList = Array.isArray(item.sharedFolderNames) ? item.sharedFolderNames : [];
      var statusCellHtml = '';
      if (isPub) {
        statusCellHtml =
          '<span class="sharing-vis-status-pill is-public"><i class="fa-solid fa-globe"></i> 전체 공개</span>' +
          '<span class="sharing-vis-status-desc">모든 가맹 학원·학생 이용 가능</span>';
      } else if (folderList.length > 0) {
        var firstFolder = folderList[0];
        var extraFolderCount = folderList.length - 1;
        var folderLabel = extraFolderCount > 0 ? (firstFolder + ' 외 ' + extraFolderCount + '개') : firstFolder;
        statusCellHtml =
          '<span class="sharing-vis-status-pill is-shared" title="' + esc(folderList.join(', ')) + '"><i class="fa-solid fa-folder-open"></i> 폴더 공유 중 · ' + esc(folderLabel) + '</span>' +
          '<span class="sharing-vis-status-desc">출제처 및 지정 학원만 이용 가능</span>';
      } else {
        statusCellHtml =
          '<span class="sharing-vis-status-pill is-private"><i class="fa-solid fa-lock"></i> 비공개 · 출제처 전용</span>' +
          '<span class="sharing-vis-status-desc">타 가맹점·비공유 학생 숨김</span>';
      }

      var disabledAttr = isBusy ? ' disabled' : '';
      return (
        '<div class="sharing-my-row' + (isChecked ? ' is-selected' : '') + (isBusy ? ' is-busy' : '') + '" data-my-key="' + esc(item.itemKey) + '">' +
          '<div class="sharing-my-col-check">' +
            '<input type="checkbox" class="sharing-my-checkbox" data-my-select="' + esc(item.itemKey) + '"' + (isChecked ? ' checked' : '') + disabledAttr + ' aria-label="' + esc(item.bookTitle) + ' 선택">' +
          '</div>' +
          '<div class="sharing-my-col-type">' + typeBadgeHtml + '</div>' +
          '<div class="sharing-my-col-book">' +
            '<span class="sharing-book-thumb">' + renderBookThumbHtml({ coverUrl: item.coverUrl }) + '</span>' +
            '<div class="sharing-my-book-meta">' +
              '<div class="sharing-book-title" title="' + esc(item.bookTitle) + '">' + esc(item.bookTitle) + '</div>' +
              '<div class="sharing-book-sub">' + esc(subMetaParts.join(' · ')) + '</div>' +
              extraDetailHtml +
            '</div>' +
          '</div>' +
          '<div class="sharing-my-col-status">' + statusCellHtml + '</div>' +
          '<div class="sharing-my-col-vis">' +
            renderVisRadios(
              'sharingMyVis_' + idx,
              isPub ? 'Y' : 'N',
              'data-my-vis="' + idx + '"' + disabledAttr,
              (item.bookTitle || '콘텐츠') + ' 공개 여부'
            ) +
          '</div>' +
        '</div>'
      );
    }).join('');

    return (
      buildMyBulkBarHtml() +
      '<div class="sharing-my-table">' +
        '<div class="sharing-my-head">' +
          '<div class="sharing-my-col-check"><input type="checkbox" class="sharing-my-checkbox" id="sharingMySelectAllCheck"' + (allSelected ? ' checked' : '') + ' aria-label="현재 페이지 전체 선택"></div>' +
          '<span>유형</span>' +
          '<span>도서 / 등록 자료</span>' +
          '<span>적용 상태</span>' +
          '<span class="is-right">공개 · 비공개 설정</span>' +
        '</div>' +
        rowsHtml +
      '</div>' +
      buildMyPaginationHtml()
    );
  }

  function buildMyContentsSectionHtml() {
    var summary = state.mySummary || emptyMySummary();
    var hasActiveFilter = state.myType !== 'all' || state.myVisibility !== 'all' || Boolean(String(state.myAppliedQuery || '').trim());
    var showToolbar = !state.loading && (summary.total > 0 || hasActiveFilter);
    var toolbarHtml = showToolbar
      ? '<div class="sharing-my-toolbar">' +
          '<div class="sharing-view-switch" role="group" aria-label="콘텐츠 유형 필터">' +
            '<button type="button" class="sharing-view-btn' + (state.myType === 'all' ? ' is-active' : '') + '" data-my-type="all">전체 (' + summary.total + ')</button>' +
            '<button type="button" class="sharing-view-btn' + (state.myType === 'quiz' ? ' is-active' : '') + '" data-my-type="quiz">북퀴즈 (' + summary.quizTotal + ')</button>' +
            '<button type="button" class="sharing-view-btn' + (state.myType === 'sheet' ? ' is-active' : '') + '" data-my-type="sheet">나노시트 (' + summary.sheetTotal + ')</button>' +
          '</div>' +
          '<div class="sharing-my-toolbar-right">' +
            '<select id="sharingMyVisFilter" class="sharing-toolbar-select" aria-label="공개 상태 필터">' +
              '<option value="all"' + (state.myVisibility === 'all' ? ' selected' : '') + '>공개·비공개 전체</option>' +
              '<option value="Y"' + (state.myVisibility === 'Y' ? ' selected' : '') + '>공개만 (' + summary.publicTotal + ')</option>' +
              '<option value="N"' + (state.myVisibility === 'N' ? ' selected' : '') + '>비공개만 (' + summary.privateTotal + ')</option>' +
            '</select>' +
            '<select id="sharingMySortSelect" class="sharing-toolbar-select" aria-label="내 등록 콘텐츠 정렬">' +
              '<option value="RECENT"' + (state.mySort === 'RECENT' ? ' selected' : '') + '>최신 등록순</option>' +
              '<option value="PRIVATE_FIRST"' + (state.mySort === 'PRIVATE_FIRST' ? ' selected' : '') + '>비공개 우선</option>' +
              '<option value="TITLE"' + (state.mySort === 'TITLE' ? ' selected' : '') + '>도서명 가나다순</option>' +
            '</select>' +
            '<div class="sharing-toolbar-search sharing-my-search">' +
              '<i class="fa-solid fa-magnifying-glass"></i>' +
              '<input type="text" id="sharingMySearchInput" class="sharing-toolbar-input" value="' + esc(state.myQuery) + '" placeholder="' + (global.NANO_SUPER_CONTENT_MASTER === true ? '도서명 · 도서코드 · 자료명 · 출제처 검색' : '도서명 · 도서코드 · 자료명 검색') + '">' +
            '</div>' +
            '<button type="button" class="btn-beige-primary sharing-btn-xs" id="sharingMySearchBtn"><i class="fa-solid fa-magnifying-glass"></i> 조회</button>' +
            (hasActiveFilter ? '<button type="button" class="btn-beige-secondary sharing-btn-xs" id="sharingMyResetBtn"><i class="fa-solid fa-rotate-left"></i> 초기화</button>' : '') +
          '</div>' +
        '</div>'
      : '';

    var isExpanded = Boolean(state.myExpanded);
    var bodyContentHtml = isExpanded
      ? '<div class="sharing-card-body">' +
          toolbarHtml +
          '<div id="sharingMyListBody">' + buildMyContentsBodyHtml() + '</div>' +
        '</div>'
      : '';

    return (
      '<div class="simple-card' + (isExpanded ? '' : ' is-collapsed') + '" id="sharingMyContentsCard">' +
        '<div class="sharing-card-head sharing-my-toggle-head" id="sharingMyToggleHead" role="button" tabindex="0" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' +
          '<h2 class="sharing-card-title">' +
            '<i class="fa-solid fa-sliders" style="color: var(--btn-primary, #1f8a7e);"></i> ' +
            (global.NANO_SUPER_CONTENT_MASTER === true ? '전체 등록 북퀴즈 · 나노시트 통합 관리 ' : '내가 등록한 북퀴즈 · 나노시트 ') +
            '<span class="sharing-my-summary-badges" id="sharingMySummaryBadges">' + buildMySummaryBadgesHtml() + '</span>' +
          '</h2>' +
          '<div class="sharing-my-head-right">' +
            '<p class="sharing-card-hint">' + (isExpanded ? '공개/비공개를 변경하면 콘텐츠 관리, 학생 화면, 타 가맹점 및 공유 폴더에 즉시 적용됩니다.' : '클릭하여 펼친 뒤 공개·비공개를 설정하세요.') + '</p>' +
            '<button type="button" class="btn-beige-secondary sharing-btn-xs sharing-my-toggle-btn" id="sharingMyToggleBtn" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' +
              '<i class="fa-solid ' + (isExpanded ? 'fa-chevron-up' : 'fa-chevron-down') + '"></i> ' + (isExpanded ? '접기' : '펼치기') +
            '</button>' +
          '</div>' +
        '</div>' +
        bodyContentHtml +
      '</div>'
    );
  }

  function updateMySectionSummaryBadges() {
    var badgeWrap = document.getElementById('sharingMySummaryBadges');
    if (badgeWrap) badgeWrap.innerHTML = buildMySummaryBadgesHtml();
    var summary = state.mySummary || emptyMySummary();
    var card = document.getElementById('sharingMyContentsCard');
    if (card) {
      var labels = { all: '전체 (' + summary.total + ')', quiz: '북퀴즈 (' + summary.quizTotal + ')', sheet: '나노시트 (' + summary.sheetTotal + ')' };
      card.querySelectorAll('[data-my-type]').forEach(function (btn) {
        var t = btn.dataset.myType;
        if (labels[t]) btn.textContent = labels[t];
        btn.classList.toggle('is-active', t === state.myType);
      });
    }
    var visSelect = document.getElementById('sharingMyVisFilter');
    if (visSelect && visSelect.options.length >= 3) {
      visSelect.options[1].text = '공개만 (' + summary.publicTotal + ')';
      visSelect.options[2].text = '비공개만 (' + summary.privateTotal + ')';
    }
  }

  function updateMyContentsView() {
    var bodyEl = document.getElementById('sharingMyListBody');
    if (!bodyEl) return;
    bodyEl.innerHTML = buildMyContentsBodyHtml();
    updateMySectionSummaryBadges();
    bindMyContentsListEvents(bodyEl);
  }

  async function fetchMyContents(options) {
    var skipRender = Boolean(options && options.skipRender === true);
    state.myLoading = true;
    state.myError = '';
    if (!skipRender) updateMyContentsView();
    try {
      var res = await request(buildMyContentsQueryUrl());
      state.mySummary = res.summary || emptyMySummary();
      state.myFilteredTotal = Number(res.filteredTotal) || 0;
      state.myPage = Number(res.page) || 1;
      state.myPageSize = Number(res.pageSize) || MY_CONTENT_PAGE_SIZE;
      state.myTotalPages = Number(res.totalPages) || 1;
      state.myItems = Array.isArray(res.items) ? res.items : [];
      var nextSelected = {};
      state.myItems.forEach(function (it) {
        if (it && state.mySelected && state.mySelected[it.itemKey]) nextSelected[it.itemKey] = true;
      });
      state.mySelected = nextSelected;
      return res;
    } catch (err) {
      state.myError = (err && err.message) || '내 등록 콘텐츠 목록을 불러오지 못했습니다.';
      return null;
    } finally {
      state.myLoading = false;
      if (!skipRender) {
        if (!document.getElementById('sharingMyListBody')) render();
        else updateMyContentsView();
      }
    }
  }

  async function updateMyContentsVisibility(targets, nextVis) {
    var normalizedVis = nextVis === 'N' ? 'N' : 'Y';
    var validTargets = (Array.isArray(targets) ? targets : []).filter(function (t) {
      return t && (t.isPublic !== 'N' ? 'Y' : 'N') !== normalizedVis;
    });
    if (validTargets.length === 0) {
      notify(normalizedVis === 'Y' ? '이미 공개 상태인 항목만 선택되어 있습니다.' : '이미 비공개 상태인 항목만 선택되어 있습니다.');
      return;
    }

    validTargets.forEach(function (t) {
      state.myBusy[t.itemKey] = true;
    });
    updateMyContentsView();

    try {
      var payload = {
        items: validTargets.map(function (t) {
          return {
            type: t.type,
            bookId: t.bookId,
            seq: t.type === 'quiz' ? t.seq : undefined,
            sheetId: t.type === 'sheet' ? t.sheetId : undefined,
            isPublic: normalizedVis,
            revision: t.revision
          };
        })
      };
      var res = await request('/api/content?action=visibility', payload);
      syncVisibilityToPortalCaches((res && res.updated) || []);
      state.mySelected = {};

      var syncResults = await Promise.all([
        request('/api/content?action=folders'),
        request('/api/content?action=catalog'),
        fetchMyContents({ skipRender: true })
      ]);
      state.items = syncResults[0].items || [];
      state.received = syncResults[0].received || [];
      state.catalog = syncResults[1].items || [];
      state.loadedAt = Date.now();

      notify(
        validTargets.length > 1
          ? (validTargets.length + '건을 [' + (normalizedVis === 'Y' ? '공개' : '비공개') + '] 상태로 변경했습니다.')
          : ('[' + (normalizedVis === 'Y' ? '공개 (전체 공유)' : '비공개 (출제처 전용)') + '] 상태로 변경했습니다.')
      );
    } catch (err) {
      notify((err && err.message) || '공개 설정 변경에 실패했습니다.');
      await fetchMyContents({ skipRender: true });
    } finally {
      validTargets.forEach(function (t) {
        delete state.myBusy[t.itemKey];
      });
      render();
    }
  }

  function resetMyContentFilters() {
    state.myType = 'all';
    state.myVisibility = 'all';
    state.mySort = 'RECENT';
    state.myQuery = '';
    state.myAppliedQuery = '';
    state.myPage = 1;
    state.mySelected = {};
    render();
    fetchMyContents();
  }

  function bindMyContentsListEvents(scopeEl) {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;

    var retryBtn = document.getElementById('sharingMyRetryBtn');
    if (retryBtn) retryBtn.onclick = function () { fetchMyContents(); };

    var emptyResetBtn = document.getElementById('sharingMyEmptyResetBtn');
    if (emptyResetBtn) emptyResetBtn.onclick = resetMyContentFilters;

    var selectAllCheck = document.getElementById('sharingMySelectAllCheck');
    if (selectAllCheck) {
      selectAllCheck.onchange = function () {
        var checked = Boolean(selectAllCheck.checked);
        var nextSelected = {};
        if (checked) {
          (state.myItems || []).forEach(function (it) {
            if (it && !state.myBusy[it.itemKey]) nextSelected[it.itemKey] = true;
          });
        }
        state.mySelected = nextSelected;
        updateMyContentsView();
      };
    }

    scopeEl.querySelectorAll('[data-my-select]').forEach(function (checkbox) {
      checkbox.onchange = function () {
        var key = checkbox.dataset.mySelect;
        if (!key) return;
        if (checkbox.checked) state.mySelected[key] = true;
        else delete state.mySelected[key];
        updateMyContentsView();
      };
    });

    var bulkPublicBtn = document.getElementById('sharingMyBulkPublicBtn');
    if (bulkPublicBtn) {
      bulkPublicBtn.onclick = function () {
        updateMyContentsVisibility(getSelectedMyItems(), 'Y');
      };
    }

    var bulkPrivateBtn = document.getElementById('sharingMyBulkPrivateBtn');
    if (bulkPrivateBtn) {
      bulkPrivateBtn.onclick = function () {
        updateMyContentsVisibility(getSelectedMyItems(), 'N');
      };
    }

    var bulkClearBtn = document.getElementById('sharingMyBulkClearBtn');
    if (bulkClearBtn) {
      bulkClearBtn.onclick = function () {
        state.mySelected = {};
        updateMyContentsView();
      };
    }

    scopeEl.querySelectorAll('input[data-my-vis]').forEach(function (radio) {
      radio.onchange = function () {
        if (!radio.checked) return;
        var index = Number(radio.dataset.myVis);
        var target = (state.myItems || [])[index];
        var nextVis = radio.value === 'N' ? 'N' : 'Y';
        if (!target || (target.isPublic !== 'N' ? 'Y' : 'N') === nextVis) return;
        syncRadioGroupStyles(radio.closest('.sharing-vis-radio-group'), nextVis);
        updateMyContentsVisibility([target], nextVis);
      };
    });

    scopeEl.querySelectorAll('[data-my-page]').forEach(function (btn) {
      btn.onclick = function () {
        var nextPage = Number(btn.dataset.myPage);
        if (!nextPage || nextPage === state.myPage || state.myLoading) return;
        state.myPage = nextPage;
        state.mySelected = {};
        fetchMyContents();
      };
    });
  }

  function bindMyContentsToolbarEvents(root) {
    if (!root) return;
    function toggleMySection() {
      state.myExpanded = !state.myExpanded;
      render();
    }
    var toggleHead = document.getElementById('sharingMyToggleHead');
    if (toggleHead) {
      toggleHead.onclick = function () { toggleMySection(); };
      toggleHead.onkeydown = function (event) {
        if (event && (event.key === 'Enter' || event.key === ' ')) {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          toggleMySection();
        }
      };
    }
    var toggleBtn = document.getElementById('sharingMyToggleBtn');
    if (toggleBtn) {
      toggleBtn.onclick = function (event) {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        toggleMySection();
      };
    }

    root.querySelectorAll('[data-my-type]').forEach(function (btn) {
      btn.onclick = function () {
        var nextType = btn.dataset.myType || 'all';
        if (state.myType === nextType) return;
        state.myType = nextType;
        state.myPage = 1;
        state.mySelected = {};
        render();
        fetchMyContents();
      };
    });

    var visFilter = document.getElementById('sharingMyVisFilter');
    if (visFilter) {
      visFilter.onchange = function () {
        state.myVisibility = visFilter.value || 'all';
        state.myPage = 1;
        state.mySelected = {};
        fetchMyContents();
      };
    }

    var sortSelect = document.getElementById('sharingMySortSelect');
    if (sortSelect) {
      sortSelect.onchange = function () {
        state.mySort = sortSelect.value || 'RECENT';
        state.myPage = 1;
        state.mySelected = {};
        fetchMyContents();
      };
    }

    var searchInput = document.getElementById('sharingMySearchInput');
    function executeMySearch() {
      state.myQuery = searchInput ? (searchInput.value || '') : '';
      state.myAppliedQuery = String(state.myQuery || '').trim();
      state.myPage = 1;
      state.mySelected = {};
      render();
      fetchMyContents();
    }

    if (searchInput) {
      searchInput.oninput = function () {
        state.myQuery = searchInput.value || '';
      };
      searchInput.onkeydown = function (event) {
        if (event && event.key === 'Enter') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          executeMySearch();
        }
      };
    }

    var searchBtn = document.getElementById('sharingMySearchBtn');
    if (searchBtn) searchBtn.onclick = executeMySearch;

    var resetBtn = document.getElementById('sharingMyResetBtn');
    if (resetBtn) resetBtn.onclick = resetMyContentFilters;
  }

  function render() {
    var root = document.getElementById('view-content-sharing');
    if (!root) return;

    var myFolders = state.items || [];
    var receivedFolders = state.received || [];
    var catalogItems = state.catalog || [];
    var catalogCount = catalogItems.length;
    var catalogBookIdSet = new Set();
    catalogItems.forEach(function (b) {
      if (b && b.id) catalogBookIdSet.add(String(b.id));
    });

    function extractFolderBookIds(folder) {
      var list = Array.isArray(folder && folder.books) ? folder.books : null;
      if (list && list.length > 0) {
        return list.map(function (b) { return b && b.id ? String(b.id) : ''; }).filter(Boolean);
      }
      if (Array.isArray(folder && folder.bookIds)) {
        return folder.bookIds.map(function (bid) { return bid ? String(bid) : ''; }).filter(Boolean);
      }
      return [];
    }

    var sharedAcademyKeySet = new Set();
    var sharedBookIdSet = new Set();
    myFolders.forEach(function (folder) {
      var recs = Array.isArray(folder.recipients) ? folder.recipients : [];
      if (recs.length === 0) return;
      recs.forEach(function (r) {
        if (!r) return;
        var academyKey = String(r.academyId || r.username || r.directorId || r.academyName || '').trim();
        if (academyKey) sharedAcademyKeySet.add(academyKey);
      });
      extractFolderBookIds(folder).forEach(function (bid) {
        if (catalogBookIdSet.has(bid)) sharedBookIdSet.add(bid);
      });
    });
    var sharedAcademyCount = sharedAcademyKeySet.size;
    var sharedCatalogBookCount = sharedBookIdSet.size;

    var receivedBookIdSet = new Set();
    receivedFolders.forEach(function (folder) {
      extractFolderBookIds(folder).forEach(function (bid) {
        receivedBookIdSet.add(bid);
      });
    });
    var receivedBookCount = receivedBookIdSet.size;

    var headerHtml =
      '<div class="workspace-header">' +
        '<div>' +
          '<h1 class="workspace-title"><i class="fa-solid fa-folder-tree"></i> 콘텐츠 공유</h1>' +
          '<div class="workspace-subtitle">직접 등록한 북퀴즈와 나노시트를 지정한 가맹 학원과 공유 폴더로 함께 사용할 수 있습니다.</div>' +
        '</div>' +
        '<div class="sharing-header-actions">' +
          '<button type="button" class="btn-beige-secondary" id="sharingRefreshBtn">' +
            '<i class="fa-solid fa-rotate-right"></i> 새로고침' +
          '</button>' +
          '<button type="button" class="btn-beige-primary" id="sharingCreateBtn">' +
            '<i class="fa-solid fa-folder-plus"></i> 공유 폴더 생성' +
          '</button>' +
        '</div>' +
      '</div>';

    var kpiHtml =
      '<div class="sharing-kpi-grid">' +
        '<div class="sharing-kpi-card">' +
          '<div class="sharing-kpi-title">공유 가능한 내 도서</div>' +
          '<div class="sharing-kpi-num">' +
            catalogCount + '<span>권</span>' +
            '<span class="sharing-kpi-sep" aria-hidden="true">·</span>' +
            '<span class="sharing-kpi-subcount">공유 중 <strong>' + sharedCatalogBookCount + '</strong>권</span>' +
          '</div>' +
          '<div class="sharing-kpi-sub">비공개 북퀴즈 · 나노시트 포함 도서 기준</div>' +
          '<i class="fa-solid fa-book-open sharing-kpi-icon"></i>' +
        '</div>' +
        '<div class="sharing-kpi-card">' +
          '<div class="sharing-kpi-title">내가 공유한 폴더</div>' +
          '<div class="sharing-kpi-num">' +
            myFolders.length + '<span>개</span>' +
            '<span class="sharing-kpi-sep" aria-hidden="true">·</span>' +
            '<span class="sharing-kpi-subcount">공유 학원 <strong>' + sharedAcademyCount + '</strong>곳</span>' +
          '</div>' +
          '<div class="sharing-kpi-sub">원장 ID 검증 후 등록된 공유 폴더</div>' +
          '<i class="fa-solid fa-folder-open sharing-kpi-icon"></i>' +
        '</div>' +
        '<div class="sharing-kpi-card">' +
          '<div class="sharing-kpi-title">공유받은 폴더</div>' +
          '<div class="sharing-kpi-num">' +
            receivedFolders.length + '<span>개</span>' +
            '<span class="sharing-kpi-sep" aria-hidden="true">·</span>' +
            '<span class="sharing-kpi-subcount">총 <strong>' + receivedBookCount + '</strong>권</span>' +
          '</div>' +
          '<div class="sharing-kpi-sub">본사 또는 타 가맹 학원이 공유한 폴더</div>' +
          '<i class="fa-solid fa-share-nodes sharing-kpi-icon"></i>' +
        '</div>' +
      '</div>';

    var ownFilteredCount = getFilteredOwnFolders().length;
    var ownHasQuery = Boolean(String(state.ownQuery || '').trim());
    var ownToolbarHtml = (!state.loading && myFolders.length > 0)
      ? '<div class="sharing-list-toolbar">' +
          '<div class="sharing-toolbar-search">' +
            '<i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="text" id="sharingOwnSearchInput" class="sharing-toolbar-input" value="' + esc(state.ownQuery) + '" placeholder="폴더명 · 도서명 · 공유 학원 검색">' +
          '</div>' +
          '<div class="sharing-toolbar-controls">' +
            '<span class="sharing-toolbar-count" id="sharingOwnFilterCount">' +
              (ownHasQuery ? ('검색 결과 ' + ownFilteredCount + ' / ' + myFolders.length + '개') : ('전체 ' + myFolders.length + '개')) +
            '</span>' +
            '<select id="sharingOwnSortSelect" class="sharing-toolbar-select" aria-label="폴더 정렬">' +
              '<option value="RECENT"' + (state.ownSort === 'RECENT' ? ' selected' : '') + '>기본순</option>' +
              '<option value="NAME"' + (state.ownSort === 'NAME' ? ' selected' : '') + '>폴더명 가나다순</option>' +
              '<option value="BOOKS"' + (state.ownSort === 'BOOKS' ? ' selected' : '') + '>도서 많은순</option>' +
              '<option value="ACADEMIES"' + (state.ownSort === 'ACADEMIES' ? ' selected' : '') + '>공유 학원 많은순</option>' +
            '</select>' +
            '<div class="sharing-view-switch" role="group" aria-label="보기 방식 선택">' +
              '<button type="button" class="sharing-view-btn' + (state.ownView === 'list' ? ' is-active' : '') + '" data-own-view="list" title="목록형 보기 (다수 폴더 관리에 최적화)">' +
                '<i class="fa-solid fa-list"></i> 목록형' +
              '</button>' +
              '<button type="button" class="sharing-view-btn' + (state.ownView === 'grid' ? ' is-active' : '') + '" data-own-view="grid" title="다열 카드형 보기">' +
                '<i class="fa-solid fa-grip"></i> 카드형' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      : '';

    var receivedFilteredCount = getFilteredReceivedFolders().length;
    var receivedHasQuery = Boolean(String(state.receivedQuery || '').trim());
    var receivedToolbarHtml = (!state.loading && receivedFolders.length > 0)
      ? '<div class="sharing-list-toolbar">' +
          '<div class="sharing-toolbar-search">' +
            '<i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="text" id="sharingReceivedSearchInput" class="sharing-toolbar-input" value="' + esc(state.receivedQuery) + '" placeholder="공유받은 폴더명 · 제공 학원 · 도서명 검색">' +
          '</div>' +
          '<div class="sharing-toolbar-controls">' +
            '<span class="sharing-toolbar-count" id="sharingReceivedFilterCount">' +
              (receivedHasQuery ? ('검색 결과 ' + receivedFilteredCount + ' / ' + receivedFolders.length + '개') : ('전체 ' + receivedFolders.length + '개')) +
            '</span>' +
          '</div>' +
        '</div>'
      : '';

    var ownBodyHtml = buildOwnFoldersBodyHtml();
    var receivedBodyHtml = buildReceivedFoldersBodyHtml();
    var myContentsSectionHtml = buildMyContentsSectionHtml();

    var errorBanner = state.error
      ? '<div class="simple-card" style="padding: 14px 20px; border-color: #f0c9c6; background: #fdf2f2; color: #a83b34; font-size: 13px; font-weight: 600;">' +
          '<i class="fa-solid fa-circle-exclamation mr-2"></i>' + esc(state.error) +
        '</div>'
      : '';

    root.innerHTML =
      '<div class="content-sharing">' +
        headerHtml +
        kpiHtml +
        errorBanner +
        myContentsSectionHtml +
        '<div class="simple-card">' +
          '<div class="sharing-card-head">' +
            '<h2 class="sharing-card-title"><i class="fa-solid fa-folder-open" style="color: var(--btn-primary, #1f8a7e);"></i> 내가 공유한 폴더 <span class="badge-soft badge-soft-neutral">' + myFolders.length + '개 · 공유 학원 ' + sharedAcademyCount + '곳</span></h2>' +
            '<p class="sharing-card-hint">폴더 행을 클릭하면 포함된 도서와 공유 학원을 펼쳐서 확인할 수 있습니다.</p>' +
          '</div>' +
          '<div class="sharing-card-body">' +
            ownToolbarHtml +
            '<div id="sharingOwnListBody">' + ownBodyHtml + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="simple-card">' +
          '<div class="sharing-card-head">' +
            '<h2 class="sharing-card-title"><i class="fa-solid fa-inbox" style="color: var(--btn-primary, #1f8a7e);"></i> 공유받은 폴더 <span class="badge-soft badge-soft-neutral">' + receivedFolders.length + '개 · 총 ' + receivedBookCount + '권</span></h2>' +
            '<p class="sharing-card-hint">폴더를 클릭하면 포함된 도서 목록을 자세히 확인할 수 있습니다.</p>' +
          '</div>' +
          '<div class="sharing-card-body">' +
            receivedToolbarHtml +
            '<div id="sharingReceivedListBody">' + receivedBodyHtml + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var createBtn = document.getElementById('sharingCreateBtn');
    if (createBtn) createBtn.onclick = function () { openCreateFolderModal(); };
    var refreshBtn = document.getElementById('sharingRefreshBtn');
    if (refreshBtn) refreshBtn.onclick = function () { refresh(); };

    var ownSearchInput = document.getElementById('sharingOwnSearchInput');
    if (ownSearchInput) {
      ownSearchInput.oninput = function () {
        state.ownQuery = ownSearchInput.value || '';
        state.ownLimit = FOLDER_PAGE_SIZE;
        updateOwnListView();
      };
    }

    var ownSortSelect = document.getElementById('sharingOwnSortSelect');
    if (ownSortSelect) {
      ownSortSelect.onchange = function () {
        state.ownSort = ownSortSelect.value || 'RECENT';
        updateOwnListView();
      };
    }

    root.querySelectorAll('[data-own-view]').forEach(function (btn) {
      btn.onclick = function () {
        var nextView = btn.dataset.ownView === 'grid' ? 'grid' : 'list';
        if (state.ownView === nextView) return;
        state.ownView = nextView;
        root.querySelectorAll('[data-own-view]').forEach(function (other) {
          other.classList.toggle('is-active', other.dataset.ownView === nextView);
        });
        updateOwnListView();
      };
    });

    var receivedSearchInput = document.getElementById('sharingReceivedSearchInput');
    if (receivedSearchInput) {
      receivedSearchInput.oninput = function () {
        state.receivedQuery = receivedSearchInput.value || '';
        state.receivedLimit = FOLDER_PAGE_SIZE;
        updateReceivedListView();
      };
    }

    bindOwnListEvents(document.getElementById('sharingOwnListBody') || root);
    bindReceivedListEvents(document.getElementById('sharingReceivedListBody') || root);
    bindMyContentsToolbarEvents(root);
    bindMyContentsListEvents(document.getElementById('sharingMyListBody') || root);
  }

  var SHARING_CACHE_TTL_MS = 180000; // 탭 재진입 시 3분간 폴더·카탈로그 캐시 재사용

  // 데이터 로드 & 새로고침 (탭 전환 시 options.useCache=true로 불필요한 DB 재조회 차단)
  async function refresh(options) {
    var root = document.getElementById('view-content-sharing');
    if (!root) return;
    var useCache = Boolean(options && options.useCache === true);
    if (state.loading) return;
    if (useCache && state.loadedAt && !state.error && (Date.now() - state.loadedAt < SHARING_CACHE_TTL_MS)) {
      render();
      return;
    }
    state.loading = true;
    state.error = '';
    state.myError = '';
    render();
    try {
      var results = await Promise.all([
        request('/api/content?action=folders'),
        request('/api/content?action=catalog'),
        request(buildMyContentsQueryUrl())
      ]);
      state.items = results[0].items || [];
      state.received = results[0].received || [];
      state.catalog = results[1].items || [];
      state.mySummary = results[2].summary || emptyMySummary();
      state.myFilteredTotal = Number(results[2].filteredTotal) || 0;
      state.myPage = Number(results[2].page) || 1;
      state.myPageSize = Number(results[2].pageSize) || MY_CONTENT_PAGE_SIZE;
      state.myTotalPages = Number(results[2].totalPages) || 1;
      state.myItems = Array.isArray(results[2].items) ? results[2].items : [];
      state.mySelected = {};
      state.loadedAt = Date.now();
    } catch (err) {
      state.error = err.message || '콘텐츠 공유 정보를 불러오지 못했습니다.';
    } finally {
      state.loading = false;
      render();
    }
  }

  // 공유 폴더 삭제
  async function deleteFolder(id) {
    var folder = state.items.find(function (item) { return item.id === id; });
    if (!folder) return;
    var deleteFolderMsg = '[' + folder.name + '] 공유 폴더를 삭제하시겠습니까?\n폴더를 삭제하면 공유받던 학원의 비공개 콘텐츠 열람 권한도 즉시 해제됩니다.';
    if (!(typeof nanoConfirm === 'function' ? await nanoConfirm(deleteFolderMsg) : confirm(deleteFolderMsg))) {
      return;
    }
    try {
      await request('/api/content?action=folder', { operation: 'delete', id: folder.id });
      notify('공유 폴더를 삭제했습니다.');
      await refresh();
    } catch (err) {
      notify(err.message);
    }
  }

  // 도서 표지 썸네일 공통 마크업 (좌측 선택 리스트 / 우측 선택됨 리스트 공용)
  function renderBookThumbHtml(book) {
    var thumbUrl = safeImg(book && book.coverUrl);
    return thumbUrl
      ? '<img src="' + esc(thumbUrl) + '" alt="" onerror="this.remove()">'
      : '<i class="fa-solid fa-book"></i>';
  }

  // 카탈로그 정렬 비교 (등록일 순 / 가나다순 오름·내림차순 지원)
  function compareCatalogBooks(a, b, sortKey, sortDir) {
    var dir = sortDir === 'DESC' ? -1 : 1;
    if (sortKey === 'TITLE') {
      var titleCmp = String((a && a.title) || '').localeCompare(String((b && b.title) || ''), 'ko', { numeric: true });
      if (titleCmp !== 0) return titleCmp * dir;
    } else {
      var aTime = a && a.createdAt ? Date.parse(a.createdAt) : 0;
      var bTime = b && b.createdAt ? Date.parse(b.createdAt) : 0;
      if (Number.isNaN(aTime)) aTime = 0;
      if (Number.isNaN(bTime)) bTime = 0;
      if (aTime !== bTime) return (aTime - bTime) * dir;
    }
    var codeCmp = String((a && (a.bookNo || a.id)) || '').localeCompare(
      String((b && (b.bookNo || b.id)) || ''),
      'ko',
      { numeric: true }
    );
    return codeCmp * dir;
  }

  // 1단계: 공유 폴더 생성 모달 (폴더명만 입력하여 생성)
  function openCreateFolderModal() {
    var dialog = openModal(
      '<form class="sharing-dialog-form" id="sharingCreateFolderForm">' +
        '<div class="sharing-dialog-head">' +
          '<div>' +
            '<h3><i class="fa-solid fa-folder-plus" style="color: var(--btn-primary, #1f8a7e);"></i> 공유 폴더 생성</h3>' +
            '<p>폴더명만 입력해 생성한 뒤, 목록의 [공유 도서 설정]과 [공유 대상 설정] 버튼으로 도서와 학원을 연결하세요.</p>' +
          '</div>' +
          '<button type="button" class="sharing-close-icon" id="sharingCloseBtn" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="sharing-dialog-body">' +
          '<div class="sharing-section">' +
            '<div class="sharing-label-row">' +
              '<label class="sharing-label" for="sharingFolderName">폴더명 <span class="sharing-required-dot">*필수</span></label>' +
            '</div>' +
            '<input id="sharingFolderName" class="sharing-input" maxlength="100" required placeholder="예: 초등 5학년 심화 독서 모음">' +
            '<p class="sharing-help">폴더가 생성되면 도서 추가 및 공유할 학원 지정이 가능합니다.</p>' +
          '</div>' +
        '</div>' +
        '<div class="sharing-dialog-foot">' +
          '<button type="button" class="btn-beige-secondary" id="sharingCancelBtn">취소</button>' +
          '<button type="submit" class="btn-beige-primary" id="sharingSaveBtn"><i class="fa-solid fa-check"></i> 폴더 생성</button>' +
        '</div>' +
      '</form>',
      'is-compact'
    );

    var nameInput = dialog.querySelector('#sharingFolderName');
    if (nameInput) nameInput.focus();
    dialog.querySelector('#sharingCloseBtn').onclick = function () { dialog.close(); };
    dialog.querySelector('#sharingCancelBtn').onclick = function () { dialog.close(); };

    dialog.querySelector('#sharingCreateFolderForm').onsubmit = async function (event) {
      event.preventDefault();
      var name = String(nameInput.value || '').trim();
      if (!name) {
        notify('폴더명을 입력해 주세요.');
        nameInput.focus();
        return;
      }
      var saveBtn = dialog.querySelector('#sharingSaveBtn');
      saveBtn.disabled = true;
      try {
        await request('/api/content?action=folder', {
          name: name,
          bookIds: [],
          directorUsernames: []
        });
        dialog.close();
        notify('공유 폴더를 생성했습니다.');
        await refresh();
      } catch (err) {
        notify(err.message);
      } finally {
        saveBtn.disabled = false;
      }
    };
  }

  // 2단계-1: 공유 대상 설정 모달 (학원장 ID 조회로 추가/삭제 전용)
  function openRecipientsModal(id) {
    var folder = state.items.find(function (item) { return item.id === id; });
    if (!folder) return;

    var recipients = Array.isArray(folder.recipients)
      ? folder.recipients.map(function (r) {
          return {
            directorId: r.directorId || '',
            username: r.username,
            directorName: r.directorName || '',
            academyId: r.academyId || '',
            academyName: r.academyName || ''
          };
        })
      : [];

    var verifiedCandidate = null;
    var lookupStatus = { type: 'idle', message: '' };

    var dialog = openModal(
      '<form class="sharing-dialog-form" id="sharingRecipientsForm">' +
        '<div class="sharing-dialog-head">' +
          '<div>' +
            '<h3><i class="fa-solid fa-users" style="color: var(--btn-primary, #1f8a7e);"></i> 공유 대상 설정</h3>' +
            '<p>대상 폴더: <strong>' + esc(folder.name) + '</strong> · 포함 도서 ' + (folder.bookIds ? folder.bookIds.length : 0) + '권</p>' +
          '</div>' +
          '<button type="button" class="sharing-close-icon" id="sharingCloseBtn" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="sharing-dialog-body">' +
          '<div class="sharing-section">' +
            '<div class="sharing-label-row">' +
              '<label class="sharing-label" for="sharingDirectorSearchInput">공유받을 학원장 ID <span class="badge-soft badge-soft-neutral" id="sharingRecipientCountBadge">' + recipients.length + '곳 등록</span></label>' +
            '</div>' +
            '<div class="sharing-lookup-bar">' +
              '<input type="text" id="sharingDirectorSearchInput" class="sharing-input" maxlength="100" autocomplete="off" placeholder="공유받을 학원장 로그인 ID를 입력하세요">' +
              '<button type="button" class="btn-beige-primary" id="sharingDirectorLookupBtn">' +
                '<i class="fa-solid fa-magnifying-glass"></i> 조회하기' +
              '</button>' +
            '</div>' +
            '<div id="sharingDirectorLookupResult"></div>' +
            '<div class="sharing-recipient-box" id="sharingRecipientList"></div>' +
            '<p class="sharing-help">등록된 학원의 원장·선생님·학생 모두 해당 폴더의 도서와 비공개 콘텐츠를 이용할 수 있습니다. 대상을 제거하고 저장하면 즉시 권한이 회수됩니다.</p>' +
          '</div>' +
        '</div>' +
        '<div class="sharing-dialog-foot">' +
          '<button type="button" class="btn-beige-secondary" id="sharingCancelBtn">취소</button>' +
          '<button type="submit" class="btn-beige-primary" id="sharingSaveBtn"><i class="fa-solid fa-check"></i> 대상 저장</button>' +
        '</div>' +
      '</form>'
    );

    var directorInput = dialog.querySelector('#sharingDirectorSearchInput');
    var lookupBtn = dialog.querySelector('#sharingDirectorLookupBtn');
    var lookupBox = dialog.querySelector('#sharingDirectorLookupResult');
    var recipientBox = dialog.querySelector('#sharingRecipientList');
    var recipientBadge = dialog.querySelector('#sharingRecipientCountBadge');

    function renderLookupResult() {
      if (lookupStatus.type === 'idle') {
        lookupBox.innerHTML = '';
        return;
      }
      if (lookupStatus.type === 'loading') {
        lookupBox.innerHTML =
          '<div class="sharing-lookup-result is-loading">' +
            '<span><i class="fa-solid fa-spinner fa-spin mr-1"></i> ' + esc(lookupStatus.message) + '</span>' +
          '</div>';
        return;
      }
      if (lookupStatus.type === 'error') {
        lookupBox.innerHTML =
          '<div class="sharing-lookup-result is-error" role="alert">' +
            '<span><i class="fa-solid fa-circle-exclamation mr-1"></i> ' + esc(lookupStatus.message) + '</span>' +
          '</div>';
        return;
      }
      if (lookupStatus.type === 'verified' && verifiedCandidate) {
        var alreadyAdded = recipients.some(function (r) { return r.username === verifiedCandidate.username; });
        var titleText = verifiedCandidate.academyName + (verifiedCandidate.directorName ? (' · ' + verifiedCandidate.directorName + ' 원장') : '');
        lookupBox.innerHTML =
          '<div class="sharing-lookup-result is-verified">' +
            '<div class="sharing-verified-info">' +
              '<strong><i class="fa-solid fa-circle-check mr-1"></i> 확인된 계정: ' + esc(titleText) + '</strong>' +
              '<span>로그인 ID: ' + esc(verifiedCandidate.username) + '</span>' +
            '</div>' +
            (alreadyAdded
              ? '<span class="badge-soft badge-soft-neutral">이미 등록됨</span>'
              : '<button type="button" class="btn-beige-primary sharing-btn-sm" id="sharingAddVerifiedBtn"><i class="fa-solid fa-plus"></i> 대상 학원 등록</button>') +
          '</div>';

        var addBtn = lookupBox.querySelector('#sharingAddVerifiedBtn');
        if (addBtn) {
          addBtn.onclick = function () {
            if (!recipients.some(function (r) { return r.username === verifiedCandidate.username; })) {
              recipients.push(verifiedCandidate);
            }
            verifiedCandidate = null;
            lookupStatus = { type: 'idle', message: '' };
            directorInput.value = '';
            renderLookupResult();
            renderRecipients();
          };
        }
      }
    }

    function renderRecipients() {
      recipientBadge.textContent = recipients.length + '곳 등록';
      if (recipients.length === 0) {
        recipientBox.innerHTML = '<span class="sharing-card-hint">조회 후 [대상 학원 등록]을 누르면 공유받을 학원 목록에 추가됩니다.</span>';
        return;
      }
      recipientBox.innerHTML = recipients.map(function (r, idx) {
        var namePart = r.directorName ? (r.academyName + ' · ' + r.directorName) : r.academyName;
        return (
          '<span class="sharing-recipient-chip">' +
            '<i class="fa-solid fa-school" style="color: var(--btn-primary, #1f8a7e); font-size: 11px;"></i>' +
            '<span>' + esc(namePart) + '</span>' +
            '<span class="sharing-chip-id">(' + esc(r.username) + ')</span>' +
            '<button type="button" class="sharing-chip-remove" data-remove-recipient="' + idx + '" aria-label="제거">&times;</button>' +
          '</span>'
        );
      }).join('');

      recipientBox.querySelectorAll('[data-remove-recipient]').forEach(function (btn) {
        btn.onclick = function () {
          recipients.splice(Number(btn.dataset.removeRecipient), 1);
          renderRecipients();
          renderLookupResult();
        };
      });
    }

    async function lookupDirector() {
      var username = (directorInput.value || '').trim();
      if (!username) {
        verifiedCandidate = null;
        lookupStatus = { type: 'error', message: '조회할 학원장 로그인 ID를 입력해 주세요.' };
        renderLookupResult();
        directorInput.focus();
        return;
      }
      verifiedCandidate = null;
      lookupStatus = { type: 'loading', message: '계정을 조회하고 있습니다...' };
      lookupBtn.disabled = true;
      renderLookupResult();
      try {
        var res = await request('/api/content?action=director&username=' + encodeURIComponent(username));
        verifiedCandidate = res.item;
        lookupStatus = { type: 'verified', message: '' };
      } catch (err) {
        verifiedCandidate = null;
        lookupStatus = { type: 'error', message: err.message || '계정을 확인할 수 없습니다.' };
      } finally {
        lookupBtn.disabled = false;
        renderLookupResult();
      }
    }

    lookupBtn.onclick = lookupDirector;
    directorInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        lookupDirector();
      }
    });
    dialog.querySelector('#sharingCloseBtn').onclick = function () { dialog.close(); };
    dialog.querySelector('#sharingCancelBtn').onclick = function () { dialog.close(); };

    dialog.querySelector('#sharingRecipientsForm').onsubmit = async function (event) {
      event.preventDefault();
      if (verifiedCandidate && !recipients.some(function (r) { return r.username === verifiedCandidate.username; })) {
        notify('조회된 학원장 [' + verifiedCandidate.academyName + ']의 [대상 학원 등록] 버튼을 눌러 목록에 먼저 추가해 주세요.');
        return;
      }
      if ((directorInput.value || '').trim() && !verifiedCandidate) {
        notify('입력하신 학원장 ID를 먼저 [조회하기] 버튼으로 확인해 주세요.');
        directorInput.focus();
        return;
      }
      var saveBtn = dialog.querySelector('#sharingSaveBtn');
      saveBtn.disabled = true;
      try {
        await request('/api/content?action=folder', {
          id: folder.id,
          revision: folder.revision,
          name: folder.name,
          bookIds: Array.isArray(folder.bookIds) ? folder.bookIds : [],
          directorUsernames: recipients.map(function (r) { return r.username; })
        });
        dialog.close();
        notify('공유 대상을 저장했습니다.');
        await refresh();
      } catch (err) {
        notify(err.message);
      } finally {
        saveBtn.disabled = false;
      }
    };

    renderRecipients();
    renderLookupResult();
    if (directorInput) directorInput.focus();
  }

  // 2단계-2: 폴더 도서 수정 모달 (좌측 도서 선택 + 우측 선택된 도서 리스트)
  async function openFolderBooksModal(id) {
    var folder = state.items.find(function (item) { return item.id === id; });
    if (!folder) return;

    if (!state.error) {
      try {
        var catRes = await request('/api/content?action=catalog');
        if (catRes && Array.isArray(catRes.items)) {
          state.catalog = catRes.items;
          render();
        }
      } catch (e) {}
    }

    // 기존 폴더 도서가 공개로 바뀌어도 우측 목록에서 확인 및 제거할 수 있도록 병합 맵 생성
    var bookLookup = new Map();
    (Array.isArray(folder.books) ? folder.books : []).forEach(function (b) {
      if (b && b.id) bookLookup.set(b.id, b);
    });
    state.catalog.forEach(function (b) {
      if (b && b.id) bookLookup.set(b.id, b);
    });

    var gradeSet = new Set();
    state.catalog.forEach(function (b) {
      var g = String((b && b.grade) || '').trim();
      if (g) gradeSet.add(g);
    });
    var gradeOptions = Array.from(gradeSet).sort(function (a, b) {
      return a.localeCompare(b, 'ko', { numeric: true });
    });

    var selectedIds = new Set(Array.isArray(folder.bookIds) ? folder.bookIds : []);
    var existingRecipients = Array.isArray(folder.recipients)
      ? folder.recipients.map(function (r) { return r.username; }).filter(Boolean)
      : [];
    var sortKey = 'DATE'; // 'DATE' | 'TITLE'
    var sortDir = 'DESC'; // 'DESC' | 'ASC'
    var displayLimit = 100;
    // 조회 버튼 클릭 또는 Enter 입력 시에만 확정 검색어로 반영되도록 분리
    var appliedSearchQuery = '';

    var dialog = openModal(
      '<form class="sharing-dialog-form" id="sharingFolderForm">' +
        '<div class="sharing-dialog-head">' +
          '<div>' +
            '<h3><i class="fa-solid fa-book-open" style="color: var(--btn-primary, #1f8a7e);"></i> 공유 도서 설정</h3>' +
            '<p>비공개 북퀴즈·나노시트가 포함된 내 도서를 좌측에서 선택하고 우측 선택 목록에서 관리하세요.</p>' +
          '</div>' +
          '<button type="button" class="sharing-close-icon" id="sharingCloseBtn" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="sharing-dialog-body">' +
          '<div class="sharing-section">' +
            '<div class="sharing-label-row">' +
              '<label class="sharing-label" for="sharingFolderName">폴더명 <span class="sharing-required-dot">*필수</span></label>' +
            '</div>' +
            '<input id="sharingFolderName" class="sharing-input" maxlength="100" required placeholder="폴더명을 입력하세요" value="' + esc(folder.name) + '">' +
          '</div>' +

          '<div class="sharing-split-grid">' +
            '<div class="sharing-split-pane">' +
              '<div class="sharing-pane-head">' +
                '<span class="sharing-label">도서 선택 <span class="badge-soft badge-soft-neutral" id="sharingCatalogCountBadge">' + state.catalog.length + '권</span></span>' +
                '<button type="button" class="sharing-text-btn sharing-text-btn-select" id="sharingSelectVisibleBtn"><i class="fa-solid fa-check-double"></i> 목록 전체 선택</button>' +
              '</div>' +
              '<div class="sharing-book-toolbar">' +
                '<select id="sharingGradeFilter" class="sharing-select sharing-grade-select" aria-label="권장학년 필터">' +
                  '<option value="">전체 학년</option>' +
                  gradeOptions.map(function (g) {
                    return '<option value="' + esc(g) + '">' + esc(g) + '</option>';
                  }).join('') +
                '</select>' +
                '<div class="sharing-book-search-wrap">' +
                  '<i class="fa-solid fa-magnifying-glass"></i>' +
                  '<input type="text" id="sharingBookSearch" class="sharing-input" placeholder="도서명 · 도서 코드 · 저자로 검색">' +
                '</div>' +
                '<button type="button" class="btn-beige-primary sharing-book-search-btn" id="sharingBookSearchBtn">' +
                  '<i class="fa-solid fa-magnifying-glass"></i> 조회' +
                '</button>' +
              '</div>' +
              '<p class="sharing-help">내가 등록한 북퀴즈 또는 나노시트 중 비공개로 설정된 항목이 있는 도서만 표시됩니다.</p>' +
              '<div class="sharing-book-list" id="sharingBookListBox"></div>' +
              '<div class="sharing-book-footer">' +
                '<span class="sharing-card-hint" id="sharingFilteredSummary">0권 표시 중</span>' +
                '<div class="sharing-sort-controls">' +
                  '<button type="button" class="sharing-sort-btn active" id="sharingSortDateBtn">' +
                    '<i class="fa-solid fa-clock-rotate-left"></i> 등록일 순 <span class="sharing-sort-dir">(내림차순)</span>' +
                  '</button>' +
                  '<button type="button" class="sharing-sort-btn" id="sharingSortTitleBtn">' +
                    '<i class="fa-solid fa-arrow-down-a-z"></i> 가나다순 <span class="sharing-sort-dir">(오름차순)</span>' +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="sharing-split-pane is-selected-pane">' +
              '<div class="sharing-pane-head">' +
                '<span class="sharing-label">선택된 도서 <span class="badge-soft badge-soft-success" id="sharingSelectedCountBadge">' + selectedIds.size + '권 선택됨</span></span>' +
                '<button type="button" class="sharing-text-btn sharing-text-btn-clear" id="sharingClearBooksBtn"><i class="fa-solid fa-rotate-left"></i> 전체 해제</button>' +
              '</div>' +
              '<p class="sharing-help">좌측 목록에서 체크한 도서가 아래에 표시되며, 제거는 우측 X 버튼 또는 [전체 해제]를 이용해 주세요.</p>' +
              '<div class="sharing-selected-list" id="sharingSelectedBookListBox"></div>' +
            '</div>' +
          '</div>' +

          '<p class="sharing-help">현재 설정된 공유 학원 <strong>' + existingRecipients.length + '곳</strong>은 유지됩니다. 공유 학원 변경은 폴더 카드의 [공유 대상 설정] 버튼을 이용해 주세요.</p>' +
        '</div>' +
        '<div class="sharing-dialog-foot">' +
          '<button type="button" class="btn-beige-secondary" id="sharingCancelBtn">취소</button>' +
          '<button type="submit" class="btn-beige-primary" id="sharingSaveBtn"><i class="fa-solid fa-check"></i> 변경 저장</button>' +
        '</div>' +
      '</form>',
      'is-wide'
    );

    var nameInput = dialog.querySelector('#sharingFolderName');
    var gradeSelect = dialog.querySelector('#sharingGradeFilter');
    var searchInput = dialog.querySelector('#sharingBookSearch');
    var searchBtn = dialog.querySelector('#sharingBookSearchBtn');
    var catalogCountBadge = dialog.querySelector('#sharingCatalogCountBadge');
    var bookBox = dialog.querySelector('#sharingBookListBox');
    var filteredSummary = dialog.querySelector('#sharingFilteredSummary');
    var sortDateBtn = dialog.querySelector('#sharingSortDateBtn');
    var sortTitleBtn = dialog.querySelector('#sharingSortTitleBtn');
    var countBadge = dialog.querySelector('#sharingSelectedCountBadge');
    var selectedBox = dialog.querySelector('#sharingSelectedBookListBox');

    function getFilteredBooks() {
      var grade = String(gradeSelect.value || '').trim();
      var query = appliedSearchQuery;
      var filtered = state.catalog.filter(function (b) {
        if (grade && String(b.grade || '').trim() !== grade) return false;
        if (!query) return true;
        return (
          String(b.title || '').toLowerCase().indexOf(query) !== -1 ||
          String(b.bookNo || '').toLowerCase().indexOf(query) !== -1 ||
          String(b.author || '').toLowerCase().indexOf(query) !== -1
        );
      });
      return filtered.slice().sort(function (a, b) {
        return compareCatalogBooks(a, b, sortKey, sortDir);
      });
    }

    function updateSortButtons() {
      var dateDirText = sortKey === 'DATE' && sortDir === 'ASC' ? '오름차순' : '내림차순';
      var titleDirText = sortKey === 'TITLE' && sortDir === 'DESC' ? '내림차순' : '오름차순';
      sortDateBtn.classList.toggle('active', sortKey === 'DATE');
      sortTitleBtn.classList.toggle('active', sortKey === 'TITLE');
      var dateSpan = sortDateBtn.querySelector('.sharing-sort-dir');
      var titleSpan = sortTitleBtn.querySelector('.sharing-sort-dir');
      if (dateSpan) dateSpan.textContent = '(' + dateDirText + ')';
      if (titleSpan) titleSpan.textContent = '(' + titleDirText + ')';
    }

    function renderSelectedPane() {
      countBadge.textContent = selectedIds.size + '권 선택됨';
      var ids = Array.from(selectedIds);
      if (ids.length === 0) {
        selectedBox.innerHTML =
          '<div class="sharing-list-empty">' +
            '<i class="fa-regular fa-square-check" style="font-size: 20px; opacity: 0.45; display: block; margin-bottom: 6px;"></i>' +
            '<strong>선택된 도서가 없습니다.</strong><br>' +
            '<span>좌측 도서 목록에서 공유할 도서를 체크해 주세요.</span>' +
          '</div>';
        return;
      }

      selectedBox.innerHTML = ids.map(function (bookId, idx) {
        var b = bookLookup.get(bookId) || { id: bookId, title: bookId, bookNo: '', author: '', grade: '' };
        var subParts = [b.bookNo, b.author, b.grade].filter(Boolean);
        return (
          '<div class="sharing-selected-row" data-selected-book-id="' + esc(bookId) + '">' +
            '<span class="sharing-selected-order">' + (idx + 1) + '</span>' +
            '<span class="sharing-book-thumb">' + renderBookThumbHtml(b) + '</span>' +
            '<span class="sharing-book-info">' +
              '<span class="sharing-book-title" style="display: block;">' + esc(b.title) + '</span>' +
              '<span class="sharing-book-sub" style="display: block;">' + esc(subParts.join(' · ') || '도서 정보') + '</span>' +
            '</span>' +
            '<button type="button" class="sharing-selected-remove" data-remove-book="' + esc(bookId) + '" aria-label="도서 제거" title="선택에서 제거">' +
              '<i class="fa-solid fa-xmark"></i>' +
            '</button>' +
          '</div>'
        );
      }).join('');

      selectedBox.querySelectorAll('[data-remove-book]').forEach(function (btn) {
        btn.onclick = function () {
          var targetId = btn.dataset.removeBook;
          selectedIds.delete(targetId);
          renderBookList(true);
          renderSelectedPane();
        };
      });
    }

    function renderBookList(preserveScroll) {
      var prevScrollTop = preserveScroll ? (bookBox.scrollTop || 0) : 0;
      updateSortButtons();
      if (state.catalog.length === 0) {
        catalogCountBadge.textContent = '0권';
        filteredSummary.textContent = '0권 표시 중';
        bookBox.innerHTML =
          '<div class="sharing-list-empty">' +
            '<i class="fa-regular fa-folder-open" style="font-size: 22px; opacity: 0.45; display: block; margin-bottom: 6px;"></i>' +
            '<strong>비공개 북퀴즈나 나노시트가 설정된 도서가 없습니다.</strong><br>' +
            '<span>콘텐츠 관리에서 비공개 북퀴즈 또는 비공개 나노시트를 등록한 뒤 다시 확인해 주세요.</span>' +
          '</div>';
        return;
      }

      var filtered = getFilteredBooks();
      catalogCountBadge.textContent = filtered.length + '권';
      if (filtered.length === 0) {
        filteredSummary.textContent = '0권 표시 중';
        bookBox.innerHTML = '<div class="sharing-list-empty">조건에 일치하는 도서가 없습니다.</div>';
        return;
      }

      var slice = filtered.slice(0, displayLimit);
      filteredSummary.textContent = '총 ' + filtered.length + '권 중 ' + slice.length + '권 표시';
      var rowsHtml = slice.map(function (b) {
        var isSelected = selectedIds.has(b.id);
        var privateQCount = b.privateQuizCount || b.quizCount;
        var quizLabel = privateQCount ? ('비공개 북퀴즈 ' + privateQCount + '문항') : '비공개 북퀴즈';
        var showPrivateQuiz = b.hasPrivateQuiz !== undefined ? b.hasPrivateQuiz : b.hasQuiz;
        var showPrivateSheet = b.hasPrivateSheet !== undefined ? b.hasPrivateSheet : b.hasSheet;
        var subParts = [b.bookNo, b.author, b.grade].filter(Boolean);
        return (
          '<label class="sharing-book-row' + (isSelected ? ' is-selected' : '') + '" data-book-id="' + esc(b.id) + '">' +
            '<input type="checkbox" value="' + esc(b.id) + '"' + (isSelected ? ' checked disabled' : '') + '>' +
            '<span class="sharing-book-thumb">' + renderBookThumbHtml(b) + '</span>' +
            '<span class="sharing-book-info">' +
              '<span class="sharing-book-title" style="display: block;">' + esc(b.title) + '</span>' +
              '<span class="sharing-book-sub" style="display: block;">' + esc(subParts.join(' · ')) + '</span>' +
            '</span>' +
            '<span class="sharing-book-badges">' +
              (showPrivateQuiz ? '<span class="badge-soft badge-soft-success"><i class="fa-solid fa-lock"></i> ' + esc(quizLabel) + '</span>' : '') +
              (showPrivateSheet ? '<span class="badge-soft badge-soft-master"><i class="fa-solid fa-file-pdf"></i> 비공개 나노시트</span>' : '') +
              (isSelected ? '<span class="badge-soft sharing-selected-pill"><i class="fa-solid fa-check"></i> 선택됨</span>' : '') +
            '</span>' +
          '</label>'
        );
      }).join('');

      var remaining = filtered.length - slice.length;
      if (remaining > 0) {
        rowsHtml +=
          '<div class="sharing-more-wrap">' +
            '<button type="button" class="sharing-text-btn" id="sharingShowMoreBooksBtn">' +
              '<i class="fa-solid fa-angles-down"></i> ' + remaining + '권 더 보기 (검색어로 빠르게 찾을 수 있습니다)' +
            '</button>' +
          '</div>';
      }

      bookBox.innerHTML = rowsHtml;
      if (preserveScroll) bookBox.scrollTop = prevScrollTop;

      bookBox.querySelectorAll('input[type="checkbox"]').forEach(function (box) {
        box.onchange = function () {
          // 선택된 도서는 좌측에서 체크 해제할 수 없고 우측 영역에서만 제거할 수 있습니다.
          if (selectedIds.has(box.value)) {
            box.checked = true;
            box.disabled = true;
            return;
          }
          if (!box.checked) return;
          selectedIds.add(box.value);
          renderBookList(true);
          renderSelectedPane();
        };
      });

      var moreBtn = bookBox.querySelector('#sharingShowMoreBooksBtn');
      if (moreBtn) {
        moreBtn.onclick = function () {
          displayLimit += 100;
          renderBookList(true);
        };
      }
    }

    gradeSelect.onchange = function () {
      displayLimit = 100;
      renderBookList();
    };

    function executeBookSearch() {
      appliedSearchQuery = (searchInput.value || '').trim().toLowerCase();
      displayLimit = 100;
      renderBookList();
    }

    if (searchBtn) searchBtn.onclick = executeBookSearch;
    searchInput.onkeydown = function (event) {
      if (event && event.key === 'Enter') {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        executeBookSearch();
      }
    };

    sortDateBtn.onclick = function () {
      if (sortKey === 'DATE') sortDir = sortDir === 'DESC' ? 'ASC' : 'DESC';
      else {
        sortKey = 'DATE';
        sortDir = 'DESC';
      }
      renderBookList();
    };

    sortTitleBtn.onclick = function () {
      if (sortKey === 'TITLE') sortDir = sortDir === 'ASC' ? 'DESC' : 'ASC';
      else {
        sortKey = 'TITLE';
        sortDir = 'ASC';
      }
      renderBookList();
    };

    dialog.querySelector('#sharingSelectVisibleBtn').onclick = function () {
      getFilteredBooks().forEach(function (b) { selectedIds.add(b.id); });
      renderBookList(true);
      renderSelectedPane();
    };

    dialog.querySelector('#sharingClearBooksBtn').onclick = function () {
      selectedIds.clear();
      renderBookList(true);
      renderSelectedPane();
    };

    dialog.querySelector('#sharingCloseBtn').onclick = function () { dialog.close(); };
    dialog.querySelector('#sharingCancelBtn').onclick = function () { dialog.close(); };

    dialog.querySelector('#sharingFolderForm').onsubmit = async function (event) {
      event.preventDefault();
      var folderName = String(nameInput.value || '').trim();
      if (!folderName) {
        notify('폴더명을 입력해 주세요.');
        nameInput.focus();
        return;
      }
      var saveBtn = dialog.querySelector('#sharingSaveBtn');
      saveBtn.disabled = true;
      try {
        await request('/api/content?action=folder', {
          id: folder.id,
          revision: folder.revision,
          name: folderName,
          bookIds: Array.from(selectedIds),
          directorUsernames: existingRecipients
        });
        dialog.close();
        notify('공유 폴더를 저장했습니다.');
        await refresh();
      } catch (err) {
        notify(err.message);
      } finally {
        saveBtn.disabled = false;
      }
    };

    renderBookList();
    renderSelectedPane();
  }

  // 공유받은 폴더 도서 목록 상세 모달
  function openReceivedFolderModal(id) {
    var folder = (state.received || []).find(function (item) { return item.id === id; });
    if (!folder) return;

    var books = Array.isArray(folder.books) ? folder.books : [];
    var gradeSet = new Set();
    books.forEach(function (b) {
      var g = String((b && b.grade) || '').trim();
      if (g) gradeSet.add(g);
    });
    var gradeOptions = Array.from(gradeSet).sort(function (a, b) {
      return a.localeCompare(b, 'ko', { numeric: true });
    });

    var sortKey = 'TITLE'; // 공유받은 도서는 기본 가나다 오름차순으로 찾기 쉽게 정렬
    var sortDir = 'ASC';
    var appliedSearchQuery = '';

    var dialog = openModal(
      '<div class="sharing-dialog-form">' +
        '<div class="sharing-dialog-head">' +
          '<div>' +
            '<h3><i class="fa-solid fa-folder-open" style="color: var(--btn-primary, #1f8a7e);"></i> ' + esc(folder.name) + '</h3>' +
            '<p>공유 제공: <strong>' + esc(folder.ownerAcademyName) + '</strong> · 총 <strong>' + books.length + '권</strong>의 도서가 공유되었습니다.</p>' +
          '</div>' +
          '<button type="button" class="sharing-close-icon" id="sharingCloseBtn" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="sharing-dialog-body">' +
          '<div class="sharing-section">' +
            '<div class="sharing-book-toolbar">' +
              '<select id="sharingReceivedGradeFilter" class="sharing-select sharing-grade-select" aria-label="권장학년 필터">' +
                '<option value="">전체 학년</option>' +
                gradeOptions.map(function (g) {
                  return '<option value="' + esc(g) + '">' + esc(g) + '</option>';
                }).join('') +
              '</select>' +
              '<div class="sharing-book-search-wrap">' +
                '<i class="fa-solid fa-magnifying-glass"></i>' +
                '<input type="text" id="sharingReceivedBookSearch" class="sharing-input" placeholder="공유받은 도서명 · 도서 코드 · 저자로 검색">' +
              '</div>' +
              '<button type="button" class="btn-beige-primary sharing-book-search-btn" id="sharingReceivedBookSearchBtn">' +
                '<i class="fa-solid fa-magnifying-glass"></i> 조회' +
              '</button>' +
            '</div>' +
            '<div class="sharing-selected-list" id="sharingReceivedBookListBox" style="max-height: 430px;"></div>' +
            '<div class="sharing-book-footer">' +
              '<span class="sharing-card-hint" id="sharingReceivedSummary">총 ' + books.length + '권</span>' +
              '<div class="sharing-sort-controls">' +
                '<button type="button" class="sharing-sort-btn" id="sharingReceivedSortDateBtn">' +
                  '<i class="fa-solid fa-clock-rotate-left"></i> 등록일 순 <span class="sharing-sort-dir">(내림차순)</span>' +
                '</button>' +
                '<button type="button" class="sharing-sort-btn active" id="sharingReceivedSortTitleBtn">' +
                  '<i class="fa-solid fa-arrow-down-a-z"></i> 가나다순 <span class="sharing-sort-dir">(오름차순)</span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="sharing-help">공유받은 도서의 북퀴즈와 나노시트는 콘텐츠 관리(도서 목록) 및 학생 학습 화면에서 별도 설정 없이 바로 이용할 수 있습니다.</p>' +
        '</div>' +
        '<div class="sharing-dialog-foot">' +
          '<button type="button" class="btn-beige-primary" id="sharingReceivedCloseBtn">닫기</button>' +
        '</div>' +
      '</div>'
    );

    var gradeSelect = dialog.querySelector('#sharingReceivedGradeFilter');
    var searchInput = dialog.querySelector('#sharingReceivedBookSearch');
    var searchBtn = dialog.querySelector('#sharingReceivedBookSearchBtn');
    var listBox = dialog.querySelector('#sharingReceivedBookListBox');
    var summary = dialog.querySelector('#sharingReceivedSummary');
    var sortDateBtn = dialog.querySelector('#sharingReceivedSortDateBtn');
    var sortTitleBtn = dialog.querySelector('#sharingReceivedSortTitleBtn');

    function renderList() {
      var dateDirText = sortKey === 'DATE' && sortDir === 'ASC' ? '오름차순' : '내림차순';
      var titleDirText = sortKey === 'TITLE' && sortDir === 'DESC' ? '내림차순' : '오름차순';
      sortDateBtn.classList.toggle('active', sortKey === 'DATE');
      sortTitleBtn.classList.toggle('active', sortKey === 'TITLE');
      sortDateBtn.querySelector('.sharing-sort-dir').textContent = '(' + dateDirText + ')';
      sortTitleBtn.querySelector('.sharing-sort-dir').textContent = '(' + titleDirText + ')';

      if (books.length === 0) {
        summary.textContent = '0권';
        listBox.innerHTML =
          '<div class="sharing-list-empty">' +
            '<i class="fa-regular fa-folder-open" style="font-size: 20px; opacity: 0.45; display: block; margin-bottom: 6px;"></i>' +
            '<strong>이 공유 폴더에 등록된 도서가 아직 없습니다.</strong>' +
          '</div>';
        return;
      }

      var grade = String(gradeSelect.value || '').trim();
      var query = appliedSearchQuery;
      var filtered = books.filter(function (b) {
        if (grade && String(b.grade || '').trim() !== grade) return false;
        if (!query) return true;
        return (
          String(b.title || '').toLowerCase().indexOf(query) !== -1 ||
          String(b.bookNo || '').toLowerCase().indexOf(query) !== -1 ||
          String(b.author || '').toLowerCase().indexOf(query) !== -1
        );
      }).slice().sort(function (a, b) {
        return compareCatalogBooks(a, b, sortKey, sortDir);
      });

      summary.textContent = '총 ' + books.length + '권 중 ' + filtered.length + '권 표시';
      if (filtered.length === 0) {
        listBox.innerHTML = '<div class="sharing-list-empty">조건에 일치하는 도서가 없습니다.</div>';
        return;
      }

      listBox.innerHTML = filtered.map(function (b, idx) {
        var subParts = [b.bookNo, b.author, b.grade].filter(Boolean);
        return (
          '<div class="sharing-selected-row">' +
            '<span class="sharing-selected-order">' + (idx + 1) + '</span>' +
            '<span class="sharing-book-thumb">' + renderBookThumbHtml(b) + '</span>' +
            '<span class="sharing-book-info">' +
              '<span class="sharing-book-title" style="display: block;">' + esc(b.title) + '</span>' +
              '<span class="sharing-book-sub" style="display: block;">' + esc(subParts.join(' · ') || '도서 정보') + '</span>' +
            '</span>' +
            '<span class="badge-soft badge-soft-success"><i class="fa-solid fa-circle-check"></i> 열람 가능</span>' +
          '</div>'
        );
      }).join('');
    }

    gradeSelect.onchange = renderList;
    function executeReceivedBookSearch() {
      appliedSearchQuery = (searchInput.value || '').trim().toLowerCase();
      renderList();
    }
    if (searchBtn) searchBtn.onclick = executeReceivedBookSearch;
    searchInput.onkeydown = function (event) {
      if (event && event.key === 'Enter') {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        executeReceivedBookSearch();
      }
    };
    sortDateBtn.onclick = function () {
      if (sortKey === 'DATE') sortDir = sortDir === 'DESC' ? 'ASC' : 'DESC';
      else {
        sortKey = 'DATE';
        sortDir = 'DESC';
      }
      renderList();
    };
    sortTitleBtn.onclick = function () {
      if (sortKey === 'TITLE') sortDir = sortDir === 'ASC' ? 'DESC' : 'ASC';
      else {
        sortKey = 'TITLE';
        sortDir = 'ASC';
      }
      renderList();
    };

    dialog.querySelector('#sharingCloseBtn').onclick = function () { dialog.close(); };
    dialog.querySelector('#sharingReceivedCloseBtn').onclick = function () { dialog.close(); };

    renderList();
  }

  // 기존 호출 호환용 엔트리
  async function editFolder(id) {
    if (!id) return openCreateFolderModal();
    return openFolderBooksModal(id);
  }

  global.ContentSharing = {
    refresh: refresh,
    invalidateCache: invalidateCache,
    editFolder: editFolder,
    openCreateFolderModal: openCreateFolderModal,
    openRecipientsModal: openRecipientsModal,
    openFolderBooksModal: openFolderBooksModal,
    openReceivedFolderModal: openReceivedFolderModal,
    deleteFolder: deleteFolder,
    openSheets: openSheets,
    saveSheet: saveSheet
  };
})(window);
