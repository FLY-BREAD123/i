/**
 * 기동 전 환경변수 점검
 * ------------------------------------------------------------------
 * "invalid Authorization header" 같은 애매한 에러 대신
 * 무엇이 잘못됐는지 정확히 짚어줍니다.
 * 흔한 실수(따옴표, 줄바꿈, KEY= 통째 붙여넣기)는 자동으로 고칩니다.
 */

const LINE = '──────────────────────────────────────────────';

/** 값에서 흔한 오염 요소 제거 */
function clean(raw, key) {
  if (typeof raw !== 'string') return '';
  let s = raw;
  s = s.replace(/^\uFEFF/, '');                                    // BOM
  s = s.trim();
  s = s.replace(new RegExp(`^\\s*(?:export\\s+)?${key}\\s*[=:]\\s*`, 'i'), ''); // "KEY=값" 통째 붙여넣기
  s = s.replace(/^['"`]+|['"`]+$/g, '');                         // 감싼 따옴표
  s = s.replace(/^Bot\s+/i, '');                                 // "Bot " 접두어
  s = s.replace(/[\u200B-\u200D\uFEFF\u00A0\u2060]/g, '');           // 보이지 않는 문자
  s = s.replace(/\s+/g, '');                                     // 남은 공백·줄바꿈
  return s;
}

/** 토큰 첫 조각을 디코드하면 애플리케이션 ID가 나옵니다 */
function appIdFromToken(token) {
  try {
    const seg = String(token).split('.')[0];
    if (!seg) return null;
    const s = Buffer.from(seg.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return /^\d{17,20}$/.test(s) ? s : null;
  } catch {
    return null;
  }
}

/** 토큰 모양 검사 — 값 자체는 절대 출력하지 않습니다 */
function inspectToken(raw, token) {
  const problems = [];
  if (!token) {
    problems.push('값이 비어 있습니다.');
    return problems;
  }
  if (/[ㄱ-ㅎ가-힣]/.test(token)) {
    problems.push('한글이 들어 있습니다 — .env.example 의 예시 문구("여기에_봇_토큰")를 그대로 넣은 것 같습니다.');
  }
  if (/^(MTIz|여기|your|xxx|token)/i.test(token)) {
    problems.push('예시용 자리표시자 값으로 보입니다.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    problems.push(`형식이 다릅니다 — 봇 토큰은 마침표로 나뉜 3조각인데 지금은 ${parts.length}조각입니다. ` +
      (parts.length === 1
        ? 'Client Secret 이나 Public Key, APPLICATION ID 를 잘못 넣었을 가능성이 큽니다.'
        : '값이 잘려서 들어갔을 수 있습니다.'));
  }
  if (token.length < 55) problems.push(`길이가 ${token.length}자로 너무 짧습니다 (정상은 보통 70자 이상).`);
  const bad = token.match(/[^A-Za-z0-9._-]/g);
  if (bad) {
    const uniq = [...new Set(bad)].slice(0, 5).map(c => JSON.stringify(c)).join(' ');
    problems.push(`토큰에 들어갈 수 없는 문자가 있습니다: ${uniq}`);
  }
  if (raw !== token) {
    problems.push('앞뒤 따옴표 · 공백 · 줄바꿈이 섞여 있어 자동으로 제거했습니다. (Render Environment 값을 다시 확인하세요)');
  }
  return problems;
}

/** Discord 에 실제로 물어봐서 토큰이 살아 있는지 확인 */
async function askDiscord(token) {
  try {
    const res = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bot ${token}` },
    });
    if (res.ok) {
      const me = await res.json();
      return { ok: true, tag: me.username, id: me.id };
    }
    let body = {};
    try { body = await res.json(); } catch { /* ignore */ }
    return { ok: false, code: res.status, message: body.message || res.statusText };
  } catch (e) {
    return { ok: false, code: 0, message: `디스코드에 연결하지 못했습니다 (${e.message})` };
  }
}

/**
 * @returns {Promise<{ok:boolean, token:string, clientId:string, guildId:string}>}
 */
async function run(preEnv) {
  const rawToken = process.env.DISCORD_TOKEN ?? '';
  const rawClient = process.env.CLIENT_ID ?? '';
  const rawGuild = process.env.GUILD_ID ?? '';

  const token = clean(rawToken, 'DISCORD_TOKEN');
  const clientId = clean(rawClient, 'CLIENT_ID');
  const guildId = clean(rawGuild, 'GUILD_ID');

  const src = k => (preEnv[k] ? '환경변수 (Render Environment)' : (process.env[k] ? '.env 파일' : '없음'));

  console.log('');
  console.log('  환경변수 점검');
  console.log('  ' + LINE);
  console.log(`  DISCORD_TOKEN  ${token ? `${token.length}자 · ${token.split('.').length}조각` : '(비어 있음)'}   ← ${src('DISCORD_TOKEN')}`);
  console.log(`  CLIENT_ID      ${clientId || '(비어 있음)'}   ← ${src('CLIENT_ID')}`);
  console.log(`  GUILD_ID       ${guildId || '(비어 있음 · 전역 등록)'}   ← ${src('GUILD_ID')}`);

  const fail = msg => {
    console.log('  ' + LINE);
    console.log('');
    console.error('❌  ' + msg);
    return false;
  };

  if (!token || !clientId) {
    fail('DISCORD_TOKEN 과 CLIENT_ID 가 필요합니다.');
    console.error('');
    console.error('   Render 라면 : 서비스 → Environment → Add Environment Variable');
    console.error('   내 PC 라면  : 폴더 안의 .env 파일에 입력');
    console.error('');
    return { ok: false };
  }

  // 1) 모양 검사
  const problems = inspectToken(rawToken, token);
  if (problems.length) {
    fail('DISCORD_TOKEN 값에 문제가 있습니다.');
    problems.forEach(p => console.error('   · ' + p));
    printChecklist();
    return { ok: false };
  }

  // 2) CLIENT_ID 와 토큰이 같은 앱인지
  const appId = appIdFromToken(token);
  if (!/^\d{17,20}$/.test(clientId)) {
    fail('CLIENT_ID 가 숫자 ID 형태가 아닙니다.');
    console.error('   개발자 포털 → General Information → APPLICATION ID 를 넣어야 합니다.');
    if (appId) console.error(`   참고: 지금 토큰에 들어 있는 애플리케이션 ID 는 ${appId} 입니다.`);
    console.error('');
    return { ok: false };
  }
  if (appId && appId !== clientId) {
    console.log(`  ⚠️  CLIENT_ID(${clientId}) 와 토큰의 앱 ID(${appId}) 가 다릅니다.`);
    console.log('     서로 다른 애플리케이션의 값을 섞어 넣은 것 같습니다. 토큰 쪽 앱 ID 로 맞추세요.');
  }

  // 3) 디스코드에 실제 확인
  const res = await askDiscord(token);
  if (!res.ok) {
    fail(`디스코드가 토큰을 거부했습니다. (${res.code}) ${res.message}`);
    if (/Authorization header/i.test(res.message || '')) {
      console.error('   → 값에 보이지 않는 문자가 섞여 있습니다. Render Environment 에서 값을 지우고');
      console.error('      개발자 포털에서 Copy 버튼으로 새로 복사해 붙여넣으세요.');
    } else {
      console.error('   → 이 토큰은 이미 폐기된 상태입니다. 아래 둘 중 하나입니다.');
      console.error('      (1) Reset Token 을 여러 번 눌러서, 복사해둔 것이 옛날 토큰이 된 경우');
      console.error('      (2) 토큰이 깃허브 등 공개된 곳에 올라가서 디스코드가 자동으로 무효화한 경우');
      console.error('          → 디스코드 Safety Jim 이 DM 을 보냈다면 (2) 입니다.');
      console.error('          → `npm run guard` 로 어느 파일에 토큰이 적혀 있는지 찾을 수 있습니다.');
    }
    printChecklist();
    return { ok: false };
  }

  console.log(`  ✅ 토큰 확인 완료 — ${res.tag} (${res.id})`);
  console.log('  ' + LINE);
  return { ok: true, token, clientId, guildId };
}

function printChecklist() {
  console.error('');
  console.error('  ┌ 확인 순서 ────────────────────────────────');
  console.error('  │ 1. 개발자 포털 → Bot → Reset Token → Copy');
  console.error('  │ 2. Render → 서비스 → Environment → DISCORD_TOKEN');
  console.error('  │    · 값에 따옴표를 넣지 마세요        "MTIz..." (X)');
  console.error('  │    · KEY 까지 같이 넣지 마세요  DISCORD_TOKEN=MTIz... (X)');
  console.error('  │    · 앞뒤 공백 · 줄바꿈이 없어야 합니다');
  console.error('  │ 3. Save, rebuild, and deploy 를 눌러 재배포');
  console.error('  │ 4. 그래도 안 되면 값을 완전히 지우고 다시 붙여넣기');
  console.error('  │');
  console.error('  │ ※ 토큰을 .env.example 같은 파일에 적어서 깃허브에 올리면');
  console.error('  │   디스코드가 스캔해서 즉시 무효화합니다. 몇 번을 새로');
  console.error('  │   발급받아도 똑같이 무효화되니, 파일에는 절대 적지 마세요.');
  console.error('  │   `npm run guard` 로 검사, `npm run hooks:install` 로 예방.');
  console.error('  └───────────────────────────────────────────');
  console.error('');
}

module.exports = { run, clean, inspectToken, appIdFromToken, askDiscord };
