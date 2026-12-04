const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const db = require('../utils/database');

/**
 * Jalankan proses transfer poin dan bangun balasan embed / pesan error
 */
async function executePointTransfer(interaction, targetUser, amount, note = null) {
  const guildId = interaction.guild.id;
  const sender = interaction.user;

  if (!targetUser) {
    return interaction.reply({
      content: '❌ Format salah! Gunakan: `/transfer user:@member amount:<jumlah>` atau `!tf @member <jumlah>`',
      ephemeral: true,
    });
  }

  if (targetUser.bot) {
    return interaction.reply({
      content: '❌ Kamu tidak bisa mentransfer poin ke bot.',
      ephemeral: true,
    });
  }

  if (!amount || !Number.isInteger(amount) || amount < 1) {
    return interaction.reply({
      content: '❌ Jumlah poin yang ditransfer harus angka bulat minimal **1 Poin**.',
      ephemeral: true,
    });
  }

  const result = db.transferPoints(guildId, sender.id, targetUser.id, amount);

  if (!result.success) {
    let errMsg = '❌ Transfer gagal dilakukan.';

    switch (result.error) {
      case 'self_transfer':
        errMsg = '❌ Kamu tidak bisa mentransfer poin ke diri sendiri.';
        break;
      case 'transfer_disabled':
        errMsg = '🔒 Fitur transfer poin sedang dinonaktifkan oleh admin di server ini.';
        break;
      case 'daily_limit_exceeded':
        if (result.remaining <= 0) {
          errMsg =
            `⏳ Limit transfer harian kamu sudah habis (**${result.sent} / ${result.limit} Poin** terpakai hari ini).\n` +
            `🔄 Kuota akan di-reset otomatis <t:${result.resetTimestamp}:R> *(00:00 WIB)*.`;
        } else {
          errMsg =
            `⏳ Jumlah melebihi sisa limit transfer harian kamu!\n` +
            `• Terpakai hari ini: **${result.sent} / ${result.limit} Poin**\n` +
            `• Maksimal yang masih bisa dikirim hari ini: **${result.remaining} Poin**\n` +
            `• Reset kuota: <t:${result.resetTimestamp}:R> *(00:00 WIB)*`;
        }
        break;
      case 'insufficient_balance':
        errMsg =
          `❌ Saldo dompet poin kamu tidak cukup!\n` +
          `• Saldo kamu saat ini: **${result.balance} Poin**\n` +
          `• Kurang: **${result.needed} Poin** lagi.`;
        break;
      case 'receiver_wallet_full':
        errMsg =
          `👛 Dompet poin ${targetUser} sudah **PENUH** (**${result.receiverBalance} / ${result.receiverCap} Poin**)!\n` +
          `Minta ${targetUser.username} untuk membelanjakan poinnya terlebih dahulu sebelum menerima transfer.`;
        break;
      case 'receiver_wallet_overflow':
        errMsg =
          `👛 Dompet poin ${targetUser} tidak muat menampung **${amount} Poin**!\n` +
          `• Dompet ${targetUser.username} saat ini: **${result.receiverBalance} / ${result.receiverCap} Poin**\n` +
          `• Maksimal poin yang bisa diterima sekarang: **${result.maxReceivable} Poin**.`;
        break;
      default:
        errMsg = '❌ Jumlah transfer tidak valid.';
        break;
    }

    return interaction.reply({ content: errMsg, ephemeral: true });
  }

  const embed = new EmbedBuilder()
    .setTitle('💸 Transfer Poin Berhasil!')
    .setColor(0x2ecc71)
    .setDescription(
      `${sender} berhasil mengirim **${result.amount} Poin** ke ${targetUser}! *(Tanpa pajak / 0% fee)*` +
      (note ? `\n💬 **Catatan:** ${note.slice(0, 120)}` : '')
    )
    .addFields(
      {
        name: `👤 Saldo ${sender.username}`,
        value: `**${result.senderBalance} / ${result.senderCap} Poin**`,
        inline: true,
      },
      {
        name: `🎁 Saldo ${targetUser.username}`,
        value: `**${result.receiverBalance} / ${result.receiverCap} Poin**`,
        inline: true,
      },
      {
        name: '📊 Limit Transfer Harian Kamu',
        value: `Terpakai **${result.dailySent} / ${result.dailyLimit} Poin** • Sisa **${result.dailyRemaining} Poin**\n🔄 Reset otomatis <t:${result.resetTimestamp}:R> *(00:00 WIB)*`,
        inline: false,
      }
    )
    .setFooter({ text: 'Murphy Level Points • Transfer 0% Fee' })
    .setTimestamp();

  return interaction.reply({ embeds: [embed] });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transfer')
    .setDescription('Transfer Level Points ke member lain (0% pajak, dengan limit harian)')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('Member tujuan penerima poin').setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('amount')
        .setDescription('Jumlah poin yang ingin ditransfer (minimal 1)')
        .setMinValue(1)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('catatan')
        .setDescription('Pesan/catatan singkat untuk penerima (opsional)')
        .setMaxLength(120)
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');
    const note = interaction.options.getString('catatan');
    await executePointTransfer(interaction, targetUser, amount, note);
  },

  executePointTransfer,
};
