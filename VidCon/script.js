const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
const PRESETS = {
  landscape: { w: 1280, h: 720, video: ["-crf", "23"], audio: "160k" },
  hd: { w: 1920, h: 1080, video: ["-crf", "23"], audio: "192k" },
  tiktok: { w: 1080, h: 1920, video: ["-crf", "23"], audio: "160k" },
  discord: { w: 854, h: 480, video: ["-b:v", "800k", "-maxrate", "1000k", "-bufsize", "2000k"], audio: "96k" }
};
const $ = id => document.getElementById(id);

let queue = [];
let ffmpeg = null;
let ready = false;
let busy = false;
let cancelled = false;
let coreURLs = null;
let logLines = [];
let onLog = null;

function setStatus(text, state = "") {
  $("statusText").textContent = text;
  document.querySelector(".status").className = "status " + state;
}

async function toBlobURL(url, type) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}`);
  return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type }));
}

async function loadEngine() {
  ready = false;
  refresh();
  setStatus("Loading engine");
  try {
    coreURLs ??= {
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, "application/wasm")
    };
    ffmpeg = new FFmpegWASM.FFmpeg();
    ffmpeg.on("log", ({ message }) => {
      logLines.push(message);
      if (logLines.length > 300) logLines.shift();
      $("log").textContent = logLines.join("\n");
      onLog?.(message);
    });
    await ffmpeg.load(coreURLs);
    ready = true;
    setStatus("Engine ready", "ready");
  } catch (err) {
    console.error(err);
    setStatus("Engine failed to load", "failed");
    $("message").textContent = location.protocol === "file:"
      ? "Open this app through a web server, not by double-clicking the file."
      : "Check your internet connection, then reload the page.";
  }
  refresh();
}

function refresh() {
  const merge = $("mode").value === "merge";
  $("startBtn").textContent = merge ? "Stitch video" : "Convert clips";
  $("startBtn").disabled = !ready || busy || queue.length < (merge ? 2 : 1);
  $("cancelBtn").hidden = !busy;
  $("bar").hidden = !busy;
  $("help").textContent = merge
    ? "Needs two or more clips. They play in the order listed."
    : "Each clip becomes its own MP4.";
  ["mode", "preset", "mute", "clearBtn", "fileInput"].forEach(id => $(id).disabled = busy);
  $("empty").hidden = queue.length > 0;
  renderQueue();
}

function renderQueue() {
  $("queue").replaceChildren(...queue.map((file, i) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = `${i + 1}. ${file.name} (${(file.size / 1048576).toFixed(1)} MB)`;
    item.append(name);
    [["↑", "Move up", i === 0, () => swap(i, i - 1)],
     ["↓", "Move down", i === queue.length - 1, () => swap(i, i + 1)],
     ["✕", "Remove", false, () => queue.splice(i, 1)]].forEach(([text, label, off, action]) => {
      const button = document.createElement("button");
      button.textContent = text;
      button.title = label;
      button.ariaLabel = `${label}: ${file.name}`;
      button.disabled = off || busy;
      button.onclick = () => { action(); refresh(); };
      item.append(button);
    });
    return item;
  }));
}

function swap(a, b) {
  [queue[a], queue[b]] = [queue[b], queue[a]];
}

function addFiles(files) {
  if (busy) return;
  const videos = [...files].filter(f => f.type.startsWith("video/") || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(f.name));
  queue.push(...videos);
  $("message").textContent = videos.length < files.length ? "Files that are not videos were skipped." : "";
  refresh();
}

async function probe(input) {
  const lines = [];
  onLog = line => lines.push(line);
  await ffmpeg.exec(["-i", input]);
  onLog = null;
  const text = lines.join("\n");
  const time = text.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return {
    video: /Stream #.*Video:/.test(text),
    audio: /Stream #.*Audio:/.test(text),
    seconds: time ? time[1] * 3600 + time[2] * 60 + Number(time[3]) : 0
  };
}

async function run(args) {
  if (await ffmpeg.exec(args) !== 0) throw new Error("FFmpeg could not process this clip");
}

async function convert(file, index, output) {
  const extension = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
  const input = `input${index}.${extension}`;
  await ffmpeg.writeFile(input, new Uint8Array(await file.arrayBuffer()));
  const info = await probe(input);
  if (!info.video) throw new Error(`"${file.name}" has no readable video`);

  const { w, h, video, audio } = PRESETS[$("preset").value];
  const mute = $("mute").checked;
  const silent = !mute && !info.audio;
  const args = ["-i", input];
  if (silent) args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
  args.push("-map", "0:v:0");
  if (!mute) args.push("-map", silent ? "1:a:0" : "0:a:0");
  args.push(
    "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryfast", ...video
  );
  if (mute) args.push("-an");
  else args.push("-c:a", "aac", "-b:a", audio, "-ar", "44100", "-ac", "2");
  if (silent) args.push(...(info.seconds ? ["-t", String(info.seconds)] : ["-shortest"]));
  args.push("-movflags", "+faststart", output);

  onLog = line => {
    const time = line.match(/time=(\d+):(\d+):([\d.]+)/);
    if (!time || !info.seconds) return;
    const done = time[1] * 3600 + time[2] * 60 + Number(time[3]);
    $("bar").value = (index + Math.min(done / info.seconds, 1)) / queue.length;
  };
  await run(args);
  onLog = null;
  await ffmpeg.deleteFile(input);
}

async function addResult(path, name) {
  const data = await ffmpeg.readFile(path);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "video/mp4" }));
  link.download = name;
  link.textContent = `Download ${name} (${(data.length / 1048576).toFixed(1)} MB)`;
  const item = document.createElement("li");
  item.append(link);
  $("results").append(item);
  await ffmpeg.deleteFile(path);
}

function clearResults() {
  $("results").querySelectorAll("a").forEach(a => URL.revokeObjectURL(a.href));
  $("results").replaceChildren();
}

async function start() {
  const merge = $("mode").value === "merge";
  busy = true;
  cancelled = false;
  logLines = [];
  $("bar").value = 0;
  clearResults();
  refresh();
  try {
    const parts = [];
    for (let i = 0; i < queue.length; i++) {
      $("message").textContent = `Processing clip ${i + 1} of ${queue.length}`;
      const output = `part${i}.mp4`;
      await convert(queue[i], i, output);
      if (merge) parts.push(output);
      else await addResult(output, `${queue[i].name.replace(/\.[^.]+$/, "")}_aura.mp4`);
    }
    if (merge) {
      $("message").textContent = "Joining clips";
      await ffmpeg.writeFile("list.txt", parts.map(p => `file '${p}'`).join("\n"));
      await run(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "-movflags", "+faststart", "joined.mp4"]);
      await addResult("joined.mp4", "Aura_Stitch_Result.mp4");
    }
    $("message").textContent = "Done. Your download is below.";
  } catch (err) {
    console.error(err);
    $("message").textContent = cancelled ? "Cancelled." : `Stopped: ${err.message || err}. See the technical log.`;
  }
  onLog = null;
  ffmpeg.terminate();
  busy = false;
  await loadEngine();
}

const picker = $("fileInput");
const zone = $("dropZone");
zone.onclick = () => { if (!busy) picker.click(); };
zone.onkeydown = e => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    zone.click();
  }
};
picker.onchange = () => { addFiles(picker.files); picker.value = ""; };
window.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("over"); });
window.addEventListener("dragleave", e => { if (!e.relatedTarget) zone.classList.remove("over"); });
window.addEventListener("drop", e => {
  e.preventDefault();
  zone.classList.remove("over");
  addFiles(e.dataTransfer.files);
});
$("clearBtn").onclick = () => { queue = []; clearResults(); $("message").textContent = ""; refresh(); };
$("mode").onchange = refresh;
$("startBtn").onclick = start;
$("cancelBtn").onclick = () => { cancelled = true; ffmpeg.terminate(); };

loadEngine();
