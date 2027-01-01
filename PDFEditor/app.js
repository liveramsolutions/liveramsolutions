const $ = (id) => document.getElementById(id);
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const view = $("view"),
  pageEl = $("page"),
  layer = $("layer");
const colours = {
  redact: "#000000",
  white: "#ffffff",
  highlight: "#ffe600",
  text: "#000000",
};
const families = {
  Helvetica: "Arial, Helvetica, sans-serif",
  Times: '"Times New Roman", serif',
  Courier: '"Courier New", monospace',
  Arial: "Arial, sans-serif",
  Verdana: "Verdana, sans-serif",
  "Trebuchet MS": '"Trebuchet MS", sans-serif',
  Georgia: "Georgia, serif",
  Garamond: "Garamond, serif",
  Impact: "Impact, sans-serif",
  "Comic Sans MS": '"Comic Sans MS", cursive',
  Handwriting: '"Segoe Script", "Bradley Hand", cursive',
};
let doc,
  bytes,
  name = "document.pdf",
  current = 0,
  zoom = 1,
  fitting = true,
  size = { w: 1, h: 1 };
let edits = {},
  undos = [],
  redos = [],
  sel = null,
  tool = "select",
  drag = null,
  dirty = false,
  job = 0,
  loads = 0,
  sign = null,
  fresh = null;
const sigs = [];
const measure = document.createElement("canvas").getContext("2d");
const status = (t) => ($("status").textContent = t);
const items = (i = current) => (edits[i] ||= []);
const selected = () => items().find((o) => o.id === sel);
const snap = () => JSON.stringify(edits);
const fontOf = (o) => `${o.bold ? "bold " : ""}${o.size}px ${families[o.font]}`;

function commit(before) {
  if (before === snap()) return;
  undos.push(before);
  redos = [];
  dirty = true;
}
function mutate(fn) {
  const before = snap();
  fn();
  commit(before);
  draw();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(snap());
  edits = JSON.parse(from.pop());
  sel = null;
  dirty = true;
  draw();
}
function fitText(o) {
  measure.font = fontOf(o);
  const lines = o.text.split("\n");
  o.w = Math.max(o.w, ...lines.map((l) => measure.measureText(l).width + 4));
  o.h = lines.length * o.size * 1.2;
}

async function load(file) {
  if (!file) return;
  if (dirty && !confirm("Discard unsaved changes?")) return;
  try {
    status("Opening…");
    const data = new Uint8Array(await file.arrayBuffer());
    const task = pdfjsLib.getDocument({
      data: data.slice(),
      isEvalSupported: false,
    });
    task.onPassword = (update, reason) => {
      const pw = prompt(
        reason === 2
          ? "Wrong password, try again"
          : "This PDF needs a password",
      );
      if (pw === null) task.destroy();
      else update(pw);
    };
    const next = await task.promise;
    doc = next;
    bytes = data;
    name = file.name;
    edits = {};
    undos = [];
    redos = [];
    sel = null;
    current = 0;
    dirty = false;
    fitting = true;
    $("empty").hidden = true;
    pageEl.hidden = false;
    $("save").disabled = false;
    await show();
    thumbs(++loads);
    status(`${name}: ${doc.numPages} page(s)`);
  } catch (e) {
    status("Could not open this file. It may be damaged, locked or not a PDF.");
  }
}

async function thumbs(id) {
  $("thumbs").replaceChildren();
  for (let i = 0; i < doc.numPages && id === loads; i++) {
    const page = await doc.getPage(i + 1);
    const vp = page.getViewport({
      scale: 110 / page.getViewport({ scale: 1 }).width,
    });
    const c = Object.assign(document.createElement("canvas"), {
      width: vp.width,
      height: vp.height,
    });
    c.className = i === current ? "on" : "";
    c.onclick = () => {
      document.activeElement.blur();
      current = i;
      sel = null;
      [...$("thumbs").children].forEach((t, n) =>
        t.classList.toggle("on", n === i),
      );
      show();
    };
    if (id !== loads) return;
    $("thumbs").append(c);
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp })
      .promise;
  }
}

