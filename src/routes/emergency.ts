import { Router } from "express";
import type { Request, Response } from "express";
import AlertLog from "../models/AlertLog.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

interface AlertInput {
  timestamp?: string | number;
  location: { latitude: number; longitude: number };
  contactsNotified?: string[];
  status?: "pending" | "sent" | "failed";
}

function isAlertInput(value: unknown): value is AlertInput {
  if (!value || typeof value !== "object") return false;
  const alert = value as Record<string, unknown>;
  const location = alert.location;
  if (!location || typeof location !== "object") return false;
  const point = location as Record<string, unknown>;
  const lat = point.latitude;
  const lon = point.longitude;
  const timestamp = alert.timestamp;
  const validTimestamp = timestamp === undefined
    || (typeof timestamp === "string" || typeof timestamp === "number")
      && !Number.isNaN(new Date(timestamp).getTime());
  return typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lon === "number" && Number.isFinite(lon) && lon >= -180 && lon <= 180
    && validTimestamp
    && (alert.contactsNotified === undefined
      || Array.isArray(alert.contactsNotified)
        && alert.contactsNotified.every((item) => typeof item === "string" && item.length <= 40))
    && (alert.status === undefined || ["pending", "sent", "failed"].includes(String(alert.status)));
}

router.post("/sync", async (req: Request, res: Response) => {
  const user = (req as Request & { user?: { _id: unknown } }).user;
  if (!user) return res.status(401).json({ success: false, message: "Authentication required" });

  const alerts: unknown = req.body?.alerts;
  if (!Array.isArray(alerts) || alerts.length === 0 || alerts.length > 100
    || !alerts.every(isAlertInput)) {
    return res.status(400).json({
      success: false,
      message: "alerts must contain 1 to 100 valid alert records",
    });
  }

  try {
    const toInsert = alerts.map((alert) => ({
      userId: user._id,
      timestamp: alert.timestamp ? new Date(alert.timestamp) : new Date(),
      location: alert.location,
      contactsNotified: alert.contactsNotified ?? [],
      status: alert.status ?? "pending",
      syncedAt: new Date(),
    }));
    const inserted = await AlertLog.insertMany(toInsert, { ordered: true });
    return res.status(201).json({ success: true, insertedCount: inserted.length, inserted });
  } catch {
    return res.status(500).json({ success: false, message: "Sync failed" });
  }
});

export default router;
