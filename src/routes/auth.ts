import { Router } from "express";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import fetch from "node-fetch";
import User from "../models/User.js";
import { normalizePhone } from "../utils/normalizePhone.js";
import {
  clearOtpChallenge,
  getOtpChallenge,
  issueOtpChallenge,
  recordOtpAttempt,
} from "../utils/authSecurity.js";
import { createRateLimiter } from "../utils/authSecurity.js";

interface TwoFactorResponse {
  Status?: string;
  Details?: string;
}

const router = Router();
const sendOtpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 3,
  key: (req) => `send:${req.ip}:${String(req.body?.phoneNo ?? req.body?.phone ?? "")}`,
});
const verifyOtpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: (req) => `verify:${req.ip}`,
});

function getPhoneNo(body: unknown): string {
  if (!body || typeof body !== "object") throw new Error("Request body is required");
  const value = (body as Record<string, unknown>).phoneNo
    ?? (body as Record<string, unknown>).phone;
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("phoneNo is required");
  }
  return normalizePhone(value);
}

// Send OTP. The provider session ID is retained server-side and is not trusted
// from the verification request.
router.post("/send-otp", sendOtpLimiter, async (req: Request, res: Response) => {
  let phoneNo: string;
  try {
    phoneNo = getPhoneNo(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : "Invalid phone number",
    });
  }

  const apiKey = process.env.TWOFACTOR_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ success: false, message: "OTP service is not configured" });
  }

  try {
    const response = await fetch(
      `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(phoneNo)}/AUTOGEN`,
      { method: "GET" },
    );
    if (!response.ok) throw new Error(`OTP provider returned HTTP ${response.status}`);

    const data = await response.json() as TwoFactorResponse;
    if (data.Status !== "Success" || typeof data.Details !== "string") {
      return res.status(502).json({ success: false, message: "OTP provider could not start verification" });
    }

    const expiresAt = issueOtpChallenge(phoneNo, data.Details);
    return res.status(200).json({
      success: true,
      phoneNo,
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInSeconds: 300,
    });
  } catch {
    return res.status(502).json({ success: false, message: "OTP send failed" });
  }
});

// Verify only against a live server-side challenge. A client-supplied
// sessionId is deliberately ignored.
router.post("/verify-otp", verifyOtpLimiter, async (req: Request, res: Response) => {
  let phoneNo: string;
  try {
    phoneNo = getPhoneNo(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : "Invalid phone number",
    });
  }

  const otp = req.body?.otp;
  if (typeof otp !== "string" || !/^\d{4,8}$/.test(otp)) {
    return res.status(400).json({ success: false, message: "otp must contain 4 to 8 digits" });
  }

  const challenge = getOtpChallenge(phoneNo);
  if (!challenge) {
    return res.status(400).json({ success: false, message: "OTP challenge is missing or expired" });
  }
  if (!recordOtpAttempt(phoneNo)) {
    return res.status(429).json({ success: false, message: "OTP attempt limit exceeded" });
  }

  const apiKey = process.env.TWOFACTOR_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ success: false, message: "OTP service is not configured" });
  }

  try {
    const response = await fetch(
      `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/VERIFY/${encodeURIComponent(challenge.providerSessionId)}/${encodeURIComponent(otp)}`,
    );
    if (!response.ok) throw new Error(`OTP provider returned HTTP ${response.status}`);

    const data = await response.json() as TwoFactorResponse;
    if (data.Status !== "Success") {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    clearOtpChallenge(phoneNo);
    const user = await User.findOneAndUpdate(
      { phoneNo },
      { $set: { isVerified: true }, $setOnInsert: { phoneNo } },
      { new: true, upsert: true, runValidators: true },
    );

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(503).json({ success: false, message: "Authentication is not configured" });
    }

    const token = jwt.sign({ id: user._id.toString() }, jwtSecret, { expiresIn: "30d" });
    return res.status(200).json({
      success: true,
      token,
      user: { id: user._id, phoneNo: user.phoneNo, isVerified: user.isVerified },
    });
  } catch {
    return res.status(502).json({ success: false, message: "OTP verification failed" });
  }
});

export default router;
