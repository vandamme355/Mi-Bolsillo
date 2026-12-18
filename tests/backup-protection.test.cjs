const test = require('node:test');
const assert = require('node:assert/strict');
const {createBackupProtection} = require('../backup-protection.js');
const tick = () => new Promise(resolve => setImmediate(resolve));

function environment(extra = {}) {
  const values = new Map(), elements = new Map();
  return {
    document: {getElementById(id) {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    }},
    localStorage: {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
    },
    navigator: {}, File, ...extra,
  };
}
function fileHandle(initial = '') {
  let contents = initial;
  return {
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    getFile: async () => ({text: async () => contents}),
    createWritable: async () => {
      let pending;
      return {
        write: async value => { pending = value; },
        close: async () => { contents = pending; },
        abort: async () => {},
      };
    },
    contents: () => contents,
  };
}
function handleDatabase(handle) {
  return {open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        close() {},
        transaction() {
          const tx = {};
          tx.objectStore = () => ({get: () => ({result: handle}), put: () => ({})});
          queueMicrotask(() => tx.oncomplete());
          return tx;
        },
      };
      request.onsuccess();
    });
    return request;
  }};
}

test('actualiza el archivo externo vinculado al guardar cambios', async () => {
  const handle = fileHandle();
  const env = environment({showSaveFilePicker: async () => handle});
  let data = {expenses: []};
  const backup = createBackupProtection(env);
  await backup.init(() => data, () => true, () => {}, true);
  await backup.linkFile();
  await tick();
  assert.deepEqual(JSON.parse(handle.contents()), data);
  data = {expenses: [{name: 'Auto'}]};
  backup.changed();
  await tick();
  assert.deepEqual(JSON.parse(handle.contents()), data);
});

test('no sobrescribe el archivo vinculado cuando faltan datos locales', async () => {
  const original = {expenses: [{name: 'Auto'}], payments: [], incomes: []};
  const handle = fileHandle(JSON.stringify(original));
  const env = environment({
    showSaveFilePicker: async () => handle, indexedDB: handleDatabase(handle),
  });
  let data = {expenses: [], payments: [], incomes: []};
  const backup = createBackupProtection(env);
  await backup.init(() => data, restored => { data = restored; return true; }, () => {}, false);
  backup.changed();
  await tick();
  assert.deepEqual(JSON.parse(handle.contents()), original);
  await backup.linkFile();
  await tick();
  assert.deepEqual(data, original);
  assert.deepEqual(JSON.parse(handle.contents()), original);
});

test('ofrece descarga cuando el navegador no permite compartir archivos', async () => {
  let downloads = 0;
  const backup = createBackupProtection(environment());
  await backup.init(() => ({expenses: []}), () => true, () => downloads++, true);
  await backup.shareCopy();
  assert.equal(downloads, 1);
});
