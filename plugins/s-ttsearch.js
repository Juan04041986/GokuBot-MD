// .ttsearch <búsqueda> [cantidad] — busca videos en TikTok y los manda.

const CANAL_JID = '120363411107378790@newsletter';
const CANAL_NOMBRE = '❀GokuBot-MD❀ • Channel ❖';

const caja = (titulo, lineas, pie = 'GokuBot-MD') =>
    '╭┈──◯◝ ⬢ *' + titulo + '*\n' +
    lineas.filter(Boolean).map((l) => (l.startsWith('>') ? l : '┆ ❀ ' + l)).join('\n') + '\n' +
    '╰┈──◯◞ ✿ ' + pie;

const UA_BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const UA_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_VIDEOS = 15;
const POR_DEFECTO = 10;
const MAX_BYTES = 25 * 1024 * 1024;
const MIN_BYTES = 20 * 1024;
const CACHE_MS = 15 * 60 * 1000;
const TT_REGEX = /(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i;

const cache = new Map();

const limpiar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const esHttp = (t) => typeof t === 'string' && /^https?:\/\//i.test(t);

const recorte = (t, max = 80) => {
    const uno = limpiar(t);
    return uno.length <= max ? uno : uno.slice(0, max).trimEnd() + '…';
};

const clara = (segundos) => {
    const s = Math.round(Number(segundos) || 0);
    if (!s) return '';
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

const aSegundos = (iso) => {
    const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/i.exec(String(iso || ''));
    if (!m) return 0;
    return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + Math.round(Number(m[3]) || 0);
};

const esMp4 = (buf) => {
    if (!Buffer.isBuffer(buf) || buf.length < MIN_BYTES) return false;
    const cabecera = buf.subarray(0, 256).toString('latin1').toLowerCase();
    if (cabecera.includes('<html') || cabecera.includes('<!doctype')) return false;
    return buf.subarray(0, 64).includes(Buffer.from('ftyp')) && (buf.includes(Buffer.from('moov')) || buf.includes(Buffer.from('mdat')));
};

const tagsDe = (consulta) => {
    const base = String(consulta || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim();
    const palabras = base.split(/\s+/).filter((p) => p.length >= 2);
    if (!palabras.length) return [];
    const candidatos = [
        palabras.join(''),
        palabras[0],
        palabras.slice(0, 2).join(''),
        palabras[palabras.length - 1],
        palabras.slice(0, 3).join('')
    ];
    return [...new Set(candidatos)].filter((t) => t.length >= 2).slice(0, 4);
};

const leerSchema = (html) => {
    const salida = [];
    const re = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html))) {
        let dato;
        try { dato = JSON.parse(m[1].trim()); } catch { continue; }
        const visitar = (x, fondo = 0) => {
            if (!x || fondo > 6) return;
            if (Array.isArray(x)) { x.forEach((v) => visitar(v, fondo + 1)); return; }
            if (typeof x !== 'object') return;
            if (String(x['@type']).toLowerCase() === 'videoobject') salida.push(x);
            if (Array.isArray(x.itemListElement)) visitar(x.itemListElement, fondo + 1);
        };
        visitar(dato);
    }
    return salida;
};

const leerEstado = (html) => {
    for (const nombre of ['__UNIVERSAL_DATA_FOR_REHYDRATION__', 'SIGI_STATE', '__NEXT_DATA__']) {
        const m = new RegExp(`<script[^>]*id="${nombre}"[^>]*>([\\s\\S]*?)</script>`, 'i').exec(html);
        if (!m) continue;
        try { return JSON.parse(m[1]); } catch {}
    }
    return null;
};

const buscarLlave = (nodo, llave, fondo = 0) => {
    if (!nodo || fondo > 12) return null;
    if (Array.isArray(nodo)) {
        for (const x of nodo) {
            const r = buscarLlave(x, llave, fondo + 1);
            if (r) return r;
        }
        return null;
    }
    if (typeof nodo === 'object') {
        if (nodo[llave] && typeof nodo[llave] === 'object') return nodo[llave];
        if (nodo[llave] !== undefined && typeof nodo[llave] !== 'object') return nodo[llave];
        for (const valor of Object.values(nodo)) {
            const r = buscarLlave(valor, llave, fondo + 1);
            if (r) return r;
        }
    }
    return null;
};

const traerHtml = async (url, sirve) => {
    let ultima = '';
    for (const ua of [UA_BOT, UA_CHROME]) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': ua, 'accept-language': 'es-ES,es;q=0.9,en;q=0.8', accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
                signal: AbortSignal.timeout(20000),
                redirect: 'follow'
            });
            const html = await res.text();
            if (html && sirve(html)) return { html, final: res.url || url, estado: res.status };
            if (!ultima && html) ultima = html;
        } catch {}
    }
    return { html: ultima, final: url, estado: 0 };
};

