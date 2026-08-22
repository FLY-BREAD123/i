#!/usr/bin/env node
/**
 * 토큰 유출 방지 검사기
 * ------------------------------------------------------------------
 * 폴더 안의 파일에 진짜 디스코드 봇 토큰이 적혀 있는지 찾아냅니다.
 * 깃에 올리기 전에 자동으로 막아주는 용도입니다.
 *   npm run guard          전체 검사
 *   npm run hooks:install  커밋할 때 자동 검사 (한 번만 실행)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKIP_DIR = new Set(['node_modules', '.git', 'data', 'dist', 'build', '.cache']);
const SKIP_FILE = new Set(['.env', '.env.local']);          // 애초에 깃에 안 올라가는 파일
const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.json', '.md', '.yaml', '.yml', '.txt', '.example', '.sh', '.env', '.ts', '.html']);

// 디스코드 봇 토큰 : 3조각 (앞조각을 디코드하면 애플리케이션 ID)
const TOKEN_RE = /\b([A-Za-z0-9_-]{24,30})\.([A-Za-z0-9_-]{6,8})\.([A-Za-z0-9_-]{25,45})\b/g;

function looksLikeRealToken(m) {
  try {
    const id = Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return /^\d{17,20}$/.test(id);       // 앞조각이 실제 스노우플레이크 ID면 진짜 토큰
  } catch {
    return false;
  }
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (SKIP_DIR.has(e.name)) continue;
      walk(path.join(dir, e.name), out);
    } else {
      if (SKIP_FILE.has(e.name)) continue;
      const ext = path.extname(e.name) || e.name;
      if (!TEXT_EXT.has(ext) && !e.name.startsWith('.env')) continue;
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

const hits = [];
for (const file of walk(ROOT)) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
  if (text.length > 2_000_000) continue;
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = TOKEN_RE.exec(line))) {
      if (looksLikeRealToken(m)) {
        hits.push({ file: path.relative(ROOT, file), line: i + 1 });
      }
    }
  });
}

if (!hits.length) {
  console.log('✅ 토큰 검사 통과 — 파일에 실제 봇 토큰이 없습니다.');
  process.exit(0);
}

console.error('');
console.error('🚨  실제 봇 토큰으로 보이는 값이 파일에 들어 있습니다!');
console.error('');
for (const h of hits) console.error(`    ${h.file} : ${h.line}번째 줄`);
console.error('');
console.error('    이대로 깃허브에 올리면 디스코드가 스캔해서 토큰을 즉시 무효화합니다.');
console.error('    (그래서 "invalid Authorization header" 가 계속 나옵니다)');
console.error('');
console.error('    해결 :');
console.error('      1. 위 파일에서 토큰을 지우세요. 값은 비워두면 됩니다.');
console.error('      2. 토큰은 Render → Environment 에만 넣으세요.');
console.error('      3. 내 PC에서 돌릴 때만 .env 파일을 쓰세요 (.gitignore 로 제외돼 있음).');
console.error('');
process.exit(1);
