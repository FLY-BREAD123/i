/** 기업 운영 : PT 예약 · 근무일지 · 급여 정산 */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, MessageFlags,
} = require('discord.js');
const { BRAND, DIVIDER, ECONOMY } = require('../config');
const { panel, ok, fail, em, n, dur, kstFull, kstDay, ts } = require('./ui');
const { isTrainer, isStaff, isManager, wageOf, jobOf } = require('./perm');
const store = require('./store');

const MAX_ACTIVE_PT = 2;
const STATUS = {
  pending:   { label: '승인 대기', color: 0xE0A800, icon: '🕒' },
  approved:  { label: '예약 확정', color: 0x2E9E4F, icon: '✅' },
  done:      { label: '수업 완료', color: 0xF5C518, icon: '🏁' },
  rejected:  { label: '거절됨',    color: 0xB3261E, icon: '⛔' },
  cancelled: { label: '취소됨',    color: 0x6B6B6B, icon: '🚫' },
};

/* ── PT 예약 ──────────────────────────────────────────────── */
function ptModal() {
  return new ModalBuilder().setCustomId('pt:modal').setTitle('퍼스널 트레이닝 예약 신청')
    .addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder()
        .setCustomId('date').setLabel('희망 날짜 (예: 08/24 또는 내일)')
        .setStyle(TextInputStyle.Short).setMaxLength(20).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder()
        .setCustomId('time').setLabel('희망 시간 (예: 20:00)')
        .setStyle(TextInputStyle.Short).setMaxLength(20).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder()
        .setCustomId('goal').setLabel('목표 / 집중 부위')
        .setPlaceholder('예) 하체 근력 · 체지방 감량 · 자세 교정')
        .setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true)),
      new ActionRowBuilder().addComponents(new TextInputBuilder()
        .setCustomId('note').setLabel('부상 이력 · 요청사항 (선택)')
        .setStyle(TextInputStyle.Paragraph).setMaxLength(300).setRequired(false)),
    );
}

function ptEmbed(guild, rec) {
  const s = STATUS[rec.status];
  return panel({
    title: `${em(guild, 'dumbbell', '🏋️')}  PT 예약 #${String(rec.id).padStart(3, '0')} · ${s.icon} ${s.label}`,
    desc: `신청자 <@${rec.userId}>\n${DIVIDER}`,
    fields: [
      { name: '📅 희망 일자', value: `**${rec.date}**`, inline: true },
      { name: '⏰ 희망 시간', value: `**${rec.time}**`, inline: true },
      { name: '🧑‍🏫 담당 트레이너', value: rec.trainerId ? `<@${rec.trainerId}>` : '`배정 대기`', inline: true },
      { name: '🎯 목표', value: rec.goal, inline: false },
      ...(rec.note ? [{ name: '📝 요청사항', value: rec.note, inline: false }] : []),
      { name: '🕘 신청', value: kstFull(new Date(rec.createdAt)), inline: true },
    ],
    color: s.color,
  });
}

function ptRow(rec) {
  const id = rec.id;
  if (rec.status === 'pending') {
    return [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`pt:ok:${id}`).setLabel('예약 승인').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`pt:no:${id}`).setLabel('거절').setEmoji('⛔').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`pt:cancel:${id}`).setLabel('신청 취소').setEmoji('🚫').setStyle(ButtonStyle.Secondary),
    )];
  }
  if (rec.status === 'approved') {
    return [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`pt:done:${id}`).setLabel('수업 완료 처리').setEmoji('🏁').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`pt:noshow:${id}`).setLabel('노쇼 처리').setEmoji('👻').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`pt:cancel:${id}`).setLabel('취소').setEmoji('🚫').setStyle(ButtonStyle.Secondary),
    )];
  }
  return [];
}

