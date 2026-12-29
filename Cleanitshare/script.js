const $ = id => document.getElementById(id);
const drop = $('drop'), input = $('file'), list = $('found'), button = $('clean'), statusLine = $('status');
const FFMPEG = 'https://unpkg.com/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js';
const CORE = 'https://unpkg.com/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js';
let file, cleaned, ffmpeg, busy = false, logLines = [];

const text = (bytes, start, length) => String.fromCharCode(...bytes.subarray(start, start + length));
const say = message => statusLine.textContent = message;

function readExif(seg, found) {
    const view = new DataView(seg.buffer, seg.byteOffset + 10, seg.length - 10);
    let orientation = 1;
    try {
        const little = view.getUint16(0) === 0x4949;
        const ifd = view.getUint32(4, little);
        for (let i = 0; i < view.getUint16(ifd, little); i++) {
            const entry = ifd + 2 + i * 12;
            const tag = view.getUint16(entry, little);
            if (tag === 0x8825) found.add('GPS location');
            if (tag === 0x0112) orientation = view.getUint16(entry + 8, little);
        }
    } catch {}
    found.add('Camera details (EXIF)');
    return orientation;
}

function cleanJpeg(b, found) {
    const parts = [b.subarray(0, 2)];
    let i = 2, orientation = 1;
    while (i < b.length - 1) {
        if (b[i] !== 0xFF) throw new Error('This JPEG looks damaged.');
        const marker = b[i + 1];
        if (marker === 0xFF) { i++; continue; }
        if (marker === 0xD9) break;
        let end = i + 2 + (b[i + 2] << 8 | b[i + 3]);
        const seg = b.subarray(i, end);
        const id = text(seg, 4, 11);
        const keep = marker < 0xE0 || (marker > 0xEF && marker !== 0xFE)
            || (marker === 0xE0 && id.startsWith('JFIF'))
            || (marker === 0xE2 && id === 'ICC_PROFILE')
            || (marker === 0xEE && id.startsWith('Adobe'));
        if (marker === 0xDA) {
            while (end < b.length - 1 && !(b[end] === 0xFF && b[end + 1] !== 0 && b[end + 1] !== 0xFF && (b[end + 1] < 0xD0 || b[end + 1] > 0xD7))) end++;
            parts.push(b.subarray(i, end));
        } else if (keep) {
            parts.push(seg);
        } else if (marker === 0xE1 && id.startsWith('Exif')) {
            orientation = readExif(seg, found);
        } else {
            found.add(marker === 0xFE ? 'Comments' : marker === 0xED ? 'Captions and author details (IPTC)' : 'Editing and extra app data');
        }
        i = end;
    }
    if (i < b.length - 2) found.add('Hidden data after the image');
    parts.push(new Uint8Array([0xFF, 0xD9]));
    if (orientation > 1) {
        parts.splice(1, 0, new Uint8Array([0xFF, 0xE1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]));
    }
    return parts;
}

function cleanPng(b, found) {
    const parts = [b.subarray(0, 8)];
    const remove = { tEXt: 'Text notes', zTXt: 'Text notes', iTXt: 'Text and editing data', eXIf: 'Camera details (EXIF)', tIME: 'Modified date' };
    const view = new DataView(b.buffer);
    for (let i = 8; i < b.length;) {
        const end = i + 12 + view.getUint32(i);
        const type = text(b, i + 4, 4);
        if (remove[type]) found.add(remove[type]);
        else parts.push(b.subarray(i, end));
        i = end;
        if (type === 'IEND') {
            if (i < b.length) found.add('Hidden data after the image');
            break;
        }
    }
    return parts;
}

function cleanWebp(b, found) {
    const parts = [b.slice(0, 12)];
    const view = new DataView(b.buffer);
    for (let i = 12; i + 8 <= b.length;) {
        const size = view.getUint32(i + 4, true);
        const end = i + 8 + size + (size % 2);
        const type = text(b, i, 4);
        if (type === 'EXIF') found.add('Camera and location details (EXIF)');
        else if (type === 'XMP ') found.add('Editing data (XMP)');
        else {
            const chunk = b.slice(i, end);
            if (type === 'VP8X') chunk[8] &= ~0x0C;
            parts.push(chunk);
        }
        i = end;
    }
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    new DataView(parts[0].buffer).setUint32(4, total - 8, true);
    return parts;
}

