/** 회원 기능 : 출석 · 회원카드 · 랭킹 · 회원권 · 포인트 */
const { MessageFlags } = require('discord.js');
const { BRAND, DIVIDER, TIERS, ECONOMY, ROLES } = require('../config');
const { panel, ok, fail, em, bar, n, kstDay, kstYesterday, ts } = require('./ui');
const { TIER_ROLES, tierOf } = require('./perm');
const store = require('./store');

const TIER_ORDER = ['member', 'silver', 'gold', 'black'];
const tierIcon = (guild, key) => ({
  black: em(guild, 'tier_black', '🖤'), gold: em(guild, 'tier_gold', '💛'),
  silver: em(guild, 'tier_silver', '🤍'), member: '🎫',
}[key] || '🎫');

/* ── 포인트 ───────────────────────────────────────────────── */
function addPoints(guildId, userId, amount) {
  const u = store.user(guildId, userId);
  u.points = Math.max(0, (u.points || 0) + amount);
  store.save();
  return u.points;
}

/* ── 출석 체크 ────────────────────────────────────────────── */
async function attend(interaction) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const u = store.user(guild.id, interaction.user.id);
  const today = kstDay();

  if (u.lastAttend === today) {
    return interaction.reply({
      embeds: [fail(`오늘(**${today}**)은 이미 출석했습니다.\n내일 00:00(KST) 이후 다시 눌러주세요.\n\n현재 연속 출석 **${u.streak}일** · 누적 **${n(u.points)}P**`, '이미 출석 완료')],
      flags: MessageFlags.Ephemeral,
    });
  }

  u.streak = (u.lastAttend === kstYesterday()) ? (u.streak || 0) + 1 : 1;
  u.bestStreak = Math.max(u.bestStreak || 0, u.streak);
  u.lastAttend = today;
  u.attendTotal = (u.attendTotal || 0) + 1;

  const bonus = Math.min(Math.max(u.streak - 1, 0), 7) * ECONOMY.streakBonus;
  const gain = ECONOMY.attendPoint + bonus;
  u.points = (u.points || 0) + gain;
  store.save();

  const e = panel({
    title: `${em(guild, 'gold_check', '✅')}  출석 완료`,
    desc: `<@${interaction.user.id}> 님, **${today}** 출석이 기록되었습니다.\n${DIVIDER}`,
    fields: [
      { name: '획득 포인트', value: `**+${n(gain)}P**${bonus ? `　(연속 보너스 +${n(bonus)}P)` : ''}`, inline: true },
      { name: '연속 출석', value: `**${u.streak}일** 🔥`, inline: true },
      { name: '누적 포인트', value: `**${n(u.points)}P**`, inline: true },
      { name: `연속 7일 보너스까지`, value: `${bar(Math.min(u.streak, 7), 7)}　${Math.min(u.streak, 7)}/7`, inline: false },
    ],
    color: BRAND.colorSuccess,
  });

  await interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });

  const ch = guild.channels.cache.get(db.channels.attend);
  if (ch && ch.id !== interaction.channelId) {
    ch.send({ content: `${em(guild, 'dumbbell', '🏋️')} <@${interaction.user.id}> 님 출석! 연속 **${u.streak}일** · +${n(gain)}P` }).catch(() => {});
  }
}

