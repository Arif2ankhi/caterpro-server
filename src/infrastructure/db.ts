import { MongoClient, type Db } from "mongodb";

let client: MongoClient | null = null;
let db: Db | null = null;

const DEFAULT_DB_NAME = "caterpro";

/**
 * Connects to MongoDB once and caches the Db instance.
 */
export async function connectDB(): Promise<Db> {
  if (db) return db;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  const dbName = process.env.DB_NAME || DEFAULT_DB_NAME;

  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  await db.command({ ping: 1 });

  console.log(`[db] Connected to MongoDB database "${dbName}"`);
  return db;
}

/**
 * Returns the connected Db instance. Throws if connectDB() has not run yet.
 */
export function getDB(): Db {
  if (!db) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return db;
}

/**
 * Closes the MongoClient (used for graceful shutdown).
 */
export async function closeDB(): Promise<void> {
  if (!client) return;
  await client.close();
  client = null;
  db = null;
}
