const STORAGE_KEY = 'saas_audit_data';

const defaultData = [
    { name: 'Streaming Platform', cost: 18.99, cycle: 'monthly', status: '0.99' },
    { name: 'Gym Membership', cost: 75.00, cycle: 'monthly', status: '0.25' },
    { name: 'Forgotten App Trial', cost: 49.00, cycle: 'yearly', status: '0.05' }
];

const cycles = [['weekly', 'Weekly', 52], ['monthly', 'Monthly', 12], ['yearly', 'Yearly', 1]];

const usageLevels = [
    ['0.99', 'Daily (99%)'],
    ['0.75', 'Weekly (75%)'],
    ['0.50', 'Occasionally (50%)'],
    ['0.25', 'Monthly (25%)'],
    ['0.05', 'Rarely (5%)'],
    ['0.00', 'Never (0%)']
];

let subscriptions = [];

function cleanItem(item) {
    const source = item && typeof item === 'object' ? item : {};
    return {
        name: String(source.name ?? ''),
        cost: Math.max(0, parseFloat(source.cost) || 0),
        cycle: cycles.some(c => c[0] === source.cycle) ? source.cycle : 'monthly',
        status: usageLevels.some(u => u[0] === source.status) ? source.status : '0.99'
    };
}

function init() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
        subscriptions = (Array.isArray(stored) ? stored : defaultData).map(cleanItem);
    } catch (e) {
        subscriptions = defaultData.map(cleanItem);
    }
    const helpDialog = document.getElementById('helpDialog');
    document.getElementById('helpButton').addEventListener('click', () => helpDialog.showModal());
    helpDialog.addEventListener('click', event => {
        const box = helpDialog.getBoundingClientRect();
        const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
        if (event.target === helpDialog && outside) helpDialog.close();
    });
    document.getElementById('addButton').addEventListener('click', addNewRow);
    document.getElementById('saveButton').addEventListener('click', saveFile);
    document.getElementById('loadButton').addEventListener('click', () => document.getElementById('fileInput').click());
    document.getElementById('fileInput').addEventListener('change', loadFile);
    renderTable();
}

function addCell(row, label, element) {
    const cell = row.insertCell();
    cell.dataset.label = label;
    cell.appendChild(element);
    return element;
}

function createSelect(options, selected) {
    const select = document.createElement('select');
    options.forEach(([value, text]) => select.add(new Option(text, value, false, value === selected)));
    return select;
}

function renderTable() {
    const tbody = document.getElementById('subscriptionRows');
    tbody.innerHTML = '';

    subscriptions.forEach((sub, index) => {
        const row = tbody.insertRow();

        const name = addCell(row, 'Name', document.createElement('input'));
        name.type = 'text';
        name.value = sub.name;
        name.placeholder = 'e.g. Netflix';
        name.addEventListener('input', () => updateItem(index, 'name', name.value));

        const cost = addCell(row, 'Cost ($)', document.createElement('input'));
        cost.type = 'number';
        cost.step = '0.01';
        cost.min = '0';
        cost.value = sub.cost;
        cost.addEventListener('input', () => updateItem(index, 'cost', Math.max(0, parseFloat(cost.value) || 0)));

        const cycle = addCell(row, 'Billing cycle', createSelect(cycles, sub.cycle));
        cycle.addEventListener('change', () => updateItem(index, 'cycle', cycle.value));

        const status = addCell(row, 'Usage', createSelect(usageLevels, sub.status));
        status.addEventListener('change', () => updateItem(index, 'status', status.value));

        const remove = addCell(row, '', document.createElement('button'));
        remove.className = 'btn btn-danger';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => deleteRow(index));
    });

    calculateMetrics();
}

function addNewRow() {
    subscriptions.push({ name: '', cost: 0, cycle: 'monthly', status: '0.99' });
    renderTable();
    document.querySelector('#subscriptionRows tr:last-child input').focus();
}

function deleteRow(index) {
    subscriptions.splice(index, 1);
    renderTable();
}

function updateItem(index, key, value) {
    subscriptions[index][key] = value;
    calculateMetrics();
}

function showAmount(id, annual) {
    const element = document.getElementById(id);
    element.textContent = `$${annual.toFixed(2)}`;
    const monthly = document.createElement('span');
    monthly.className = 'stat-sub';
    monthly.textContent = `$${(annual / 12).toFixed(2)} / mo`;
    element.appendChild(monthly);
}

function calculateMetrics() {
    let total = 0;
    let value = 0;

    subscriptions.forEach(sub => {
        const annual = sub.cost * cycles.find(c => c[0] === sub.cycle)[2];
        total += annual;
        value += annual * parseFloat(sub.status);
    });

    showAmount('totalCost', total);
    showAmount('activeValue', value);
    showAmount('financialWaste', total - value);

    const valPct = total > 0 ? Math.round((value / total) * 100) : 0;
    const wstPct = total > 0 ? 100 - valPct : 0;
    document.documentElement.style.setProperty('--value-perc', `${valPct}%`);
    document.documentElement.style.setProperty('--waste-perc', `${wstPct}%`);
    document.getElementById('valPct').textContent = `${valPct}%`;
    document.getElementById('wstPct').textContent = `${wstPct}%`;

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
    } catch (e) {}
}

function saveFile() {
    const blob = new Blob([JSON.stringify(subscriptions, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'My Subscription Audit.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function loadFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (!Array.isArray(parsed)) throw new Error();
            subscriptions = parsed.map(cleanItem);
            renderTable();
        } catch (e) {
            alert("That file couldn't be loaded. Choose a file made with the Save button.");
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

init();
