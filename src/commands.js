/** 슬래시 명령어 정의 + 실행 */
const {
  SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ChannelType,
} = require('discord.js');
const { BRAND, DIVIDER, TIERS, ECONOMY } = require('../config');
const { panel, ok, fail, em, n, kstFull } = require('./ui');
const { isStaff, isManager } = require('./perm');
const { runSetup } = require('./setup');
const panels = require('./panels');
const gym = require('./gym');
const biz = require('./biz');
const store = require('./store');
const backup = require('./backup');

const PANEL_CHOICES = [
  { name: '이용 수칙', value: 'rules' }, { name: '입장 인증', value: 'verify' },
  { name: '요금 안내', value: 'price' }, { name: '역할 선택', value: 'roles' },
  { name: '1대1 문의', value: 'ticket' }, { name: 'PT 예약', value: 'pt' },
  { name: '출석 체크', value: 'attend' },
];

const data = [
  new SlashCommandBuilder().setName('셋업').setDescription('헬스장 디스코드를 자동으로 구축합니다 (관리자 전용)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('전체').setDescription('역할 + 채널 + 이모지 + 패널을 한 번에 구축'))
    .addSubcommand(s => s.setName('역할').setDescription('역할 계층만 생성'))
    .addSubcommand(s => s.setName('채널').setDescription('카테고리 · 채널 · 권한만 생성'))
    .addSubcommand(s => s.setName('이모지').setDescription('골드 커스텀 이모지만 업로드'))
    .addSubcommand(s => s.setName('패널').setDescription('안내 · 기능 패널만 다시 게시')),

  new SlashCommandBuilder().setName('패널').setDescription('특정 패널을 원하는 채널에 다시 보냅니다')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName('종류').setDescription('보낼 패널').setRequired(true).addChoices(...PANEL_CHOICES))
    .addChannelOption(o => o.setName('채널').setDescription('보낼 채널 (기본: 현재 채널)').addChannelTypes(ChannelType.GuildText)),

  new SlashCommandBuilder().setName('출석').setDescription('오늘의 출석을 체크하고 포인트를 받습니다'),

  new SlashCommandBuilder().setName('회원카드').setDescription('회원 카드를 확인합니다')
    .addUserOption(o => o.setName('회원').setDescription('조회할 회원 (기본: 본인)')),

  new SlashCommandBuilder().setName('랭킹').setDescription('명예의 전당을 확인합니다')
    .addStringOption(o => o.setName('종류').setDescription('정렬 기준').addChoices(
      { name: '누적 포인트', value: 'point' }, { name: '총 출석', value: 'attend' },
      { name: '연속 출석', value: 'streak' }, { name: 'PT 완료', value: 'pt' })),

  new SlashCommandBuilder().setName('회원권').setDescription('회원권을 발급·해지·조회합니다 (직원 전용)')
    .addSubcommand(s => s.setName('지급').setDescription('회원권을 발급합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상 회원').setRequired(true))
      .addStringOption(o => o.setName('등급').setDescription('발급 등급').setRequired(true).addChoices(
        { name: 'BLACK', value: 'black' }, { name: 'GOLD', value: 'gold' },
        { name: 'SILVER', value: 'silver' }, { name: '일반', value: 'member' }))
      .addIntegerOption(o => o.setName('기간').setDescription('유효 일수 (기본 30일)').setMinValue(1).setMaxValue(365)))
    .addSubcommand(s => s.setName('해지').setDescription('상위 회원권을 해지합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상 회원').setRequired(true)))
    .addSubcommand(s => s.setName('조회').setDescription('회원 정보를 조회합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상 회원').setRequired(true))),

  new SlashCommandBuilder().setName('포인트').setDescription('포인트를 지급하거나 차감합니다 (직원 전용)')
    .addSubcommand(s => s.setName('지급').setDescription('포인트 지급')
      .addUserOption(o => o.setName('회원').setDescription('대상').setRequired(true))
      .addIntegerOption(o => o.setName('수량').setDescription('지급할 포인트').setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName('사유').setDescription('지급 사유')))
    .addSubcommand(s => s.setName('차감').setDescription('포인트 차감')
      .addUserOption(o => o.setName('회원').setDescription('대상').setRequired(true))
      .addIntegerOption(o => o.setName('수량').setDescription('차감할 포인트').setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName('사유').setDescription('차감 사유'))),

  new SlashCommandBuilder().setName('pt').setDescription('퍼스널 트레이닝 예약')
    .addSubcommand(s => s.setName('예약').setDescription('PT 예약을 신청합니다'))
    .addSubcommand(s => s.setName('내역').setDescription('내 예약 내역을 확인합니다')),

  new SlashCommandBuilder().setName('근무').setDescription('임직원 근무 기록')
    .addSubcommand(s => s.setName('출근').setDescription('출근을 등록합니다'))
    .addSubcommand(s => s.setName('퇴근').setDescription('퇴근을 등록하고 급여를 계산합니다'))
    .addSubcommand(s => s.setName('기록').setDescription('내 근무 기록을 확인합니다')),

  new SlashCommandBuilder().setName('정산').setDescription('주간 급여 정산 (매니저 이상)')
    .addSubcommand(s => s.setName('미리보기').setDescription('정산서를 미리 확인합니다'))
    .addSubcommand(s => s.setName('지급완료').setDescription('정산을 확정하고 누적 시간을 초기화합니다')),

  new SlashCommandBuilder().setName('공지').setDescription('고급 임베드 공지를 작성합니다 (직원 전용)')
    .addStringOption(o => o.setName('제목').setDescription('공지 제목').setRequired(true))
    .addStringOption(o => o.setName('내용').setDescription('본문 (줄바꿈은 \\n 으로 입력)').setRequired(true))
    .addChannelOption(o => o.setName('채널').setDescription('보낼 채널 (기본: 공지사항)').addChannelTypes(ChannelType.GuildText))
    .addRoleOption(o => o.setName('멘션').setDescription('함께 멘션할 역할'))
    .addStringOption(o => o.setName('이미지').setDescription('이미지 URL')),

  new SlashCommandBuilder().setName('제재').setDescription('경고 · 채팅정지 (직원 전용)')
    .addSubcommand(s => s.setName('경고').setDescription('경고를 부여합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상').setRequired(true))
      .addStringOption(o => o.setName('사유').setDescription('사유').setRequired(true)))
    .addSubcommand(s => s.setName('채팅정지').setDescription('일정 시간 채팅을 정지합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상').setRequired(true))
      .addIntegerOption(o => o.setName('분').setDescription('정지 시간(분)').setRequired(true).setMinValue(1).setMaxValue(10080))
      .addStringOption(o => o.setName('사유').setDescription('사유').setRequired(true)))
    .addSubcommand(s => s.setName('해제').setDescription('채팅 정지를 해제합니다')
      .addUserOption(o => o.setName('회원').setDescription('대상').setRequired(true))),

  new SlashCommandBuilder().setName('백업').setDescription('데이터 백업 · 복원 (매니저 이상)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('상태').setDescription('백업 연결 상태와 마지막 저장 시각'))
    .addSubcommand(s => s.setName('지금저장').setDescription('현재 데이터를 즉시 백업합니다'))
    .addSubcommand(s => s.setName('복원').setDescription('가장 최근 백업으로 되돌립니다 (현재 데이터 덮어씀)')),

  new SlashCommandBuilder().setName('도움말').setDescription('명령어와 기능을 한눈에 봅니다'),
].map(c => c.toJSON());