async function show() {
  const id = ++job;
  const page = await doc.getPage(current + 1);
  const base = page.getViewport({ scale: 1 });
  if (id !== job) return;
  size = { w: base.width, h: base.height };
  if (fitting) zoom = (view.clientWidth - 30) / size.w;
  pageEl.style.width = size.w * zoom + "px";
  pageEl.style.height = size.h * zoom + "px";
  draw();
  const vp = page.getViewport({ scale: Math.min(zoom * devicePixelRatio, 5) });
  const c = Object.assign(document.createElement("canvas"), {
    width: vp.width,
    height: vp.height,
  });
  await page.render({ canvasContext: c.getContext("2d"), viewport: vp })
    .promise;
  if (id !== job) return;
  pageEl.querySelector(":scope > canvas")?.remove();
  pageEl.prepend(c);
}

function draw() {
  layer.replaceChildren();
  layer.className = tool === "select" ? "" : "draw";
  $("undo").disabled = !undos.length;
  $("redo").disabled = !redos.length;
  $("dup").disabled = $("del").disabled = !selected();
  if (!doc) return;
  for (const o of items()) {
    const el = document.createElement("div");
    el.className = "item" + (o.id === sel ? " sel" : "");
    el.dataset.id = o.id;
    Object.assign(el.style, {
      left: o.x * zoom + "px",
      top: o.y * zoom + "px",
      width: o.w * zoom + "px",
      height: o.h * zoom + "px",
    });
    if (o.type === "text") {
      const ta = document.createElement("textarea");
      ta.value = o.text;
      ta.wrap = "off";
      ta.readOnly = true;
      Object.assign(ta.style, {
        color: o.color,
        textAlign: o.align,
        font: fontOf({ ...o, size: o.size * zoom }),
        lineHeight: 1.2,
      });
      let before;
      ta.onfocus = () => {
        before = fresh ?? snap();
        fresh = null;
      };
      ta.oninput = () => {
        o.text = ta.value;
        fitText(o);
        el.style.width = o.w * zoom + "px";
        el.style.height = o.h * zoom + "px";
      };
      ta.onblur = () => {
        ta.readOnly = true;
        if (!o.text.trim()) edits[current] = items().filter((x) => x !== o);
        commit(before);
        setTimeout(draw);
      };
      el.append(ta);
    } else if (o.type === "sign") {
      el.append(Object.assign(new Image(), { src: sigs[o.sig].src }));
    } else {
      el.style.background = o.color;
      if (o.type === "highlight") {
        el.style.opacity = 0.3;
        el.style.mixBlendMode = "multiply";
      }
    }
    if (o.id === sel)
      for (const h of ["nw", "ne", "sw", "se"])
        el.append(
          Object.assign(document.createElement("div"), {
            className: "handle " + h,
          }),
        );
    layer.append(el);
  }
  const o = selected();
  if (o) {
    $("color").value = o.color || "#000000";
    if (o.type === "text") {
      $("size").value = o.size;
      $("font").value = o.font;
      $("bold").checked = o.bold;
      $("align").value = o.align;
    }
  }
}

const point = (e) => {
  const r = layer.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(size.w, (e.clientX - r.left) / zoom)),
    y: Math.max(0, Math.min(size.h, (e.clientY - r.top) / zoom)),
  };
};

layer.onpointerdown = (e) => {
  if (e.target.matches("textarea:focus")) return;
  e.preventDefault();
  document.activeElement.blur();
  const p = point(e),
    el = e.target.closest(".item"),
    id = el && +el.dataset.id;
  const handle = e.target.classList.contains("handle") && e.target.classList[1];
  const before = snap();
  if (handle || (el && (tool === "select" || id === sel))) {
    const again = id === sel;
    sel = id;
    drag = { mode: handle || "move", p, o: { ...selected() }, before, again };
  } else if (tool === "select") {
    sel = null;
  } else {
    const o = {
      id: Date.now(),
      type: tool,
      x: p.x,
      y: p.y,
      w: 0,
      h: 0,
      color: colours[tool],
    };
    if (tool === "text")
      Object.assign(o, {
        text: "",
        size: 14,
        font: "Helvetica",
        bold: false,
        align: "left",
        w: 120,
        h: 17,
      });
    if (tool === "sign") {
      if (sign === null) return openPad();
      const img = sigs[sign];
      Object.assign(o, {
        sig: sign,
        w: 160,
        h: (160 * img.height) / img.width,
      });
    }
    items().push(o);
    sel = o.id;
    drag = {
      mode: ["text", "sign"].includes(tool) ? "place" : "create",
      p,
      o: { ...o },
      before,
    };
  }
  layer.setPointerCapture(e.pointerId);
  draw();
};

