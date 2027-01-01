let liveShareRate = 0.0750; 
let liveHisaRate = 0.0450;
let shareAsOf = null;
let hisaAsOf = null;

const regionalProfiles = {
    vic: { supplyCharge: 441.65, baseSavingsFactor: 145, fitFactor: 18.25 },
    nsw: { supplyCharge: 511.00, baseSavingsFactor: 150, fitFactor: 21.90 },
    qld: { supplyCharge: 474.50, baseSavingsFactor: 165, fitFactor: 18.25 },
    sa:  { supplyCharge: 565.75, baseSavingsFactor: 160, fitFactor: 29.20 },
    wa:  { supplyCharge: 395.20, baseSavingsFactor: 170, fitFactor: 10.95 },
    tas: { supplyCharge: 410.10, baseSavingsFactor: 130, fitFactor: 32.85 }
};

function formatAsOf(dateString) {
    const date = new Date(dateString + 'T00:00:00');
    if (isNaN(date)) return null;
    return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function fetchLiveRates() {
    try {
        const res = await fetch('rates.json?t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
            const data = await res.json();
            if (data.share && data.share.rate > 0.01 && data.share.rate < 0.25) {
                liveShareRate = data.share.rate;
                shareAsOf = formatAsOf(data.share.asOf);
            }
            if (data.cash && data.cash.rate > 0 && data.cash.rate < 0.2) {
                liveHisaRate = data.cash.rate + 0.0015;
                hisaAsOf = formatAsOf(data.cash.asOf);
            }
        }
    } catch (e) { console.warn("Using default rates.", e); }

    document.getElementById('lblShare').innerText = (liveShareRate * 100).toFixed(2) + '%';
    document.getElementById('lblHisa').innerText = (liveHisaRate * 100).toFixed(2) + '%';
    document.getElementById('lblShareTag').innerText = shareAsOf ? '(as of ' + shareAsOf + ')' : '(Default)';
    document.getElementById('lblHisaTag').innerText = hisaAsOf ? '(as of ' + hisaAsOf + ')' : '(Default)';
    calculateMatrix();
}

function formatMoney(value) {
    const rounded = Math.round(value);
    return (rounded < 0 ? '-$' : '$') + Math.abs(rounded).toLocaleString();
}

function calculateMatrix() {
    const region = document.getElementById('regionSelect').value;
    const batterySize = parseFloat(document.getElementById('batterySize').value) || 0;
    let overrideCost = parseFloat(document.getElementById('batteryCost').value) || 0;
    const solarSize = parseFloat(document.getElementById('solarSize').value) || 0;
    const inverterSize = parseFloat(document.getElementById('inverterSize').value) || 0;
    const isGridConnected = document.getElementById('gridToggle').checked;
    const forfeitingFit = document.getElementById('fitToggle').checked;

    const initialCapital = overrideCost > 0 ? overrideCost : (batterySize * 1100);
    const profile = regionalProfiles[region];

    const hsaRate = liveHisaRate;
    const shareRate = liveShareRate;
    const powerEscalation = 0.05; 
    const supplyCharge = profile.supplyCharge;
    
    let solarBatteryRatio = solarSize > 0 ? Math.min(1.2, solarSize / batterySize) : 0.6;
    let inverterRatio = (inverterSize > 0 && solarSize > 0) ? Math.min(1.1, inverterSize / solarSize) : 0.8;
    let systemEfficiencyModifier = solarBatteryRatio * inverterRatio;
    
    let nightUsageCostPaidToGrid = batterySize * profile.baseSavingsFactor * systemEfficiencyModifier;
    let absoluteFitEarnings = batterySize * profile.fitFactor * (solarSize / 6.6);

    let tbody = document.querySelector('#matrixTable tbody');
    tbody.innerHTML = ''; 

    let remainingBatteryDebt = initialCapital;
    let runningHisaInvestment = initialCapital;
    let runningSharesInvestment = initialCapital;

    for (let year = 1; year <= 15; year++) {
        let currentYearGridBill = 0;
        if (isGridConnected) {
            currentYearGridBill += supplyCharge;
        }
        currentYearGridBill += (nightUsageCostPaidToGrid - absoluteFitEarnings);

        let batteryYearlySavings = nightUsageCostPaidToGrid;
        let batteryFitLoss = forfeitingFit ? absoluteFitEarnings : 0;
        let netBatteryAmortization = batteryYearlySavings - batteryFitLoss;
        
        if (isGridConnected) {
            netBatteryAmortization -= (supplyCharge * 0.1); 
        }
        remainingBatteryDebt -= netBatteryAmortization;

        let investmentAnnualDrain = nightUsageCostPaidToGrid - absoluteFitEarnings;
        if (isGridConnected) {
            investmentAnnualDrain += supplyCharge; 
        }

        runningHisaInvestment = (runningHisaInvestment * (1 + hsaRate)) - investmentAnnualDrain;
        runningSharesInvestment = (runningSharesInvestment * (1 + shareRate)) - investmentAnnualDrain;

        nightUsageCostPaidToGrid *= (1 + powerEscalation);
        absoluteFitEarnings *= (1 + powerEscalation);

        let row = document.createElement('tr');
        
        let cellYear = document.createElement('td');
        cellYear.innerText = 'Year ' + year;
        cellYear.style.fontWeight = '600';
        row.appendChild(cellYear);

        let cellBill = document.createElement('td');
        cellBill.className = 'text-right bill-column';
        if (currentYearGridBill < 0) {
            cellBill.innerText = '-$' + Math.abs(Math.round(currentYearGridBill)).toLocaleString() + ' Credit';
            cellBill.style.color = '#059669';
        } else {
            cellBill.innerText = '$' + Math.round(currentYearGridBill).toLocaleString();
            cellBill.style.color = '#475569';
        }
        row.appendChild(cellBill);

        let cellBattery = document.createElement('td');
        cellBattery.className = 'text-right';
        if (remainingBatteryDebt <= 0) {
            cellBattery.className += ' paid-off';
            cellBattery.innerText = 'FULLY PAID ($' + Math.abs(Math.round(remainingBatteryDebt)).toLocaleString() + ' Net Profit)';
        } else {
            cellBattery.className += ' owing';
            cellBattery.innerText = '$' + Math.round(remainingBatteryDebt).toLocaleString() + ' left';
        }
        row.appendChild(cellBattery);

        let cellHisa = document.createElement('td');
        cellHisa.className = 'text-right';
        cellHisa.innerText = formatMoney(runningHisaInvestment);
        if(runningHisaInvestment < 0) cellHisa.style.color = '#dc2626';
        row.appendChild(cellHisa);

        let cellShares = document.createElement('td');
        cellShares.className = 'text-right';
        cellShares.innerText = formatMoney(runningSharesInvestment);
        if(runningSharesInvestment < 0) cellShares.style.color = '#dc2626';
        row.appendChild(cellShares);

        tbody.appendChild(row);
    }
}

window.onload = () => {
    calculateMatrix();
    fetchLiveRates();
};
