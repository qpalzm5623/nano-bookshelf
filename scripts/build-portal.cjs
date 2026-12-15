// Vercel에는 현대식 화면과 공개 자산만 배포합니다. PHP 설정·회원 덤프·문항 정답 시드는 제외합니다.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'public_html');
const output = path.join(root, 'dist');
if (fs.existsSync(output)) {
  // 예상 경로를 확인한 뒤 이번 빌드 산출물만 정리합니다.
  if (path.dirname(output) !== root || path.basename(output) !== 'dist') throw new Error('Invalid build output');
  fs.rmSync(output, { recursive: true });
}
fs.mkdirSync(output);
const assets = new Set(['assets', 'css', 'font', 'images', 'js', 'modals', 'plugin', 'resources', 'upload']);
const files = new Set(['index.html', 'admin_preview.html', 'admin_preview.js', 'master_preview.html', 'master_preview.js', 'student_preview.html', 'literacy_report.html', 'quiz_result.html', 'portfolio_report.html', 'manifest.json', 'service-worker.js']);

// 로컬 오프라인 프리뷰 전용 시드 파일은 운영 정적 배포에서 민감 데이터(문해력 정답·가맹점 명단)를 제거하고 빈 스텁으로 대체합니다.
const SEED_STUBS = new Map([
  ['js/literacy/literacy-bank-data.js', '/* 운영 환경에서는 인증된 /api/literacy 엔드포인트를 사용합니다. */\nwindow.NANO_LITERACY_SEED_BANK = null;\n'],
  ['js/book_creators.js', '/* 운영 환경에서는 인증된 /api/bootstrap 메타데이터를 사용합니다. */\nwindow.NANO_ACADEMY_BOOK_CREATORS = {};\n'],
  ['js/available_sheets.js', '/* 운영 환경에서는 인증된 /api/files?scope=media 엔드포인트를 사용합니다. */\nwindow.AVAILABLE_SHEETS = [];\n'],
  ['upload/banner/banners_data.js', '/* 운영 환경에서는 인증된 /api/bootstrap 및 /api/activity 배너 데이터를 사용합니다. */\n'],
  ['upload/banner/themes_data.js', '/* 운영 환경에서는 인증된 /api/bootstrap 및 /api/activity 테마 데이터를 사용합니다. */\n'],
]);

function copy(from, to) {
  // 기존 PHP 화면의 원생 사진·제출 첨부 및 R2/인증 API(/api/content?action=file)로 제공되는 나노시트 PDF는 정적 배포에서 제외합니다.
  const relative = path.relative(source, from).replace(/\\/g, '/');
  if (/^upload\/(?:member|user_quiz)(?:\/|$)/.test(relative)) return;
  if (/^upload\/book\/.*\.pdf$/i.test(relative)) return;
  if (SEED_STUBS.has(relative)) {
    fs.writeFileSync(to, SEED_STUBS.get(relative), 'utf8');
    return;
  }
  if (fs.statSync(from).isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(from)) copy(path.join(from, name), path.join(to, name));
  } else if (/\.(?:css|js|html|png|jpe?g|jfif|gif|webp|svg|ico|woff2?|ttf|otf|eot|pdf|bcmap|pfb|wasm|mp3|mp4|xlsx?|csv)$/i.test(from) || path.basename(from) === 'manifest.json') {
    fs.copyFileSync(from, to);
  }
}

for (const name of fs.readdirSync(source)) if (assets.has(name) || files.has(name)) copy(path.join(source, name), path.join(output, name));

// 로컬 정적 JS/CSS의 콘텐츠 해시(?v=hash)를 모든 HTML과 Service Worker에 일괄 동기화해 PWA 구버전 캐시 불일치를 방지합니다.
const hashCache = new Map();
function assetHash(relAssetPath) {
  const cleanRel = String(relAssetPath || '').replace(/^\/+|^\.\//, '');
  if (!cleanRel || /^(?:https?:)?\/\//i.test(cleanRel)) return '';
  if (hashCache.has(cleanRel)) return hashCache.get(cleanRel);
  const fullPath = path.join(output, cleanRel);
  if (!fs.existsSync(fullPath)) {
    hashCache.set(cleanRel, '');
    return '';
  }
  try {
    const content = fs.readFileSync(fullPath);
    const digest = createHash('sha256').update(content).digest('hex').slice(0, 10);
    hashCache.set(cleanRel, digest);
    return digest;
  } catch {
    hashCache.set(cleanRel, '');
    return '';
  }
}

function syncVersionedAssetRefs(html) {
  return html.replace(/((?:src|href)=["'])(\/?(?:js|css|modals)\/[^"'?#]+\.(?:js|css|html)|admin_preview\.js|master_preview\.js)(?:\?v=[^"']*)?(["'])/gi, (full, prefix, assetPath, suffix) => {
    const digest = assetHash(assetPath);
    if (!digest) return full;
    return `${prefix}${assetPath}?v=${digest}${suffix}`;
  });
}

const portalHtmlFiles = ['index.html', 'admin_preview.html', 'master_preview.html', 'student_preview.html', 'literacy_report.html', 'quiz_result.html', 'portfolio_report.html'];
for (const file of portalHtmlFiles) {
  const dest = path.join(output, file);
  if (['index.html', 'admin_preview.html', 'master_preview.html', 'student_preview.html'].includes(file) || fs.existsSync(dest)) {
    let html = fs.readFileSync(dest, 'utf8');
    if (['index.html', 'admin_preview.html', 'master_preview.html', 'student_preview.html'].includes(file)) {
      // 로그인 화면에는 회원·도서 데이터가 필요하지 않습니다. 보호된 화면에서만 조회합니다.
      html = html.replace(/<script src="migrated_real_data\.js[^\"]*"><\/script>/g, file === 'index.html' ? '' : '<script src="/api/bootstrap"></script>');
      // 초기 데이터를 외부 글꼴·스크립트보다 먼저 요청해 다운로드 대기 시간을 겹칩니다.
      if (file !== 'index.html') html = html.replace('<head>', '<head>\n<link rel="preload" href="/api/bootstrap" as="script">');
    }
    html = syncVersionedAssetRefs(html);
    fs.writeFileSync(dest, html);
  }
}

const swDest = path.join(output, 'service-worker.js');
if (fs.existsSync(swDest)) {
  let sw = fs.readFileSync(swDest, 'utf8');
  sw = sw.replace(/(\.\/(?:js|css)\/[^'"?#]+\.(?:js|css))(?:\?v=[^'"]*)?/g, (full, relPath) => {
    const digest = assetHash(relPath);
    return digest ? `${relPath}?v=${digest}` : full;
  });
  const swDigest = createHash('sha256').update(sw).digest('hex').slice(0, 10);
  sw = sw.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = 'nano-bookshelf-v${swDigest}';`);
  fs.writeFileSync(swDest, sw);
}

console.log('운영 배포 파일 생성 완료: dist (회원 덤프·문항 시드·PHP 설정 제외 및 에셋 해시 동기화 완료)');