async function ptSubmit(interaction) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const active = Object.values(db.pt.list)
    .filter(r => r.userId === interaction.user.id && ['pending', 'approved'].includes(r.status));
  if (active.length >= MAX_ACTIVE_PT) {
    return interaction.reply({
      embeds: [fail(`진행 중인 예약이 **${active.length}건** 있습니다. (최대 ${MAX_ACTIVE_PT}건)\n기존 예약을 취소하거나 완료한 뒤 신청해 주세요.`)],
      flags: MessageFlags.Ephemeral,
    });
  }

  const rec = {
    id: ++db.pt.counter,
    userId: interaction.user.id,
    date: interaction.fields.getTextInputValue('date').trim(),
    time: interaction.fields.getTextInputValue('time').trim(),
    goal: interaction.fields.getTextInputValue('goal').trim(),
    note: (interaction.fields.getTextInputValue('note') || '').trim(),
    status: 'pending', trainerId: null, createdAt: Date.now(), messageId: null,
  };
  db.pt.list[rec.id] = rec;
  store.save();

  const ch = guild.channels.cache.get(db.channels.ptbook) || interaction.channel;
  const ping = db.roles.n_pt ? `<@&${db.roles.n_pt}>` : '';
  const msg = await ch.send({ content: ping, embeds: [ptEmbed(guild, rec)], components: ptRow(rec) }).catch(() => null);
  if (msg) { rec.messageId = msg.id; store.save(); }

  return interaction.reply({
    embeds: [ok(`예약 신청이 접수되었습니다. (접수번호 **#${String(rec.id).padStart(3, '0')}**)\n트레이너가 승인하면 DM으로 알려드립니다.${msg ? `\n\n진행 상황 → <#${ch.id}>` : ''}`, '예약 신청 완료')],
    flags: MessageFlags.Ephemeral,
  });
}

async function ptAction(interaction, action, id) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const rec = db.pt.list[id];
  if (!rec) return interaction.reply({ embeds: [fail('예약 정보를 찾을 수 없습니다.')], flags: MessageFlags.Ephemeral });

  const isOwner = rec.userId === interaction.user.id;
  const trainer = isTrainer(interaction.member);

  if (['ok', 'no', 'done', 'noshow'].includes(action) && !trainer) {
    return interaction.reply({ embeds: [fail('트레이너만 처리할 수 있습니다.')], flags: MessageFlags.Ephemeral });
  }
  if (action === 'cancel' && !isOwner && !isStaff(interaction.member)) {
    return interaction.reply({ embeds: [fail('본인 예약만 취소할 수 있습니다.')], flags: MessageFlags.Ephemeral });
  }

  const u = store.user(guild.id, rec.userId);
  let notice = '';

  switch (action) {
    case 'ok':
      rec.status = 'approved'; rec.trainerId = interaction.user.id;
      notice = `예약 **#${String(rec.id).padStart(3, '0')}** 이 확정되었습니다.\n담당 트레이너 <@${interaction.user.id}> · ${rec.date} ${rec.time}`;
      break;
    case 'no':
      rec.status = 'rejected'; rec.trainerId = interaction.user.id;
      notice = `예약 **#${String(rec.id).padStart(3, '0')}** 이 거절되었습니다. 다른 시간으로 다시 신청해 주세요.`;
      break;
    case 'done': {
      rec.status = 'done';
      u.ptDone = (u.ptDone || 0) + 1;
      if (u.ptLeft > 0) u.ptLeft -= 1;
      u.points = (u.points || 0) + ECONOMY.ptSessionPoint;
      notice = `수업이 완료 처리되었습니다. **+${n(ECONOMY.ptSessionPoint)}P** 적립 · PT 잔여 **${u.ptLeft}회**`;
      break;
    }
    case 'noshow':
      rec.status = 'cancelled';
      u.noShow = (u.noShow || 0) + 1;
      notice = `무단 불참으로 기록되었습니다. (누적 **${u.noShow}회**)\n3회 누적 시 예약 권한이 30일 정지됩니다.`;
      break;
    case 'cancel':
      rec.status = 'cancelled';
      notice = `예약 **#${String(rec.id).padStart(3, '0')}** 이 취소되었습니다.`;
      break;
  }
  store.save();

  await interaction.update({ embeds: [ptEmbed(guild, rec)], components: ptRow(rec) }).catch(() => {});

  const target = await guild.members.fetch(rec.userId).catch(() => null);
  if (target && notice) {
    target.send({ embeds: [panel({ title: `${STATUS[rec.status].icon}  PT 예약 · ${STATUS[rec.status].label}`, desc: notice, color: STATUS[rec.status].color })] }).catch(() => {});
  }
}

async function ptMine(interaction) {
  const db = store.g(interaction.guild.id);
  const mine = Object.values(db.pt.list)
    .filter(r => r.userId === interaction.user.id)
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 10);
  const u = store.user(interaction.guild.id, interaction.user.id);

  return interaction.reply({
    embeds: [panel({
      title: '📋  내 PT 예약 내역',
      desc: mine.length
        ? mine.map(r => `${STATUS[r.status].icon} **#${String(r.id).padStart(3, '0')}** · ${r.date} ${r.time} — ${STATUS[r.status].label}${r.trainerId ? ` (<@${r.trainerId}>)` : ''}`).join('\n')
        : '아직 예약 내역이 없습니다.',
      fields: [{ name: '잔여 PT', value: `**${n(u.ptLeft)}회** · 완료 ${n(u.ptDone)}회 · 노쇼 ${n(u.noShow)}회`, inline: false }],
    })],
    flags: MessageFlags.Ephemeral,
  });
}

