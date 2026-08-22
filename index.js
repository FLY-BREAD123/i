/**
 * ============================================================
 *  OLYMPUS FITNESS · FiveM 기업(헬스장) 전용 디스코드 봇
 *  실행 :  npm install  →  node index.js
 * ============================================================
 */
// dotenv 보다 먼저 스냅샷 — 값이 Render Environment 에서 왔는지 .env 에서 왔는지 구분용
const PRE_ENV = {
  DISCORD_TOKEN: process.env.DISCORD_TOKEN,
  CLIENT_ID: process.env.CLIENT_ID,
  GUILD_ID: process.env.GUILD_ID,
};
require('dotenv').config();

const {
  Client, GatewayIntentBits, Partials, REST, Routes, Events,
  MessageFlags, ActivityType,
} = require('discord.js');

const { BRAND, DIVIDER, ROLES, ECONOMY } = require('./config');
const { panel, ok, fail, em, n, kstDay, ts } = require('./src/ui');
const { SELF_KEYS } = require('./src/perm');
const store = require('./src/store');
const commands = require('./src/commands');
const panelsMod = require('./src/panels');
const tickets = require('./src/tickets');
const gym = require('./src/gym');
const biz = require('./src/biz');
const backup = require('./src/backup');
const health = require('./src/health');
const preflight = require('./src/preflight');

let TOKEN = '';
let CLIENT_ID = '';
let GUILD_ID = '';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.Message],
});

/* ── 명령어 등록 ──────────────────────────────────────────── */
async function register() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  try {
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands.data });
      console.log(`✅ 슬래시 명령어 ${commands.data.length}개 등록 완료 (서버 전용 · 즉시 반영)`);
    } else {
      await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands.data });
      console.log(`✅ 슬래시 명령어 ${commands.data.length}개 전역 등록 완료 (반영까지 최대 1시간)`);
    }
  } catch (e) {
    console.error('❌ 명령어 등록 실패:', e.rawError?.message || e.message);
  }
}

/* ── 준비 완료 ────────────────────────────────────────────── */
client.once(Events.ClientReady, async c => {
  console.log('');
  console.log(`  ${BRAND.name}  ·  ${c.user.tag}`);
  console.log(`  ${DIVIDER}`);
  console.log(`  서버 ${c.guilds.cache.size}개 연결됨`);
  await register();
  for (const g of c.guilds.cache.values()) await g.emojis.fetch().catch(() => {});

  await backup.init(c);

  const rotate = () => {
    const list = [
      { name: `${BRAND.shortName} · /도움말`, type: ActivityType.Custom },
      { name: '회원님들의 성장', type: ActivityType.Watching },
      { name: '💛 24시간 운영 중', type: ActivityType.Custom },
    ];
    c.user.setActivity(list[Math.floor(Math.random() * list.length)]);
  };
  rotate();
  setInterval(rotate, 300000);

  setInterval(() => gym.checkExpiries(c).catch(() => {}), 3600000);
  setInterval(() => weeklyRanking(c).catch(() => {}), 600000);
  console.log(`  준비 완료 — 서버에서 /셋업 전체 를 실행하세요.`);
  console.log('');
});

/* ── 주간 랭킹 자동 발표 (월요일 09:00 KST) ───────────────── */
async function weeklyRanking(c) {
  const now = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul', weekday: 'short', hour: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const wd = now.find(p => p.type === 'weekday')?.value;
  const hh = now.find(p => p.type === 'hour')?.value;
  if (wd !== 'Mon' || hh !== '09') return;

  for (const guild of c.guilds.cache.values()) {
    const db = store.g(guild.id);
    if (db.lastRankPost === kstDay()) continue;
    const ch = guild.channels.cache.get(db.channels.ranking);
    if (!ch) continue;

    const rows = Object.entries(db.users).map(([id, u]) => ({ id, v: u.points || 0 }))
      .filter(r => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 10);
    if (!rows.length) continue;

    const medal = i => ['🥇', '🥈', '🥉'][i] || `\`${String(i + 1).padStart(2, ' ')}\``;
    await ch.send({
      content: db.roles.n_rank ? `<@&${db.roles.n_rank}>` : undefined,
      embeds: [panel({
        title: `${em(guild, 'gold_crown', '🏆')}  이번 주 명예의 전당`,
        desc: rows.map((r, i) => `${medal(i)}　<@${r.id}>　—　**${n(r.v)}P**`).join('\n') +
          `\n${DIVIDER}\n1위 회원께는 다음 주 **PT 1회 무료 이용권**이 지급됩니다.`,
      })],
    }).catch(() => {});
    db.lastRankPost = kstDay();
    store.save();
  }
}

