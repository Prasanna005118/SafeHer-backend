/**
 * Normalize a phone number to E.164. Ten-digit Indian numbers are treated as
 * Indian national numbers; callers should pass an explicit country code for
 * numbers from other regions.
 */
export function normalizePhone(input: string): string {
  if (typeof input !== "string") {
    throw new TypeError("Phone number must be a string");
  }

  let digits = input.replace(/\D/g, "");
  if (digits.length === 10) {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      throw new Error("Invalid Indian mobile number");
    }
    digits = `91${digits}`;
  }

  if (digits.length < 11 || digits.length > 15 || digits.startsWith("0")) {
    throw new Error("Phone number must include a valid country code");
  }

  return `+${digits}`;
}
