import { Router } from "express";
import type { Request, Response } from "express";
import mongoose from "mongoose";
import EmergencyContact from "../models/EmergencyContact.js";
import { authenticate } from "../middleware/auth.js";
import { contactOwnerFilter } from "../utils/contactQuery.js";

const router = Router();
router.use(authenticate);

function authenticatedUserId(req: Request): string {
  const user = (req as Request & { user?: { _id: mongoose.Types.ObjectId } }).user;
  if (!user) throw new Error("Authenticated user missing");
  return user._id.toString();
}

function validContactInput(body: unknown): body is { name: string; phone: string } {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return typeof value.name === "string"
    && value.name.trim().length >= 1
    && value.name.trim().length <= 100
    && typeof value.phone === "string"
    && /^\+?[0-9\s().-]{7,20}$/.test(value.phone);
}

router.post("/add", async (req: Request, res: Response) => {
  if (!validContactInput(req.body)) {
    return res.status(400).json({ success: false, message: "A valid name and phone are required" });
  }
  try {
    const contact = await EmergencyContact.create({
      userId: authenticatedUserId(req),
      name: req.body.name.trim(),
      phone: req.body.phone.trim(),
    });
    return res.status(201).json({ success: true, contact });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to add contact" });
  }
});

router.get("/get", async (req: Request, res: Response) => {
  try {
    const contacts = await EmergencyContact.find(contactOwnerFilter(authenticatedUserId(req)))
      .sort({ createdAt: -1 });
    return res.json({ success: true, contacts });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to load contacts" });
  }
});

router.put("/update/:id", async (req: Request, res: Response) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid contact ID" });
  }
  if (!validContactInput(req.body)) {
    return res.status(400).json({ success: false, message: "A valid name and phone are required" });
  }
  try {
    const updated = await EmergencyContact.findOneAndUpdate(
      contactOwnerFilter(authenticatedUserId(req), req.params.id),
      { name: req.body.name.trim(), phone: req.body.phone.trim() },
      { new: true, runValidators: true },
    );
    if (!updated) return res.status(404).json({ success: false, message: "Contact not found" });
    return res.json({ success: true, contact: updated });
  } catch {
    return res.status(500).json({ success: false, message: "Update failed" });
  }
});

router.delete("/delete/:id", async (req: Request, res: Response) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid contact ID" });
  }
  try {
    const deleted = await EmergencyContact.findOneAndDelete(
      contactOwnerFilter(authenticatedUserId(req), req.params.id),
    );
    if (!deleted) return res.status(404).json({ success: false, message: "Contact not found" });
    return res.json({ success: true, message: "Contact deleted" });
  } catch {
    return res.status(500).json({ success: false, message: "Delete failed" });
  }
});

export default router;