/* ── 입장 / 퇴장 ──────────────────────────────────────────── */
client.on(Events.GuildMemberAdd, async member => {
  const db = store.g(member.guild.id);
  store.user(member.guild.id, member.id);
  const vch = member.guild.channels.cache.get(db.channels.verify);
  if (vch) {
    vch.send({
      embeds: [panel({
        title: `${em(member.guild, 'olympus', '⚜️')}  새로운 회원이 도착했습니다`,
        desc: `<@${member.id}> 님, **${BRAND.name}**에 오신 것을 환영합니다.\n` +
          `아래 고정된 **［ 회원 등록하기 ］** 버튼을 눌러 입장을 완료해 주세요.\n${DIVIDER}\n` +
          `현재 등록 회원 수 **${member.guild.memberCount}명**`,
        thumb: member.displayAvatarURL({ size: 256 }),
      })],
    }).catch(() => {});
  }
  const log = member.guild.channels.cache.get(db.channels.a_log);
  log?.send({ embeds: [panel({ title: '📥  입장', desc: `<@${member.id}> \`${member.user.tag}\`\n계정 생성 ${ts(member.user.createdTimestamp)}`, color: 0x2E9E4F, author: false })] }).catch(() => {});
});

client.on(Events.GuildMemberRemove, member => {
  const db = store.g(member.guild.id);
  const log = member.guild.channels.cache.get(db.channels.a_log);
  log?.send({ embeds: [panel({ title: '📤  퇴장', desc: `\`${member.user.tag}\` (<@${member.id}>)`, color: 0x6B6B6B, author: false })] }).catch(() => {});
});

/* ── 메시지 : 운동 인증 · 후기 포인트 ─────────────────────── */
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;
  const db = store.g(message.guild.id);
  try {
    if (message.channel.id === db.channels.proof) return gym.onProof(message);
    if (message.channel.id === db.channels.review && message.content.length >= 20) {
      const u = store.user(message.guild.id, message.author.id);
      if (u.lastReview === kstDay()) return;
      u.lastReview = kstDay();
      u.points = (u.points || 0) + ECONOMY.reviewPoint;
      store.save();
      message.react('⭐').catch(() => {});
    }
  } catch (e) { console.error('[message]', e.message); }
});