layer.onpointermove = (e) => {
  const o = drag && selected();
  if (!o || drag.mode === "place") return;
  const p = point(e),
    s = drag.o,
    dx = p.x - drag.p.x,
    dy = p.y - drag.p.y;
  if (Math.hypot(dx, dy) * zoom > 3) drag.moved = true;
  if (!drag.moved) return;
  if (drag.mode === "move") {
    o.x = s.x + dx;
    o.y = s.y + dy;
  } else if (drag.mode === "create") {
    o.x = Math.min(p.x, s.x);
    o.y = Math.min(p.y, s.y);
    o.w = Math.abs(dx);
    o.h = Math.abs(dy);
  } else {
    const left = drag.mode.includes("w"),
      top = drag.mode.includes("n");
    o.w = Math.max(8, s.w + (left ? -dx : dx));
    o.h = Math.max(8, s.h + (top ? -dy : dy));
    if (o.type === "sign") o.h = (o.w * s.h) / s.w;
    if (o.type === "text") {
      o.h = s.h;
      fitText(o);
    }
    if (left) o.x = s.x + s.w - o.w;
    if (top) o.y = s.y + s.h - o.h;
  }
  draw();
};

layer.onpointerup = layer.onpointercancel = () => {
  if (!drag) return;
  const o = selected(),
    d = drag;
  drag = null;
  if (d.mode === "create" && (o.w < 3 || o.h < 3)) {
    edits[current] = items().filter((x) => x !== o);
    sel = null;
  }
  const typing =
    o?.type === "text" &&
    (d.mode === "place" || (d.mode === "move" && d.again && !d.moved));
  if (d.mode !== "place" || o.type !== "text") commit(d.before);
  draw();
  if (typing) {
    const ta = layer.querySelector(`[data-id="${o.id}"] textarea`);
    ta.readOnly = false;
    if (d.mode === "place") fresh = d.before;
    ta.focus();
  }
};

function setTool(t) {
  document.activeElement.blur();
  tool = t;
  sel = null;
  document
    .querySelectorAll("[data-tool]")
    .forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
  draw();
}
document.querySelectorAll("[data-tool]").forEach(
  (b) =>
    (b.onclick = () => {
      setTool(b.dataset.tool);
      if (b.dataset.tool === "sign" && sign === null) openPad();
    }),
);

for (const key of ["color", "size", "font", "bold", "align"])
  $(key).onchange = (e) =>
    mutate(() => {
      const o = selected();
      if (!o) {
        if (key === "color" && colours[tool]) colours[tool] = e.target.value;
        return;
      }
      o[key] =
        key === "bold"
          ? e.target.checked
          : key === "size"
            ? Math.min(96, Math.max(6, +e.target.value || 14))
            : e.target.value;
      if (o.type === "text") fitText(o);
    });
const remove = () =>
  mutate(() => {
    edits[current] = items().filter((o) => o.id !== sel);
    sel = null;
  });
const duplicate = () =>
  mutate(() => {
    const o = selected();
    if (!o) return;
    sel = Date.now();
    items().push({ ...o, id: sel, x: o.x + 12, y: o.y + 12 });
  });
document.querySelectorAll("[data-c]").forEach(
  (b) =>
    (b.onclick = () => {
      colours.highlight = b.dataset.c;
      const o = selected();
      if (o?.type === "highlight") mutate(() => (o.color = b.dataset.c));
      else setTool("highlight");
    }),
);
$("del").onclick = remove;
$("dup").onclick = duplicate;
$("undo").onclick = () => travel(undos, redos);
$("redo").onclick = () => travel(redos, undos);

const rezoom = (z) => {
  if (!doc) return;
  document.activeElement.blur();
  fitting = !z;
  if (z) zoom = Math.min(4, Math.max(0.25, z));
  show();
};
$("zoomIn").onclick = () => rezoom(zoom * 1.25);
$("zoomOut").onclick = () => rezoom(zoom / 1.25);
$("fit").onclick = () => rezoom(0);
let timer;
addEventListener("resize", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (doc && fitting && !document.activeElement.matches("textarea")) show();
  }, 200);
});

