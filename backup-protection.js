/* Local external backups. Browser storage and linked files have separate lifetimes. */
(function (root) {
  'use strict';

  function createBackupProtection(env) {
    const doc = env.document;
    const nav = env.navigator || {};
    const $ = id => doc && doc.getElementById(id);
    const metaKey = 'mi-bolsillo-backup-meta-v1';
    let getData, restoreData, fallbackExport, handle = null;
    let permission = 'prompt', needsRestore = false, initialized = false, remembered = false;
    let pending = false, queue = Promise.resolve(), message = '';

    function fingerprint(data) {
      const text = JSON.stringify(data);
      let hash = 2166136261;
      for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16);
    }
    function readMeta() {
      try { return JSON.parse(env.localStorage.getItem(metaKey) || '{}') || {}; }
      catch { return {}; }
    }
    function markExported(data, kind) {
      try {
        env.localStorage.setItem(metaKey, JSON.stringify({
          fingerprint: fingerprint(data), kind, date: new Date().toISOString()
        }));
      } catch {}
      updateUI();
    }
    function canLink() { return typeof env.showSaveFilePicker === 'function'; }
    function updateUI() {
      const meta = readMeta();
      const current = getData && meta.fingerprint === fingerprint(getData());
      const status = $('backupProtectionStatus');
      if (status) status.textContent = message || (
        needsRestore ? 'Hay un archivo vinculado. Restáuralo antes de continuar con el respaldo automático.' :
        handle && permission === 'granted' ? (remembered ? 'Archivo externo vinculado para respaldo automático.' : 'Archivo vinculado solo durante esta sesión.') :
        handle ? 'El navegador requiere volver a autorizar el archivo vinculado.' :
        current ? 'Última copia exportada. Comprueba que siga guardada en tus archivos.' :
        'Guarda una copia en Archivos o en otra carpeta para conservar tus registros si eliminas la app.'
      );
      const banner = $('backupSafetyText');
      if (banner) banner.textContent = handle && permission === 'granted' && !needsRestore &&
        current && meta.kind === 'automatic' ? 'Respaldo externo actualizado.' :
        'Conserva tus registros con una copia externa antes de eliminar el icono.';
      const link = $('linkBackup');
      if (link) {
        link.hidden = !canLink();
        link.textContent = needsRestore ? 'Restaurar archivo vinculado' :
          handle && permission !== 'granted' ? 'Autorizar archivo vinculado' :
          handle ? 'Cambiar archivo de respaldo' : 'Vincular archivo automático';
      }
    }
    function databaseRequest(mode, value) {
      return new Promise((resolve, reject) => {
        if (!env.indexedDB) { reject(Error('IndexedDB no disponible')); return; }
        const request = env.indexedDB.open('mi-bolsillo-backup-handles', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('settings');
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(Error('Almacenamiento bloqueado'));
        request.onsuccess = () => {
          const db = request.result;
          try {
            const tx = db.transaction('settings', mode);
            const store = tx.objectStore('settings');
            const op = mode === 'readonly' ? store.get('file') : store.put(value, 'file');
            tx.oncomplete = () => { db.close(); resolve(op.result); };
            tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || Error('Error de almacenamiento')); };
          } catch (error) { db.close(); reject(error); }
        };
      });
    }
    async function init(readData, importData, exportFallback, hasLocalData) {
      getData = readData; restoreData = importData; fallbackExport = exportFallback;
      updateUI();
      if (canLink()) {
        try {
          handle = await databaseRequest('readonly');
          if (handle) {
            remembered = true;
            permission = handle.queryPermission ? await handle.queryPermission({mode:'readwrite'}) : 'prompt';
            needsRestore = !hasLocalData;
          }
        } catch { handle = null; }
      }
      initialized = true;
      updateUI();
      if (pending) changed();
    }
    function changed() {
      pending = true;
      message = '';
      updateUI();
      if (!initialized || !handle || permission !== 'granted' || needsRestore) return;
      pending = false;
      const target = handle;
      queue = queue.catch(() => {}).then(async () => {
        if (target !== handle || needsRestore) return;
        const snapshot = JSON.parse(JSON.stringify(getData()));
        let stream;
        try {
          stream = await target.createWritable();
          await stream.write(JSON.stringify(snapshot, null, 2));
          await stream.close();
          message = remembered ? 'Copia externa automática guardada.' : 'Copia guardada durante esta sesión. El navegador no recordó el vínculo.';
          markExported(snapshot, 'automatic');
        } catch {
          try { if (stream && stream.abort) await stream.abort(); } catch {}
          message = 'No se pudo actualizar el archivo externo. Abre Respaldo para revisarlo.';
          updateUI();
        }
      });
    }
    async function linkFile() {
      if (!getData || !initialized) return;
      try {
        if (handle && permission !== 'granted') {
          permission = await handle.requestPermission({mode:'readwrite'});
          if (permission !== 'granted') { updateUI(); return; }
        } else if (!needsRestore) {
          if (!canLink()) return;
          handle = await env.showSaveFilePicker({
            suggestedName: 'MiBolsillo-respaldo.json',
            types: [{description:'Respaldo JSON', accept:{'application/json':['.json']}}]
          });
          permission = 'granted';
          remembered = false;
          try { await databaseRequest('readwrite', handle); remembered = true; }
          catch {}
        }
        if (needsRestore) {
          const file = await handle.getFile();
          const data = JSON.parse(await file.text());
          if (!restoreData(data)) { updateUI(); return; }
          needsRestore = false;
        }
        changed();
      } catch (error) {
        if (error && error.name === 'AbortError') return;
        message = 'No se pudo vincular o restaurar el archivo. Tus datos locales siguen disponibles.';
        updateUI();
      }
    }
    async function shareCopy() {
      if (!getData) return;
      const snapshot = JSON.parse(JSON.stringify(getData()));
      const file = new env.File([JSON.stringify(snapshot, null, 2)], 'MiBolsillo-respaldo.json', {type:'application/json'});
      if (!nav.share || !nav.canShare || !nav.canShare({files:[file]})) {
        if (fallbackExport) fallbackExport();
        return;
      }
      try {
        await nav.share({files:[file], title:'Respaldo Mi Bolsillo'});
        message = 'Copia compartida. Comprueba que esté guardada en Archivos.';
        markExported(snapshot, 'shared');
      } catch (error) {
        if (!error || error.name !== 'AbortError') {
          message = 'No se pudo compartir. Puedes descargar el respaldo.';
          updateUI();
        }
      }
    }
    async function open() {
      message = '';
      updateUI();
      try {
        if (nav.storage && nav.storage.persist && nav.storage.persisted &&
            !await nav.storage.persisted()) await nav.storage.persist();
      } catch {}
    }
    return {init, changed, open, linkFile, shareCopy, markExported, fingerprint};
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {createBackupProtection};
  else root.BackupProtection = createBackupProtection(root);
})(typeof window !== 'undefined' ? window : globalThis);