/* ── 인터랙션 라우터 ──────────────────────────────────────── */
client.on(Events.InteractionCreate, async interaction => {
  try {
    if (!interaction.guild) {
      if (interaction.isRepliable()) await interaction.reply({ content: '서버 안에서만 사용할 수 있습니다.', flags: MessageFlags.Ephemeral });
      return;
    }
    const db = store.g(interaction.guild.id);

    /* 슬래시 명령어 */
    if (interaction.isChatInputCommand()) return commands.handle(interaction);

    /* 모달 */
    if (interaction.isModalSubmit()) {
      if (interaction.customId === 'pt:modal') return biz.ptSubmit(interaction);
      return;
    }

    const [ns, act, arg] = (interaction.customId || '').split(':');

    /* 셀렉트 메뉴 */
    if (interaction.isStringSelectMenu()) {
      if (ns === 'ticket' && act === 'open') return tickets.openTicket(interaction, interaction.values[0]);
      if (ns === 'roles') {
        const group = act;                                   // 'n_' | 's_'
        const groupKeys = SELF_KEYS.filter(k => k.startsWith(group));
        const chosen = interaction.values;
        const add = [], rem = [];
        for (const k of groupKeys) {
          const rid = db.roles[k];
          if (!rid) continue;
          const has = interaction.member.roles.cache.has(rid);
          if (chosen.includes(k) && !has) add.push(rid);
          if (!chosen.includes(k) && has) rem.push(rid);
        }
        if (add.length) await interaction.member.roles.add(add).catch(() => {});
        if (rem.length) await interaction.member.roles.remove(rem).catch(() => {});
        const label = ids => ids.map(id => `<@&${id}>`).join(' ') || '없음';
        return interaction.reply({
          embeds: [ok(`추가 : ${label(add)}\n제거 : ${label(rem)}`, '역할이 갱신되었습니다')],
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    /* 버튼 */
    if (interaction.isButton()) {
      switch (ns) {
        case 'verify': {
          if (act === 'info') {
            return interaction.reply({
              embeds: [panel({
                title: '❔  이용 안내',
                desc: `**${BRAND.name}**\n　ㆍ위치 : ${BRAND.location}\n　ㆍ영업 : ${BRAND.businessHours}\n${DIVIDER}\n` +
                  '등록 후 `💳│요금-안내`에서 회원권을, `🎭│역할-선택`에서 알림 설정을 확인하세요.',
              })],
              flags: MessageFlags.Ephemeral,
            });
          }
          const add = ['verified', 'member'].map(k => db.roles[k]).filter(Boolean)
            .filter(id => !interaction.member.roles.cache.has(id));
          if (!add.length) {
            return interaction.reply({ embeds: [fail('이미 등록이 완료된 회원입니다.', '등록 완료됨')], flags: MessageFlags.Ephemeral });
          }
          await interaction.member.roles.add(add).catch(() => {});
          store.user(interaction.guild.id, interaction.user.id);
          const lounge = db.channels.lounge ? `<#${db.channels.lounge}>` : '자유 라운지';
          await interaction.reply({
            embeds: [panel({
              title: `${em(interaction.guild, 'gold_check', '✅')}  회원 등록 완료`,
              desc: `<@${interaction.user.id}> 님, 이제 모든 시설을 이용하실 수 있습니다.\n${DIVIDER}\n` +
                `　① ${lounge} 에서 인사 남기기\n　② \`🎭│역할-선택\`에서 알림 설정\n　③ \`📈│출석-체크\`에서 첫 출석 포인트 받기`,
              color: BRAND.colorSuccess,
            })],
            flags: MessageFlags.Ephemeral,
          });
          const log = interaction.guild.channels.cache.get(db.channels.a_log);
          log?.send({ embeds: [panel({ title: '✅  인증 완료', desc: `<@${interaction.user.id}> \`${interaction.user.tag}\``, color: BRAND.colorSuccess, author: false })] }).catch(() => {});
          return;
        }
        case 'att':
          if (act === 'check') return gym.attend(interaction);
          if (act === 'me') return gym.card(interaction, interaction.member);
          return gym.ranking(interaction, 'point');

        case 'ticket':
          if (act === 'claim') return tickets.claim(interaction);
          if (act === 'close') return tickets.askClose(interaction);
          if (act === 'closeyes') return tickets.doClose(interaction);
          if (act === 'closeno') return interaction.update({ embeds: [ok('종료를 취소했습니다.', '취소됨')], components: [] });
          return;

        case 'pt':
          if (act === 'new') return interaction.showModal(biz.ptModal());
          if (act === 'mine') return biz.ptMine(interaction);
          return biz.ptAction(interaction, act, arg);
      }
    }
  } catch (err) {
    console.error('[interaction]', err);
    const body = { embeds: [fail(`처리 중 오류가 발생했습니다.\n\`${String(err.message).slice(0, 200)}\``)], flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) interaction.followUp(body).catch(() => {});
    else interaction.reply(body).catch(() => {});
  }
});

client.on('error', e => console.error('[client]', e.message));
process.on('unhandledRejection', e => console.error('[unhandled]', e));

/* ── 안전 종료 (Render 재배포 시 SIGTERM) ────────────────── */
let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`\n[${signal}] 종료 신호 — 데이터를 저장합니다…`);
  const timeout = setTimeout(() => process.exit(0), 20000);
  try {
    store.flush();
    await backup.shutdown(client, `${signal} 종료 전 저장`);
    health.stop();
    await client.destroy();
  } catch (e) {
    console.error('[shutdown]', e.message);
  }
  clearTimeout(timeout);
  console.log('저장 완료. 종료합니다.');
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

/* ── 기동 ────────────────────────────────────────────────── */
(async () => {
  // Render 헬스체크가 먼저 들어와도 되도록 포트부터 연다
  health.start(client, backup);

  const pre = await preflight.run(PRE_ENV);
  if (!pre.ok) {
    health.stop();
    process.exit(1);
  }
  TOKEN = pre.token;
  CLIENT_ID = pre.clientId;
  GUILD_ID = pre.guildId;

  try {
    await client.login(TOKEN);
  } catch (e) {
    console.error('');
    console.error('❌ 디스코드 로그인 실패 :', e.message || e);
    console.error('   토큰 검사는 통과했는데 로그인이 안 됩니다. 잠시 후 다시 시도하세요.');
    console.error('');
    health.stop();
    process.exit(1);
  }
})();
