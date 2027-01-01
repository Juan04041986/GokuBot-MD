// .apk <nombre> — busca y descarga APKs usando Gus API.
import axios from 'axios'

let handler = async (m, { conn, text, usedPrefix, command }) => {
  const query = String(text || '').trim()
  if (!query) {
    return conn.sendMessage(
      m.chat,
      { text: `📱 Ingresa el nombre de una aplicación.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* sonic` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')
    const { data } = await axios.get(
      `https://gus-api-sioo.onrender.com/v1/apk?q=${encodeURIComponent(query)}`,
      { timeout: 30000 }
    )

    const results = data?.result?.results
    const app = Array.isArray(results)
      ? results.find((a) => Array.isArray(a.downloads) && a.downloads.length > 0)
      : null

    if (!data?.status || !app) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se encontró ningún APK descargable para esa búsqueda.' }, { quoted: m })
    }

    const dl = app.downloads.find((d) => d.tipo === 'APK') || app.downloads[0]
    const caption =
      `📱 *${app.name || query}*\n` +
      `👨‍💻 *Desarrollador:* ${app.developer || '—'}\n` +
      `📦 *Paquete:* ${app.package || '—'}\n` +
      `🏷️ *Versión:* ${app.version || '—'}\n` +
      `⚖️ *Tamaño:* ${dl.size_human || app.size_human || '—'}\n` +
      `⚡ *Proveedor:* Gus API`

    if (app.icon) {
      await conn.sendMessage(m.chat, { image: { url: app.icon }, caption }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
    }

    await conn.sendMessage(
      m.chat,
      {
        document: { url: dl.url },
        mimetype: 'application/vnd.android.package-archive',
        fileName: dl.filename || `${app.name || 'app'}.apk`
      },
      { quoted: m }
    )

    await m.react('✅')
  } catch (e) {
    console.error('[APK]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['apk', 'apkdl']
handler.tags = ['descargas']
handler.command = ['apk', 'apkdl', 'modapk']

export default handler
