import init, { optimise } from "./vendor/oxipng/squoosh_oxipng.js";

// Apple's iDOT contains offsets into the original IDAT stream. They are no
// longer valid after recompression. Keep color profiles and other metadata.
function stillPng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a ||
      view.getUint32(16) * view.getUint32(20) > 16000000) return null;
  let start = 0;
  const parts = [];
  for (let i = 8; i < bytes.length;) {
    const end = i + view.getUint32(i) + 12;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
    if (type === "acTL") return null;
    if (type === "iDOT") {
      parts.push(bytes.subarray(start, i));
      start = end;
    }
    i = end;
  }
  if (!parts.length) return bytes;
  parts.push(bytes.subarray(start));
  const png = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

self.onmessage = async ({ data: file }) => {
  try {
    const input = stillPng(new Uint8Array(await file.arrayBuffer()));
    if (input) {
      await init();
      // Level 2, non-interlaced, keep RGB even under fully transparent pixels.
      const result = optimise(input, 2, false, false);
      if (result.length > 0 && result.length < file.size) {
        self.postMessage(result, [result.buffer]);
        return;
      }
    }
  } catch {
    // Unsupported inputs and codec failures should never block an upload.
  }
  self.postMessage(null);
};
