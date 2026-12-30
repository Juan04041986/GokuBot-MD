// .ytmp4 <link o búsqueda> — descarga videos de YouTube en MP4 usando Gus API.
import axios from 'axios'

let handler = async (m, { conn, args, usedPrefix, command }) => {
  const query = String(args?.join(' ') || '').trim()
  if (!query) {
    return conn.sendMessage(
      m.chat,
      { text: `🎬 Ingresa el nombre o enlace de YouTube.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* Ozuna - Se Preparó` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')
    const { data } = await axios.get(
      `https://gus-api-sioo.onrender.com/v1/ytmp4?url=${encodeURIComponent(query)}`,
      { timeout: 35000 }
    )

    const r = data?.result
    const dl360 = Array.isArray(r?.downloads)
      ? r.downloads.find((d) => String(d?.quality || '').includes('360')) || r.downloads[0]
      : null
    const videoUrl = dl360?.url || (typeof r?.downloads?.[0] === 'string' ? r.downloads[0] : null) || r?.url
    const calidad = dl360?.quality || '360p'
    if (!data?.status || !videoUrl) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se pudo obtener el video de YouTube.' }, { quoted: m })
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
      `🎬 *${r.title || 'YouTube Video'}*\n` +
      `👤 *Autor:* ${r.author || 'Desconocido'}\n` +
      `⏱️ *Duración:* ${r.duration || '—'}\n` +
      `📺 *Calidad:* ${calidad}\n` +
      `⚡ *Proveedor:* Gus API`

    await conn.sendMessage(
      m.chat,
      {
        video: videoBuffer,
        ...(thumbBuffer ? { jpegThumbnail: thumbBuffer } : {}),
        mimetype: r.mimetype || 'video/mp4',
        fileName: `${(r.title || 'video').replace(/[\\/:*?"<>|]/g, '').slice(0, 70)}.mp4`,
        caption
      },
      { quoted: m }
    )

    await m.react('✅')
  } catch (e) {
    console.error('[YTMP4]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['ytmp4', 'mp4']
handler.tags = ['descargas']
handler.command = ['ytmp4', 'ytvideo', 'mp4']

export default handler
