import { sticker } from '../lib/sticker.js'

let handler = async (m, { conn, usedPrefix, command }) => {
  let q = m.quoted ? m.quoted : m
  let mime = (q.msg || q).mimetype || q.mediaType || ''

  if (!/video|mp4|gif/i.test(mime)) {
    return conn.sendMessage(
      m.chat,
      { text: `🎬 Responde a un *video* o *GIF* con *${usedPrefix + command}* para crear el sticker animado.` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')
    let media = await q.download()
    if (!media) throw new Error('No se pudo descargar el video.')

    let packname = global.packname || 'GokuBot-MD'
    let author = global.author || 'Sticker'
    let stiker = await sticker(media, false, packname, author)

    if (!stiker) throw new Error('No se pudo convertir el video a sticker.')

    await conn.sendMessage(m.chat, { sticker: stiker }, { quoted: m })
    await m.react('✅')
  } catch (e) {
    console.error('[SAUDIO]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['saudio']
handler.tags = ['sticker']
handler.command = ['saudio', 'sa', 'ss', 's2']

export default handler