const buscarPorTag = async (tag, maximo) => {
    const nombre = String(tag || '').trim().replace(/^#/, '').toLowerCase();
    if (!nombre) return [];

    const guardado = cache.get('tag:' + nombre);
    if (guardado && Date.now() - guardado.at < CACHE_MS) return guardado.valor.slice(0, maximo);

    const { html } = await traerHtml('https://www.tiktok.com/tag/' + encodeURIComponent(nombre), (h) => /videoobject/i.test(h));

    const vistos = new Set();
    const salida = [];
    for (const v of leerSchema(html)) {
        const pagina = limpiar(v.url || v.mainEntityOfPage?.['@id']);
        const archivo = limpiar(v.contentUrl);
        if (!esHttp(pagina) || !esHttp(archivo) || vistos.has(pagina)) continue;
        vistos.add(pagina);
        salida.push({
            pagina,
            archivo,
            titulo: limpiar(v.name).replace(/\s*[|\-–]\s*TikTok\s*$/i, ''),
            autor: limpiar(v.author?.name || v.author?.alternateName || /@([A-Za-z0-9_.]+)\//.exec(pagina)?.[1]),
            segundos: aSegundos(v.duration),
            portada: limpiar(Array.isArray(v.thumbnailUrl) ? v.thumbnailUrl[0] : v.thumbnailUrl)
        });
    }

    if (cache.size > 60) cache.delete(cache.keys().next().value);
    cache.set('tag:' + nombre, { at: Date.now(), valor: salida });
    return salida.slice(0, maximo);
};

const buscar = async (consulta, pedido) => {
    const tags = tagsDe(consulta);
    if (!tags.length) throw new Error('sin resultados para esa búsqueda');

    const tandas = await Promise.allSettled(tags.map((t) => buscarPorTag(t, pedido * 2)));
    const vistos = new Set();
    const salida = [];
    for (const tanda of tandas) {
        if (tanda.status !== 'fulfilled') continue;
        for (const v of tanda.value) {
            if (vistos.has(v.pagina)) continue;
            vistos.add(v.pagina);
            salida.push(v);
        }
    }
    if (!salida.length) throw new Error('sin resultados para esa búsqueda');
    return salida;
};

const resolverUno = async (entrada) => {
    const limpioEntrada = String(entrada || '').trim();
    const id = /(?:video|photo)\/(\d{15,25})/i.exec(limpioEntrada)?.[1] || (/^\d{15,25}$/.test(limpioEntrada) ? limpioEntrada : '');
    const canonica = id ? 'https://www.tiktok.com/@i/video/' + id : limpioEntrada;
    const { html, final } = await traerHtml(canonica, (h) => /contentUrl|itemStruct/.test(h));
    if (!html) throw new Error('TikTok no contestó');

    const schema = leerSchema(html)[0] || {};
    const estadoApp = leerEstado(html);
    const item = buscarLlave(estadoApp, 'itemStruct') || buscarLlave(estadoApp, 'itemInfo')?.itemStruct || {};
    const video = item.video || {};

    let archivo = limpiar(schema.contentUrl);
    if (!archivo && id) {
        const firma = /\/api\/video\/\?itemId=\d+&(?:amp;)?sign=([a-f0-9]+)/i.exec(html)?.[1]
            || /"sign":"([a-f0-9]{20,})"/i.exec(html)?.[1];
        if (firma) archivo = 'https://www.tiktok.com/api/video/?itemId=' + id + '&sign=' + firma;
    }
    if (!esHttp(archivo)) archivo = limpiar(video.playAddr || video.downloadAddr);

    if (!esHttp(archivo)) throw new Error('ese link no tiene video directo');

    return {
        pagina: final || canonica,
        archivo,
        titulo: limpiar(item.desc || schema.name).replace(/\s*[|\-–]\s*TikTok\s*$/i, '') || 'TikTok',
        autor: limpiar(item.author?.uniqueId || schema.author?.name || /@([A-Za-z0-9_.]+)\//.exec(final)?.[1]),
        segundos: Number(video.duration) || aSegundos(schema.duration),
        portada: limpiar(video.cover || (Array.isArray(schema.thumbnailUrl) ? schema.thumbnailUrl[0] : schema.thumbnailUrl))
    };
};

const validar = async (candidatos, pedido) => {
    const validos = [];
    let i = 0;
    const revisador = async () => {
        while (i < candidatos.length && validos.length < pedido) {
            const v = candidatos[i++];
            try {
                const res = await fetch(v.archivo, {
                    headers: { 'User-Agent': UA_BOT, Referer: 'https://www.tiktok.com/', Range: 'bytes=0-1023' },
                    signal: AbortSignal.timeout(15000),
                    redirect: 'follow'
                });
                const buf = Buffer.from(await res.arrayBuffer());
                if (![200, 206].includes(res.status)) continue;
                if (!buf.subarray(0, 64).includes(Buffer.from('ftyp'))) continue;
                const cr = /\/(\d+)\s*$/.exec(String(res.headers.get('content-range') || ''));
                const total = cr ? Number(cr[1]) : 0;
                if (total && (total < MIN_BYTES || total > MAX_BYTES)) continue;
                validos.push(v);
            } catch {}
        }
    };
    await Promise.all(Array.from({ length: Math.min(6, candidatos.length) }, revisador));
    return validos;
};

const bajar = async (v) => {
    try {
        const res = await fetch(v.archivo, {
            headers: { 'User-Agent': UA_BOT, Referer: 'https://www.tiktok.com/' },
            signal: AbortSignal.timeout(60000),
            redirect: 'follow'
        });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > MAX_BYTES || !esMp4(buf)) return null;
        return buf;
    } catch {
        return null;
    }
};

const bajarMiniatura = async (url) => {
    if (!esHttp(url)) return null;
    try {
        const res = await fetch(url, {
            headers: { 'User-Agent': UA_BOT, Referer: 'https://www.tiktok.com/' },
            signal: AbortSignal.timeout(10000),
            redirect: 'follow'
        });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length || buf.length > 2 * 1024 * 1024) return null;
        if (buf[0] === 0xff && buf[1] === 0xd8) return buf;
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf;
        return null;
    } catch {
        return null;
    }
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

    const partes = [...(args || [])].map(String);
    let pedido = POR_DEFECTO;
    if (partes.length > 1 && /^\d{1,2}$/.test(partes[partes.length - 1])) {
        pedido = Math.max(1, Math.min(MAX_VIDEOS, Number(partes.pop())));
    }
    const consulta = partes.join(' ').trim();

    if (!consulta) {
        return responder({ text: caja('TTSEARCH', [
            `*Uso* › ${p}ttsearch <búsqueda>`,
            `*Ejemplo* › ${p}ttsearch gatos`,
            `*Cuántos* › ${p}ttsearch gatos 5`,
            '> Hasta 15 videos ♡'
        ]) });
    }

    try {
        await m.react('⏰');
        if (TT_REGEX.test(consulta) || /^\d{15,25}$/.test(consulta)) {
            const v = await resolverUno(consulta);
            const buf = await bajar(v);
            if (!buf) throw new Error('no se pudo bajar ese video');
            const miniatura = await bajarMiniatura(v.portada);
            await responder({
                video: buf,
                ...(miniatura ? { jpegThumbnail: miniatura } : {}),
                mimetype: 'video/mp4',
                fileName: recorte(v.titulo || 'TikTok', 60).replace(/[\\/:*?"<>|]/g, '') + '.mp4',
                caption: caja('TIKTOK', [
                    recorte(v.titulo, 120),
                    [v.autor ? '@' + v.autor.replace(/^@/, '') : '', clara(v.segundos)].filter(Boolean).join(' · '),
                    '> Sin marca ♡'
                ])
            });
            await m.react('✅');
            return;
        }

        const candidatos = await buscar(consulta, pedido);
        const validos = await validar(candidatos, pedido);
        const cantidad = Math.min(pedido, validos.length);
        if (!cantidad) throw new Error('sin resultados para esa búsqueda');

        let enviados = 0;
        for (let i = 0; i < cantidad; i++) {
            const v = validos[i];
            if (enviados >= cantidad) break;
            const buf = await bajar(v);
            if (!buf) continue;
            const titulo = v.titulo || 'TikTok';
            const autorLinea = [v.autor ? '@' + v.autor.replace(/^@/, '') : '', clara(v.segundos)].filter(Boolean).join(' · ');
            const caption = enviados === 0
                ? caja('TTSEARCH · ' + recorte(consulta, 24).toUpperCase(), [
                    recorte(titulo, 120),
                    autorLinea,
                    '1/' + cantidad
                ])
                : [recorte(titulo, 80), autorLinea, (enviados + 1) + '/' + cantidad].filter(Boolean).join('\n');
            const miniatura = await bajarMiniatura(v.portada);
            await responder({
                video: buf,
                ...(miniatura ? { jpegThumbnail: miniatura } : {}),
                mimetype: 'video/mp4',
                fileName: recorte(titulo, 70).replace(/[\\/:*?"<>|]/g, '') + '.mp4',
                caption
            });
            enviados++;
        }
        if (!enviados) throw new Error('no se pudo bajar ningún video');
        await m.react('✅');
    } catch (e) {
        await m.react('❌');
        return responder({ text: caja('NO PUDE', [
            '› ' + (e?.message || 'algo salió mal'),
            '> Probá con otras palabras ♡'
        ]) });
    }
};

handler.help = ['ttsearch', 'tiktoksearch'];
handler.tags = ['search'];
handler.command = ['ttsearch', 'tiktoksearch', 'tts'];

export default handler;
