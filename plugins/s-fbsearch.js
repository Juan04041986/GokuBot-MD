// .fbsearch <búsqueda> — busca videos en Facebook y los manda.

const CANAL_JID = '120363411107378790@newsletter';
const CANAL_NOMBRE = '❀GokuBot-MD❀ • Channel ❖';

const caja = (titulo, lineas, pie = 'GokuBot-MD') =>
    '╭┈──◯◝ ⬢ *' + titulo + '*\n' +
    lineas.filter(Boolean).map((l) => (l.startsWith('>') ? l : '┆ ❀ ' + l)).join('\n') + '\n' +
    '╰┈──◯◞ ✿ ' + pie;

const UA_GOOGLE = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const UA_NAV = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const MAX_RESULTADOS = 10;
const MAX_BYTES = 40 * 1024 * 1024;
const MIN_BYTES = 20 * 1024;
const CACHE_MS = 15 * 60 * 1000;
const FB_REGEX = /^https?:\/\/((www|m|web|fb)\.)?(facebook\.com|fb\.watch|fb\.com)\//i;

const cache = new Map();

const limpiar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

const recorte = (t, max = 80) => {
    const uno = limpiar(t);
    return uno.length <= max ? uno : uno.slice(0, max).trimEnd() + '…';
};

const clara = (segundos) => {
    const s = Math.round(Number(segundos) || 0);
    if (!s) return '';
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

const desescapar = (bruto) => {
    try {
        return JSON.parse('"' + bruto + '"');
    } catch {
        try {
            return JSON.parse('"' + String(bruto).replace(/"/g, '\\"') + '"');
        } catch {
            return bruto;
        }
    }
};

const extraer = (html) => {
    const h = String(html || '').replace(/\\\//g, '/');
    const partes = h.split('"__isFeedUnit":"Story"').slice(1);
    const vistos = new Set();
    const salida = [];

    const agregar = (id, parte) => {
        if (!id || vistos.has(id) || salida.length >= MAX_RESULTADOS) return;
        vistos.add(id);

        const brutoTitulo = /"(?:message|title)":\{"text":"(.*?)"\}/.exec(parte)?.[1] || '';
        const brutoAutor = /"actors":\[[^\]]{0,800}?"name":"(.*?)"/.exec(parte)?.[1] || '';
        const ms = Number(/"playable_duration_in_ms":(\d+)/.exec(parte)?.[1] || 0);

        salida.push({
            id,
            titulo: limpiar(desescapar(brutoTitulo)),
            autor: limpiar(desescapar(brutoAutor)),
            segundos: Math.round(ms / 1000),
            pagina: /"permalink_url":"(https:\/\/www\.facebook\.com\/[^"]+)"/.exec(parte)?.[1] || '',
            archivo: `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${id}`,
            confirmado: true
        });
    };

    for (const parte of partes) {
        const id = /"media":\{"__typename":"Video","id":"(\d+)"/.exec(parte)?.[1]
            || /"video":\{"__typename":"Video","id":"(\d+)"/.exec(parte)?.[1]
            || /"attachments":\[\{"media":\{"__typename":"Video","id":"(\d+)"/.exec(parte)?.[1];
        agregar(id || '', parte);
    }

    {
        const patronContexto = /"(?:media|video)":\{"__typename":"Video","id":"(\d{10,25})"|lookaside\/crawler\/media\/\?media_id=(\d{10,25})|[?&]v=(\d{10,25})|\/(?:videos|reel)\/(\d{10,25})/g;
        const yaEstan = new Set(salida.map((v) => v.id));
        for (const m of h.matchAll(patronContexto)) {
            if (salida.length >= 24) break;
            const id = m[1] || m[2] || m[3] || m[4] || '';
            if (!id || yaEstan.has(id)) continue;
            yaEstan.add(id);
            const ventana = h.slice(Math.max(0, (m.index || 0) - 1200), (m.index || 0) + 2500);
            let tituloCtx = limpiar(desescapar(/"(?:message|title)":\{"text":"(.*?)"\}/.exec(ventana)?.[1] || /"title":"((?:[^"\\]|\\.){3,180})"/.exec(ventana)?.[1] || ''));
            if (/^(facebook|watch|video|videos|iniciar sesi[oó]n|log in)$/i.test(tituloCtx)) tituloCtx = '';
            const autorCtx = limpiar(desescapar(/"actors":\[[^\]]{0,800}?"name":"(.*?)"/.exec(ventana)?.[1] || /"(?:owner|author|channel)":\{"name":"(.*?)"\}/.exec(ventana)?.[1] || ''));
            const msCtx = Number(/"(?:playable_duration_in_ms|duration_in_ms)":(\d+)/.exec(ventana)?.[1] || 0);
            salida.push({
                id,
                titulo: tituloCtx,
                autor: autorCtx,
                segundos: Math.round(msCtx / 1000),
                pagina: /"permalink_url":"(https:\/\/www\.facebook\.com\/[^"]+)"/.exec(ventana)?.[1] || `https://www.facebook.com/watch/?v=${id}`,
                archivo: `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${id}`,
                confirmado: !!(tituloCtx || msCtx)
            });
        }
    }

    if (!salida.length) {
        const ids = [...new Set([...h.matchAll(/lookaside\/crawler\/media\/\?media_id=(\d{10,25})/g)].map((m) => m[1]))];
        for (const id of ids.slice(0, MAX_RESULTADOS)) {
            salida.push({
                id, titulo: '', autor: '', segundos: 0, pagina: '',
                archivo: `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${id}`
            });
        }
    }

    return salida;
};

const traer = async (url, ua = UA_GOOGLE) => {
    try {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(15000),
            redirect: 'follow',
            headers: {
                'User-Agent': ua,
                'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
                Accept: 'text/html,application/xhtml+xml'
            }
        });
        if (!res.ok) return '';
        return await res.text();
    } catch {
        return '';
    }
};

const idsDe = (html) => {
    const h = String(html || '').replace(/\\\//g, '/').replace(/\\u002F/gi, '/');
    const patrones = [
        /lookaside\/crawler\/media\/\?media_id=(\d{10,25})/g,
        /"media":\{"__typename":"Video","id":"(\d{10,25})"/g,
        /"video":\{"__typename":"Video","id":"(\d{10,25})"/g,
        /[?&]v=(\d{10,25})/g,
        /\/(?:videos|reel)\/(\d{10,25})/g
    ];
    const ids = [];
    const vistos = new Set();
    for (const patron of patrones) {
        for (const m of h.matchAll(patron)) {
            const id = m[1] || '';
            if (id && !vistos.has(id)) {
                vistos.add(id);
                ids.push(id);
            }
        }
    }
    return ids;
};

const soloId = (id) => ({
    id, titulo: '', autor: '', segundos: 0,
    pagina: `https://www.facebook.com/watch/?v=${id}`,
    archivo: `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${id}`,
    confirmado: false
});

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const buscar = async (consulta) => {
    const q = limpiar(consulta);
    if (!q) throw new Error('sin búsqueda');

    const guardado = cache.get(q.toLowerCase());
    if (guardado && Date.now() - guardado.at < CACHE_MS) return guardado.valor;

    const codificada = encodeURIComponent(q);
    const [explorar, busqueda, nav, mobile, ddg, bing] = await Promise.all([
        traer(`https://www.facebook.com/watch/explore/${codificada}`),
        traer(`https://www.facebook.com/watch/?q=${codificada}`),
        traer(`https://www.facebook.com/search/videos/?q=${codificada}`, UA_NAV),
        traer(`https://m.facebook.com/search/videos/?q=${codificada}`, UA_MOBILE),
        traer(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`site:facebook.com/watch ${q}`)}`, UA_NAV),
        traer(`https://www.bing.com/search?q=${encodeURIComponent(`site:facebook.com/watch ${q}`)}`, UA_NAV)
    ]);

    const lista = [];
    const vistos = new Set();

    const meter = (nv) => {
        if (!nv?.id) return;
        const existente = lista.find((x) => x.id === nv.id);
        if (!existente) {
            if (lista.length < 45) {
                vistos.add(nv.id);
                lista.push(nv);
            }
            return;
        }
        if (!existente.titulo && nv.titulo) existente.titulo = nv.titulo;
        if (!existente.autor && nv.autor) existente.autor = nv.autor;
        if (!existente.segundos && nv.segundos) existente.segundos = nv.segundos;
        if (!existente.pagina && nv.pagina) existente.pagina = nv.pagina;
    };

    const meterLista = (nuevos) => nuevos.forEach(meter);

    const sumarIds = (html, tope) => {
        for (const id of idsDe(html)) {
            if (lista.length >= tope) return;
            if (vistos.has(id)) continue;
            vistos.add(id);
            lista.push(soloId(id));
        }
    };

    meterLista(extraer(explorar));
    meterLista(extraer(nav));
    meterLista(extraer(mobile));
    sumarIds(busqueda, 45);
    sumarIds(nav, 45);
    sumarIds(mobile, 45);
    sumarIds(ddg, 45);
    sumarIds(bing, 45);

    if (lista.length < 30) {
        const semillas = lista.slice(0, 3).map((v) => v.id);
        const paginas = await Promise.all(
            semillas.map((id) => traer(`https://www.facebook.com/watch/?v=${id}`, UA_NAV))
        );
        for (const html of paginas) {
            meterLista(extraer(html));
            sumarIds(html, 45);
        }
    }

    if (!lista.length) throw new Error('sin resultados');

    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(q.toLowerCase(), { at: Date.now(), valor: lista });
    return lista;
};

const bajarMiniatura = async (url) => {
    if (!url) return null;
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA_GOOGLE }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length > 2000 && buf.length < 2097152 ? buf : null;
    } catch {
        return null;
    }
};

const bajarDe = async (url) => {
    for (let intento = 1; intento <= 2; intento++) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': UA_GOOGLE },
                signal: AbortSignal.timeout(45000),
                redirect: 'follow'
            });
            if (!res.ok) throw new Error('respondió ' + res.status);
            const largo = Number(res.headers.get('content-length') || 0);
            if (largo > MAX_BYTES) return null;
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length >= MIN_BYTES && buf.subarray(0, 32).indexOf('ftyp') !== -1) return buf;
            return null;
        } catch {
            if (intento === 2) return null;
            await esperar(250);
        }
    }
    return null;
};

