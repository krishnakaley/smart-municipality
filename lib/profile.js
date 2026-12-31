export const MAX_WARD = 40;

// Empty means "not set"; anything else must be a real ward number
export function parseWard(value) {
  if (value === undefined || value === null || value === '') return null;
  const ward = Number(value);
  return Number.isInteger(ward) && ward >= 1 && ward <= MAX_WARD ? ward : undefined;
}

export function parseProfile({ name, ward, phone = '', address = '' }) {
  const wardNo = parseWard(ward);
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || wardNo === undefined) return null;
  if (typeof phone !== 'string' || !/^[0-9+ -]{0,20}$/.test(phone)) return null;
  if (typeof address !== 'string' || address.length > 200) return null;
  return { name, ward: wardNo, phone, address };
}
