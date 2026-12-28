// .mediafire <url> — descarga archivos de MediaFire.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

let handler = async (m, { conn, args, usedPrefix, command }) => {
  const url = String(args?.[0] || '').trim()
  if (!url) {
    return conn.sendMessage(
      m.chat,
      { text: `📦 Ingresa un enlace de MediaFire.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* https://www.mediafire.com/file/xxxxx` },
      { quoted: m }
    )
  }

  if (!/mediafire\.com/i.test(url)) {
    return conn.sendMessage(m.chat, { text: '❌ El enlace ingresado no es de MediaFire.' }, { quoted: m })
  }

  if (/mediafire\.com\/folder\//i.test(url)) {
    return conn.sendMessage(m.chat, { text: '❌ No se admiten enlaces de carpetas de MediaFire.' }, { quoted: m })
  }

  try {
    await m.react('⏰')
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' },
      signal: AbortSignal.timeout(20000),
      redirect: 'follow'
    })
    if (!res.ok) throw new Error(`MediaFire respondió ${res.status}`)

    const html = await res.text()
    if (/enter password|password protected|this file is password/i.test(html)) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ Este archivo de MediaFire tiene contraseña.' }, { quoted: m })
    }

    const directUrl =
      html.match(/href="(https:\/\/download\d*\.mediafire\.com\/[^"]+)"/i)?.[1] ||
      html.match(/id="downloadButton"[^>]*href="([^"]+)"/i)?.[1] ||
      html.match(/aria-label="Download file"[^>]*href="([^"]+)"/i)?.[1]

    if (!directUrl) throw new Error('No se encontró el enlace directo de descarga.')

    const filename =
      html.match(/<div class="dl-btn-label"[^>]*title="([^"]+)"/i)?.[1]?.trim() ||
      decodeURIComponent(directUrl.split('/').pop()?.split('?')[0] || 'archivo')

    const size =
      html.match(/Download\s*\(([^)]+)\)/i)?.[1]?.trim() ||
      html.match(/File size:\s*<span>([^<]+)<\/span>/i)?.[1]?.trim() ||
      'Desconocido'

    const caption =
      `📦 *MediaFire*\n` +
      `📄 *Archivo:* ${filename}\n` +
      `⚖️ *Tamaño:* ${size}`

    await conn.sendMessage(
      m.chat,
      {
        document: { url: directUrl },
        fileName: filename,
        mimetype: 'application/octet-stream',
        caption
      },
      { quoted: m }
    )
    await m.react('✅')
  } catch (e) {
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['mediafire', 'mf']
handler.tags = ['descargas']
handler.command = ['mediafire', 'mf', 'mfdl']

export default handler
