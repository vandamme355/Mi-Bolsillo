const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function app(raw = null, preferences = {}) {
  const elements = new Map(), alerts = [], writes = [], shown = [];
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      value: id === 'filter' ? 'all' : '', checked: false, hidden: false, disabled: false,
      options: [], attributes: {}, dataset: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      classList: {toggle() {}}, open: false,
      showModal() { this.open = true; shown.push(id); },
      close() { this.open = false; },
    });
    return elements.get(id);
  }
  const context = vm.createContext({
    document: {
      getElementById: element, addEventListener() {}, hidden: false,
      querySelector: () => [...elements.values()].find(e => e.open) || null,
    },
    window: {addEventListener() {}},
    localStorage: {
      getItem: key => key === 'mi-bolsillo-data-v1' ? raw : preferences[key] ?? null,
      setItem: (key, value) => {
        if (key === 'mi-bolsillo-data-v1') writes.push(value);
        else preferences[key] = value;
      },
    },
    alert: message => alerts.push(message), confirm: () => true,
    setInterval() {}, setTimeout() {}, clearTimeout() {}, Intl, Date, URL, console,
  });
  const run = code => vm.runInContext(code, context);
  run(script);
  return {element, run, alerts, writes, shown, preferences};
}

function expense(date, mode = 'manual', extra = {}) {
  return {id: 'expense1', name: 'Auto', cat: 7, total: 2296800, date,
    mode, count: 1, initialCount: 0, deduct: true, ...extra};
}
function addExpense(a, e) {
  a.run('data.expenses.push(' + JSON.stringify(e) + ')');
}
function submitPayment(a, amount, date) {
  a.element('paymentExpense').value = 'expense1';
  a.element('paymentAmount').value = String(amount);
  a.element('paymentDate').value = date;
  a.element('paymentDeduct').checked = true;
  a.element('paymentForm').onsubmit({preventDefault() {}});
}

test('permite un abono anticipado antes de la fecha del gasto', () => {
  const a = app();
  addExpense(a, expense('2099-01-01'));
  submitPayment(a, 100000, a.run('today()'));
  assert.equal(a.run('paid(data.expenses[0])'), 100000);
  assert.equal(a.run('remaining(data.expenses[0])'), 2196800);
  assert.equal(a.run('data.payments[0].kind'), 'Abono');
  assert.ok(a.writes.length);
});

test('rechaza montos inválidos, exceso y fechas futuras', () => {
  const a = app();
  addExpense(a, expense('2020-01-01'));
  for (const [amount, date] of [[0, '2020-01-01'], [2296801, '2020-01-01'],
    [1.5, '2020-01-01'], [100, '2099-01-01'], [100, '2026-02-30']]) {
    submitPayment(a, amount, date);
    assert.equal(a.run('data.payments.length'), 0);
    assert.equal(a.element('paymentError').hidden, false);
  }
});

test('un anticipo reduce las cuotas automáticas sin superar el total', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'auto', {total: 300, count: 3}));
  submitPayment(a, 100, '2019-12-31');
  assert.equal(a.run('paid(data.expenses[0])'), 300);
  assert.equal(a.run('data.payments.length'), 3);
  assert.equal(a.run('data.payments[1].date'), '2020-02-29');
  a.run('processDue()');
  assert.equal(a.run('data.payments.length'), 3);
});

test('respeta cuotas pagadas antes del registro y fechas de fin de mes', () => {
  const a = app();
  addExpense(a, expense('2020-03-31', 'auto', {total: 301, count: 3, initialCount: 2}));
  a.run('processDue()');
  assert.equal(a.run('openingPaid(data.expenses[0])'), 201);
  assert.equal(a.run('data.payments[0].date'), '2020-03-31');
  assert.equal(a.run('paid(data.expenses[0])'), 301);
});

test('conserva el almacenamiento inválido sin impedir que cargue la interfaz', () => {
  const a = app('{datos dañados');
  assert.equal(a.run('storageOK'), false);
  assert.equal(a.run('data.expenses.length'), 0);
  a.run('save()');
  assert.equal(a.writes.length, 0);
  assert.equal(a.run('rawStorage'), '{datos dañados');
});

