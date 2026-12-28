// .animegif <tipo> / .hug / .kiss / .slap / .pat ... — GIFs de anime usando Gus API.

let handler = async (m, { conn, args, usedPrefix, command }) => {
  const type = command === 'animegif' ? (args[0] || 'hug').toLowerCase() : command.toLowerCase()

  try {
    await m.react('⏰')
    const res = await fetch(`https://gus-api-sioo.onrender.com/api/search/animegif?type=${encodeURIComponent(type)}`, {
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) throw new Error(`API respondió ${res.status}`)

    const data = await res.json()
    const items = data?.result?.items
    const pick = Array.isArray(items) && items.length
      ? items[Math.floor(Math.random() * items.length)]
      : null
    const mp4Url = pick?.mp4 || data?.result?.mp4

    if (!data?.status || !mp4Url) {
      await m.react('❌')
      return conn.sendMessage(m.chat, { text: `❌ No se encontraron GIFs para *${type}*.` }, { quoted: m })
    }

    const who = m.mentionedJid?.[0] || m.quoted?.sender
    const senderTag = `@${m.sender.split('@')[0]}`
    const targetTag = who ? `@${who.split('@')[0]}` : ''
    const caption = who
      ? `${senderTag} → *${type}* → ${targetTag}`
      : `${senderTag} · *${type}*`

    await conn.sendMessage(
      m.chat,
      {
        video: { url: mp4Url },
        gifPlayback: true,
        caption,
        mentions: who ? [m.sender, who] : [m.sender]
      },
      { quoted: m }
    )
    await m.react('✅')
  } catch (e) {
    await m.react('❌')
    await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m })
  }
}

handler.help = ['animegif', 'hug', 'kiss', 'slap', 'pat']
handler.tags = ['fun']
handler.command = ['animegif', 'hug', 'kiss', 'slap', 'pat', 'cuddle', 'cry', 'dance', 'poke', 'wink', 'bonk', 'bite', 'blush', 'happy', 'wave']

export default handler
