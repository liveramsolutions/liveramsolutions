const CURRENCIES = {
  AUD: "Australian Dollar (AUD)",
  NZD: "New Zealand Dollar (NZD)",
  USD: "US Dollar (USD)",
  GBP: "British Pound (GBP)",
  EUR: "Euro (EUR)",
  JPY: "Japanese Yen (JPY)",
  IDR: "Indonesian Rupiah (IDR)",
  SGD: "Singapore Dollar (SGD)",
  THB: "Thai Baht (THB)",
  CAD: "Canadian Dollar (CAD)",
  CHF: "Swiss Franc (CHF)",
  CNY: "Chinese Yuan (CNY)",
  HKD: "Hong Kong Dollar (HKD)",
  INR: "Indian Rupee (INR)",
  KRW: "South Korean Won (KRW)",
  MYR: "Malaysian Ringgit (MYR)",
  PHP: "Philippine Peso (PHP)",
  SEK: "Swedish Krona (SEK)",
  ZAR: "South African Rand (ZAR)",
  FJD: "Fijian Dollar (FJD)",
  LKR: "Sri Lankan Rupee (LKR)",
  NOK: "Norwegian Krone (NOK)"
};

// Fallback mid-market rates relative to AUD if offline on first load
const FALLBACK_AUD_RATES = {
  AUD: 1,
  NZD: 1.1,
  USD: 0.65,
  GBP: 0.51,
  EUR: 0.6,
  JPY: 99.5,
  IDR: 10350,
  SGD: 0.87,
  THB: 22.4,
  CAD: 0.91,
  CHF: 0.57,
  CNY: 4.72,
  HKD: 5.06,
  INR: 54.8,
  KRW: 905,
  MYR: 2.89,
  PHP: 38.1,
  SEK: 7.05,
  ZAR: 11.8,
  FJD: 1.46,
  LKR: 200,
  NOK: 6.7
};

const CACHE_KEY = "au_currency_rates_v2";
const CACHE_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours

let ratesMap = { ...FALLBACK_AUD_RATES };
let rateDateLabel = "Offline fallback rates";

const fromAmountInput = document.getElementById("from-amount");
const toAmountInput = document.getElementById("to-amount");
const fromSelect = document.getElementById("from-currency");
const toSelect = document.getElementById("to-currency");
const fromBadge = document.getElementById("from-code-badge");
const toBadge = document.getElementById("to-code-badge");
const swapBtn = document.getElementById("swap-btn");
const unitRateText = document.getElementById("unit-rate-text");
const rateTimestamp = document.getElementById("rate-timestamp");
const refreshBtn = document.getElementById("refresh-btn");
const chipButtons = document.querySelectorAll(".chip-btn");
const cheatSheetTitle = document.getElementById("cheat-sheet-title");
const cheatSheetGrid = document.getElementById("cheat-sheet-grid");

function populateDropdowns() {
  Object.entries(CURRENCIES).forEach(([code, label]) => {
    fromSelect.add(new Option(label, code));
    toSelect.add(new Option(label, code));
  });
  fromSelect.value = "AUD";
  toSelect.value = "USD";
}

function getCrossRate(fromCode, toCode) {
  if (fromCode === toCode) return 1;
  const fromInAud = ratesMap[fromCode] || 1;
  const toInAud = ratesMap[toCode] || 1;
  return toInAud / fromInAud;
}

function formatSmartAmount(num, currencyCode) {
  if (!Number.isFinite(num)) return "";
  const zeroDecimalCurrencies = ["JPY", "IDR", "KRW"];
  const decimals = zeroDecimalCurrencies.includes(currencyCode) ? 0 : num >= 100 ? 2 : 4;
  return Number(num.toFixed(decimals)).toString();
}

function getSymbol(currencyCode) {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "narrowSymbol"
  })
    .formatToParts(0)
    .find((part) => part.type === "currency").value;
}

function formatDisplayCurrency(num, currencyCode) {
  const zeroDecimalCurrencies = ["JPY", "IDR", "KRW"];
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: zeroDecimalCurrencies.includes(currencyCode) ? 0 : 2
  }).format(num);
}

