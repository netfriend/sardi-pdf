const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const pngToIco = require("png-to-ico");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function solidPng(size, rgba) {
  const [r, g, b, a] = rgba;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const i = row + 1 + x * 4;
      // simple rounded-square teal icon
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const inset = 0.12;
      const radius = 0.18;
      const px = Math.min(nx - inset, 1 - inset - nx);
      const py = Math.min(ny - inset, 1 - inset - ny);
      const inRound =
        px >= radius || py >= radius || px * px + py * py >= radius * radius * 0.15
          ? px >= 0 && py >= 0
          : false;
      const inside =
        nx > inset &&
        nx < 1 - inset &&
        ny > inset &&
        ny < 1 - inset &&
        (Math.min(nx - inset, 1 - inset - nx) >= radius ||
          Math.min(ny - inset, 1 - inset - ny) >= radius ||
          (Math.min(nx - inset, 1 - inset - nx) - radius) ** 2 +
            (Math.min(ny - inset, 1 - inset - ny) - radius) ** 2 <=
            radius * radius);

      if (inside) {
        // gradient-ish teal
        const t = (nx + ny) / 2;
        raw[i] = Math.round(62 + (31 - 62) * t);
        raw[i + 1] = Math.round(207 + (122 - 207) * t);
        raw[i + 2] = Math.round(186 + (110 - 186) * t);
        raw[i + 3] = 255;
      } else {
        raw[i] = 20;
        raw[i + 1] = 32;
        raw[i + 2] = 46;
        raw[i + 3] = 255;
      }
      void inRound;
      void r;
      void g;
      void b;
      void a;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function main() {
  const outDir = path.join(__dirname, "..", "build");
  fs.mkdirSync(outDir, { recursive: true });

  const png256 = solidPng(256, [62, 207, 186, 255]);
  fs.writeFileSync(path.join(outDir, "icon.png"), png256);

  const ico = await pngToIco([
    solidPng(256, [62, 207, 186, 255]),
    solidPng(128, [62, 207, 186, 255]),
    solidPng(64, [62, 207, 186, 255]),
    solidPng(48, [62, 207, 186, 255]),
    solidPng(32, [62, 207, 186, 255]),
    solidPng(16, [62, 207, 186, 255]),
  ]);
  fs.writeFileSync(path.join(outDir, "icon.ico"), ico);
  console.log("Created build/icon.ico");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