const directosDe = async (v) => {
    if (!v.pagina) return [];
    const plugin = v.pagina.startsWith('https://www.facebook.com/')
        ? `https://www.facebook.com/plugins/video.php?height=476&href=${encodeURIComponent(v.pagina)}&show_text=false&width=500`
        : '';
    const paginas = [v.pagina, plugin].filter(Boolean);
    const resultados = await Promise.allSettled(paginas.map((u) => traer(u, UA_NAV)));
    const lista = [];
    const patrones = [
        /<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i,
        /"(?:browser_native_hd_url|playable_url_quality_hd|hdPlaybackUrl)":"([^"]+)"/,
        /"(?:browser_native_sd_url|playable_url_quality_sd|sdPlaybackUrl|playable_url)":"([^"]+)"/
    ];
    for (const r of resultados) {
        if (r.status !== 'fulfilled') continue;
        const html = String(r.value || '').replace(/\\\//g, '/').replace(/\\u002F/gi, '/').replace(/&amp;/g, '&');
        if (!v.miniatura) { const ogImg = String(html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || '').trim(); if (ogImg.startsWith('http')) v.miniatura = ogImg; }
        for (const patron of patrones) {
            const enlace = String(html.match(patron)?.[1] || '').replace(/\\u002F/gi, '/').trim();
            if (!enlace.startsWith('http') || enlace.length < 30) continue;
            if (!/fbcdn|\.mp4|video/i.test(enlace)) continue;
            if (!lista.includes(enlace)) lista.push(enlace);
        }
    }
    return lista.slice(0, 3);
};