function updateConversion(direction = "forward") {
  const fromCode = fromSelect.value;
  const toCode = toSelect.value;
  const rate = getCrossRate(fromCode, toCode);

  fromBadge.textContent = fromCode;
  toBadge.textContent = toCode;
  document.getElementById("from-symbol").textContent = getSymbol(fromCode);
  document.getElementById("to-symbol").textContent = getSymbol(toCode);

  chipButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.target === toCode);
  });

  if (direction === "forward") {
    const amount = parseFloat(fromAmountInput.value);
    toAmountInput.value = Number.isNaN(amount) ? "" : formatSmartAmount(amount * rate, toCode);
  } else {
    const targetAmount = parseFloat(toAmountInput.value);
    fromAmountInput.value = Number.isNaN(targetAmount)
      ? ""
      : formatSmartAmount(targetAmount / rate, fromCode);
  }

  unitRateText.textContent = `${getSymbol(fromCode)}1 ${fromCode} = ${getSymbol(toCode)}${formatSmartAmount(rate, toCode)} ${toCode}`;
  rateTimestamp.textContent = rateDateLabel;

  renderCheatSheet(fromCode, toCode, rate);
}

function renderCheatSheet(fromCode, toCode, rate) {
  cheatSheetTitle.textContent = `Quick Reference: ${fromCode} to ${toCode}`;
  const tiers = [1, 5, 10, 20, 50, 100, 500, 1000];

  cheatSheetGrid.innerHTML = tiers
    .map(
      (amt) => `
      <div class="cheat-item">
        <span>${formatDisplayCurrency(amt, fromCode)}</span>
        <strong>${formatDisplayCurrency(amt * rate, toCode)}</strong>
      </div>
    `
    )
    .join("");
}

async function fetchLiveRates(forceRefresh = false) {
  if (!forceRefresh) {
    try {
      const cachedRaw = localStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (Date.now() - cached.savedAt < CACHE_TTL_MS && cached.rates) {
          ratesMap = { AUD: 1, ...cached.rates };
          rateDateLabel = `Cached mid-market rate (${cached.date})`;
          updateConversion("forward");
          return;
        }
      }
    } catch {
      // Ignore storage errors and fetch live
    }
  }

  refreshBtn.textContent = "Updating...";
  refreshBtn.disabled = true;

  try {
    const apiHost = "api." + "frankfurter.dev";
    const response = await fetch(`https://${apiHost}/v2/rates?base=AUD&quotes=${Object.keys(CURRENCIES).join(",")}`);
    if (!response.ok) throw new Error("Network response error");
    const rows = await response.json();
    const data = {
      date: rows.map((row) => row.date).sort().pop(),
      rates: Object.fromEntries(rows.map((row) => [row.quote, row.rate]))
    };

    ratesMap = { ...FALLBACK_AUD_RATES, ...data.rates, AUD: 1 };
    rateDateLabel = `Live rate updated (${data.date})`;

    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          date: data.date,
          rates: data.rates
        })
      );
    } catch {
      // Ignore quota errors
    }
  } catch {
    rateDateLabel = "Offline mode — using saved fallback rates";
  } finally {
    refreshBtn.textContent = "Refresh Rates";
    refreshBtn.disabled = false;
    updateConversion("forward");
  }
}

fromAmountInput.addEventListener("input", () => updateConversion("forward"));
toAmountInput.addEventListener("input", () => updateConversion("reverse"));
fromSelect.addEventListener("change", () => updateConversion("forward"));
toSelect.addEventListener("change", () => updateConversion("forward"));

swapBtn.addEventListener("click", () => {
  const temp = fromSelect.value;
  fromSelect.value = toSelect.value;
  toSelect.value = temp;
  updateConversion("forward");
});

chipButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.target;
    if (fromSelect.value === target) {
      fromSelect.value = toSelect.value;
    }
    toSelect.value = target;
    updateConversion("forward");
  });
});

refreshBtn.addEventListener("click", () => fetchLiveRates(true));

populateDropdowns();
updateConversion("forward");
fetchLiveRates(false);
