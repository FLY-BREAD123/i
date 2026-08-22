/** 서버 자동 구축 엔진 : 역할 → 채널/권한 → 커스텀 이모지 → 패널 */
const fs = require('fs');
const path = require('path');
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { ROLES, STRUCTURE, CUSTOM_EMOJIS, BRAND, DIVIDER } = require('../config');
const store = require('./store');
const { panel, ok, fail } = require('./ui');
const panels = require('./panels');

const sleep = ms => new Promise(r => setTimeout(r, ms));

const STAFF_KEYS  = ROLES.filter(r => r.staff || r.manager || r.admin).map(r => r.key);
const MANAGE_KEYS = ROLES.filter(r => r.manager || r.admin).map(r => r.key);
const SELF_KEYS   = ROLES.filter(r => r.self).map(r => r.key);
const TIER_KEYS   = ROLES.filter(r => r.tier !== undefined).map(r => r.key);

const norm = s => (s || '').toLowerCase().replace(/\s+/g, '-').trim();

/* ── 권한 오버라이드 계산 ─────────────────────────────────── */
function overwrites(guild, db, { access, readonly, voice }) {
  const rid = k => db.roles[k];
  const view = voice
    ? [P.ViewChannel, P.Connect, P.Speak, P.Stream, P.UseVAD]
    : [P.ViewChannel, P.ReadMessageHistory];
  const talk = voice
    ? []
    : [P.SendMessages, P.AddReactions, P.AttachFiles, P.EmbedLinks, P.UseExternalEmojis, P.SendMessagesInThreads];

  const list = [];
  if (access === 'guest') {
    list.push({ id: guild.roles.everyone.id, allow: view, deny: readonly ? talk : [] });
  } else {
    list.push({ id: guild.roles.everyone.id, deny: [P.ViewChannel] });
    if (access === 'member' && rid('verified')) {
      list.push({
        id: rid('verified'),
        allow: readonly ? view : [...view, ...talk],
        deny: readonly ? talk : [],
      });
    }
    const keys = access === 'manage' ? MANAGE_KEYS : STAFF_KEYS;
    for (const k of keys) if (rid(k)) list.push({ id: rid(k), allow: [...view, ...talk] });
  }
  if (rid('muted')) {
    list.push({
      id: rid('muted'),
      deny: [P.SendMessages, P.AddReactions, P.Speak, P.SendMessagesInThreads, P.CreatePublicThreads],
    });
  }
  if (rid('banned')) list.push({ id: rid('banned'), deny: [P.ViewChannel] });
  return list;
}

/* ── 역할 ─────────────────────────────────────────────────── */
async function buildRoles(guild, db, log) {
  let made = 0, kept = 0;
  for (const def of ROLES) {
    let role = db.roles[def.key] ? guild.roles.cache.get(db.roles[def.key]) : null;
    if (!role) role = guild.roles.cache.find(r => r.name === def.name);
    if (role) { db.roles[def.key] = role.id; kept++; continue; }
    try {
      role = await guild.roles.create({
        name: def.name,
        color: def.color ?? 0,
        hoist: !!(def.hoist || def.separator),
        mentionable: false,
        permissions: def.admin ? [P.Administrator] : [],
        reason: `${BRAND.shortName} 자동 세팅`,
      });
      db.roles[def.key] = role.id;
      made++;
      await sleep(280);
    } catch (e) {
      log.push(`⚠️ 역할 \`${def.name}\` 생성 실패 — ${e.message}`);
    }
  }
  store.save();
  return { made, kept };
}

/* ── 채널 ─────────────────────────────────────────────────── */
async function buildChannels(guild, db, log) {
  let made = 0, kept = 0;
  for (const cat of STRUCTURE) {
    const catOw = overwrites(guild, db, { access: cat.access, voice: false });
    let parent = db.categories[cat.category] ? guild.channels.cache.get(db.categories[cat.category]) : null;
    if (!parent) {
      parent = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && norm(c.name) === norm(cat.category));
    }
    if (parent) {
      kept++;
      await parent.permissionOverwrites.set(catOw).catch(() => {});
    } else {
      try {
        parent = await guild.channels.create({
          name: cat.category, type: ChannelType.GuildCategory, permissionOverwrites: catOw,
          reason: `${BRAND.shortName} 자동 세팅`,
        });
        made++;
        await sleep(250);
      } catch (e) { log.push(`⚠️ 카테고리 \`${cat.category}\` 실패 — ${e.message}`); continue; }
    }
    db.categories[cat.category] = parent.id;
    if (cat.ticketParent) db.channels.__ticketParent = parent.id;

    for (const ch of cat.channels) {
      const voice = !!cat.voice;
      let existing = db.channels[ch.key] ? guild.channels.cache.get(db.channels[ch.key]) : null;
      if (!existing) existing = guild.channels.cache.find(c => c.parentId === parent.id && norm(c.name) === norm(ch.name));
      if (existing) {
        kept++;
        db.channels[ch.key] = existing.id;
        await existing.permissionOverwrites
          .set(overwrites(guild, db, { access: ch.access ?? cat.access, readonly: ch.readonly, voice }))
          .catch(() => {});
        continue;
      }
      try {
        const created = await guild.channels.create({
          name: ch.name,
          type: voice ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: parent.id,
          topic: voice ? undefined : ch.topic,
          userLimit: voice ? ch.limit : undefined,
          permissionOverwrites: overwrites(guild, db, { access: ch.access ?? cat.access, readonly: ch.readonly, voice }),
          reason: `${BRAND.shortName} 자동 세팅`,
        });
        db.channels[ch.key] = created.id;
        made++;
        await sleep(250);
      } catch (e) { log.push(`⚠️ 채널 \`${ch.name}\` 실패 — ${e.message}`); }
    }
  }
  store.save();
  return { made, kept };
}