test('rechaza respaldos con referencias o saldos inválidos', () => {
  const a = app();
  const e = expense('2020-01-01');
  const p = {id: 'payment1', expenseId: e.id, amount: e.total + 1,
    date: '2020-01-02', deduct: true, kind: 'Abono'};
  assert.equal(a.run('validate(' + JSON.stringify({expenses: [e], payments: [p], incomes: []}) + ')'), false);
  p.amount = 100; p.expenseId = 'missing';
  assert.equal(a.run('validate(' + JSON.stringify({expenses: [e], payments: [p], incomes: []}) + ')'), false);
});

test('desactiva el campo oculto de cuotas para gastos sin cuotas', () => {
  const a = app();
  a.element('mode').value = 'manual';
  a.run('modeUI()');
  assert.equal(a.element('count').disabled, true);
  a.element('mode').value = 'auto';
  a.element('count').value = '3';
  a.run('modeUI()');
  assert.equal(a.element('count').disabled, false);
});

test('las cuotas manuales vencidas no generan pagos automáticamente', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'manualPlan', {total: 300, count: 3}));
  a.run('render(); processDue()');
  assert.equal(a.run('data.payments.length'), 0);
  assert.equal(a.run('remaining(data.expenses[0])'), 300);
  assert.equal(a.run('planInfo(data.expenses[0], "2020-02").monthDue'), 100);
  submitPayment(a, 60, a.run('today()'));
  assert.equal(a.run('remaining(data.expenses[0])'), 240);
  assert.equal(a.run('planInfo(data.expenses[0], "").next.amount'), 40);
  a.element('paymentExpense').value = 'expense1';
  a.run('paymentUI()');
  assert.equal(a.element('paymentAmount').value, 40);
});

test('las cuotas automáticas vencidas se registran una sola vez', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'auto', {total: 301, count: 3}));
  a.run('processDue(); processDue()');
  assert.equal(a.run('data.payments.length'), 3);
  assert.equal(a.run('paid(data.expenses[0])'), 301);
  assert.equal(a.run('data.payments[0].date'), '2020-01-31');
  assert.equal(a.run('data.payments[1].date'), '2020-02-29');
});

test('guarda y valida planes manuales con cuotas previamente pagadas', () => {
  const a = app();
  for (const [id, value] of Object.entries({
    name: 'Auto', total: '300', date: '2099-01-31', mode: 'manualPlan',
    count: '3', initialCount: '1',
  })) a.element(id).value = value;
  a.element('deduct').checked = true;
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('data.expenses[0].mode'), 'manualPlan');
  assert.equal(a.run('paid(data.expenses[0])'), 100);
  assert.equal(a.run('planInfo(data.expenses[0], "").next.date'), '2099-01-31');
  assert.equal(a.run('validate(data)'), true);
  assert.equal(app(a.writes.at(-1)).run('data.expenses[0].mode'), 'manualPlan');
});

test('permite cambiar un plan pagado parcialmente entre manual y automático', () => {
  const a = app();
  addExpense(a, expense('2099-01-31', 'manualPlan', {total: 300, count: 3}));
  submitPayment(a, 50, a.run('today()'));
  a.run('openExpense(data.expenses[0])');
  assert.equal(a.element('mode').disabled, false);
  assert.equal(a.element('date').disabled, true);
  a.element('mode').value = 'auto';
  a.element('name').value = 'Auto';
  a.element('deduct').checked = true;
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('data.expenses[0].mode'), 'auto');
  assert.equal(a.run('paid(data.expenses[0])'), 50);
  a.run('openExpense(data.expenses[0])');
  a.element('mode').value = 'manualPlan';
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('data.expenses[0].mode'), 'manualPlan');
  assert.equal(a.run('remaining(data.expenses[0])'), 250);
});

test('avisa cuotas manuales vencidas y parciales, omitiendo futuras y automáticas', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'manualPlan', {total: 300, count: 3}));
  a.run("data.payments.push({id:'p1',expenseId:'expense1',amount:40,date:'2020-02-01',deduct:true,kind:'Abono'})");
  assert.equal(a.run('manualReminders("2020-01-30").length'), 0);
  assert.equal(a.run('manualReminders("2020-02-15")[0].total'), 60);
  assert.equal(a.run('manualReminders("2020-02-29")[0].total'), 160);
  assert.equal(a.run('manualReminders("2020-03-31")[0].installments.length'), 3);
  a.run("data.expenses[0].mode='auto'");
  assert.equal(a.run('manualReminders("2020-03-31").length'), 0);
});

