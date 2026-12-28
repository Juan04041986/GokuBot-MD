// .lyrics <canción> — busca letras de canciones usando LRCLIB.

const UA = 'GokuBot-MD/1.0'

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) {
    return conn.sendMessage(
      m.chat,
      { text: `🎵 Ingresa el nombre de una canción.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* Ozuna - Odisea` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(text.trim())}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) throw new Error(`LRCLIB respondió ${res.status}`)

    const list = await res.json()
    const track = Array.isArray(list) ? list.find((x) => x.plainLyrics || x.syncedLyrics) || list[0] : null
    if (!track || (!track.plainLyrics && !track.syncedLyrics)) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se encontró la letra de esa canción.' }, { quoted: m })
    }

    const lyrics = track.plainLyrics || track.syncedLyrics.replace(/\[\d{2}:\d{2}(?:\.\d{2,3})?\]\s*/g, '')
    const dur = track.duration
      ? `${Math.floor(track.duration / 60)}:${String(Math.round(track.duration % 60)).padStart(2, '0')}`
      : '—'

    const caption =
      `🎵 *${track.trackName || track.name || text}*\n` +
      `👤 *Artista:* ${track.artistName || 'Desconocido'}\n` +
      (track.albumName ? `💿 *Álbum:* ${track.albumName}\n` : '') +
      `⏱️ *Duración:* ${dur}\n\n` +
      lyrics.trim()

    await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
    await m.react('✅')
  } catch (e) {
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['lyrics', 'letra']
handler.tags = ['search']
handler.command = ['lyrics', 'letra', 'lirik']

export default handler