async function cleanImage(source) {
    const b = new Uint8Array(await source.arrayBuffer());
    const found = new Set();
    let parts, type;
    if (b[0] === 0xFF && b[1] === 0xD8) [parts, type] = [cleanJpeg(b, found), 'image/jpeg'];
    else if (text(b, 1, 3) === 'PNG') [parts, type] = [cleanPng(b, found), 'image/png'];
    else if (text(b, 8, 4) === 'WEBP') [parts, type] = [cleanWebp(b, found), 'image/webp'];
    else throw new Error('Unsupported file. Use JPG, PNG, WebP, MP4, MOV or M4V.');
    return { blob: new Blob(parts, { type }), found };
}

async function loadFfmpeg() {
    if (window.FFmpeg) return;
    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = FFMPEG;
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('The video engine could not load. Check your connection.')); };
        document.head.append(script);
    });
}

async function cleanVideo(source, extension) {
    say('Loading the video engine…');
    await loadFfmpeg();
    say('Removing hidden data. Large videos take longer…');
    const inName = 'in.' + extension, outName = 'out.' + extension;
    const bytes = await FFmpeg.fetchFile(source);
    const strip = ['mts', 'm2ts'].includes(extension) ? ['-bsf:v', 'filter_units=remove_types=6'] : [];
    const run = async extra => {
        const log = [];
        const engine = FFmpeg.createFFmpeg({ mainName: 'main', corePath: CORE, logger: ({ message }) => log.push(message) });
        await engine.load();
        try {
            engine.FS('writeFile', inName, bytes);
            await engine.run('-i', inName, '-map', '0:v', '-map', '0:a?', '-map_metadata', '-1', '-map_chapters', '-1', ...extra, '-c', 'copy', ...strip, '-fflags', '+bitexact', outName);
            let data;
            try { data = engine.FS('readFile', outName); } catch {}
            if (!data?.length) {
                console.error(log.join('\n'));
                throw new Error('FFmpeg: ' + log.filter(line => /error|invalid|fail|could not/i.test(line)).slice(-3).join(' | '));
            }
            return { data, log };
        } finally {
            try { engine.exit(); } catch {}
        }
    };
    let { data, log } = await run([]);
    const rotate = log.join('\n').split('Output #0')[0].match(/rotate\s*:\s*(\d+)/);
    if (rotate) ({ data } = await run(['-metadata:s:v:0', 'rotate=' + rotate[1]]));
    return new Blob([data], { type: source.type || 'video/mp4' });
}

function show(items) {
    list.replaceChildren(...items.map(item => Object.assign(document.createElement('li'), { textContent: item })));
    list.hidden = false;
}

async function pick(chosen) {
    if (!chosen || busy) return;
    file = chosen;
    cleaned = null;
    button.disabled = true;
    list.hidden = true;
    list.classList.remove('done');
    $('name').textContent = file.name;
    const extension = file.name.split('.').pop().toLowerCase();
    try {
            if (['mp4', 'mov', 'm4v', 'mts', 'm2ts'].includes(extension)) {
            if (file.size > 1e9) throw new Error('This video is over 1 GB, which is too large for the browser.');
            show(['Videos can hold location, device and date details. All tags and chapters will be removed.']);
            say('Ready to clean.');
        } else {
            const result = await cleanImage(file);
            if (file !== chosen) return;
            cleaned = result.blob;
            show(result.found.size ? [...result.found] : ['No common hidden details detected']);
            say('Ready to clean.');
        }
        button.disabled = false;
    } catch (error) {
        say(error.message || 'This file could not be read.');
    }
}

button.onclick = async () => {
    busy = true;
    button.disabled = input.disabled = true;
    try {
        const extension = file.name.split('.').pop().toLowerCase();
        const blob = cleaned || await cleanVideo(file, extension);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'clean_' + file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        list.classList.add('done');
        say('Done. Your clean copy has been downloaded.');
    } catch (error) {
        say(error.message || 'Cleaning failed. Try a smaller file or a different format.');
    }
    busy = false;
    button.disabled = input.disabled = false;
};

input.onchange = () => { pick(input.files[0]); input.value = ''; };

for (const type of ['dragover', 'drop', 'dragleave']) {
    window.addEventListener(type, event => {
        event.preventDefault();
        drop.classList.toggle('over', type === 'dragover');
        if (type === 'drop') pick(event.dataTransfer.files[0]);
    });
}