const bajar = async (v) => {
    const directo = await bajarDe(v.archivo);
    if (directo) return directo;
    for (const enlace of await directosDe(v)) {
        if (enlace === v.archivo) continue;
        const buf = await bajarDe(enlace);
        if (buf) {
            v.archivo = enlace;
            return buf;
        }
    }
    return null;
};

const revisarDe = async (url) => {
    try {
        const res = await fetch(url, {
            method: 'HEAD',
            headers: { 'User-Agent': UA_GOOGLE },
            signal: AbortSignal.timeout(12000),
            redirect: 'follow'
        });
        if (!res.ok) return false;
        const tipo = String(res.headers.get('content-type') || '');
        const largo = Number(res.headers.get('content-length') || 0);
        if (!/video\//i.test(tipo)) return false;
        if (largo && (largo < MIN_BYTES || largo > MAX_BYTES)) return false;
        return true;
    } catch {
        return false;
    }
};

const revisar = async (v) => {
    if (await revisarDe(v.archivo)) return v;
    for (const enlace of await directosDe(v)) {
        if (enlace === v.archivo) continue;
        if (await revisarDe(enlace)) {
            v.archivo = enlace;
            return v;
        }
    }
    return null;
};

const validar = async (candidatos) => {
    const validos = [];
    let cursor = 0;
    const revisador = async () => {
        while (true) {
            if (validos.length >= MAX_RESULTADOS + 6) return;
            const i = cursor++;
            if (i >= candidatos.length) return;
            const ok = await revisar(candidatos[i]);
            if (ok) validos.push(ok);
        }
    };
    await Promise.all(Array.from({ length: Math.min(8, candidatos.length) }, revisador));
    return validos;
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

    if (!entrada) {
        return responder({ text: caja('FBSEARCH', [
            `*Uso* › ${p}fbsearch <búsqueda>`,
            `*Ejemplo* › ${p}fbsearch gatos`,
            '> Hasta 10 videos ♡'
        ]) });
    }

    try {
        await m.react('⏰');
        const candidatos = await buscar(entrada);
        const validos = await validar(candidatos);
        const cantidad = Math.min(MAX_RESULTADOS, validos.length);
        if (!cantidad) throw new Error('sin resultados para esa búsqueda');

        let enviados = 0;
        for (let i = 0; i < cantidad; i++) {
            const v = validos[i];
            const buf = await bajar(v);
            if (!buf) continue;
            const titulo = v.titulo || 'Video de Facebook';
            const pie = [
                recorte(titulo, 80),
                [v.autor, v.segundos ? clara(v.segundos) : ''].filter(Boolean).join(' · '),
                `${enviados + 1}/${cantidad}`
            ].filter(Boolean).join('\n');
            const miniatura = await bajarMiniatura(v.miniatura);
            await responder({
                video: buf,
                ...(miniatura ? { jpegThumbnail: miniatura } : {}),
                mimetype: 'video/mp4',
                fileName: titulo.replace(/[\\/:*?"<>|]/g, '').slice(0, 70) + '.mp4',
                caption: pie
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

handler.help = ['fbsearch'];
handler.tags = ['search'];
handler.command = ['fbsearch', 'fbs', 'fbsearchv', 'fbvidsearch', 'fbbuscar'];

export default handler;