test('abre el aviso al cargar y lo oculta al completar el pago', () => {
  const raw = JSON.stringify({
    expenses: [expense('2020-01-31', 'manualPlan', {total: 300, count: 3})],
    payments: [], incomes: [],
  });
  const a = app(raw);
  assert.deepEqual(a.shown, ['reminderDialog']);
  assert.equal(a.element('manualReminder').hidden, false);
  submitPayment(a, 300, a.run('today()'));
  assert.equal(a.element('manualReminder').hidden, true);
  assert.equal(a.run('manualReminders().length'), 0);
});

test('ofrece pagar solo cuando el saldo alcanza y descuenta una sola cuota', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'manualPlan', {total: 300, count: 3}));
  a.run("data.incomes.push({id:'income1',name:'Sueldo',amount:150,date:today()}); renderManualReminders()");
  assert.match(a.element('reminderList').innerHTML, /Pagar/);
  a.run("payManualInstallment('expense1', 1)");
  assert.equal(a.run('balanceForMonth(today().slice(0,7))'), 50);
  assert.equal(a.run('data.payments.length'), 1);
  assert.equal(a.run('data.payments[0].deduct'), true);
  assert.doesNotMatch(a.element('reminderList').innerHTML, /data-direct-pay/);
  a.run("payManualInstallment('expense1', 2); payManualInstallment('expense1', 1)");
  assert.equal(a.run('data.payments.length'), 1);
});

test('el saldo para pagar excluye ingresos futuros y pagos sin descuento', () => {
  const a = app();
  a.run(`data.incomes.push({id:'i1',name:'Sueldo',amount:100,date:today()},
    {id:'i2',name:'Futuro',amount:500,date:today().slice(0,7)+'-31'});
    data.payments.push({id:'p1',amount:20,date:today(),deduct:true},
      {id:'p2',amount:40,date:today(),deduct:false})`);
  const day = Number(a.run('today().slice(-2)'));
  assert.equal(a.run('balanceForMonth(today().slice(0,7))'), day < 31 ? 80 : 580);
});

test('actualiza desde el mismo sitio sin borrar los registros', async () => {
  const a = app();
  a.run(`window.location={href:'https://example.com/Mi-Bolsillo/',replace:url=>window.destination=url};
    window.fetch=async (url,options)=>{window.cacheMode=options.cache;return {ok:true}};
    data.incomes.push({id:'i1',name:'Sueldo',amount:100,date:today()})`);
  await a.run('refreshApp()');
  assert.match(a.run('window.destination'), /^https:\/\/example\.com\/Mi-Bolsillo\/\?_refresh=/);
  assert.equal(a.run('window.cacheMode'), 'no-store');
  assert.equal(a.run('data.incomes.length'), 1);
});

test('mantiene la app abierta cuando no hay conexión', async () => {
  const a = app();
  a.run(`window.location={href:'https://example.com/Mi-Bolsillo/',replace:()=>window.navigated=true};
    window.fetch=async()=>{throw Error('sin conexión')}`);
  await a.run('refreshApp()');
  assert.equal(a.run('window.navigated'), undefined);
  assert.match(a.element('refreshStatus').textContent, /No se pudo actualizar/);
  assert.equal(a.element('refreshApp').disabled, false);
});

test('registra lo ya pagado en una deuda libre sin descontarlo otra vez', () => {
  const a = app();
  for (const [id, value] of Object.entries({
    name: 'Auto', total: '1000', date: '2020-01-01', mode: 'manual', initialPaid: '400',
  })) a.element(id).value = value;
  a.element('deduct').checked = true;
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('paid(data.expenses[0])'), 400);
  assert.equal(a.run('remaining(data.expenses[0])'), 600);
  assert.equal(a.run('data.payments.length'), 0);
  assert.equal(a.run('validate(data)'), true);
  assert.equal(app(a.writes.at(-1)).run('remaining(data.expenses[0])'), 600);
});

