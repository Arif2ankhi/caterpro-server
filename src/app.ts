import cors from "cors";
import express from "express";
import { errorHandler, notFoundHandler } from "./infrastructure/error.middleware.js";
import { getDB } from "./infrastructure/db.js";
import apiRoutes from "./routes/index.js";

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", async (_req, res) => {
  let databaseLine = "CaterPro is not connected to MongoDB";
  try {
    await getDB().command({ ping: 1 });
    databaseLine = "CaterPro is connected to MongoDB";
  } catch {
    // keep the not-connected message
  }

  res.type("text/plain").send(`CaterPro is Running\n${databaseLine}`);
});

app.use("/api/v1", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