/* ── 회원 카드 ────────────────────────────────────────────── */
function cardEmbed(guild, member) {
  const u = store.user(guild.id, member.id);
  const key = tierOf(member) || 'member';
  const t = TIERS[key] || TIERS.member;
  const idx = TIER_ORDER.indexOf(key);
  const next = TIER_ORDER[idx + 1];

  return panel({
    title: `🪪  회원 카드 · ${member.displayName}`,
    desc:
      `${tierIcon(guild, key)}　**${t.label} 멤버십**` +
      (u.tierUntil ? `　·　만료 ${ts(u.tierUntil, 'R')}` : '　·　기간 무제한') +
      `\n${DIVIDER}`,
    fields: [
      { name: '💰 누적 포인트', value: `**${n(u.points)}** P`, inline: true },
      { name: '📆 총 출석', value: `**${n(u.attendTotal)}** 일`, inline: true },
      { name: '🔥 연속 / 최고', value: `**${n(u.streak)}** / ${n(u.bestStreak)} 일`, inline: true },
      { name: '🏋️ PT 잔여', value: `**${n(u.ptLeft)}** 회`, inline: true },
      { name: '✅ PT 완료', value: `**${n(u.ptDone)}** 회`, inline: true },
      { name: '🚫 노쇼', value: `**${n(u.noShow)}** 회`, inline: true },
      {
        name: next ? `📈 다음 등급 : ${TIERS[next].label}` : '👑 최상위 등급 달성',
        value: next
          ? `${bar(idx + 1, TIER_ORDER.length - 1)}　\`🎫│1대1-문의\`에서 업그레이드 신청`
          : `${bar(1, 1)}　더 오를 곳이 없습니다.`,
        inline: false,
      },
      { name: '🎁 혜택', value: t.perks.map(p => `　ㆍ${p}`).join('\n'), inline: false },
    ],
    thumb: member.displayAvatarURL({ size: 256 }),
  });
}

async function card(interaction, target) {
  const member = target || interaction.member;
  return interaction.reply({ embeds: [cardEmbed(interaction.guild, member)], flags: MessageFlags.Ephemeral });
}

/* ── 랭킹 ─────────────────────────────────────────────────── */
const RANK_META = {
  point:  { label: '누적 포인트', field: 'points',      unit: 'P',  icon: '💰' },
  attend: { label: '총 출석',     field: 'attendTotal', unit: '일', icon: '📆' },
  streak: { label: '연속 출석',   field: 'streak',      unit: '일', icon: '🔥' },
  pt:     { label: 'PT 완료',     field: 'ptDone',      unit: '회', icon: '🏋️' },
};

async function ranking(interaction, kind = 'point') {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const meta = RANK_META[kind] || RANK_META.point;

  const rows = Object.entries(db.users)
    .map(([id, u]) => ({ id, v: u[meta.field] || 0 }))
    .filter(r => r.v > 0)
    .sort((a, b) => b.v - a.v);

  const top = rows.slice(0, 10);
  const medal = i => ['🥇', '🥈', '🥉'][i] || `\`${String(i + 1).padStart(2, ' ')}\``;
  const myIdx = rows.findIndex(r => r.id === interaction.user.id);

  const e = panel({
    title: `${em(guild, 'gold_crown', '🏆')}  명예의 전당 · ${meta.label}`,
    desc: top.length
      ? top.map((r, i) => `${medal(i)}　<@${r.id}>　—　**${n(r.v)}${meta.unit}**`).join('\n') + `\n${DIVIDER}\n` +
        (myIdx >= 0 ? `내 순위 : **${myIdx + 1}위** (${n(rows[myIdx].v)}${meta.unit}) · 전체 ${rows.length}명`
                    : '아직 기록이 없습니다. `출석 체크`부터 시작해 보세요.')
      : '아직 집계된 기록이 없습니다.',
  });
  return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
}

