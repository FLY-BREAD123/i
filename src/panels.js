/** 채널에 고정되는 안내/기능 패널 모음 */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} = require('discord.js');
const { BRAND, DIVIDER, ROLES, TIERS, TICKET_TYPES, RULES, ECONOMY } = require('../config');
const { panel, em, n } = require('./ui');

const selfRoles = group => ROLES.filter(r => r.self && r.key.startsWith(group));

/* ── 이용 수칙 ─────────────────────────────────────────────── */
function rules(guild) {
  const e = panel({
    title: `${em(guild, 'olympus', '⚜️')}  ${BRAND.name} · 이용 수칙`,
    desc:
      `> *${BRAND.slogan}*\n` +
      `> \`${BRAND.location}\`  ·  \`${BRAND.businessHours}\`\n\n` +
      `${DIVIDER}\n아래 수칙은 **입장 인증과 동시에 동의**한 것으로 간주됩니다.\n${DIVIDER}`,
    fields: RULES.map(r => ({ name: `　${r.title}`, value: `${r.body}\n​`, inline: false })),
    footer: `${BRAND.footer} · 수칙 위반 시 경고 3회 누적 = 이용 제한`,
  });
  return { embeds: [e] };
}

/* ── 입장 인증 ─────────────────────────────────────────────── */
function verify(guild) {
  const e = panel({
    title: `${em(guild, 'gold_check', '✅')}  회원 등록 · 입장 인증`,
    desc:
      `**${BRAND.name}**에 오신 것을 환영합니다.\n\n` +
      `아래 **［ 회원 등록하기 ］** 버튼을 누르면\n` +
      `\`🎫 일반 회원\` 자격이 즉시 발급되고 모든 시설 채널이 열립니다.\n\n` +
      `${DIVIDER}\n` +
      `📜 버튼을 누르는 순간 **이용 수칙 전체에 동의**한 것으로 처리됩니다.\n` +
      `💳 상위 회원권(SILVER · GOLD · BLACK)은 등록 후 \`🎫│1대1-문의\`에서 신청하세요.`,
    color: BRAND.colorDeep,
  });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('verify:accept')
      .setLabel('회원 등록하기').setEmoji('🔓').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('verify:info')
      .setLabel('이용 안내').setEmoji('❔').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [e], components: [row] };
}

/* ── 요금 안내 ─────────────────────────────────────────────── */
function price(guild) {
  const order = ['black', 'gold', 'silver', 'member'];
  const iconOf = { black: em(guild, 'tier_black', '🖤'), gold: em(guild, 'tier_gold', '💛'), silver: em(guild, 'tier_silver', '🤍'), member: '🎫' };
  const e = panel({
    title: `${em(guild, 'gold_crown', '👑')}  멤버십 요금 안내`,
    desc: `모든 회원권은 **${ECONOMY.membershipDays}일** 기준입니다.\n등록 · 변경은 \`🎫│1대1-문의\` → **회원권 문의**로 접수해 주세요.\n${DIVIDER}`,
    fields: order.map(k => {
      const t = TIERS[k];
      return {
        name: `${iconOf[k]}　${t.label}　·　${t.price}`,
        value: t.perks.map(p => `　ㆍ${p}`).join('\n') + '\n​',
        inline: false,
      };
    }),
  });
  return { embeds: [e] };
}

/* ── 역할 선택 ─────────────────────────────────────────────── */
function roles(guild) {
  const notify = selfRoles('n_');
  const style = selfRoles('s_');
  const e = panel({
    title: `🎭  역할 선택`,
    desc:
      `원하는 항목을 선택하면 즉시 지급되고, **선택을 해제하면 회수**됩니다.\n` +
      `여러 개 동시에 고를 수 있습니다.\n${DIVIDER}`,
    fields: [
      { name: '📬  알림 설정', value: notify.map(r => `${r.emoji} **${r.name.replace(/^\S+\s/, '')}** — ${r.desc}`).join('\n'), inline: false },
      { name: '​\n🏋️  운동 스타일', value: style.map(r => `${r.emoji} **${r.name.replace(/^\S+\s/, '')}** — ${r.desc}`).join('\n'), inline: false },
    ],
  });
  const mk = (id, ph, arr) => new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(ph)
      .setMinValues(0).setMaxValues(arr.length)
      .addOptions(arr.map(r => new StringSelectMenuOptionBuilder()
        .setLabel(r.name.replace(/^\S+\s/, '')).setValue(r.key)
        .setDescription(r.desc?.slice(0, 100) || ' ').setEmoji(r.emoji))),
  );
  return { embeds: [e], components: [mk('roles:n_', '📬  받고 싶은 알림을 고르세요', notify), mk('roles:s_', '🏋️  운동 스타일을 고르세요', style)] };
}

