// .ttsearch <búsqueda> [cantidad] — busca y descarga videos de TikTok usando Gus API.
import axios from 'axios'

let handler = async (m, { conn, args, usedPrefix, command }) => {
  const partes = [...(args || [])].map(String)
  let cantidad = 5
  if (partes.length > 1 && /^\d{1,2}$/.test(partes[partes.length - 1])) {
    cantidad = Math.max(1, Math.min(10, Number(partes.pop())))
  }
  const query = partes.join(' ').trim()

  if (!query) {
    return conn.sendMessage(
      m.chat,
      { text: `🎵 Ingresa una búsqueda para TikTok.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* gatos\n*${usedPrefix + command}* gatos 3` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')
    const { data } = await axios.get(
      `https://gus-api-sioo.onrender.com/v1/ttsearch?q=${encodeURIComponent(query)}`,
      { timeout: 30000 }
    )

    const results = data?.result?.results
    if (!data?.status || !Array.isArray(results) || !results.length) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se encontraron videos en TikTok para esa búsqueda.' }, { quoted: m })
    }

    const lista = results.slice(0, cantidad)
    let enviados = 0

    for (const v of lista) {
      if (!v.video_url) continue
      try {
        const videoRes = await axios.get(v.video_url, {
          responseType: 'arraybuffer',
          timeout: 60000,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36' }
        })
        const videoBuffer = Buffer.from(videoRes.data)

        const caption =
          `🎬 *${(v.title || 'TikTok').slice(0, 120)}*\n` +
          `👤 *Autor:* @${v.author || v.author_name || 'tiktok'}\n` +
          `⏱️ *Duración:* ${v.duration ? v.duration + 's' : '—'}\n` +
          `📦 *${enviados + 1}/${lista.length}* · ⚡ *Proveedor:* Gus API`

        await conn.sendMessage(
          m.chat,
          {
            video: videoBuffer,
            mimetype: 'video/mp4',
            fileName: `tiktok_${v.id || Date.now()}.mp4`,
            caption
          },
          { quoted: m }
        )
        enviados++
      } catch {}
    }

    if (!enviados) throw new Error('No se pudo descargar ningún video.')
    await m.react('✅')
  } catch (e) {
    console.error('[TTSEARCH]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['ttsearch', 'tiktoksearch']
handler.tags = ['search']
handler.command = ['ttsearch', 'tiktoksearch', 'tts']

export default handler
