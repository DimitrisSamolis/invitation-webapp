/**
 * Reads width/height from the header of a PNG, GIF or JPEG buffer.
 * Used for og:image:width/height, which lets chat apps show the large preview card immediately.
 * Returns null when the size can't be found.
 */
function imageSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;

  // PNG: IHDR chunk right after the 8-byte signature
  if (buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), type: 'image/png' };
  }

  // GIF: logical screen size
  if (buf.toString('ascii', 0, 3) === 'GIF') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), type: 'image/gif' };
  }

  // JPEG: walk the markers until a start-of-frame (SOFn) marker
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) { offset++; continue; }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue; }
      const length = buf.readUInt16BE(offset + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7), type: 'image/jpeg' };
      }
      offset += 2 + length;
    }
  }

  return null;
}

module.exports = { imageSize };
