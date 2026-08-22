/**
 * Render 대응 · 헬스 서버 + 슬립 방지
 * ------------------------------------------------------------------
 * Render 무료 플랜에는 백그라운드 워커가 없어서 "웹 서비스"로 올려야 하고,
 * 웹 서비스는 반드시 PORT 를 열어야 배포가 성공 처리됩니다.
 * 또 15분간 접속이 없으면 잠들기 때문에 스스로 주기적으로 깨웁니다.
 */
const http = require('http');
const { BRAND } = require('../config');

let server = null;
let pinger = null;
const startedAt = Date.now();

function snapshot(client, backup) {
  let guilds = 0, members = 0;
  try {
    for (const g of client?.guilds?.cache?.values?.() || []) {
      guilds++;
      members += g.memberCount || 0;
    }
  } catch { /* 기동 직후에는 캐시가 비어 있을 수 있음 */ }
  let bk = null;
  try { bk = backup ? backup.status() : null; } catch { /* ignore */ }
  return {
    status: client?.isReady?.() ? 'online' : 'starting',
    bot: client?.user?.tag || null,
    guilds, members,
    wsPingMs: client?.ws?.ping ?? null,
    uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    backup: bk,
  };
}

function page(s) {
  const up = `${Math.floor(s.uptimeSec / 3600)}시간 ${Math.floor((s.uptimeSec % 3600) / 60)}분`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${BRAND.name} · Bot</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#13120C;color:#ECE7D8;
font-family:system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif}
.c{border:1px solid #2F2C21;background:#1C1A13;border-radius:4px;padding:30px 34px;min-width:290px}
h1{font-size:15px;letter-spacing:.24em;color:#D2A44E;margin:0 0 4px;font-weight:700}
.s{font-size:11px;letter-spacing:.18em;color:#948C77;margin-bottom:20px}
dl{display:grid;grid-template-columns:auto 1fr;gap:9px 22px;margin:0;font-size:13px}
dt{color:#948C77}dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.on{color:#7FB187}.off{color:#D89257}
</style></head><body><div class="c">
<h1>${BRAND.name}</h1><div class="s">DISCORD BOT · HEALTH</div><dl>
<dt>상태</dt><dd class="${s.status === 'online' ? 'on' : 'off'}">${s.status}</dd>
<dt>봇</dt><dd>${s.bot || '-'}</dd>
<dt>서버</dt><dd>${s.guilds}개</dd>
<dt>회원</dt><dd>${s.members}명</dd>
<dt>응답</dt><dd>${s.wsPingMs ?? '-'} ms</dd>
<dt>가동</dt><dd>${up}</dd>
<dt>백업</dt><dd class="${s.backup?.enabled ? 'on' : 'off'}">${s.backup?.enabled ? '연결됨' : '미설정'}</dd>
</dl></div></body></html>`;
}

function start(client, backup) {
  const port = process.env.PORT;
  if (!port) {
    console.log('  ℹ️  PORT 환경변수 없음 — 로컬 실행 모드 (웹 서버 생략)');
    return;
  }
  server = http.createServer((req, res) => {
    const s = snapshot(client, backup);
    if (req.url && req.url.startsWith('/health')) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(s));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page(s));
  });
  server.listen(port, '0.0.0.0', () => console.log(`  🌐 헬스 서버 : 0.0.0.0:${port}`));

  // 15분 무접속 시 슬립 → 12분마다 스스로 깨우기
  const url = process.env.RENDER_EXTERNAL_URL;
  if (url && process.env.KEEPALIVE !== 'off') {
    const target = url.replace(/\/+$/, '') + '/health';
    pinger = setInterval(() => { fetch(target).catch(() => {}); }, 12 * 60000);
    pinger.unref?.();
    console.log('  ⏰ 슬립 방지 핑 : 12분 간격');
  }
}

function stop() {
  clearInterval(pinger);
  server?.close?.();
}

module.exports = { start, stop, snapshot };
