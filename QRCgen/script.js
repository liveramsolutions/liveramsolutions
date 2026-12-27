let currentMode = "url";

const tabButtons = document.querySelectorAll(".tab-btn");
const panels = {
  url: document.getElementById("panel-url"),
  wifi: document.getElementById("panel-wifi"),
  text: document.getElementById("panel-text"),
  vcard: document.getElementById("panel-vcard")
};

// Inputs
const urlInput = document.getElementById("qr-url");
const wifiSsid = document.getElementById("wifi-ssid");
const wifiPass = document.getElementById("wifi-pass");
const wifiEnc = document.getElementById("wifi-enc");
const wifiHidden = document.getElementById("wifi-hidden");
const textInput = document.getElementById("qr-text");
const vcFirst = document.getElementById("vc-first");
const vcLast = document.getElementById("vc-last");
const vcPhone = document.getElementById("vc-phone");
const vcEmail = document.getElementById("vc-email");
const vcOrg = document.getElementById("vc-org");

// Style & Actions
const fgColorInput = document.getElementById("fg-color");
const bgColorInput = document.getElementById("bg-color");
const fgHex = document.getElementById("fg-hex");
const bgHex = document.getElementById("bg-hex");
const eccSelect = document.getElementById("ecc-level");
const canvas = document.getElementById("qr-canvas");
const wifiCaption = document.getElementById("wifi-card-caption");
const payloadPreview = document.getElementById("payload-preview");
const downloadBtn = document.getElementById("download-png-btn");
const copyBtn = document.getElementById("copy-img-btn");

const printBtn = document.getElementById("print-btn");
const qrError = document.getElementById("qr-error");

function escapeWifiValue(str) {
  return str.replace(/([\\;,:"])/g, "\\$1");
}

function escapeVcardValue(str) {
  return str.replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
}

function buildPayload() {
  if (currentMode === "url") {
    const val = urlInput.value.trim();
    return val || "https://example.com.au";
  }

  if (currentMode === "wifi") {
    const ssid = escapeWifiValue(wifiSsid.value.trim() || "Guest_WiFi");
    const enc = wifiEnc.value;
    const pass = enc === "nopass" ? "" : escapeWifiValue(wifiPass.value);
    const hidden = wifiHidden.checked ? "true" : "false";
    return `WIFI:T:${enc};S:${ssid};P:${pass};H:${hidden};;`;
  }

  if (currentMode === "text") {
    return textInput.value.trim() || "Hello from Australia!";
  }

  if (currentMode === "vcard") {
    const first = escapeVcardValue(vcFirst.value.trim() || "Alex");
    const last = escapeVcardValue(vcLast.value.trim() || "Taylor");
    const phone = escapeVcardValue(vcPhone.value.trim());
    const email = escapeVcardValue(vcEmail.value.trim());
    const org = escapeVcardValue(vcOrg.value.trim());

    return [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `N:${last};${first};;;`,
      `FN:${first} ${last}`,
      org ? `ORG:${org}` : "",
      phone ? `TEL;TYPE=CELL:${phone}` : "",
      email ? `EMAIL:${email}` : "",
      "END:VCARD"
    ]
      .filter(Boolean)
      .join("\n");
  }

  return "https://example.com.au";
}

function renderQRCode() {
  const payload = buildPayload();
  const dark = fgColorInput.value;
  const light = bgColorInput.value;
  const errorCorrectionLevel = eccSelect.value;

  fgHex.textContent = dark.toUpperCase();
  bgHex.textContent = light.toUpperCase();
  payloadPreview.textContent = payload.replace(/\n/g, " • ");

  if (currentMode === "wifi" && wifiSsid.value.trim()) {
    wifiCaption.textContent = `Scan to join "${wifiSsid.value.trim()}"`;
    wifiCaption.classList.remove("hidden");
  } else {
    wifiCaption.classList.add("hidden");
  }

  QRCode.toCanvas(
    canvas,
    payload,
    {
      width: 520,
      margin: 2,
      errorCorrectionLevel,
      color: { dark, light }
    },
    (err) => {
      const failed = Boolean(err);
      canvas.classList.toggle("hidden", failed);
      qrError.classList.toggle("hidden", !failed);
      if (failed) wifiCaption.classList.add("hidden");
      [downloadBtn, copyBtn, printBtn].forEach((b) => (b.disabled = failed));
    }
  );
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentMode = btn.dataset.mode;
    tabButtons.forEach((b) => {
      const isSelected = b === btn;
      b.classList.toggle("active", isSelected);
      b.setAttribute("aria-selected", String(isSelected));
    });

    Object.entries(panels).forEach(([key, panel]) => {
      panel.classList.toggle("hidden", key !== currentMode);
    });

    renderQRCode();
  });
});

document.querySelectorAll("input, textarea, select").forEach((el) => {
  el.addEventListener("input", renderQRCode);
  el.addEventListener("change", renderQRCode);
});

downloadBtn.addEventListener("click", () => {
  const exportCanvas = document.createElement("canvas");
  QRCode.toCanvas(
    exportCanvas,
    buildPayload(),
    {
      width: 1024,
      margin: 3,
      errorCorrectionLevel: eccSelect.value,
      color: {
        dark: fgColorInput.value,
        light: bgColorInput.value
      }
    },
    (err) => {
      if (err) return;
      const link = document.createElement("a");
      link.download = `qr-code-${currentMode}.png`;
      link.href = exportCanvas.toDataURL("image/png");
      link.click();
    }
  );
});

printBtn.addEventListener("click", () => window.print());

window.addEventListener("beforeprint", () => {
  QRCode.toCanvas(canvas, buildPayload(), {
    width: 1024,
    margin: 4,
    errorCorrectionLevel: eccSelect.value,
    color: { dark: fgColorInput.value, light: bgColorInput.value }
  });
});

window.addEventListener("afterprint", renderQRCode);

copyBtn.addEventListener("click", () => {
  canvas.toBlob(async (blob) => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      const orig = copyBtn.textContent;
      copyBtn.textContent = "Copied to Clipboard!";
      setTimeout(() => {
        copyBtn.textContent = orig;
      }, 1600);
    } catch {
      alert("Clipboard image copy is not supported in this browser. Use Download PNG instead.");
    }
  });
});

renderQRCode();