addEventListener("keydown", (e) => {
  if (e.target.matches("textarea,input,select") || $("pad").open) {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  const k = e.key.toLowerCase(),
    step = e.shiftKey ? 10 : 1;
  const arrows = {
    arrowleft: [-step, 0],
    arrowright: [step, 0],
    arrowup: [0, -step],
    arrowdown: [0, step],
  };
  if ((e.ctrlKey || e.metaKey) && ["z", "y", "d", "s"].includes(k)) {
    e.preventDefault();
    if (k === "d") duplicate();
    else if (k === "s") save();
    else if (k === "y" || e.shiftKey) travel(redos, undos);
    else travel(undos, redos);
  } else if ((k === "delete" || k === "backspace") && sel) remove();
  else if (arrows[k] && sel) {
    e.preventDefault();
    mutate(() => {
      const o = selected();
      o.x += arrows[k][0];
      o.y += arrows[k][1];
    });
  } else if (k === "escape") setTool("select");
});

const ink = $("ink"),
  pen = ink.getContext("2d");
let inked = false,
  writing = false;
const wipe = () => {
  pen.clearRect(0, 0, 600, 200);
  inked = false;
};
const inkPoint = (e) => {
  const r = ink.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * 600) / r.width,
    ((e.clientY - r.top) * 200) / r.height,
  ];
};
function openPad() {
  wipe();
  $("sigFile").value = "";
  $("pad").showModal();
}
ink.onpointerdown = (e) => {
  writing = true;
  ink.setPointerCapture(e.pointerId);
  pen.lineWidth = 3;
  pen.lineCap = pen.lineJoin = "round";
  pen.strokeStyle = "#0a1f66";
  pen.beginPath();
  pen.moveTo(...inkPoint(e));
};
ink.onpointermove = (e) => {
  if (writing) {
    pen.lineTo(...inkPoint(e));
    pen.stroke();
    inked = true;
  }
};
ink.onpointerup = ink.onpointercancel = () => (writing = false);
$("sigFile").onchange = async (e) => {
  if (!e.target.files[0]) return;
  const img = await createImageBitmap(e.target.files[0]);
  const s = Math.min(600 / img.width, 200 / img.height);
  wipe();
  pen.drawImage(
    img,
    (600 - img.width * s) / 2,
    (200 - img.height * s) / 2,
    img.width * s,
    img.height * s,
  );
  inked = true;
};
$("clear").onclick = wipe;
$("cancel").onclick = () => $("pad").close();
$("newSign").onclick = () => {
  setTool("sign");
  openPad();
};
$("use").onclick = async () => {
  if (!inked) return;
  const img = new Image();
  img.src = ink.toDataURL();
  await img.decode();
  sign = sigs.push(img) - 1;
  $("pad").close();
  status("Tap the page to place your signature");
};

function paint(ctx, o) {
  ctx.save();
  if (o.type === "sign") ctx.drawImage(sigs[o.sig], o.x, o.y, o.w, o.h);
  else if (o.type === "text") {
    ctx.font = fontOf(o);
    ctx.fillStyle = o.color;
    ctx.textAlign = o.align;
    const x = o.x + o.w * { left: 0, center: 0.5, right: 1 }[o.align];
    o.text
      .split("\n")
      .forEach((l, i) => ctx.fillText(l, x, o.y + o.size * (0.95 + i * 1.2)));
  } else {
    if (o.type === "highlight") {
      ctx.globalAlpha = 0.3;
      ctx.globalCompositeOperation = "multiply";
    }
    ctx.fillStyle = o.color;
    ctx.fillRect(o.x, o.y, o.w, o.h);
  }
  ctx.restore();
}

async function flatten(out, page, list) {
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({
    scale: Math.min(200 / 72, 4000 / Math.max(base.width, base.height)),
  });
  const c = Object.assign(document.createElement("canvas"), {
    width: vp.width,
    height: vp.height,
  });
  const ctx = c.getContext("2d");
  await page.render({ canvasContext: ctx, viewport: vp, intent: "print" })
    .promise;
  ctx.setTransform(vp.scale, 0, 0, vp.scale, 0, 0);
  list.forEach((o) => paint(ctx, o));
  const img = await out.embedJpg(c.toDataURL("image/jpeg", 0.92));
  out
    .addPage([base.width, base.height])
    .drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
}

