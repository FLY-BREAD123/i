/**
 * 데이터 영구 보관
 * ------------------------------------------------------------------
 * Render 무료 플랜은 재배포·재시작 때마다 파일이 전부 사라집니다.
 * 그래서 db.json 을 서버의 비공개 채널(🗄️│봇-데이터)에 첨부파일로
 * 올려두고, 봇이 켜질 때 가장 최근 백업을 내려받아 복원합니다.
 * 외부 DB도, 유료 디스크도 필요 없습니다.
 */
const { AttachmentBuilder } = require('discord.js');
const store = require('./store');
const { BRAND } = require('../config');
const { panel, n, kstFull } = require('./ui');

const FILE_NAME = 'db.json';
const KEEP = 12;                                  // 채널에 남겨둘 백업 개수
const INTERVAL = Number(process.env.BACKUP_INTERVAL_MIN || 10) * 60000;

let channel = null;
let lastRev = -1;
let lastAt = null;
let timer = null;

function enabled() { return !!channel; }
function status() {
  return {
    enabled: enabled(),
    channelId: channel?.id || null,
    lastAt,
    pending: store.rev() !== lastRev,
    intervalMin: Math.round(INTERVAL / 60000),
  };
}

/** 백업 채널 찾기 : 환경변수 우선 → 없으면 이름으로 탐색 */
async function resolveChannel(client) {
  const envId = process.env.BACKUP_CHANNEL_ID;
  if (envId) {
    const c = await client.channels.fetch(envId).catch(() => null);
    if (c && c.isTextBased()) return c;
    console.warn('[backup] BACKUP_CHANNEL_ID 채널을 찾지 못했습니다:', envId);
  }
  for (const guild of client.guilds.cache.values()) {
    const db = store.g(guild.id);
    if (db.channels.a_backup) {
      const c = guild.channels.cache.get(db.channels.a_backup);
      if (c) return c;
    }
    for (const c of guild.channels.cache.values?.() || []) {
      if (c?.isTextBased?.() && typeof c.name === 'string' && c.name.includes('봇-데이터')) return c;
    }
  }
  return null;
}

/** 채널에서 가장 최근 백업 첨부파일 찾기 */
async function findLatest(client) {
  const msgs = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  if (!msgs) return null;
  const mine = [...msgs.values()]
    .filter(m => m.author.id === client.user.id && m.attachments.size)
    .sort((a, b) => b.createdTimestamp - a.createdTimestamp);
  for (const m of mine) {
    const att = [...m.attachments.values()].find(a => a.name === FILE_NAME);
    if (att) return { message: m, attachment: att };
  }
  return null;
}

/** 백업 내려받아 메모리에 복원 */
async function restore(client, { force = false } = {}) {
  if (!channel) return { ok: false, reason: '백업 채널이 설정되지 않았습니다.' };

  const local = store.raw();
  const hasLocal = local && local.guilds && Object.keys(local.guilds).length > 0;
  if (hasLocal && !force) return { ok: false, reason: '로컬 데이터가 이미 있어 복원을 건너뛰었습니다.' };

  const latest = await findLatest(client);
  if (!latest) return { ok: false, reason: '채널에 백업 파일이 없습니다.' };

  try {
    const res = await fetch(latest.attachment.url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (!store.hydrate(json)) throw new Error('백업 형식이 올바르지 않습니다.');
    lastRev = store.rev();
    const users = Object.values(json.guilds || {}).reduce((a, g) => a + Object.keys(g.users || {}).length, 0);
    return { ok: true, at: latest.message.createdTimestamp, users, guilds: Object.keys(json.guilds || {}).length };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

/** 현재 데이터를 채널에 업로드 */
async function upload(client, reason = '자동 저장', { force = false } = {}) {
  if (!channel) return { ok: false, reason: '백업 채널이 설정되지 않았습니다.' };
  if (!force && store.rev() === lastRev) return { ok: false, reason: '변경 사항 없음' };

  store.flush();
  const body = store.dump();
  const raw = store.raw();
  const guilds = Object.keys(raw.guilds || {}).length;
  const users = Object.values(raw.guilds || {}).reduce((a, g) => a + Object.keys(g.users || {}).length, 0);
  const staff = Object.values(raw.guilds || {}).reduce((a, g) => a + Object.keys(g.staff || {}).length, 0);

  try {
    await channel.send({
      embeds: [panel({
        title: '🗄️  데이터 백업',
        desc: `${reason} · ${kstFull()}`,
        fields: [
          { name: '회원', value: `${n(users)}명`, inline: true },
          { name: '직원', value: `${n(staff)}명`, inline: true },
          { name: '크기', value: `${(Buffer.byteLength(body) / 1024).toFixed(1)} KB`, inline: true },
        ],
        color: BRAND.colorDeep,
        footer: '이 채널의 파일을 지우면 복구할 수 없습니다.',
      })],
      files: [new AttachmentBuilder(Buffer.from(body, 'utf8'), { name: FILE_NAME })],
    });
    lastRev = store.rev();
    lastAt = Date.now();
    await prune(client).catch(() => {});
    return { ok: true, users, staff, guilds };
  } catch (e) {
    console.error('[backup] 업로드 실패:', e.message);
    return { ok: false, reason: e.message };
  }
}

/** 오래된 백업 정리 */
async function prune(client) {
  const msgs = await channel.messages.fetch({ limit: 60 }).catch(() => null);
  if (!msgs) return;
  const mine = [...msgs.values()]
    .filter(m => m.author.id === client.user.id && m.attachments.size)
    .sort((a, b) => b.createdTimestamp - a.createdTimestamp);
  for (const m of mine.slice(KEEP)) await m.delete().catch(() => {});
}

/** 봇 기동 시 1회 : 채널 연결 → 복원 → 주기 저장 시작 */
async function init(client) {
  channel = await resolveChannel(client);
  if (!channel) {
    console.log('  ⚠️  백업 채널 없음 — /셋업 채널 실행 후 재시작하면 자동 연결됩니다.');
    console.log('      (Render처럼 디스크가 초기화되는 환경에서는 데이터가 유지되지 않습니다)');
    return;
  }
  console.log(`  🗄️  백업 채널 연결 : #${channel.name}`);

  const r = await restore(client);
  if (r.ok) {
    console.log(`  ♻️  백업 복원 완료 — 회원 ${r.users}명 / 서버 ${r.guilds}개`);
  } else {
    console.log(`  ℹ️  복원 건너뜀 — ${r.reason}`);
  }
  lastRev = store.rev();

  clearInterval(timer);
  timer = setInterval(() => upload(client, '자동 저장').catch(() => {}), INTERVAL);
  timer.unref?.();
}

/** 종료 직전 마지막 저장 (Render 재배포 시 SIGTERM) */
async function shutdown(client, reason = '종료 전 저장') {
  clearInterval(timer);
  if (!channel) return;
  await upload(client, reason, { force: true }).catch(() => {});
}

module.exports = { init, upload, restore, shutdown, status, enabled };