/* ── 근무 일지 ────────────────────────────────────────────── */
async function clock(interaction, mode) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [fail('임직원 전용 기능입니다.')], flags: MessageFlags.Ephemeral });
  }
  const s = store.staff(guild.id, interaction.user.id);
  const logCh = guild.channels.cache.get(db.channels.s_work);

  if (mode === 'in') {
    if (s.clockIn) {
      return interaction.reply({ embeds: [fail(`이미 ${ts(s.clockIn)}에 출근 처리되었습니다.\n먼저 \`/근무 퇴근\`을 해주세요.`)], flags: MessageFlags.Ephemeral });
    }
    s.clockIn = Date.now(); store.save();
    const e = panel({
      title: '🟢  출근 등록',
      desc: `<@${interaction.user.id}> · ${jobOf(interaction.member)}\n${DIVIDER}`,
      fields: [
        { name: '출근 시각', value: kstFull(), inline: true },
        { name: '적용 시급', value: `${ECONOMY.currency}${n(wageOf(interaction.member))}`, inline: true },
      ],
      color: 0x2E9E4F,
    });
    logCh?.send({ embeds: [e] }).catch(() => {});
    return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
  }

  if (!s.clockIn) {
    return interaction.reply({ embeds: [fail('출근 기록이 없습니다. `/근무 출근`을 먼저 해주세요.')], flags: MessageFlags.Ephemeral });
  }
  const sec = Math.floor((Date.now() - s.clockIn) / 1000);
  const wage = wageOf(interaction.member);
  const pay = Math.round((sec / 3600) * wage);
  s.weekSec = (s.weekSec || 0) + sec;
  s.totalSec = (s.totalSec || 0) + sec;
  s.shifts = (s.shifts || 0) + 1;
  s.clockIn = null;
  store.save();

  const e = panel({
    title: '🔴  퇴근 등록',
    desc: `<@${interaction.user.id}> · ${jobOf(interaction.member)}\n${DIVIDER}`,
    fields: [
      { name: '근무 시간', value: `**${dur(sec)}**`, inline: true },
      { name: '금회 급여', value: `**${ECONOMY.currency}${n(pay)}**`, inline: true },
      { name: '이번 주 누적', value: `${dur(s.weekSec)} · ${ECONOMY.currency}${n(Math.round((s.weekSec / 3600) * wage))}`, inline: true },
    ],
    color: BRAND.colorDeep,
  });
  logCh?.send({ embeds: [e] }).catch(() => {});
  return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
}

async function workLog(interaction) {
  const s = store.staff(interaction.guild.id, interaction.user.id);
  const wage = wageOf(interaction.member);
  return interaction.reply({
    embeds: [panel({
      title: '🗂️  내 근무 기록',
      desc: `${jobOf(interaction.member)} · 시급 ${ECONOMY.currency}${n(wage)}\n${DIVIDER}`,
      fields: [
        { name: '현재 상태', value: s.clockIn ? `🟢 근무 중 (${ts(s.clockIn)} 출근)` : '⚪ 퇴근 상태', inline: false },
        { name: '이번 주', value: `${dur(s.weekSec || 0)}\n예상 급여 **${ECONOMY.currency}${n(Math.round(((s.weekSec || 0) / 3600) * wage))}**`, inline: true },
        { name: '누적', value: `${dur(s.totalSec || 0)}\n총 ${n(s.shifts || 0)}회 근무`, inline: true },
        { name: '지급 완료액', value: `${ECONOMY.currency}${n(s.paid || 0)}`, inline: true },
      ],
    })],
    flags: MessageFlags.Ephemeral,
  });
}

/* ── 급여 정산 ────────────────────────────────────────────── */
async function payroll(interaction, settle) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  if (!isManager(interaction.member)) {
    return interaction.reply({ embeds: [fail('매니저 이상만 사용할 수 있습니다.')], flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply();

  const rows = [];
  let total = 0;
  for (const [uid, s] of Object.entries(db.staff)) {
    if (!s.weekSec) continue;
    const m = await guild.members.fetch(uid).catch(() => null);
    if (!m) continue;
    const wage = wageOf(m);
    const pay = Math.round((s.weekSec / 3600) * wage);
    total += pay;
    rows.push({ uid, job: jobOf(m), sec: s.weekSec, wage, pay });
  }
  rows.sort((a, b) => b.pay - a.pay);

  const body = rows.length
    ? rows.map((r, i) => `\`${String(i + 1).padStart(2, ' ')}\` <@${r.uid}>\n　　${r.job} · ${dur(r.sec)} · ${ECONOMY.currency}${n(r.wage)}/h → **${ECONOMY.currency}${n(r.pay)}**`).join('\n')
    : '이번 주 근무 기록이 없습니다.';

  if (settle) {
    for (const r of rows) {
      const s = store.staff(guild.id, r.uid);
      s.paid = (s.paid || 0) + r.pay;
      s.weekSec = 0;
    }
    store.save();
  }

  const e = panel({
    title: `💰  주간 급여 정산서${settle ? ' · 지급 완료' : ' (미리보기)'}`,
    desc: `기준일 ${kstDay()}\n${DIVIDER}\n${body}\n${DIVIDER}`,
    fields: [
      { name: '대상 인원', value: `**${rows.length}명**`, inline: true },
      { name: '지급 총액', value: `**${ECONOMY.currency}${n(total)}**`, inline: true },
      { name: '결재', value: `<@${interaction.user.id}>`, inline: true },
    ],
    footer: settle ? '주간 누적 시간이 0으로 초기화되었습니다.' : '/정산 지급완료 로 확정하면 누적이 초기화됩니다.',
  });

  const payCh = guild.channels.cache.get(db.channels.s_pay);
  if (payCh && payCh.id !== interaction.channelId) payCh.send({ embeds: [e] }).catch(() => {});
  return interaction.editReply({ embeds: [e] });
}

module.exports = { ptModal, ptSubmit, ptAction, ptMine, ptEmbed, ptRow, clock, workLog, payroll };
