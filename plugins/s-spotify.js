import axios from 'axios'

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) {
    return conn.sendMessage(
      m.chat,
      { text: `ᗢ Proporcione el nombre de una canción o un enlace de Spotify.\n\n⚶ Ejemplo:\n*${usedPrefix + command}* Anuel AA` },
      { quoted: m }
    )
  }

  try {
    await m.react('⏰')

    let spotifyUrl = text.trim()
    const isSpotifyLink = /^(https?:\/\/)?(www\.)?open\.spotify\.com\//i.test(spotifyUrl)

    if (!isSpotifyLink) {
      const searchRes = await axios.get(
        `https://api.delirius.online/search/spotify?q=${encodeURIComponent(spotifyUrl)}&limit=1`,
        { timeout: 20000 }
      )
      const firstTrack = searchRes.data?.data?.[0]
      if (!firstTrack || !firstTrack.url) {
        await m.react('❌')
        return conn.sendMessage(m.chat, { text: '❌ No se encontraron resultados en Spotify.' }, { quoted: m })
      }
      spotifyUrl = firstTrack.url
    }

    const dlRes = await axios.get(
      `https://gus-api-sioo.onrender.com/v1/spotify?url=${encodeURIComponent(spotifyUrl)}`,
      { timeout: 30000 }
    )
    const r = dlRes.data?.result
    const downloadUrl = r?.url || r?.downloads?.[0]
    if (!dlRes.data?.status || !downloadUrl) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: '❌ No se pudo descargar el audio de Spotify.' }, { quoted: m })
    }
    const track = {
      title: r.title,
      author: r.author,
      image: r.thumbnail,
      download: downloadUrl
    }

    const audioRes = await axios.get(track.download, {
      responseType: 'arraybuffer',
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://spotidown.app/'
      }
    })
    const audioBuffer = Buffer.from(audioRes.data)

    const info = `🎵 *${track.title || 'Spotify'}*\n👤 *Artista:* ${track.author || 'Desconocido'}`
    if (track.image) {
      await conn.sendMessage(m.chat, { image: { url: track.image }, caption: info }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, { text: info }, { quoted: m })
    }

    await conn.sendMessage(
      m.chat,
      {
        audio: audioBuffer,
        mimetype: 'audio/mpeg',
        fileName: `${track.title || 'spotify'}.mp3`,
        ptt: false
      },
      { quoted: m }
    )

    await m.react('✅')
  } catch (e) {
    console.error('[SPOTIFY]', e)
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.command = ['spotifys', 'sp', 'spys']
export default handler