/* ────────────────────────────────────────────────────────── */
async function handle(interaction) {
  const name = interaction.commandName;
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const sub = interaction.options.getSubcommand(false);

  const needStaff = async () => {
    if (isStaff(interaction.member)) return false;
    await interaction.reply({ embeds: [fail('임직원 전용 명령어입니다.')], flags: MessageFlags.Ephemeral });
    return true;
  };
  const logTo = (key, embed) => {
    const ch = guild.channels.cache.get(db.channels[key]);
    if (ch) ch.send({ embeds: [embed] }).catch(() => {});
  };

  switch (name) {
    /* ── 셋업 ── */
    case '셋업': {
      const map = {
        전체: ['roles', 'channels', 'emojis', 'panels'],
        역할: ['roles'], 채널: ['channels'], 이모지: ['emojis'], 패널: ['panels'],
      };
      await interaction.reply({ embeds: [panel({ title: '⚙️  서버 자동 구축 시작', desc: '잠시만 기다려 주세요… (최대 2분)', color: BRAND.colorSoft })] });
      return runSetup(interaction, map[sub] || map.전체);
    }

    /* ── 패널 재전송 ── */
    case '패널': {
      const kind = interaction.options.getString('종류');
      const ch = interaction.options.getChannel('채널') || interaction.channel;
      const payload = panels.build(kind, guild);
      if (!payload) return interaction.reply({ embeds: [fail('알 수 없는 패널입니다.')], flags: MessageFlags.Ephemeral });
      const msg = await ch.send(payload);
      await msg.pin().catch(() => {});
      return interaction.reply({ embeds: [ok(`<#${ch.id}> 에 패널을 게시했습니다.`)], flags: MessageFlags.Ephemeral });
    }

    /* ── 회원 기능 ── */
    case '출석':     return gym.attend(interaction);
    case '회원카드': {
      const t = interaction.options.getUser('회원');
      const m = t ? await guild.members.fetch(t.id).catch(() => null) : interaction.member;
      if (!m) return interaction.reply({ embeds: [fail('서버에서 찾을 수 없는 회원입니다.')], flags: MessageFlags.Ephemeral });
      return gym.card(interaction, m);
    }
    case '랭킹':     return gym.ranking(interaction, interaction.options.getString('종류') || 'point');

    /* ── 회원권 ── */
    case '회원권': {
      if (await needStaff()) return;
      const target = interaction.options.getUser('회원');
      const member = await guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [fail('서버에서 찾을 수 없는 회원입니다.')], flags: MessageFlags.Ephemeral });

      if (sub === '지급') {
        const key = interaction.options.getString('등급');
        const days = interaction.options.getInteger('기간') || ECONOMY.membershipDays;
        await interaction.deferReply();
        const e = await gym.grantTier(guild, member, key, days, interaction.user.id);
        logTo('a_log', e);
        return interaction.editReply({ embeds: [e] });
      }
      if (sub === '해지') {
        await interaction.deferReply();
        const e = await gym.revokeTier(guild, member, interaction.user.id);
        logTo('a_log', e);
        return interaction.editReply({ embeds: [e] });
      }
      return interaction.reply({ embeds: [gym.cardEmbed(guild, member)], flags: MessageFlags.Ephemeral });
    }

    /* ── 포인트 ── */
    case '포인트': {
      if (await needStaff()) return;
      const target = interaction.options.getUser('회원');
      const amt = interaction.options.getInteger('수량');
      const why = interaction.options.getString('사유') || '사유 미기재';
      const delta = sub === '지급' ? amt : -amt;
      const now = gym.addPoints(guild.id, target.id, delta);
      const e = panel({
        title: sub === '지급' ? '💰  포인트 지급' : '➖  포인트 차감',
        desc: `<@${target.id}> · **${delta > 0 ? '+' : ''}${n(delta)}P** → 현재 **${n(now)}P**\n사유 : ${why}\n처리자 <@${interaction.user.id}>`,
        color: sub === '지급' ? BRAND.colorSuccess : BRAND.colorDanger,
      });
      logTo('a_log', e);
      return interaction.reply({ embeds: [e] });
    }

    /* ── PT ── */
    case 'pt':
      if (sub === '예약') return interaction.showModal(biz.ptModal());
      return biz.ptMine(interaction);

    /* ── 근무 ── */
    case '근무':
      if (sub === '출근') return biz.clock(interaction, 'in');
      if (sub === '퇴근') return biz.clock(interaction, 'out');
      return biz.workLog(interaction);

    /* ── 정산 ── */
    case '정산': return biz.payroll(interaction, sub === '지급완료');

    /* ── 공지 ── */
    case '공지': {
      if (await needStaff()) return;
      const ch = interaction.options.getChannel('채널') || guild.channels.cache.get(db.channels.notice) || interaction.channel;
      const role = interaction.options.getRole('멘션');
      const e = panel({
        title: `📢  ${interaction.options.getString('제목')}`,
        desc: interaction.options.getString('내용').replace(/\\n/g, '\n') + `\n${DIVIDER}`,
        fields: [{ name: '작성', value: `<@${interaction.user.id}> · ${kstFull()}`, inline: false }],
        image: interaction.options.getString('이미지') || undefined,
      });
      await ch.send({ content: role ? `<@&${role.id}>` : undefined, embeds: [e] });
      return interaction.reply({ embeds: [ok(`<#${ch.id}> 에 공지를 게시했습니다.`)], flags: MessageFlags.Ephemeral });
    }

    /* ── 제재 ── */
    case '제재': {
      if (await needStaff()) return;
      const target = interaction.options.getUser('회원');
      const member = await guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [fail('서버에서 찾을 수 없는 회원입니다.')], flags: MessageFlags.Ephemeral });
      const why = interaction.options.getString('사유') || '-';

      if (sub === '경고') {
        const u = store.user(guild.id, target.id);
        u.warns = (u.warns || 0) + 1; store.save();
        const e = panel({ title: '⚠️  경고 부여', desc: `<@${target.id}> · 누적 **${u.warns}회**\n사유 : ${why}\n처리자 <@${interaction.user.id}>`, color: BRAND.colorDanger });
        member.send({ embeds: [e] }).catch(() => {});
        logTo('a_punish', e);
        return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
      }
      if (sub === '채팅정지') {
        const min = interaction.options.getInteger('분');
        await member.timeout(min * 60000, why).catch(() => {});
        if (db.roles.muted) await member.roles.add(db.roles.muted).catch(() => {});
        const e = panel({ title: '🔇  채팅 정지', desc: `<@${target.id}> · **${n(min)}분**\n사유 : ${why}\n처리자 <@${interaction.user.id}>`, color: BRAND.colorDanger });
        member.send({ embeds: [e] }).catch(() => {});
        logTo('a_punish', e);
        return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
      }
      await member.timeout(null).catch(() => {});
      if (db.roles.muted) await member.roles.remove(db.roles.muted).catch(() => {});
      const e = ok(`<@${target.id}> 님의 채팅 정지를 해제했습니다.\n처리자 <@${interaction.user.id}>`, '정지 해제');
      logTo('a_punish', e);
      return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
    }

    /* ── 백업 ── */
    case '백업': {
      if (!isManager(interaction.member)) {
        return interaction.reply({ embeds: [fail('매니저 이상만 사용할 수 있습니다.')], flags: MessageFlags.Ephemeral });
      }
      const st = backup.status();
      if (sub === '상태') {
        return interaction.reply({
          embeds: [panel({
            title: '🗄️  데이터 백업 상태',
            desc: st.enabled
              ? `백업 채널 <#${st.channelId}> 에 **${st.intervalMin}분마다** 자동 저장됩니다.`
              : '백업 채널이 연결되지 않았습니다. `/셋업 채널` 실행 후 봇을 재시작하세요.',
            fields: [
              { name: '연결', value: st.enabled ? '✅ 정상' : '⛔ 미설정', inline: true },
              { name: '마지막 저장', value: st.lastAt ? kstFull(new Date(st.lastAt)) : '`아직 없음`', inline: true },
              { name: '저장 대기', value: st.pending ? '변경분 있음' : '최신 상태', inline: true },
            ],
            color: st.enabled ? BRAND.colorSuccess : BRAND.colorDanger,
          })],
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      if (sub === '지금저장') {
        const r = await backup.upload(interaction.client, `수동 저장 · ${interaction.user.tag}`, { force: true });
        return interaction.editReply({
          embeds: [r.ok
            ? ok(`회원 **${n(r.users)}명** · 직원 **${n(r.staff)}명** 데이터를 <#${st.channelId}> 에 저장했습니다.`, '백업 완료')
            : fail(r.reason)],
        });
      }
      const r = await backup.restore(interaction.client, { force: true });
      return interaction.editReply({
        embeds: [r.ok
          ? ok(`백업 시점 **${kstFull(new Date(r.at))}**\n회원 **${n(r.users)}명** · 서버 **${n(r.guilds)}개** 복원 완료`, '복원 완료')
          : fail(r.reason)],
      });
    }

    /* ── 도움말 ── */
    case '도움말': {
      const staff = isStaff(interaction.member);
      const e = panel({
        title: `${em(guild, 'olympus', '⚜️')}  ${BRAND.name} 이용 안내`,
        desc: `> *${BRAND.slogan}*\n${DIVIDER}`,
        fields: [
          { name: '🎫  회원 공통', value: '`/출석` 오늘 출석 체크\n`/회원카드` 내 등급·포인트 확인\n`/랭킹` 명예의 전당\n`/pt 예약` PT 신청 · `/pt 내역` 예약 확인', inline: false },
          ...(staff ? [
            { name: '💼  임직원', value: '`/근무 출근·퇴근·기록` 근무일지\n`/회원권 지급·해지·조회` 회원권 관리\n`/포인트 지급·차감`\n`/공지` 임베드 공지 작성\n`/제재 경고·채팅정지·해제`', inline: false },
            { name: '🛡️  매니저 이상', value: '`/정산 미리보기·지급완료` 주간 급여\n`/패널 종류:` 패널 재게시\n`/셋업 전체` 서버 재구축\n`/백업 상태·지금저장·복원` 데이터 관리', inline: false },
          ] : []),
          { name: '💡  포인트 적립', value: `출석 **+${n(ECONOMY.attendPoint)}P** · 연속 보너스 **+${n(ECONOMY.streakBonus)}P/일**\n운동 인증샷 **+${n(ECONOMY.proofPoint)}P** · PT 완료 **+${n(ECONOMY.ptSessionPoint)}P**`, inline: false },
        ],
      });
      return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
    }
  }
}

module.exports = { data, handle };
