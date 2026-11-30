import type { Request, Response, NextFunction } from "express";

interface OtpChallenge {
  providerSessionId: string;
  expiresAt: number;
  attempts: number;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const challenges = new Map<string, OtpChallenge>();

export function issueOtpChallenge(
  phoneNo: string,
  providerSessionId: string,
  now = Date.now(),
): number {
  const expiresAt = now + OTP_TTL_MS;
  challenges.set(phoneNo, { providerSessionId, expiresAt, attempts: 0 });
  return expiresAt;
}

export function getOtpChallenge(
  phoneNo: string,
  now = Date.now(),
): OtpChallenge | undefined {
  const challenge = challenges.get(phoneNo);
  if (!challenge) return undefined;
  if (challenge.expiresAt <= now) {
    challenges.delete(phoneNo);
    return undefined;
  }
  return challenge;
}

export function recordOtpAttempt(phoneNo: string): boolean {
  const challenge = challenges.get(phoneNo);
  if (!challenge) return false;
  challenge.attempts += 1;
  if (challenge.attempts > MAX_OTP_ATTEMPTS) {
    challenges.delete(phoneNo);
    return false;
  }
  return true;
}

export function clearOtpChallenge(phoneNo: string): void {
  challenges.delete(phoneNo);
}

interface RateLimitOptions {
  windowMs: number;
  max: number;
  key: (req: Request) => string;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/**
 * Small single-process limiter. For multi-instance deployments, replace the
 * in-memory store with a shared Redis-backed store.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const entries = new Map<string, RateLimitEntry>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = options.key(req);
    let entry = entries.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      entries.set(key, entry);
    }

    entry.count += 1;
    res.setHeader("RateLimit-Limit", String(options.max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, options.max - entry.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > options.max) {
      res.status(429).json({
        success: false,
        message: "Too many requests. Please try again later.",
      });
      return;
    }

    // Bound memory use from arbitrary client IPs.
    if (entries.size > 10_000) {
      for (const [entryKey, value] of entries) {
        if (value.resetAt <= now) entries.delete(entryKey);
      }
    }

    next();
  };
}
