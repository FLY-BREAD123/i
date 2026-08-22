/** 임베드 · 문구 · 유틸 (브랜드 톤 통일) */
const { EmbedBuilder } = require('discord.js');
const { BRAND, DIVIDER } = require('../config');

/** 서버에 업로드된 커스텀 이모지를 이름으로 찾아 씀. 없으면 기본 이모지 */
function em(guild, name, fallback = '') {
  const e = guild?.emojis?.cache?.find(x => x.name === name);
  return e ? e.toString() : fallback;
}

/** 브랜드 임베드 */
function panel({ title, desc, fields, color, footer, thumb, image, author = true }) {
  const e = new EmbedBuilder()
    .setColor(color ?? BRAND.color)
    .setTimestamp();
  if (author) e.setAuthor({ name: `${BRAND.name}`, iconURL: BRAND.logoUrl || undefined });
  if (title) e.setTitle(title);
  if (desc) e.setDescription(desc);
  if (fields?.length) e.addFields(fields);
  if (thumb) e.setThumbnail(thumb);
  if (image) e.setImage(image);
  e.setFooter({ text: footer || BRAND.footer, iconURL: BRAND.logoUrl || undefined });
  return e;
}

function ok(desc, title = '완료') {
  return panel({ title: `✅ ${title}`, desc, color: BRAND.colorSuccess, author: false });
}
function fail(desc, title = '처리할 수 없습니다') {
  return panel({ title: `⛔ ${title}`, desc, color: BRAND.colorDanger, author: false });
}
function info(desc, title) {
  return panel({ title, desc, color: BRAND.colorSoft, author: false });
}

/** 골드 진행바 */
function bar(value, max, len = 12) {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const on = Math.round(ratio * len);
  return '🟨'.repeat(on) + '⬛'.repeat(len - on);
}

/** 숫자 3자리 콤마 */
const n = v => Number(v || 0).toLocaleString('ko-KR');

/** Asia/Seoul 기준 YYYY-MM-DD */
function kstDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}
function kstFull(d = new Date()) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short',
  }).format(d);
}
/** 어제 날짜 문자열 */
function kstYesterday() {
  return kstDay(new Date(Date.now() - 86400000));
}
/** 초 → "3시간 24분" */
function dur(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h && m) return `${h}시간 ${m}분`;
  if (h) return `${h}시간`;
  return `${m}분`;
}
/** 디스코드 상대 타임스탬프 */
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;

module.exports = { em, panel, ok, fail, info, bar, n, kstDay, kstFull, kstYesterday, dur, ts, DIVIDER };
