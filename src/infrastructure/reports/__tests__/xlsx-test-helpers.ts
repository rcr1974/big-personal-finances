import { inflateRawSync } from "node:zlib";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

export function hasValidZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function findEocdOffset(view: DataView, byteLength: number): number {
  const minOffset = Math.max(0, byteLength - 65_557);
  for (let offset = byteLength - 22; offset >= minOffset; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      return offset;
    }
  }
  throw new Error("Archivo ZIP/XLSX inválido: no se encontró EOCD.");
}

export function extractXlsxXmlEntries(
  bytes: Uint8Array,
): ReadonlyMap<string, string> {
  if (!hasValidZipSignature(bytes)) {
    throw new Error("Firma ZIP inválida (se esperaba PK\\x03\\x04).");
  }

  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset,
    buffer.byteLength,
  );
  const eocdOffset = findEocdOffset(view, buffer.byteLength);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  const entries = new Map<string, string>();
  for (let index = 0; index < totalEntries; index += 1) {
    if (view.getUint32(cdOffset, true) !== CENTRAL_DIR_SIGNATURE) {
      throw new Error("Entrada de directorio central ZIP corrupta.");
    }

    const method = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);
    const entryName = buffer.toString(
      "utf8",
      cdOffset + 46,
      cdOffset + 46 + nameLen,
    );

    if (view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_SIGNATURE) {
      throw new Error(`Cabecera local ZIP corrupta para ${entryName}.`);
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    const contentBuffer =
      method === 0
        ? rawSlice
        : method === 8
          ? inflateRawSync(rawSlice)
          : Buffer.alloc(0);

    entries.set(entryName, contentBuffer.toString("utf8"));
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}
