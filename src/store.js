/** 아주 가벼운 JSON 저장소 (외부 DB 설치 불필요) */
const fs = require('fs');
const path = require('path');

// Render 유료 디스크를 쓸 때는 DATA_DIR=/data 로 지정하면 됩니다.
const DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'db.json');

try {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
} catch (e) {
  console.error('[store] 데이터 폴더를 만들지 못했습니다:', e.message);
}

let cache = { guilds: {} };
try {
  if (fs.existsSync(FILE)) cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (e) {
  console.error('[store] db.json 손상 → 새로 시작합니다.', e.message);
}

let dirty = false;
let rev = 0;                       // 변경 횟수 (백업 모듈이 참조)

function flush() {
  if (!dirty) return;
  dirty = false;
  try {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(cache, null, 2));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    // Render 무료 플랜처럼 디스크가 임시일 수 있으므로 죽이지 않고 경고만
    console.error('[store] 파일 저장 실패:', e.message);
  }
}
setInterval(flush, 5000).unref();

function save() { dirty = true; rev++; }

/** 백업본으로 메모리 내용을 통째로 교체 */
function hydrate(obj) {
  if (!obj || typeof obj !== 'object' || !obj.guilds) return false;
  cache = obj;
  dirty = true;
  flush();
  return true;
}
function dump() { return JSON.stringify(cache, null, 2); }

function g(guildId) {
  if (!cache.guilds[guildId]) {
    cache.guilds[guildId] = {
      roles: {}, channels: {}, categories: {},
      users: {}, staff: {},
      tickets: { counter: 0, open: {} },
      pt: { counter: 0, list: {} },
      setupAt: null,
    };
    save();
  }
  const d = cache.guilds[guildId];
  d.roles ||= {}; d.channels ||= {}; d.categories ||= {};
  d.users ||= {}; d.staff ||= {};
  d.tickets ||= { counter: 0, open: {} };
  d.pt ||= { counter: 0, list: {} };
  return d;
}

function user(guildId, userId) {
  const d = g(guildId);
  if (!d.users[userId]) {
    d.users[userId] = {
      points: 0, attendTotal: 0, streak: 0, bestStreak: 0,
      lastAttend: null, lastProof: null, lastReview: null,
      tier: null, tierUntil: null, ptLeft: 0, ptDone: 0, noShow: 0,
      joinedAt: Date.now(),
    };
    save();
  }
  return d.users[userId];
}

function staff(guildId, userId) {
  const d = g(guildId);
  if (!d.staff[userId]) {
    d.staff[userId] = { clockIn: null, weekSec: 0, totalSec: 0, shifts: 0, paid: 0 };
    save();
  }
  return d.staff[userId];
}

module.exports = {
  g, user, staff, save, flush, hydrate, dump,
  rev: () => rev, file: FILE, dir: DIR, raw: () => cache,
};
