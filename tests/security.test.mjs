import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone } from "../dist/utils/normalizePhone.js";
import {
  issueOtpChallenge,
  getOtpChallenge,
  recordOtpAttempt,
  clearOtpChallenge,
} from "../dist/utils/authSecurity.js";
import { contactOwnerFilter } from "../dist/utils/contactQuery.js";

test("normalizes ten-digit Indian numbers and preserves explicit country codes", () => {
  assert.equal(normalizePhone("98765 43210"), "+919876543210");
  assert.equal(normalizePhone("+1 (415) 555-2671"), "+14155552671");
});

test("rejects malformed phone numbers", () => {
  assert.throws(() => normalizePhone("123"));
  assert.throws(() => normalizePhone("0000000000"));
});

test("OTP challenges expire and are removed", () => {
  issueOtpChallenge("+919876543210", "provider-session", 1_000);
  assert.equal(getOtpChallenge("+919876543210", 1_001)?.providerSessionId, "provider-session");
  assert.equal(getOtpChallenge("+919876543210", 301_001), undefined);
});

test("OTP challenge limits verification attempts", () => {
  issueOtpChallenge("+919876543210", "provider-session", 1_000);
  for (let i = 0; i < 5; i += 1) assert.equal(recordOtpAttempt("+919876543210"), true);
  assert.equal(recordOtpAttempt("+919876543210"), false);
  assert.equal(getOtpChallenge("+919876543210", 1_001), undefined);
});

test("successful verification can clear an OTP challenge", () => {
  issueOtpChallenge("+919876543210", "provider-session", 1_000);
  clearOtpChallenge("+919876543210");
  assert.equal(getOtpChallenge("+919876543210", 1_001), undefined);
});

test("contact updates and deletes always include the authenticated owner", () => {
  assert.deepEqual(contactOwnerFilter("user-A"), { userId: "user-A" });
  assert.deepEqual(contactOwnerFilter("user-A", "contact-1"), {
    _id: "contact-1",
    userId: "user-A",
  });
});