/* ── 회원권 지급 / 해지 ───────────────────────────────────── */
async function grantTier(guild, member, key, days, byId) {
  const db = store.g(guild.id);
  const t = TIERS[key];
  if (!t) throw new Error('알 수 없는 등급');

  const remove = TIER_ROLES.map(r => db.roles[r.key]).filter(Boolean);
  await member.roles.remove(remove.filter(id => member.roles.cache.has(id))).catch(() => {});
  if (db.roles[key]) await member.roles.add(db.roles[key]).catch(() => {});
  if (db.roles.verified && !member.roles.cache.has(db.roles.verified)) {
    await member.roles.add(db.roles.verified).catch(() => {});
  }

  const u = store.user(guild.id, member.id);
  u.tier = key;
  u.tierUntil = Date.now() + (days || ECONOMY.membershipDays) * 86400000;
  u.ptLeft = (u.ptLeft || 0) + (t.ptFree || 0);
  store.save();

  const e = panel({
    title: `${tierIcon(guild, key)}  ${t.label} 멤버십 등록 완료`,
    desc: `<@${member.id}> 님의 회원권이 발급되었습니다.\n${DIVIDER}`,
    fields: [
      { name: '등급', value: `${tierIcon(guild, key)} **${t.label}**`, inline: true },
      { name: '유효 기간', value: `**${days || ECONOMY.membershipDays}일** · 만료 ${ts(u.tierUntil, 'D')}`, inline: true },
      { name: 'PT 지급', value: `**+${t.ptFree}회** (잔여 ${u.ptLeft}회)`, inline: true },
      { name: '혜택', value: t.perks.map(p => `　ㆍ${p}`).join('\n'), inline: false },
      { name: '처리자', value: `<@${byId}>`, inline: false },
    ],
  });
  member.send({ embeds: [e] }).catch(() => {});
  return e;
}

async function revokeTier(guild, member, byId) {
  const db = store.g(guild.id);
  const remove = TIER_ROLES.filter(r => r.key !== 'member').map(r => db.roles[r.key]).filter(Boolean);
  await member.roles.remove(remove.filter(id => member.roles.cache.has(id))).catch(() => {});
  if (db.roles.member) await member.roles.add(db.roles.member).catch(() => {});
  const u = store.user(guild.id, member.id);
  u.tier = 'member'; u.tierUntil = null;
  store.save();
  return ok(`<@${member.id}> 님의 상위 회원권이 해지되고 \`🎫 일반 회원\`으로 전환되었습니다.\n처리자 <@${byId}>`, '회원권 해지');
}

/* ── 만료 자동 검사 (1시간마다) ───────────────────────────── */
async function checkExpiries(client) {
  for (const [gid, guild] of client.guilds.cache) {
    const db = store.g(gid);
    for (const [uid, u] of Object.entries(db.users)) {
      if (!u.tierUntil || u.tierUntil > Date.now()) continue;
      if (u.tier === 'member' || !u.tier) { u.tierUntil = null; continue; }
      const member = await guild.members.fetch(uid).catch(() => null);
      if (member) {
        await revokeTier(guild, member, client.user.id).catch(() => {});
        member.send({
          embeds: [panel({
            title: '⏳  회원권이 만료되었습니다',
            desc: `**${BRAND.name}** 회원권 유효기간이 종료되어 일반 회원으로 전환되었습니다.\n\`🎫│1대1-문의\`에서 언제든 재등록하실 수 있습니다.`,
            color: BRAND.colorDeep,
          })],
        }).catch(() => {});
      } else { u.tier = 'member'; u.tierUntil = null; }
    }
    store.save();
  }
}

/* ── 운동 인증샷 자동 포인트 ──────────────────────────────── */
async function onProof(message) {
  const db = store.g(message.guild.id);
  if (message.channel.id !== db.channels.proof) return;
  if (message.author.bot) return;
  if (!message.attachments.size) return;

  const u = store.user(message.guild.id, message.author.id);
  const today = kstDay();
  if (u.lastProof === today) {
    message.react('🔁').catch(() => {});
    return;
  }
  u.lastProof = today;
  u.points = (u.points || 0) + ECONOMY.proofPoint;
  store.save();
  const e = message.guild.emojis.cache.find(x => x.name === 'dumbbell');
  message.react(e || '💪').catch(() => {});
  message.reply({
    embeds: [panel({
      title: '📸  운동 인증 확인',
      desc: `+**${n(ECONOMY.proofPoint)}P** 적립 · 누적 **${n(u.points)}P**`,
      color: BRAND.colorSuccess, author: false,
    })],
    allowedMentions: { repliedUser: false },
  }).catch(() => {});
}

module.exports = {
  attend, card, cardEmbed, ranking, grantTier, revokeTier,
  addPoints, checkExpiries, onProof, tierIcon, TIER_ORDER,
};
