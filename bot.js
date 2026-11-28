import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes } from 'discord.js';

const token = process.env.DISCORD_TOKEN;

const commands = [
  new SlashCommandBuilder().setName('test').setDescription('Replies with test1'),
].map((c) => c.toJSON());

const rest = new REST({ version: '10' }).setToken(token);

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
  console.log(`online as ${client.user.tag}`);
  await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
  console.log('commands registered');
});

client.on('interactionCreate', async (i) => {
  if (!i.isChatInputCommand()) return;
  if (i.commandName === 'test') await i.reply('test1');
});

client.login(token);
