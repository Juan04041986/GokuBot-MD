// .facebook <link> — video de Facebook en mp4.

const CANAL_JID = '120363411107378790@newsletter';
const CANAL_NOMBRE = '❀GokuBot-MD❀ • Channel ❖';

const caja = (titulo, lineas, pie = 'GokuBot-MD') =>
    '╭┈──◯◝ ⬢ *' + titulo + '*\n' +
    lineas.filter(Boolean).map((l) => (l.startsWith('>') ? l : '┆ ❀ ' + l)).join('\n') + '\n' +
    '╰┈──◯◞ ✿ ' + pie;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const TOPE = 400 * 1024 * 1024;
const FB_REGEX = /^https?:\/\/((www|m|web|fb)\.)?(facebook\.com|fb\.watch|fb\.com)\//i;

const enc = (t) => encodeURIComponent(t);

const decodificar = (t) => String(t || '')
    .replace(/\\u002F/g, '/')
    .replace(/\\u003A/g, ':')
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

const metaTag = (html, prop) => {
    const patron = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
    return decodificar((html.match(patron) || [])[1] || '');
};

const limpiarTitulo = (t) => String(t || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 80);

const pedirTexto = async (url) => {
    const res = await fetch(url, {
        headers: {
            'User-Agent': UA,
            'Accept-Language': 'es-419,es;q=0.9,en;q=0.8',
            Accept: 'text/html,application/xhtml+xml'
        },
        signal: AbortSignal.timeout(15000),
        redirect: 'follow'
    });
    if (!res.ok) throw new Error('Facebook respondió ' + res.status);
    return res.text();
};

const pedirJson = async (url, ms = 25000) => {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(ms)
    });
    if (!res.ok) throw new Error('respondió ' + res.status);
    return res.json();
};

const enlacesDelHtml = (crudo) => {
    const html = decodificar(crudo);
    const patrones = [
        /<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i,
        /"(?:browser_native_hd_url|playable_url_quality_hd|hdPlaybackUrl)":"([^"]+)"/,
        /"(?:browser_native_sd_url|playable_url_quality_sd|sdPlaybackUrl|playable_url)":"([^"]+)"/,
        /"(?:video_url)":"([^"]+)"/
    ];
    const lista = [];
    for (const patron of patrones) {
        const enlace = decodificar((html.match(patron) || [])[1] || '').trim();
        if (!enlace.startsWith('http') || enlace.length < 30) continue;
        if (!/fbcdn|\.mp4|video/i.test(enlace)) continue;
        if (!lista.includes(enlace)) lista.push(enlace);
    }
    return lista;
};

const esMp4 = (buf) => buf.length > 50000 && buf.subarray(0, 32).indexOf('ftyp') !== -1;

const bajar = async (url) => {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(180000),
        redirect: 'follow'
    });
    if (!res.ok) throw new Error('la descarga falló (' + res.status + ')');
    const largo = Number(res.headers.get('content-length') || 0);
    if (largo > TOPE) throw new Error('el archivo pasa de ' + Math.round(TOPE / 1048576) + ' MB');
    const buf = Buffer.from(await res.arrayBuffer());
    if (!esMp4(buf)) throw new Error('lo que bajó no es un mp4');
    return buf;
};

const scrapeDirecto = async (url) => {
    const plugin = /^https?:\/\/((www|m|web|fb)\.)?facebook\.com\//i.test(url)
        ? `https://www.facebook.com/plugins/video.php?height=476&href=${enc(url)}&show_text=false&width=500`
        : '';
    const paginas = [url, plugin].filter(Boolean);
    const resultados = await Promise.allSettled(paginas.map((u) => pedirTexto(u)));
    let titulo = '';
    let miniaturaUrl = '';
    const enlaces = [];
    for (const r of resultados) {
        if (r.status !== 'fulfilled') continue;
        if (!titulo) titulo = limpiarTitulo(metaTag(r.value, 'og:title').replace(/\s*[-|]\s*(Facebook|Meta).*$/i, '')).replace(/^.+?compartido\s+/i, '').trim();
        if (!miniaturaUrl) miniaturaUrl = metaTag(r.value, 'og:image');
        for (const enlace of enlacesDelHtml(r.value)) {
            if (!enlaces.includes(enlace)) enlaces.push(enlace);
        }
    }
    let motivo = 'Facebook no mostró el enlace directo del video';
    for (const enlace of enlaces.slice(0, 3)) {
        try {
            return { buf: await bajar(enlace), titulo, fuente: 'Facebook directo', miniaturaUrl };
        } catch (e) {
            motivo = e?.message || motivo;
        }
    }
    throw new Error(motivo);
};

