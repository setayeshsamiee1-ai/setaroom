function calculateRoomLayouts(room, goals, signal) {
  const calculateLocally = () => Promise.resolve().then(() => {
    signal.throwIfAborted();
    return RoomLayout.plan(room, goals);
  });
  if (location.protocol === 'file:' || typeof Worker !== 'function') return calculateLocally();

  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker('layout-worker.js');
    const finish = (callback, value) => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
      callback(value);
    };
    const abort = () => finish(reject, signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => finish(resolve, data);
    worker.onerror = event => {
      event.preventDefault();
      finish(reject, new Error(event.message));
    };
    worker.onmessageerror = () => finish(reject, new Error('Invalid planner response'));
    try {
      worker.postMessage({ room, goals });
    } catch (error) {
      finish(reject, error);
    }
  }).catch(error => {
    if (signal.aborted) throw error;
    return calculateLocally();
  });
}

function openRoomProject() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('keep-shift-project', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Project storage is blocked'));
    request.onsuccess = () => resolve(request.result);
  });
}

function readRoomProject(database) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('projects');
    const store = transaction.objectStore('projects');
    const generation = store.get('generation');
    const project = store.get('personal');
    transaction.oncomplete = () => resolve({ project: project.result, generation: generation.result ?? 0 });
    transaction.onabort = () => reject(transaction.error);
  });
}

function writeRoomProject(database, project, generation, removesData = false) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('projects', 'readwrite');
    const store = transaction.objectStore('projects');
    const check = store.get('generation');
    let conflict;
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(conflict || transaction.error);
    check.onsuccess = () => {
      if ((check.result ?? 0) !== generation) {
        conflict = new Error('Stored project changed in another tab');
        transaction.abort();
        return;
      }
      if (project) store.put(project, 'personal');
      else store.delete('personal');
      if (removesData) store.put(generation + 1, 'generation');
    };
  });
}
