import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import axios from 'axios'
import { downloadMediaMessage, downloadContentFromMessage } from '@whiskeysockets/baileys'

const UA = { 'User-Agent': 'GokuBot-MD' }
const AUDD = 'https://api.audd.io/'
const SEGUNDOS_MUESTRA = 20

const nombreBot = () => String(global.wm || global.botname || 'GokuBot-MD')

const curvada = (c) => {
  const n = c.charCodeAt(0)
  if (n >= 65 && n <= 90) return String.fromCodePoint(0x1d4d0 + (n - 65))
  if (n >= 97 && n <= 122) return String.fromCodePoint(0x1d4ea + (n - 97))
  return c
}

const marcaCurvada = () => [...nombreBot()].map(curvada).join('')

const caja = (icono, titulo, filas) =>
  `╭┈──◯◝ ${icono} *${titulo}*\n` +
  filas.filter(Boolean).map((f) => `┆ ❀ ${f}\n`).join('') +
  `╰┈──◯◞ ✿ ${nombreBot()}`

const binarioFfmpeg = () => {
  const local = join(process.cwd(), 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
  try {
    if (statSync(local).size > 1024) return local
  } catch {
    // se usa el del PATH
  }
  return 'ffmpeg'
}

const muestrear = (entrada, desde = 0) =>
  new Promise((resolve) => {
    const proceso = spawn(
      binarioFfmpeg(),
      [
        '-hide_banner', '-loglevel', 'error',
        ...(desde > 0 ? ['-ss', String(desde)] : []),
        '-i', 'pipe:0', '-t', String(SEGUNDOS_MUESTRA),
        '-vn', '-ac', '1', '-ar', '44100', '-b:a', '96k', '-f', 'mp3', 'pipe:1'
      ],
      { stdio: ['pipe', 'pipe', 'ignore'] }
    )
    const trozos = []
    proceso.stdout.on('data', (c) => trozos.push(c))
    proceso.on('error', () => resolve(null))
    proceso.on('close', () => {
      const buf = Buffer.concat(trozos)
      resolve(buf.length > 5000 ? buf : null)
    })
    proceso.stdin.on('error', () => {})
    proceso.stdin.end(entrada)
  })

const desenvolver = (bruto) => {
  let actual = bruto
  for (let i = 0; i < 6 && actual && typeof actual === 'object'; i++) {
    const dentro =
      actual.viewOnceMessageV2?.message ||
      actual.viewOnceMessageV2Extension?.message ||
      actual.viewOnceMessage?.message ||
      actual.ephemeralMessage?.message ||
      actual.documentWithCaptionMessage?.message
    if (!dentro) break
    actual = dentro
  }
  return actual
}

const nodoDeAudio = (m) => {
  const propio = desenvolver(m?.message) || {}
  const propioAudio = propio.audioMessage || propio.videoMessage || propio.documentMessage
  if (propioAudio) return { nodo: { message: propio }, media: propioAudio }

  for (const valor of Object.values(m?.message || {})) {
    const contexto = valor?.contextInfo
    if (!contexto?.quotedMessage) continue
    const citado = desenvolver(contexto.quotedMessage) || {}
    const media = citado.audioMessage || citado.videoMessage || citado.documentMessage
    if (media) return { nodo: { message: citado }, media }
  }
  return null
}

const bajarAudio = async (nodo, media, conn) => {
  try {
    const buf = await downloadMediaMessage(nodo, 'buffer', {}, {
      logger: { level: 'silent', child: () => ({ level: 'silent', child: () => ({}) }) },
      reuploadRequest: conn?.updateMediaMessage
    })
    if (buf && buf.length) return Buffer.from(buf)
  } catch (e) {
    console.log('[WHATMUSIC] descarga directa falló:', String(e?.message || e).slice(0, 100))
  }

  const tipo = media?.audioMessage ? 'audio' : media?.videoMessage ? 'video' : 'document'
  const interno = media?.audioMessage || media?.videoMessage || media?.documentMessage
  if (!interno) return null
  try {
    const flujo = await downloadContentFromMessage(interno, tipo)
    const trozos = []
    for await (const t of flujo) trozos.push(Buffer.from(t))
    const buf = Buffer.concat(trozos)
    return buf.length ? buf : null
  } catch (e) {
    console.log('[WHATMUSIC] descarga por partes falló:', String(e?.message || e).slice(0, 100))
    return null
  }
}

const clavesDeAudd = () => {
  const bruto = String(global.whatmusic?.token || 'test')
  const lista = bruto.split(/[,\s]+/).map((t) => t.trim()).filter(Boolean)
  return lista.length ? lista : ['test']
}

const reconocer = async (muestra) => {
  let sinCredito = false

  for (const clave of clavesDeAudd()) {
    try {
      const formulario = new FormData()
      formulario.append('file', new Blob([new Uint8Array(muestra)], { type: 'audio/mpeg' }), 'muestra.mp3')
      formulario.append('api_token', clave)
      formulario.append('return', 'apple_music,spotify')

      const { data } = await axios.post(AUDD, formulario, {
        timeout: 30000,
        maxBodyLength: 20 * 1024 * 1024,
        headers: { ...UA }
      })

      if (data?.status === 'success' && data?.result) {
        const r = data.result
        return {
          cancion: {
            title: String(r.title || 'Desconocido'),
            artist: String(r.artist || 'Desconocido'),
            album: String(r.album || ''),
            link: String(r.song_link || '')
          }
        }
      }

      const aviso = String(data?.error?.error_message || 'sin resultado')
      console.log('[WHATMUSIC] audd:', aviso.slice(0, 120))
      if (/limit|authorization|api_token|credit/i.test(aviso)) sinCredito = true
    } catch (e) {
      const aviso = String(e?.response?.data?.error?.error_message || e?.message || e)
      console.log('[WHATMUSIC] audd falló:', aviso.slice(0, 120))
      if (/limit|authorization|api_token|credit/i.test(aviso)) sinCredito = true
    }
  }

  return { problema: sinCredito ? 'cuota' : 'nada' }
}

const caratula = async (c) => {
  try {
    const consulta = `artist:"${c.artist}" track:"${c.title}"`
    const { data } = await axios.get('https://api.deezer.com/search', {
      params: { q: consulta, limit: 1 },
      timeout: 8000,
      headers: UA
    })
    const album = data?.data?.[0]?.album
    return String(album?.cover_xl || album?.cover_big || album?.cover_medium || '')
  } catch {
    return ''
  }
}

let handler = async (m, { conn, usedPrefix }) => {
  const p = usedPrefix || '.'
  const encontrado = nodoDeAudio(m)

  if (!encontrado) {
    return conn.sendMessage(m.chat, {
      text: caja('🎧', 'WHAT MUSIC', [
        'Respondé a un *audio*, *nota de voz* o *video*',
        `Ejemplo › ${p}whatmusic (respondiendo)`,
        'O mandalo con el comando'
      ])
    }, { quoted: m })
  }

  await conn.sendMessage(m.chat, { react: { text: '🎧', key: m.key } }).catch(() => null)

  try {
    const original = await bajarAudio(encontrado.nodo, encontrado.media, conn)
    if (!original) throw new Error('no se pudo bajar el audio')

    const muestra = await muestrear(original)
    if (!muestra) throw new Error('el archivo no tiene audio que se pueda leer')

    let resultado = await reconocer(muestra)
    if ('problema' in resultado && resultado.problema === 'nada') {
      const otra = await muestrear(original, 30)
      if (otra) resultado = await reconocer(otra)
    }

    if ('problema' in resultado) {
      const sinCredito = resultado.problema === 'cuota'
      await conn.sendMessage(m.chat, { react: { text: sinCredito ? '⚠️' : '🤷', key: m.key } }).catch(() => null)
      return conn.sendMessage(m.chat, {
        text: sinCredito
          ? caja('⚠️', 'SE QUEDÓ SIN CRÉDITO', [
              'El reconocimiento gastó sus consultas',
              'Poné una clave propia en *global.whatmusic.token*',
              '> Se saca en › audd.io'
            ])
          : caja('🤷', 'NO LO PILLÉ', [
              'No reconocí esa canción',
              'Probá con un audio más largo o más limpio',
              '> Unos 15 segundos del estribillo andan bien'
            ])
      }, { quoted: m })
    }

    const cancion = resultado.cancion
    const portada = await caratula(cancion)
    const leyenda =
      `➩ What Music › *${cancion.title}*\n\n` +
      `> 🎤 Artista › *${cancion.artist}*` +
      (cancion.album ? `\n> ⴵ Álbum › *${cancion.album}*` : '') +
      `\n> ♪ Bajala › *${p}sp ${cancion.title} ${cancion.artist}*\n` +
      `> ✿ ${marcaCurvada()}`

    await conn.sendMessage(
      m.chat,
      portada ? { image: { url: portada }, caption: leyenda } : { text: leyenda },
      { quoted: m }
    )

    conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => null)
  } catch (e) {
    console.log('[WHATMUSIC]', e?.message || e)
    await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => null)
    await conn.sendMessage(m.chat, {
      text: caja('😿', 'NO PUDE', [
        'Algo falló con ese audio',
        'Probá mandándolo otra vez'
      ])
    }, { quoted: m })
  }
}

handler.help = ['whatmusic']
handler.tags = ['tools']
handler.command = ['whatmusic', 'whatsong', 'shazam', 'music', 'reconocer']
handler.group = true

export default handler
