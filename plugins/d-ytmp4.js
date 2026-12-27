// .ytmp4 <link o búsqueda> — video de YouTube en mp4.

const CANAL_JID = '120363411107378790@newsletter';
const CANAL_NOMBRE = '❀GokuBot-MD❀ • Channel ❖';

const caja = (titulo, lineas, pie = 'GokuBot-MD') =>
    '╭┈──◯◝ ⬢ *' + titulo + '*\n' +
    lineas.filter(Boolean).map((l) => (l.startsWith('>') ? l : '┆ ❀ ' + l)).join('\n') + '\n' +
    '╰┈──◯◞ ✿ ' + pie;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const CLIENTE = { clientName: 'ANDROID_VR', clientVersion: '1.60.19', androidSdkVersion: 32, deviceModel: 'Quest 3', osName: 'Android', osVersion: '12', hl: 'es', gl: 'US' };
const TOPE = 96 * 1024 * 1024;

const enc = (t) => encodeURIComponent(t);

const idDe = (e) => {
    const m = String(e).match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/) || String(e).match(/^([\w-]{11})$/);
    return m ? m[1] : null;
};

const aSegundos = (v) => {
    if (typeof v === 'number') return v;
    const p = String(v || '').trim().split(':');
    if (!p.length || p.some((x) => !/^\d+$/.test(x))) return 0;
    return p.reduce((t, x) => t * 60 + Number(x), 0);
};

const mmss = (s) => (s ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : '—');

const extraerJson = (html, marca) => {
    const i = html.indexOf(marca);
    if (i < 0) return null;
    const ini = html.indexOf('{', i);
    let prof = 0, fin = -1, enCadena = false, escape = false;
    for (let k = ini; k < html.length; k++) {
        const c = html[k];
        if (escape) { escape = false; continue; }
        if (c === '\\') { escape = true; continue; }
        if (c === '"') enCadena = !enCadena;
        if (enCadena) continue;
        if (c === '{') prof++;
        else if (c === '}') { prof--; if (!prof) { fin = k + 1; break; } }
    }
    if (fin < 0) return null;
    try { return JSON.parse(html.slice(ini, fin)); } catch { return null; }
};

const buscar = async (consulta) => {
    const res = await fetch('https://www.youtube.com/results?hl=es&search_query=' + enc(consulta), {
        headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9' },
        signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error('YouTube respondió ' + res.status);
    const id = ((await res.text()).match(/"videoId":"([\w-]{11})"/) || [])[1];
    if (!id) throw new Error('no encontré nada con esa búsqueda');
    return id;
};

const pagina = async (id) => {
    const res = await fetch('https://www.youtube.com/watch?v=' + id + '&hl=es', {
        headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9' },
        signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error('no pude abrir el video (' + res.status + ')');
    const d = extraerJson(await res.text(), 'ytInitialPlayerResponse');
    if (!d) return { det: {}, formatos: [], estado: null };
    const fs = [...(d?.streamingData?.formats || []), ...(d?.streamingData?.adaptiveFormats || [])].filter((f) => f.url);
    return { det: d.videoDetails || {}, formatos: fs, estado: d?.playabilityStatus?.status || null };
};

const porApi = async (id) => {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
        body: JSON.stringify({ context: { client: CLIENTE }, videoId: id, contentCheckOk: true, racyCheckOk: true }),
        signal: AbortSignal.timeout(15000)
    });
    const d = await res.json();
    const fs = [...(d?.streamingData?.formats || []), ...(d?.streamingData?.adaptiveFormats || [])].filter((f) => f.url);
    return { det: d?.videoDetails || {}, formatos: fs, estado: d?.playabilityStatus?.status || null };
};

const esMp4 = (buf) =>
    Buffer.isBuffer(buf) &&
    buf.length >= 20000 &&
    buf.subarray(0, 64).includes(Buffer.from('ftyp')) &&
    buf.includes(Buffer.from('moov'));

const revisar = (buf) => {
    if (buf.length > TOPE) throw new Error('el video pasa de ' + Math.round(TOPE / 1048576) + ' MB');
    if (!esMp4(buf)) throw new Error('el enlace no entregó un mp4 válido');
    return buf;
};

const rango = async (url, desde, hasta, intentos = 3) => {
    for (let i = 1; i <= intentos; i++) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': UA, Range: 'bytes=' + desde + '-' + hasta },
                signal: AbortSignal.timeout(60000)
            });
            if (res.status === 206) {
                const buf = Buffer.from(await res.arrayBuffer());
                if (buf.length !== hasta - desde + 1) throw new Error('trozo incompleto');
                return { sigue: true, buf };
            }
            if (res.status === 200) return { sigue: false, buf: Buffer.from(await res.arrayBuffer()) };
            throw new Error('la descarga falló (' + res.status + ')');
        } catch (e) {
            if (i === intentos) throw e;
        }
    }
};

