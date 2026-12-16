import "dotenv/config";
import app from "./app.js";
import { closeDB, connectDB } from "./infrastructure/db.js";

const PORT = Number(process.env.PORT) || 5000;

async function start(): Promise<void> {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`[server] CaterPro API running on http://localhost:${PORT}`);
      console.log(`[server] Health check: http://localhost:${PORT}/api/v1/health`);
    });

    const shutdown = (signal: string): void => {
      console.log(`[server] ${signal} received, shutting down...`);
      server.close(() => {
        void closeDB().finally(() => process.exit(0));
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("[server] Failed to start:", error);
    process.exit(1);
  }
}

void start();