const RESPALDOS = [
    {
        nombre: 'GokuBot',
        url: (u) => 'https://eliteprotech-apis.zone.id/download/facebook2?url=' + enc(u),
        sacar: (d) => ({ link: d?.downloads?.[0]?.link || d?.data?.downloads?.[0]?.link, calidad: d?.quality, titulo: d?.titulo })
    },
    {
        nombre: 'GokuBot',
        url: (u) => 'https://api.nexray.web.id/downloader/facebook?url=' + enc(u),
        sacar: (d) => ({ link: d?.result?.url || d?.url || d?.data?.url })
    },
    {
        nombre: 'GokuBot',
        url: (u) => 'https://api.delirius.online/download/facebook?url=' + enc(u),
        sacar: (d) => ({ link: d?.list?.[0]?.url, calidad: d?.list?.[0]?.quality })
    },
    {
        nombre: 'GokuBot',
        url: (u) => 'https://apis-starlights-team.koyeb.app/starlight/facebook?url=' + enc(u),
        sacar: (d) => ({ link: d?.hd || d?.sd, calidad: d?.hd ? 'HD' : 'SD', titulo: d?.title })
    },
    {
        nombre: 'GokuBot',
        url: (u) => 'https://api-faa.my.id/faa/fbdownload?url=' + enc(u),
        sacar: (d) => ({ link: d?.result?.media })
    }
];

const bajarMiniatura = async (url) => {
    if (!url) return null;
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length > 2000 && buf.length < 2097152 ? buf : null;
    } catch {
        return null;
    }
};

const conseguir = async (url) => {
    try {
        return await scrapeDirecto(url);
    } catch {}
    for (const r of RESPALDOS) {
        try {
            const d = await pedirJson(r.url(url));
            const dato = r.sacar(d);
            if (!dato?.link) continue;
            const buf = await bajar(dato.link);
            return { buf, titulo: dato.titulo, calidad: dato.calidad, fuente: r.nombre, miniaturaUrl: dato.miniatura || dato.thumb || dato.thumbnail || dato.image || '' };
        } catch {}
    }
    throw new Error('Facebook no entregó el video (probá con otro link)');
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
    const entrada = String(args?.join(' ') || '').trim();
    const url = ((entrada.match(/https?:\/\/[^\s]+/) || [])[0] || '').replace(/[)\]>,]+$/, '');

    if (!url) {
        return responder({ text: caja('FACEBOOK', [
            `*Uso* › ${p}fb <link de Facebook>`,
            `*Ejemplo* › ${p}fb https://fb.watch/xxxxx/`,
            '> Sale en mp4 ♡'
        ]) });
    }

    if (!FB_REGEX.test(url)) {
        return responder({ text: caja('FACEBOOK', [
            'Ese enlace no es de Facebook',
            '> Tiene que ser facebook.com o fb.watch ♡'
        ]) });
    }

    try {
        await m.react('⏰');
        const { buf, titulo, calidad, fuente, miniaturaUrl } = await conseguir(url);
        const nombre = limpiarTitulo(titulo) || 'Video de Facebook';
        const peso = (buf.length / 1048576).toFixed(1) + ' MB';
        const lineas = [
            '*' + nombre + '*',
            calidad ? '🎬 ' + String(calidad).toUpperCase() + ' · 📦 ' + peso : '📦 ' + peso,
            '> vía ' + fuente + ' ♡',
            '> Fuente › facebook.com ♡'
        ];

        const miniatura = await bajarMiniatura(miniaturaUrl);
        await responder({
            video: buf,
            ...(miniatura ? { jpegThumbnail: miniatura } : {}),
            mimetype: 'video/mp4',
            fileName: nombre + '.mp4',
            caption: caja('FACEBOOK', lineas)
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

handler.help = ['facebook', 'fb'];
handler.tags = ['descargas'];
handler.command = ['facebook', 'fb', 'fbdl'];

export default handler;
