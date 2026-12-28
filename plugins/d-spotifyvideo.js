// .spotifyvideo <link de Spotify> — descarga el video de una canción de Spotify usando Gus API.
import axios from 'axios'

let handler = async (m, { conn, text, usedPrefix, command }) => {
  const url = String(text || '').trim()
  if (!url) {
    return conn.sendMessage(
      m.chat,
      { text: `🎬 Proporciona un enlace de Spotify.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC` },
      { quoted: m }
    )
  }

  if (!/^(https?:\/\/)?(www\.)?open\.spotify\.com\//i.test(url)) {
    return conn.sendMessage(m.chat, { text: '❌ El enlace ingresado no es válido de Spotify.' }, { quoted: m })
  }

  try {
    await m.react('⏰')
    const { data } = await axios.get(
      `https://gus-api-sioo.onrender.com/v1/spotifyvideo?url=${encodeURIComponent(url)}`,
      { timeout: 30000 }
    )

    const r = data?.result
    const videoUrl = r?.url || r?.downloads?.[0]
    if (!data?.status || !videoUrl) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se pudo obtener el video de Spotify.' }, { quoted: m })
    }

    const videoRes = await axios.get(videoUrl, {
      responseType: 'arraybuffer',
      timeout: 120000,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36' }
    })
    const videoBuffer = Buffer.from(videoRes.data)

    let thumbBuffer = null
    if (r.thumbnail) {
      try {
        const tRes = await axios.get(r.thumbnail, { responseType: 'arraybuffer', timeout: 10000 })
        thumbBuffer = Buffer.from(tRes.data)
      } catch {}
    }

    const caption =
      `🎬 *${r.title || 'Spotify Video'}*\n` +
      `👤 *Artista:* ${r.author || 'Desconocido'}\n` +
      `⏱️ *Duración:* ${r.duration || '—'}\n` +
      `📺 *Calidad:* ${r.quality || '360p'}\n` +
      `⚡ *Proveedor:* Gus API`

    await conn.sendMessage(
      m.chat,
      {
        video: videoBuffer,
        ...(thumbBuffer ? { jpegThumbnail: thumbBuffer } : {}),
        mimetype: r.mimetype || 'video/mp4',
        fileName: `${(r.title || 'spotify_video').replace(/[\\/:*?"<>|]/g, '').slice(0, 70)}.mp4`,
        caption
      },
      { quoted: m }
    )

    await m.react('✅')
  } catch (e) {
    console.error('[SPOTIFYVIDEO]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['spotifyvideo', 'spvideo']
handler.tags = ['descargas']
handler.command = ['spotifyvideo', 'spvideo', 'spv']

export default handler
