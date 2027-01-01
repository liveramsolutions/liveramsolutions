let chartInstance = null;

function calculate() {
    const num = id => Math.max(0, parseFloat(document.getElementById(id).value) || 0);
    const p = num('loanAmount');
    const r = num('rate');
    const rFut = num('futureRate');
    const y = Math.min(50, Math.floor(num('years')));
    const f = parseInt(document.getElementById('freq').value);
    const extra = num('extra');
    const checkYear = num('checkYear');

    document.getElementById('outFreqLabel').innerText =
        `per ${f === 12 ? 'month' : 'fortnight'}`;

    if (p <= 0 || y < 1) {
        ['outPay', 'outFuturePay', 'outFutureDiff', 'outInterestSaved', 'outTimeSaved', 'outTotalInterest', 'outTotalCost', 'outBalance']
            .forEach(id => document.getElementById(id).innerText = '—');
        if (chartInstance) chartInstance.destroy();
        chartInstance = null;
        return;
    }

    const n = y * f;
    const checkPeriods = Math.min(n, Math.floor(checkYear * f));

    const i = r > 0 ? (r / 100) / f : 0;
    const iFut = rFut > 0 ? (rFut / 100) / f : 0;

    const basePayment = i > 0
        ? p * (i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1)
        : p / n;

    const futurePayment = iFut > 0
        ? p * (iFut * Math.pow(1 + iFut, n)) / (Math.pow(1 + iFut, n) - 1)
        : p / n;

    let balStd = p, balExt = p, balFut = p;
    let balanceAtPoint = p;
    let balanceAtPointExt = p;
    let totalIntStd = 0;
    let totalIntExt = 0;

    const stdPoints = [p];
    const extPoints = [p];
    const futPoints = [p];

    for (let j = 0; j < n; j++) {

        let intStd = balStd * i;
        let prinStd = basePayment - intStd;
        if (prinStd < 0) prinStd = 0;
        balStd -= prinStd;
        totalIntStd += intStd;
        stdPoints.push(Math.max(0, balStd));

        if (j + 1 === checkPeriods) {
            balanceAtPoint = Math.max(0, balStd);
        }

        let intFut = balFut * iFut;
        let prinFut = futurePayment - intFut;
        if (prinFut < 0) prinFut = 0;
        balFut -= prinFut;
        futPoints.push(Math.max(0, balFut));

        if (balExt > 0) {
            let intExt = balExt * i;
            let payment = basePayment + extra;
            let prinExt = payment - intExt;
            if (prinExt < 0) prinExt = 0;
            if (prinExt > balExt) prinExt = balExt;
            balExt -= prinExt;
            totalIntExt += intExt;
            extPoints.push(Math.max(0, balExt));
        }

        if (j + 1 === checkPeriods) {
            balanceAtPointExt = Math.max(0, balExt);
        }
    }

    const fmt = v => new Intl.NumberFormat('en-AU', {
        style: 'currency',
        currency: 'AUD',
        maximumFractionDigits: 0
    }).format(v);

    const displayedInterest = extra > 0 ? totalIntExt : totalIntStd;
    const displayedBalance = extra > 0 ? balanceAtPointExt : balanceAtPoint;

    document.getElementById('outPay').innerText = fmt(basePayment);

    document.getElementById('outFuturePay').innerText = fmt(futurePayment);

    document.getElementById('outFutureDiff').innerText =
        `${fmt(Math.abs(futurePayment - basePayment))} ${futurePayment < basePayment ? 'less' : 'more'}`;

    document.getElementById('outInterestSaved').innerText =
        fmt(Math.max(0, totalIntStd - totalIntExt));

    const savedPeriods = stdPoints.length - extPoints.length;
    const savedMonths = Math.round(savedPeriods * (12 / f));

    document.getElementById('outTimeSaved').innerText =
        `${Math.floor(savedMonths / 12)}y ${savedMonths % 12}m`;

    document.getElementById('outTotalInterest').innerText =
        fmt(displayedInterest);

    document.getElementById('outTotalCost').innerText =
        fmt(p + displayedInterest);

    document.getElementById('outBalance').innerText =
        fmt(displayedBalance);

    renderChart(stdPoints, extPoints, futPoints, f);
}

function renderChart(std, ext, fut, f) {
    const ctx = document.getElementById('loanChart').getContext('2d');

    if (chartInstance) chartInstance.destroy();

    const labels = Array.from(
        { length: Math.max(std.length, fut.length) },
        (_, i) => (i / f).toFixed(1)
    );

    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'With Extra',
                    data: ext,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0
                },
                {
                    label: 'Standard',
                    data: std,
                    borderColor: '#2563eb',
                    fill: false,
                    tension: 0.4,
                    pointRadius: 0
                },
                {
                    label: 'Other Rate',
                    data: fut,
                    borderColor: '#ef4444',
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.4,
                    pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 12
                    }
                }
            },
            scales: {
                y: {
                    ticks: {
                        callback: v => '$' + v / 1000 + 'k'
                    },
                    grid: {
                        color: '#f1f5f9'
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        autoSkip: true,
                        maxTicksLimit: 8,
                        maxRotation: 0
                    },
                    title: {
                        display: true,
                        text: 'Years'
                    }
                }
            }
        }
    });
}

window.onload = calculate;

function downloadCSV() {
    if (!chartInstance) return;

    const f = parseInt(document.getElementById('freq').value);
    const [ext, std, fut] = chartInstance.data.datasets.map(d => d.data);
    const money = v => (v || 0).toFixed(2);

    let csv = "Period,Year,Standard,Extra,Other Rate\n";

    chartInstance.data.labels.forEach((_, i) => {
        csv += `${i},${(i / f).toFixed(3)},${money(std[i])},${money(ext[i])},${money(fut[i])}\n`;
    });

    const b = new Blob([csv], {
        type: 'text/csv'
    });

    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'Mortgage_Analysis.csv';
    a.click();
}

function resetCalculator() {
    document.getElementById('loanAmount').value = 650000;
    document.getElementById('rate').value = 6.90;
    document.getElementById('futureRate').value = 7.10;
    document.getElementById('extra').value = 0;
    document.getElementById('years').value = 30;
    document.getElementById('freq').value = 12;
    document.getElementById('checkYear').value = 5;

    calculate();
}