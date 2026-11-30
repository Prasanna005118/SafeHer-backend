import type { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import User from "../models/User.js";

interface SafeHerJwtPayload extends JwtPayload {
  id: string;
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, message: "Bearer token required" });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ success: false, message: "Bearer token required" });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(503).json({ success: false, message: "Authentication is not configured" });
    return;
  }

  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string" || typeof (decoded as SafeHerJwtPayload).id !== "string") {
      res.status(401).json({ success: false, message: "Invalid token payload" });
      return;
    }

    const user = await User.findById((decoded as SafeHerJwtPayload).id);
    if (!user || !user.isVerified) {
      res.status(401).json({ success: false, message: "Invalid or unverified user" });
      return;
    }

    (req as Request & { user?: typeof user }).user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};
