export const MAX_BYTES = 4 * 1024 * 1024; // stays under Vercel's 4.5 MB request limit
export const MAX_FILES = 5;
export const UPLOAD_STATUSES = ['submitted', 'info_requested'];

const SIGNATURES = { pdf: [0x25, 0x50, 0x44, 0x46], png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff] };

// Judge a file by its first bytes, not by the name or type the browser sends
export const detectFormat = (bytes) =>
  Object.keys(SIGNATURES).find((format) => SIGNATURES[format].every((byte, i) => bytes[i] === byte));
