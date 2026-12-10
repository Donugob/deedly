const MAX_LOGO_BYTES = 250 * 1024; // 250 KB decoded

const DATA_URL_RE = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/;

export function validateChamberLogoDataUrl(input: string): {
  ok: true;
  dataUrl: string;
} | {
  ok: false;
  error: string;
} {
  const trimmed = input.trim();
  const match = DATA_URL_RE.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: "Chamber logo must be a PNG or JPEG image.",
    };
  }

  const format = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, "base64");

  if (buffer.length === 0 || buffer.length > MAX_LOGO_BYTES) {
    return {
      ok: false,
      error: "Chamber logo must be smaller than 250 KB.",
    };
  }

  const isPng =
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  if ((format === "png" && !isPng) || (format === "jpeg" && !isJpeg)) {
    return {
      ok: false,
      error: "Uploaded file content does not match a valid PNG or JPEG image.",
    };
  }

  return { ok: true, dataUrl: trimmed };
}
