const $ = id => document.getElementById(id);
const STORE = 'landedCost';
const FIELDS = ['name', 'qty', 'cost', 'weight', 'len', 'wid', 'hei'];
const SETTINGS = ['freight', 'duty', 'tax', 'method'];
const METHODS = {
    value: { basis: i => i.qty * i.cost, hint: 'Split by each line’s share of purchase value.' },
    weight: { basis: i => i.qty * i.weight, hint: 'Split by share of total weight. Every item needs a weight.' },
    volume: { basis: i => i.qty * i.len * i.wid * i.hei, hint: 'Split by share of cubic size. Every item needs length, width and height.' },
    qty: { basis: i => i.qty, hint: 'Equal share for every unit received.' }
};
let items = [];
let editing = null;

const money = n => '$' + n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = id => Math.max(0, parseFloat($(id).value) || 0);

const hasData = {
    weight: i => i.weight > 0,
    volume: i => i.len > 0 && i.wid > 0 && i.hei > 0
};

function updateMethods() {
    let switched = false;
    for (const option of $('method').options) {
        const check = hasData[option.value];
        if (!check) continue;
        option.dataset.label ||= option.textContent;
        option.disabled = !items.every(check);
        option.textContent = option.dataset.label + (option.disabled ? ' – missing info' : '');
        if (option.disabled && option.selected) switched = true;
    }
    if (switched) $('method').value = 'value';
    return switched;
}

function details(item) {
    const parts = [];
    if (item.weight) parts.push(item.weight + ' kg');
    if (item.len || item.wid || item.hei) parts.push([item.len, item.wid, item.hei].map(v => v || '?').join(' × ') + ' cm');
    return parts.join(', ');
}

function calculate() {
    const method = METHODS[$('method').value];
    const freight = num('freight');
    const bases = items.map(method.basis);
    const totalBasis = bases.reduce((a, b) => a + b, 0);
    const complete = totalBasis > 0 && bases.every(b => b > 0 || $('method').value === 'value');

    const lines = items.map((item, n) => {
        const value = item.qty * item.cost;
        const share = complete ? freight * bases[n] / totalBasis : 0;
        const duty = value * num('duty') / 100;
        const tax = (value + duty + share) * num('tax') / 100;
        return { ...item, value, share, duty, tax, total: value + share + duty + tax };
    });
    return { lines, complete };
}

function cell(row, text) {
    const td = row.insertCell();
    td.textContent = text;
    return td;
}

function button(text, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary';
    b.textContent = text;
    b.onclick = action;
    return b;
}

function render() {
    const switched = updateMethods();
    const { lines, complete } = calculate();
    const blocked = items.length > 0 && !complete && num('freight') > 0;
    const show = n => blocked ? '—' : money(n);
    const sum = key => lines.reduce((a, l) => a + l[key], 0);

    $('hint').textContent = (switched ? 'Switched to By value because a line is missing info. ' : '') + METHODS[$('method').value].hint;
    $('warning').hidden = !blocked;
    $('warning').textContent = 'Transport can’t be split by value while every unit cost is $0. Enter a cost or choose another method.';
    $('empty').hidden = items.length > 0;
    $('rows').replaceChildren();

    lines.forEach((l, n) => {
        const row = $('rows').insertRow();
        [l.name, l.qty, money(l.cost), money(l.value), show(l.share), money(l.duty), show(l.tax), show(l.total), show(l.total / l.qty)]
            .forEach(text => cell(row, text));
        const info = details(l);
        if (info) {
            const small = document.createElement('small');
            small.textContent = info;
            row.cells[0].append(document.createElement('br'), small);
        }
        cell(row, '').append(button('Edit', () => edit(n)), button('Remove', () => remove(n)));
    });

    $('tQty').textContent = sum('qty');
    $('tValue').textContent = money(sum('value'));
    $('tFreight').textContent = money(num('freight'));
    $('tDuty').textContent = money(sum('duty'));
    $('tTax').textContent = show(sum('tax'));
    $('tTotal').textContent = items.length ? show(sum('total')) : money(0);

    const settings = Object.fromEntries(SETTINGS.map(id => [id, $(id).value]));
    try { localStorage.setItem(STORE, JSON.stringify({ items, settings })); } catch {}
}

function resetForm() {
    editing = null;
    $('itemForm').reset();
    $('formTitle').textContent = $('submit').textContent = 'Add item';
}

function edit(n) {
    editing = n;
    $('dialog').showModal();
    FIELDS.forEach(id => $(id).value = items[n][id] || '');
    $('formTitle').textContent = $('submit').textContent = 'Update item';
    $('name').focus();
}

function remove(n) {
    items.splice(n, 1);
    resetForm();
    render();
}

$('itemForm').onsubmit = e => {
    e.preventDefault();
    const item = Object.fromEntries(FIELDS.map(id => [id, id === 'name' ? $(id).value.trim() : num(id)]));
    if (!item.name || item.qty < 1) return;
    if (editing === null) items.push(item);
    else items[editing] = item;
    resetForm();
    $('dialog').close();
    render();
};

$('openForm').onclick = () => {
    resetForm();
    $('dialog').showModal();
};

$('cancel').onclick = () => $('dialog').close();

$('clear').onclick = () => {
    if (!items.length || !confirm('Remove all items?')) return;
    items = [];
    resetForm();
    render();
};

SETTINGS.forEach(id => $(id).addEventListener('input', render));

try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved) {
        items = saved.items;
        SETTINGS.forEach(id => $(id).value = saved.settings[id]);
    }
} catch {}
render();
