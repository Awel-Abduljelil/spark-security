export function normalizePhone(value: unknown) {
  const phone = String(value || "").replace(/[\s()-]/g, "");
  if (/^0[79]\d{8}$/.test(phone)) return "+251" + phone.slice(1);
  return /^\+\d{9,15}$/.test(phone) ? phone : null;
}

export function trimmedText(value: unknown, maxLength: number) {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

export function parseJsonList(value: string | null | undefined): unknown[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
