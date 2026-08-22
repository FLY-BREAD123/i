/** 1대1 문의(티켓) 시스템 */
const {
  ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, AttachmentBuilder, MessageFlags,
} = require('discord.js');
const { BRAND, DIVIDER, TICKET_TYPES } = require('../config');
const { panel, ok, fail, kstFull } = require('./ui');
const { MANAGE_KEYS } = require('./setup');
const store = require('./store');

const MAX_OPEN_PER_USER = 2;

function typeOf(key) { return TICKET_TYPES.find(t => t.key === key); }

async function openTicket(interaction, typeKey) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const t = typeOf(typeKey);
  if (!t) return interaction.reply({ embeds: [fail('알 수 없는 문의 종류입니다.')], flags: MessageFlags.Ephemeral });

  const mine = Object.values(db.tickets.open).filter(x => x.userId === interaction.user.id);
  if (mine.length >= MAX_OPEN_PER_USER) {
    return interaction.reply({
      embeds: [fail(`이미 진행 중인 문의가 **${mine.length}건** 있습니다.\n기존 문의를 먼저 종료해 주세요.\n\n${mine.map(m => `　ㆍ<#${m.channelId}>`).join('\n')}`)],
      flags: MessageFlags.Ephemeral,
    });
  }

  const parentId = db.channels.__ticketParent;
  const parent = parentId ? guild.channels.cache.get(parentId) : null;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const num = String(++db.tickets.counter).padStart(4, '0');
  const staffRoleIds = [...new Set([...(t.roles || []), ...MANAGE_KEYS])]
    .map(k => db.roles[k]).filter(Boolean);

  const ow = [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
    { id: interaction.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
    { id: guild.members.me.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.ManageMessages] },
    ...staffRoleIds.map(id => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks, P.ManageMessages] })),
  ];

  let channel;
  try {
    channel = await guild.channels.create({
      name: `${t.emoji}│${num}-${interaction.user.username}`.slice(0, 95),
      type: ChannelType.GuildText,
      parent: parent?.id,
      topic: `${t.label} · 신청자 ${interaction.user.tag} (${interaction.user.id})`,
      permissionOverwrites: ow,
      reason: `티켓 #${num}`,
    });
  } catch (e) {
    return interaction.editReply({ embeds: [fail(`문의 채널을 만들지 못했습니다.\n\`${e.message}\``)] });
  }

  db.tickets.open[channel.id] = {
    num, type: typeKey, userId: interaction.user.id,
    channelId: channel.id, openedAt: Date.now(), claimedBy: null,
  };
  store.save();

  const e = panel({
    title: `${t.emoji}  ${t.label} · 접수번호 #${num}`,
    desc:
      `<@${interaction.user.id}> 님의 문의가 접수되었습니다.\n` +
      `담당자가 배정될 때까지 **문의 내용을 상세히 적어주세요.**\n${DIVIDER}`,
    fields: [
      { name: '접수 종류', value: `${t.emoji} ${t.label}`, inline: true },
      { name: '접수 시각', value: kstFull(), inline: true },
      { name: '담당자', value: '`배정 대기 중`', inline: true },
      { name: '작성 요령', value: '　ㆍ**인게임 닉네임 / 시민번호**\n　ㆍ원하는 일정 또는 상황 설명\n　ㆍ필요 시 스크린샷 첨부', inline: false },
    ],
    color: BRAND.colorDeep,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:claim').setLabel('담당하기').setEmoji('🙋').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('ticket:close').setLabel('문의 종료').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  );

  const ping = staffRoleIds.map(id => `<@&${id}>`).join(' ');
  const msg = await channel.send({ content: `<@${interaction.user.id}> ${ping}`, embeds: [e], components: [row] });
  await msg.pin().catch(() => {});

  return interaction.editReply({
    embeds: [ok(`문의 채널이 개설되었습니다 → <#${channel.id}>\n접수번호 **#${num}**`, '접수 완료')],
  });
}

async function claim(interaction) {
  const db = store.g(interaction.guild.id);
  const tk = db.tickets.open[interaction.channel.id];
  if (!tk) return interaction.reply({ embeds: [fail('티켓 정보를 찾을 수 없습니다.')], flags: MessageFlags.Ephemeral });
  if (tk.userId === interaction.user.id) {
    return interaction.reply({ embeds: [fail('본인 문의는 본인이 담당할 수 없습니다.')], flags: MessageFlags.Ephemeral });
  }
  tk.claimedBy = interaction.user.id;
  store.save();

  const emb = interaction.message.embeds[0];
  const rebuilt = { ...emb.data };
  rebuilt.fields = rebuilt.fields.map(f => f.name === '담당자' ? { ...f, value: `<@${interaction.user.id}>` } : f);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:claim').setLabel('담당 변경').setEmoji('🔁').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket:close').setLabel('문의 종료').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  );
  await interaction.message.edit({ embeds: [rebuilt], components: [row] }).catch(() => {});
  return interaction.reply({ embeds: [ok(`<@${interaction.user.id}> 님이 이 문의를 담당합니다.`, '담당자 배정')] });
}