async function stamp(out, target, vp, list) {
  const { rgb, degrees, StandardFonts: F, BlendMode } = PDFLib;
  const turn = degrees(vp.rotation);
  const at = (x, y) => {
    const [px, py] = vp.convertToPdfPoint(x, y);
    return { x: px, y: py, rotate: turn };
  };
  const colour = (h) =>
    rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
  const faces = {
    Helvetica: [F.Helvetica, F.HelveticaBold],
    Times: [F.TimesRoman, F.TimesRomanBold],
    Courier: [F.Courier, F.CourierBold],
  };
  for (const o of list) {
    const box = { ...at(o.x, o.y + o.h), width: o.w, height: o.h };
    if (o.type === "sign")
      target.drawImage(await out.embedPng(sigs[o.sig].src), box);
    else if (o.type === "text") {
      try {
        const font = await out.embedFont(faces[o.font][+o.bold]);
        const lines = o.text
          .split("\n")
          .map((l) => [l, font.widthOfTextAtSize(l, o.size)]);
        lines.forEach(([l, w], i) =>
          target.drawText(l, {
            ...at(
              o.x + (o.w - w) * { left: 0, center: 0.5, right: 1 }[o.align],
              o.y + o.size * (0.95 + i * 1.2),
            ),
            size: o.size,
            font,
            color: colour(o.color),
          }),
        );
      } catch {
        const c = Object.assign(document.createElement("canvas"), {
          width: o.w * 4,
          height: o.h * 4,
        });
        const ctx = c.getContext("2d");
        ctx.scale(4, 4);
        paint(ctx, { ...o, x: 0, y: 0 });
        target.drawImage(await out.embedPng(c.toDataURL()), box);
      }
    } else {
      const mark = o.type === "highlight";
      target.drawRectangle({
        ...box,
        color: colour(o.color),
        opacity: mark ? 0.3 : 1,
        blendMode: mark ? BlendMode.Multiply : BlendMode.Normal,
      });
    }
  }
}

async function save() {
  if (!doc || $("save").disabled) return;
  document.activeElement.blur();
  $("save").disabled = true;
  try {
    const out = await PDFLib.PDFDocument.create();
    let src = null;
    try {
      src = await PDFLib.PDFDocument.load(bytes.slice());
    } catch {}
    const redacting = Object.values(edits).some((l) =>
      l.some((o) => o.type === "redact"),
    );
    for (let i = 0; i < doc.numPages; i++) {
      status(`Saving page ${i + 1} of ${doc.numPages}…`);
      const page = await doc.getPage(i + 1),
        list = edits[i] || [];
      const flat =
        !src ||
        $("flat").checked ||
        list.some((o) => o.type === "redact") ||
        (redacting && (await page.getAnnotations()).length);
      if (flat) await flatten(out, page, list);
      else {
        const [copy] = await out.copyPages(src, [i]);
        out.addPage(copy);
        await stamp(out, copy, page.getViewport({ scale: 1 }), list);
      }
    }
    const url = URL.createObjectURL(
      new Blob([await out.save()], { type: "application/pdf" }),
    );
    Object.assign(document.createElement("a"), {
      href: url,
      download: name.replace(/\.pdf$/i, "") + "-edited.pdf",
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    dirty = false;
    status(
      src
        ? "Saved. Open the new file and check it before sharing."
        : "Saved as page images because this PDF is locked or unusual.",
    );
  } catch (e) {
    status("Save failed: " + e.message);
  }
  $("save").disabled = false;
}

$("open").onclick = () => $("file").click();
$("file").onchange = (e) => {
  load(e.target.files[0]);
  e.target.value = "";
};
$("save").onclick = save;
view.ondragover = (e) => {
  e.preventDefault();
  view.classList.add("drop");
};
view.ondragleave = () => view.classList.remove("drop");
view.ondrop = (e) => {
  e.preventDefault();
  view.classList.remove("drop");
  load(e.dataTransfer.files[0]);
};
addEventListener("beforeunload", (e) => {
  if (dirty) e.preventDefault();
});
draw();
