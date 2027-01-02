const CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/';
const $ = id => document.getElementById(id);

const workerCode = `
let core;
onmessage = async ({ data }) => {
  try {
    if (data.load) {
      importScripts(data.load + 'ffmpeg-core.js');
      const hash = btoa(JSON.stringify({ wasmURL: data.load + 'ffmpeg-core.wasm' }));
      core = await createFFmpegCore({ mainScriptUrlOrBlob: data.load + 'ffmpeg-core.js#' + hash });
      core.setLogger(({ message }) => postMessage({ log: message }));
      return postMessage({ ready: true });
    }
    core.FS.writeFile('in', data.bytes);
    for (const [pass, args] of data.passes.entries()) {
      postMessage({ pass });
      core.exec(...args);
      const code = core.ret;
      core.reset();
      if (code !== 0) throw new Error('This video could not be converted');
    }
    const gif = core.FS.readFile('out.gif');
    for (const f of ['in', 'pal.png', 'out.gif']) core.FS.unlink(f);
    postMessage({ gif }, [gif.buffer]);
  } catch (e) {
    postMessage({ error: e.message || String(e) });
  }
};`;

let worker, file, videoURL, gifURL, ready = false, busy = false, pass = 0, clip = 5;

function startEngine() {
  ready = false;
  $('status').textContent = 'Loading engine…';
  worker = new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' })));
  worker.onmessage = onEngine;
  worker.onerror = () => fail('Engine failed. Check your connection and reload.');
  worker.postMessage({ load: CORE });
}

function onEngine({ data }) {
  if (data.ready) {
    ready = true;
    $('status').textContent = 'Engine ready';
    update();
  } else if ('pass' in data) {
    pass = data.pass;
    $('status').textContent = pass ? 'Encoding GIF…' : 'Building colour palette…';
    $('bar').value = pass ? 35 : 10;
  } else if (data.log && pass) {
    const t = data.log.match(/time=(\d+):(\d+):([\d.]+)/);
    if (t) $('bar').value = 35 + 65 * Math.min(1, (t[1] * 3600 + t[2] * 60 + +t[3]) / clip);
  } else if (data.gif) {
    const blob = new Blob([data.gif], { type: 'image/gif' });
    gifURL = URL.createObjectURL(blob);
    $('gif').src = gifURL;
    $('gif').hidden = false;
    $('video').hidden = true;
    $('video').pause();
    $('save').href = gifURL;
    $('save').download = `aura_${Date.now()}.gif`;
    $('save').textContent = `Download GIF (${(blob.size / 1048576).toFixed(1)} MB)`;
    $('save').hidden = false;
    $('bar').value = 100;
    done('GIF ready');
  } else if (data.error) fail(data.error);
}

function done(message) {
  busy = false;
  $('status').textContent = message;
  update();
}

function fail(message) {
  worker.terminate();
  ready = busy = false;
  update();
  $('status').textContent = message;
  if (!message.startsWith('Engine failed')) {
    startEngine();
    $('info').textContent = message + '. Try a shorter clip or smaller size.';
  }
}

function update() {
  $('make').disabled = !(ready && file) || busy;
  $('mark').disabled = !file || busy;
  $('pick').disabled = busy;
  $('file').disabled = busy;
  $('cancel').hidden = !busy;
}

function showVideo() {
  URL.revokeObjectURL(gifURL);
  $('gif').hidden = $('save').hidden = true;
  $('video').hidden = !file;
  $('bar').value = 0;
}

function load(f) {
  if (!f || busy) return;
  if (!f.type.startsWith('video/') && !/\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name)) {
    $('info').textContent = 'That is not a video file.';
    return;
  }
  file = f;
  URL.revokeObjectURL(videoURL);
  videoURL = URL.createObjectURL(f);
  $('video').src = videoURL;
  $('hint').hidden = true;
  $('start').value = 0;
  $('info').textContent = `${f.name} (${(f.size / 1048576).toFixed(1)} MB)`;
  showVideo();
  update();
}

$('file').onchange = e => load(e.target.files[0]);
$('pick').onclick = () => $('file').click();
$('drop').onclick = e => { if (file && e.target !== $('file')) e.preventDefault(); };
for (const type of ['dragover', 'drop']) {
  addEventListener(type, e => {
    e.preventDefault();
    $('drop').classList.toggle('over', type === 'dragover');
    if (type === 'drop') load(e.dataTransfer.files[0]);
  });
}
addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });

$('mark').onclick = () => {
  $('start').value = $('video').currentTime.toFixed(1);
  showVideo();
};
$('start').oninput = () => {
  showVideo();
  $('video').currentTime = +$('start').value || 0;
};

$('make').onclick = async () => {
  const start = Math.max(0, +$('start').value || 0);
  const duration = $('video').duration;
  if (duration && start >= duration) {
    $('info').textContent = 'Start time is past the end of the video.';
    return;
  }
  clip = Math.min(30, Math.max(0.5, +$('length').value || 5), duration ? duration - start : 30);
  showVideo();
  busy = true;
  pass = 0;
  update();
  const size = $('size').value;
  const filters = `fps=${$('fps').value},scale='min(${size},iw)':'min(${size},ih)':force_original_aspect_ratio=decrease:flags=lanczos`;
  const input = ['-ss', String(start), '-t', String(clip), '-i', 'in'];
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    worker.postMessage({
      bytes,
      passes: [
        [...input, '-vf', `${filters},palettegen`, 'pal.png'],
        [...input, '-i', 'pal.png', '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=sierra2_4a`, 'out.gif']
      ]
    }, [bytes.buffer]);
  } catch {
    fail('The file could not be read');
  }
};

$('cancel').onclick = () => {
  worker.terminate();
  busy = false;
  $('bar').value = 0;
  startEngine();
  update();
};

startEngine();
update();