/* ── 1대1 문의(티켓) ───────────────────────────────────────── */
function ticket(guild) {
  const e = panel({
    title: `${em(guild, 'gold_ticket', '🎫')}  1대1 문의 데스크`,
    desc:
      `아래 메뉴에서 문의 종류를 고르면 **나와 담당자만 보이는 비공개 채널**이 개설됩니다.\n` +
      `${DIVIDER}\n` +
      TICKET_TYPES.map(t => `${t.emoji} **${t.label}** — ${t.desc}`).join('\n') +
      `\n${DIVIDER}\n` +
      `⏱️ 평균 응답 시간 : 영업시간 내 10분 이내\n` +
      `🔒 대화 내용은 종료 후 \`🗃️│티켓-기록\`에 보관됩니다.`,
    color: BRAND.colorDeep,
  });
  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId('ticket:open')
      .setPlaceholder('🎫  문의 종류를 선택하세요')
      .addOptions(TICKET_TYPES.map(t => new StringSelectMenuOptionBuilder()
        .setLabel(t.label).setValue(t.key).setDescription(t.desc).setEmoji(t.emoji))),
  );
  return { embeds: [e], components: [row] };
}

/* ── PT 예약 ───────────────────────────────────────────────── */
function pt(guild) {
  const e = panel({
    title: `${em(guild, 'dumbbell', '🏋️')}  퍼스널 트레이닝 예약`,
    desc:
      `**［ 예약 신청 ］** 버튼 → 희망 날짜 · 시간 · 목표를 입력하면\n` +
      `트레이너 전원에게 알림이 가고, 담당 트레이너가 **승인**하면 확정됩니다.\n${DIVIDER}`,
    fields: [
      { name: '📌  예약 규칙', value: '　ㆍ1인 동시 예약 최대 **2건**\n　ㆍ시작 2시간 전까지 취소 가능\n　ㆍ무단 불참 **3회** 시 예약 권한 30일 정지', inline: false },
      { name: '💳  회원권 무료 횟수', value: `　🖤 BLACK **${TIERS.black.ptFree}회**　　💛 GOLD **${TIERS.gold.ptFree}회**\n　🤍 SILVER **${TIERS.silver.ptFree}회**　🎫 일반 **${TIERS.member.ptFree}회**`, inline: false },
    ],
  });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('pt:new').setLabel('예약 신청').setEmoji('🗓️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('pt:mine').setLabel('내 예약 확인').setEmoji('📋').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [e], components: [row] };
}

/* ── 출석 체크 ─────────────────────────────────────────────── */
function attend(guild) {
  const e = panel({
    title: `📈  일일 출석 체크`,
    desc:
      `하루 한 번 출석하면 **${n(ECONOMY.attendPoint)}P**, 연속 출석은 하루당 **+${ECONOMY.streakBonus}P**가 추가됩니다. (최대 7일)\n` +
      `\`📸│운동-인증\`에 인증샷을 올리면 **+${n(ECONOMY.proofPoint)}P**가 자동 적립됩니다.\n${DIVIDER}\n` +
      `누적 포인트는 회원권 업그레이드 · 이벤트 경품 추첨에 사용됩니다.`,
  });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('att:check').setLabel('출석 체크').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('att:me').setLabel('내 회원카드').setEmoji('🪪').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('att:rank').setLabel('랭킹').setEmoji('🏆').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [e], components: [row] };
}

const BUILDERS = { rules, verify, price, roles, ticket, pt, attend };
module.exports = { BUILDERS, build: (kind, guild) => BUILDERS[kind]?.(guild) };
