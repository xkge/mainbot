import {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags,
} from 'discord.js';
import fs from 'node:fs';

const token = process.env.DISCORD_TOKEN;
const LOG_CHANNEL_ID = '1576276587299475476';
const GUILD_ID = '1569401871158870016';

const ADMIN = PermissionFlagsBits.Administrator;

const COLORS = {
  support: 0x8fd3ff,
  buy: 0x9be59b,
  admin: 0xff9e9e,
  log: 0x2b2d31,
  ok: 0x57f287,
  bad: 0xed4245,
};

const LABELS = { support: 'Support', buy: 'Buy', admin: 'Admin' };

const DATA_FILE = './data.json';
let data = { counters: {}, tickets: {}, open: {} };
try {
  if (fs.existsSync(DATA_FILE)) data = { ...data, ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) };
} catch {}
const saveData = () => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

const commands = [
  new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete messages in this channel')
    .addIntegerOption((o) =>
      o.setName('amount').setDescription('How many messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
    )
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to timeout').setRequired(true))
    .addIntegerOption((o) =>
      o.setName('minutes').setDescription('Duration in minutes').setRequired(true).setMinValue(1).setMaxValue(40320)
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Send the ticket panel')
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('message')
    .setDescription('Copy a message exactly (raw text)')
    .addStringOption((o) => o.setName('message_id').setDescription('Message ID').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),
].map((c) => c.toJSON());

const rest = new REST({ version: '10' }).setToken(token);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const log = async (embed) => {
  const ch = await client.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
  if (ch) ch.send({ embeds: [embed] }).catch(() => {});
};

const base = (title, color) =>
  new EmbedBuilder().setColor(color).setTitle(title).setTimestamp().setFooter({ text: 'ROHUBB' });

client.once('ready', async () => {
  console.log(`online as ${client.user.tag}`);
  await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
  console.log('commands registered');
});

client.on('interactionCreate', async (i) => {
  try {
    if (i.isButton()) return handleButton(i);
    if (!i.isChatInputCommand()) return;

    if (i.commandName === 'purge') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const amount = i.options.getInteger('amount');
      const deleted = await i.channel.bulkDelete(amount, true);
      await i.editReply(`Deleted **${deleted.size}** message(s).`);
      await log(
        base('Messages Purged', COLORS.log)
          .addFields(
            { name: 'Channel', value: `<#${i.channelId}>`, inline: true },
            { name: 'Amount', value: `${deleted.size}`, inline: true },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'ban') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member) await member.ban({ reason });
      else await i.guild.bans.create(user.id, { reason });
      await i.editReply(`Banned **${user.tag}**.`);
      await log(
        base('Member Banned', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'kick') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id);
      await member.kick(reason);
      await i.editReply(`Kicked **${user.tag}**.`);
      await log(
        base('Member Kicked', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'timeout') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const minutes = i.options.getInteger('minutes');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id);
      await member.timeout(minutes * 60 * 1000, reason);
      await i.editReply(`Timed out **${user.tag}** for **${minutes}m**.`);
      await log(
        base('Member Timed Out', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Duration', value: `${minutes} minute(s)`, inline: true },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'panel') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle('ROHUBB — Support Desk')
        .setDescription(
          [
            '# 🎟️ Ticket',
            '',
            'Pick the category that fits your request. A private channel gets created just for you.',
            '',
            '**📘 Support** — questions, help, anything broken',
            '**🛒 Buy** — prices, stock, placing an order',
            '**🛡️ Admin** — escalations, refunds, reports',
            '',
            '-# One ticket at a time please. Close it with the button inside when you are done.',
          ].join('\n')
        )
        .setFooter({ text: 'ROHUBB' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket:support').setLabel('Support').setEmoji('📘').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('ticket:buy').setLabel('Buy').setEmoji('🛒').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('ticket:admin').setLabel('Admin').setEmoji('🛡️').setStyle(ButtonStyle.Danger)
      );

      await i.channel.send({ embeds: [embed], components: [row] });
      await i.editReply('Panel sent.');
      return;
    }

    if (i.commandName === 'message') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const id = i.options.getString('message_id').trim();
      const found = await findMessage(i.guild, i.channel, id);
      if (!found) return i.editReply('Message not found in this server.');

      const parts = [];
      if (found.content) parts.push('````\n' + found.content + '\n````');
      if (found.attachments.size) parts.push(found.attachments.map((a) => a.url).join('\n'));
      if (found.embeds.length) parts.push('-# This message also has embeds, not copied.');
      if (!parts.length) parts.push('-# Message is empty.');

      await i.editReply({ content: parts.join('\n\n').slice(0, 1900) });
      return;
    }
  } catch (err) {
    console.error(err);
    const msg = `Error: ${err.message ?? err}`;
    if (i.deferred || i.replied) i.editReply(msg).catch(() => {});
    else i.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

async function findMessage(guild, currentChannel, id) {
  let msg = await currentChannel.messages.fetch(id).catch(() => null);
  if (msg) return msg;
  for (const ch of guild.channels.cache.values()) {
    if (ch.id === currentChannel.id) continue;
    if (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement) continue;
    msg = await ch.messages.fetch(id).catch(() => null);
    if (msg) return msg;
  }
  return null;
}

async function handleButton(i) {
  if (i.customId === 'ticket:close') return closeTicket(i);
  if (!i.customId.startsWith('ticket:')) return;

  const type = i.customId.split(':')[1];
  if (!LABELS[type]) return;

  await i.deferReply({ flags: MessageFlags.Ephemeral });

  const guild = i.guild;
  data.counters[type] = (data.counters[type] ?? 0) + 1;
  const uid = `${type}-${String(data.counters[type]).padStart(4, '0')}`;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: i.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory,
      ],
    },
  ];

  for (const role of guild.roles.cache.values()) {
    if (role.id === guild.roles.everyone.id) continue;
    if (!role.permissions.has(PermissionFlagsBits.Administrator)) continue;
    overwrites.push({
      id: role.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
    });
  }

  const channel = await guild.channels.create({
    name: uid,
    type: ChannelType.GuildText,
    permissionOverwrites: overwrites,
  });

  data.tickets[uid] = { userId: i.user.id, type, createdAt: Date.now() };
  data.open[channel.id] = { uid, userId: i.user.id, type };
  saveData();

  const intro = new EmbedBuilder()
    .setColor(COLORS[type])
    .setTitle(`# ${uid}`)
    .setDescription(
      [
        `Hey ${i.user}, thanks for opening a **${LABELS[type]}** ticket.`,
        '',
        'Describe your issue and a staff member will be with you shortly.',
        '',
        '-# Close this ticket with the button below when it is resolved.',
      ].join('\n')
    )
    .setFooter({ text: `ROHUBB • ${uid}` })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:close').setLabel('Close Ticket').setEmoji('🔒').setStyle(ButtonStyle.Secondary)
  );

  await channel.send({ content: `${i.user}`, embeds: [intro], components: [row] });
  await i.editReply(`Ticket created: ${channel}`);

  await log(
    base('Ticket Opened', COLORS.ok)
      .addFields(
        { name: 'Ticket', value: `\`${uid}\``, inline: true },
        { name: 'Type', value: LABELS[type], inline: true },
        { name: 'Channel', value: `<#${channel.id}>`, inline: true },
        { name: 'User', value: `${i.user} \`${i.user.id}\`` }
      )
  );
}

async function closeTicket(i) {
  const info = data.open[i.channelId];
  if (!info) return i.reply({ content: 'This is not a tracked ticket.', flags: MessageFlags.Ephemeral });

  const isOwner = info.userId === i.user.id;
  const isAdmin = i.member.permissions.has(PermissionFlagsBits.Administrator);
  if (!isOwner && !isAdmin) {
    return i.reply({ content: 'Only the ticket owner or an admin can close this.', flags: MessageFlags.Ephemeral });
  }

  await i.reply({ content: 'Closing ticket…' });

  const record = data.tickets[info.uid] ?? {};
  record.closedAt = Date.now();
  record.closedBy = i.user.id;
  data.tickets[info.uid] = record;
  delete data.open[i.channelId];
  saveData();

  await log(
    base('Ticket Closed', COLORS.log)
      .addFields(
        { name: 'Ticket', value: `\`${info.uid}\``, inline: true },
        { name: 'Type', value: LABELS[info.type] ?? info.type, inline: true },
        { name: 'Opened by', value: `<@${info.userId}>`, inline: true },
        { name: 'Closed by', value: `${i.user} \`${i.user.id}\`` }
      )
  );

  setTimeout(() => i.channel.delete().catch(() => {}), 3000);
}

client.login(token);  
