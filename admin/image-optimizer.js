/* Called by the pinned Sveltia file preparation step, before saving or hashing.
   Keep the original File on any failure, including a blocked module worker. */
(() => {
  const url = new URL("./png-worker.js?v=1", document.currentScript.src);
  async function compress(file) {
    const worker = new Worker(url, { type: "module" });
    let timer;
    try {
      const bytes = await new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), 15000);
        worker.onerror = worker.onmessageerror = () => resolve(null);
        worker.onmessage = ({ data }) => resolve(data);
        worker.postMessage(file);
      });
      if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length >= file.size) return file;
      return new File([bytes], file.name, { type: file.type, lastModified: file.lastModified });
    } finally {
      clearTimeout(timer);
      worker.terminate();
    }
  }

  // Bound peak memory when several Retina screenshots are dropped at once.
  let queue = Promise.resolve();
  window.optimizeNotesImage = (file) => {
    if (file.type !== "image/png" || file.size > 16 * 1024 * 1024) return file;
    const task = queue.then(() => compress(file)).catch(() => file);
    queue = task.then(() => {});
    task.then((result) => {
      window.dispatchEvent(new CustomEvent("notes:png", {
        detail: { before: file.size, after: result.size },
      }));
    });
    return task;
  };
})();