async function askClose(interaction) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:closeyes').setLabel('종료 확정').setEmoji('✅').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('ticket:closeno').setLabel('취소').setStyle(ButtonStyle.Secondary),
  );
  return interaction.reply({
    embeds: [panel({ title: '🔒  문의를 종료할까요?', desc: '종료하면 채널이 삭제되고, 대화 기록은 `🗃️│티켓-기록`에 저장됩니다.', color: BRAND.colorDanger, author: false })],
    components: [row],
  });
}

async function doClose(interaction) {
  const guild = interaction.guild;
  const db = store.g(guild.id);
  const channel = interaction.channel;
  const tk = db.tickets.open[channel.id];

  await interaction.update({
    embeds: [panel({ title: '🔒  문의 종료 처리 중', desc: '대화 기록을 저장하고 있습니다… 5초 후 채널이 삭제됩니다.', color: BRAND.colorDanger, author: false })],
    components: [],
  });

  // 대화 기록 생성
  let lines = [];
  try {
    const fetched = await channel.messages.fetch({ limit: 200 });
    lines = [...fetched.values()].reverse().map(m => {
      const when = kstFull(m.createdAt);
      const body = m.content || (m.embeds.length ? '[임베드]' : '') || '';
      const files = m.attachments.size ? ' ' + [...m.attachments.values()].map(a => `[첨부: ${a.url}]`).join(' ') : '';
      return `[${when}] ${m.author.tag}: ${body}${files}`;
    });
  } catch { /* ignore */ }

  const t = tk ? typeOf(tk.type) : null;
  const header = [
    `${BRAND.name} · 1대1 문의 기록`,
    `접수번호 : #${tk?.num ?? '----'}`,
    `종류     : ${t?.label ?? '알 수 없음'}`,
    `신청자   : ${tk ? `<@${tk.userId}>` : '알 수 없음'}`,
    `담당자   : ${tk?.claimedBy ? `<@${tk.claimedBy}>` : '미배정'}`,
    `개설     : ${tk ? kstFull(new Date(tk.openedAt)) : '-'}`,
    `종료     : ${kstFull()} (처리자 ${interaction.user.tag})`,
    '='.repeat(60), '',
  ].join('\n');

  const logCh = guild.channels.cache.get(db.channels.a_ticket);
  if (logCh) {
    const file = new AttachmentBuilder(Buffer.from(header + lines.join('\n'), 'utf8'), { name: `ticket-${tk?.num ?? 'log'}.txt` });
    await logCh.send({
      embeds: [panel({
        title: `🗃️  문의 종료 · #${tk?.num ?? '----'}`,
        desc: `${t ? `${t.emoji} **${t.label}**` : ''}\n${DIVIDER}`,
        fields: [
          { name: '신청자', value: tk ? `<@${tk.userId}>` : '-', inline: true },
          { name: '담당자', value: tk?.claimedBy ? `<@${tk.claimedBy}>` : '`미배정`', inline: true },
          { name: '처리자', value: `<@${interaction.user.id}>`, inline: true },
          { name: '대화 수', value: `${lines.length}건`, inline: true },
          { name: '소요 시간', value: tk ? `${Math.max(1, Math.round((Date.now() - tk.openedAt) / 60000))}분` : '-', inline: true },
        ],
        color: BRAND.colorDeep,
      })],
      files: [file],
    }).catch(() => {});
  }

  if (tk) { delete db.tickets.open[channel.id]; store.save(); }
  setTimeout(() => channel.delete('문의 종료').catch(() => {}), 5000);
}

module.exports = { openTicket, claim, askClose, doClose };