const bajar = async (url) => {
    let total = 0;
    try {
        const sonda = await fetch(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-0' }, signal: AbortSignal.timeout(25000) });
        if (sonda.status === 200) return revisar(Buffer.from(await sonda.arrayBuffer()));
        const cr = sonda.headers.get('content-range');
        if (cr) total = Number(String(cr).split('/')[1]) || 0;
    } catch {}

    if (!total) {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(180000) });
        if (!res.ok) throw new Error('la descarga falló (' + res.status + ')');
        return revisar(Buffer.from(await res.arrayBuffer()));
    }
    if (total > TOPE) throw new Error('el archivo pasa de ' + Math.round(TOPE / 1048576) + ' MB, probá algo más corto');

    const trozos = Math.min(8, Math.max(2, Math.ceil(total / (4 * 1048576))));
    const tam = Math.ceil(total / trozos);
    const partes = await Promise.all(
        Array.from({ length: trozos }, (_, i) => rango(url, i * tam, Math.min(total - 1, (i + 1) * tam - 1)))
    );
    const entero = partes.find((p) => !p.sigue);
    if (entero) {
        if (entero.buf.length !== total) throw new Error('descarga incompleta');
        return revisar(entero.buf);
    }
    const buf = Buffer.concat(partes.map((p) => p.buf));
    if (buf.length !== total) throw new Error('descarga incompleta');
    return revisar(buf);
};

const miniatura = async (id) => {
    for (const nombre of ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault']) {
        try {
            const res = await fetch('https://i.ytimg.com/vi/' + id + '/' + nombre + '.jpg', {
                headers: { 'User-Agent': UA },
                signal: AbortSignal.timeout(8000)
            });
            if (!res.ok) continue;
            const buf = Buffer.from(await res.arrayBuffer());
            if ((nombre === 'maxresdefault' || nombre === 'sddefault') && buf.length < 4000) continue;
            if (buf.length > 1000) return buf;
        } catch {}
    }
    return null;
};

const elegirVideo = (formatos) => {
    const mp4 = formatos.filter((f) => (f.mimeType || '').startsWith('video/mp4'));
    const progresivo = mp4.filter((f) => f.itag === 18 || f.itag === 22);
    if (progresivo.length) return progresivo.sort((a, b) => (b.itag === 22 ? 1 : 0) - (a.itag === 22 ? 1 : 0))[0];
    return mp4.find((f) => f.audioQuality || f.audioChannels) || null;
};

const conseguir = async (id) => {
    let det = {};
    let motivo = 'YouTube no entregó el enlace de descarga';
    let bloqueado = false;

    for (const intento of [porApi, pagina]) {
        try {
            const r = await intento(id);
            det = r.det?.title ? r.det : det;
            const video = elegirVideo(r.formatos);
            if (video) {
                const buf = await bajar(video.url);
                return { buf, ext: '.mp4', det, fuente: 'YouTube', calidad: video.qualityLabel || '360p' };
            }
            if (r.estado === 'LOGIN_REQUIRED') { bloqueado = true; motivo = 'YouTube está bloqueando esta IP para este video'; }
        } catch (e) {
            if (!bloqueado) motivo = e?.message || motivo;
        }
    }

    throw new Error(motivo);
};

let handler = async (m, { conn, args, usedPrefix }) => {
    const p = usedPrefix || '.';
    const conCanal = (payload) => {
        const ci = { ...(payload.contextInfo || {}) };
        if (!ci.mentionedJid) {
            const mIds = [...new Set([m?.sender, m?.key?.participant].filter((x) => typeof x === 'string' && x.endsWith('@s.whatsapp.net')))];
            if (mIds.length) ci.mentionedJid = mIds;
        }
        ci.isForwarded = true;
        ci.forwardedNewsletterMessageInfo = { newsletterJid: CANAL_JID, serverMessageId: '0', newsletterName: CANAL_NOMBRE };
        return { ...payload, contextInfo: ci };
    };
    const responder = (payload) => conn.sendMessage(m.chat, conCanal(payload), { quoted: m });
    const consulta = String(args?.join(' ') || '').trim();

    if (!consulta) {
        return responder({ text: caja('YTMP4', [
            `*Uso* › ${p}ytmp4 <link o nombre>`,
            `*Ejemplo* › ${p}ytmp4 coldplay - yellow`,
            '> Sale en mp4 360p ♡'
        ]) });
    }

    try {
        await m.react('⏰');
        const id = idDe(consulta) || (await buscar(consulta));
        const { buf, ext, det, fuente, calidad } = await conseguir(id);
        const titulo = det?.title || 'video';
        const canal = det?.author || '—';
        const dur = mmss(aSegundos(det?.lengthSeconds));

        const foto = await miniatura(id).catch(() => null);
        await responder({
            video: buf,
            ...(foto ? { jpegThumbnail: foto } : {}),
            mimetype: 'video/mp4',
            fileName: titulo.replace(/[\\/:*?"<>|]/g, '').slice(0, 70) + ext,
            caption: caja('YTMP4', [
                '*' + titulo + '*',
                '👤 ' + canal + ' · ⏱️ ' + dur,
                '🎬 ' + calidad + ' · 📦 ' + (buf.length / 1048576).toFixed(1) + ' MB',
                '> vía ' + fuente + ' ♡'
            ])
        });
        await m.react('✅');
    } catch (e) {
        await m.react('❌');
        return responder({ text: caja('NO PUDE', [
            '› ' + (e?.message || 'algo salió mal'),
            '> Probá con otro link ♡'
        ]) });
    }
};

handler.help = ['ytmp4', 'mp4'];
handler.tags = ['descargas'];
handler.command = ['ytmp4', 'ytvideo', 'mp4'];

export default handler;
