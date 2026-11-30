import express, { type Application } from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import contactsRoutes from "./routes/contacts.js";
import emergencyRoutes from "./routes/emergency.js";

dotenv.config();

const app: Application = express();
const allowedOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(express.json({ limit: "256kb" }));
app.use(cors({
  origin(origin, callback) {
    // Permit non-browser clients without an Origin header.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/contacts", contactsRoutes);
app.use("/api/emergency", emergencyRoutes);

async function startServer() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("MONGO_URI missing in environment");
  await mongoose.connect(mongoUri);

  const port = Number(process.env.PORT ?? 5000);
  app.listen(port, () => console.log(`SafeHer API listening on port ${port}`));
}

if (process.env.NODE_ENV !== "test") {
  startServer().catch((error: unknown) => {
    console.error("SafeHer server failed to start", error);
    process.exit(1);
  });
}

export default app;