/* ── 커스텀 이모지 ────────────────────────────────────────── */
async function buildEmojis(guild, log) {
  let made = 0, kept = 0;
  for (const e of CUSTOM_EMOJIS) {
    if (guild.emojis.cache.some(x => x.name === e.name)) { kept++; continue; }
    const p = path.join(__dirname, '..', 'assets', 'emoji', e.file);
    if (!fs.existsSync(p)) { log.push(`⚠️ 이모지 파일 없음 : ${e.file}`); continue; }
    try {
      await guild.emojis.create({ attachment: p, name: e.name, reason: `${BRAND.shortName} 자동 세팅` });
      made++;
      await sleep(500);
    } catch (err) {
      log.push(`⚠️ 이모지 \`${e.name}\` 실패 — ${err.rawError?.message || err.message}`);
    }
  }
  return { made, kept };
}

/* ── 패널 게시 ────────────────────────────────────────────── */
async function buildPanels(guild, db, log) {
  let sent = 0;
  for (const cat of STRUCTURE) {
    for (const ch of cat.channels) {
      if (!ch.panel) continue;
      const channel = guild.channels.cache.get(db.channels[ch.key]);
      if (!channel) { log.push(`⚠️ 패널 대상 채널 없음 : ${ch.name}`); continue; }
      try {
        const old = await channel.messages.fetch({ limit: 30 }).catch(() => null);
        if (old) for (const m of old.values()) if (m.author.id === guild.members.me.id) await m.delete().catch(() => {});
        const payload = panels.build(ch.panel, guild);
        if (!payload) continue;
        const msg = await channel.send(payload);
        await msg.pin().catch(() => {});
        sent++;
        await sleep(350);
      } catch (e) { log.push(`⚠️ 패널 \`${ch.panel}\` 실패 — ${e.message}`); }
    }
  }
  store.save();
  return sent;
}

/* ── 진입점 ───────────────────────────────────────────────── */
async function runSetup(interaction, parts) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const log = [];
  const result = [];

  const me = guild.members.me;
  if (!me.permissions.has(P.Administrator)) {
    return interaction.editReply({
      embeds: [fail('봇에게 **관리자(Administrator)** 권한이 없습니다.\n서버 설정 → 역할에서 봇 역할에 관리자 권한을 주고, 봇 역할을 **역할 목록 맨 위**로 올려주세요.')],
    });
  }

  const step = async t => interaction.editReply({
    embeds: [panel({ title: '⚙️  서버 자동 구축 진행 중', desc: `${t}\n${DIVIDER}\n${result.join('\n') || '　'}`, color: BRAND.colorSoft })],
  }).catch(() => {});

  if (parts.includes('roles')) {
    await step('① 역할 계층 생성 중…');
    const r = await buildRoles(guild, db, log);
    result.push(`✅ 역할 — 신규 **${r.made}개** / 기존 유지 **${r.kept}개**`);
  }
  if (parts.includes('channels')) {
    await step('② 카테고리 · 채널 · 권한 설정 중…');
    const c = await buildChannels(guild, db, log);
    result.push(`✅ 채널 — 신규 **${c.made}개** / 기존 유지 **${c.kept}개**`);
  }
  if (parts.includes('emojis')) {
    await step('③ 골드 커스텀 이모지 업로드 중…');
    const e = await buildEmojis(guild, log);
    await guild.emojis.fetch().catch(() => {});
    result.push(`✅ 이모지 — 신규 **${e.made}개** / 기존 유지 **${e.kept}개**`);
  }
  if (parts.includes('panels')) {
    await step('④ 인증 · 역할 · 티켓 패널 게시 중…');
    const s = await buildPanels(guild, db, log);
    result.push(`✅ 패널 — **${s}개** 게시 완료`);
  }

  db.setupAt = Date.now();
  store.save();

  const done = panel({
    title: `🏁  ${BRAND.name} 서버 구축 완료`,
    desc: result.join('\n') + `\n${DIVIDER}\n` +
      (log.length
        ? `**확인이 필요한 항목 ${log.length}건**\n` + log.slice(0, 10).map(l => `　${l}`).join('\n')
        : '오류 없이 모두 완료되었습니다.') +
      `\n${DIVIDER}\n` +
      '**다음 할 일**\n' +
      '　① 서버 설정 → 역할에서 **봇 역할을 맨 위**로 올려두세요.\n' +
      '　② 대표이사 역할을 본인에게 지급하세요.\n' +
      '　③ `/패널 종류:` 로 특정 패널만 다시 보낼 수 있습니다.\n' +
      '　④ 채널명·역할명을 바꾸려면 `config.js`만 수정 후 재실행하세요.',
    color: BRAND.color,
  });
  return interaction.editReply({ embeds: [done] });
}

module.exports = { runSetup, overwrites, STAFF_KEYS, MANAGE_KEYS, SELF_KEYS, TIER_KEYS, sleep };