test('impide que el monto ya pagado más los abonos supere el total', () => {
  const a = app();
  addExpense(a, expense('2020-01-01', 'manual', {total: 1000, initialPaid: 400}));
  submitPayment(a, 100, a.run('today()'));
  a.run('openExpense(data.expenses[0])');
  a.element('initialPaid').value = '950';
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('data.expenses[0].initialPaid'), 400);
  assert.equal(a.run('remaining(data.expenses[0])'), 500);
  a.element('initialPaid').value = '500';
  a.element('expenseForm').onsubmit({preventDefault() {}});
  assert.equal(a.run('remaining(data.expenses[0])'), 400);
  assert.equal(a.run('validate(data)'), true);
});

test('oculta y muestra el apartado de cuotas y recuerda la preferencia', () => {
  const a = app();
  addExpense(a, expense('2020-01-31', 'manualPlan', {total: 300, count: 3}));
  assert.equal(a.element('installmentSection').hidden, false);
  a.element('togglePlans').onclick();
  assert.equal(a.element('installmentSection').hidden, true);
  assert.equal(a.element('togglePlans').attributes['aria-expanded'], 'false');
  assert.match(a.element('togglePlans').textContent, /Mostrar/);
  assert.equal(a.run('manualReminders().length'), 1);
  const reopened = app(null, a.preferences);
  assert.equal(reopened.element('installmentSection').hidden, true);
  reopened.element('togglePlans').onclick();
  assert.equal(reopened.element('installmentSection').hidden, false);
  assert.equal(reopened.element('togglePlans').attributes['aria-expanded'], 'true');
});

test('cada compra en cuotas tiene su separador visible', () => {
  const a = app();
  addExpense(a, expense('2099-01-01', 'manualPlan', {total: 300, count: 3}));
  addExpense(a, expense('2099-02-01', 'auto', {id: 'expense2', total: 400, count: 4}));
  a.run('renderPlans()');
  assert.equal((a.element('plans').innerHTML.match(/class="item planItem"/g) || []).length, 2);
  assert.ok(html.includes('.item.planItem,.item.planItem:last-child{display:grid;'));
  assert.ok(html.includes('border:2px solid #608991'));
  assert.match(a.element('plans').innerHTML, /class="row planActions"/);
});

test('paga la próxima cuota solo si alcanza el saldo', () => {
  const a = app();
  addExpense(a, expense('2099-01-01', 'manualPlan', {total: 300, count: 3}));
  a.run('renderPlans()');
  assert.match(a.element('plans').innerHTML, /Pagar cuota/);
  assert.doesNotMatch(a.element('plans').innerHTML, />Eliminar</);
  a.run("payNextInstallment('expense1','2099-01-01')");
  assert.equal(a.run('data.payments.length'), 0);
  assert.match(a.alerts.at(-1), /saldo insuficiente/);
  a.run("data.incomes.push({id:'i1',name:'Sueldo',amount:150,date:today()}); payNextInstallment('expense1','2099-01-01')");
  assert.equal(a.run('data.payments.length'), 1);
  assert.equal(a.run('balanceForMonth(today().slice(0,7))'), 50);
  a.run("payNextInstallment('expense1','2099-01-01')");
  assert.equal(a.run('data.payments.length'), 1);
});

test('eliminar queda disponible dentro de editar', () => {
  const a = app();
  a.run('openExpense()');
  assert.equal(a.element('deleteExpense').hidden, true);
  addExpense(a, expense('2020-01-01', 'manual'));
  a.run('openExpense(data.expenses[0])');
  assert.equal(a.element('deleteExpense').hidden, false);
  assert.equal(a.element('deleteExpense').dataset.id, 'expense1');
});

test('el diseño destacado y Pagar cuota están en Compras en cuotas', () => {
  const a = app();
  addExpense(a, expense('2099-01-01', 'manualPlan', {total: 300, count: 3}));
  addExpense(a, expense('2099-02-01', 'cash', {id: 'expense2', total: 100}));
  a.run('render()');
  const list = a.element('expenses').innerHTML;
  assert.equal((list.match(/class="item expenseItem"/g) || []).length, 2);
  assert.doesNotMatch(list, /payInstallment/);
  assert.match(a.element('plans').innerHTML, /data-action="payInstallment" data-id="expense1" data-due="2099-01-01">Pagar cuota/);
  assert.ok(html.includes('.item.expenseItem+.item.expenseItem{border-top:2px solid'));
  assert.ok(html.includes('.planActions{display:flex;flex-direction:column;'));
});
