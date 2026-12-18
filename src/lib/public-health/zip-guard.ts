/**
 * Zip-bomb guard for .xlsx uploads (an .xlsx is a zip). A 2 MB file can claim to
 * expand to gigabytes; reading the central directory tells us the declared
 * uncompressed size before anything is inflated. Best effort: it trusts the
 * declared sizes, which is what the unzip library trusts too.
 */

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN = 22;

/** Total declared uncompressed bytes of all entries, or null when this isn't a readable zip. */
export function declaredUnzippedBytes(bytes: Uint8Array): number | null {
  if (bytes.byteLength < EOCD_MIN) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let eocd = -1;
  const lowest = Math.max(0, bytes.byteLength - EOCD_MIN - 0xffff);
  for (let i = bytes.byteLength - EOCD_MIN; i >= lowest; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const entries = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  let total = 0;
  for (let n = 0; n < entries; n += 1) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== CENTRAL_SIGNATURE) return null;
    total += view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return total;
}
