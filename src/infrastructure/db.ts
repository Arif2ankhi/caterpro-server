import { MongoClient, type Db } from "mongodb";

interface MongoConnectionCache {
  client?: MongoClient;
  db?: Db;
  promise?: Promise<Db>;
}

// Reuse the connection across warm serverless invocations and dev hot reloads.
const globalForMongo = globalThis as typeof globalThis & {
  __caterproMongo?: MongoConnectionCache;
};
const cache = (globalForMongo.__caterproMongo ??= {});

const DEFAULT_DB_NAME = "CATERPRO";

/**
 * Connects to MongoDB once and caches the Db instance.
 */
export async function connectDB(): Promise<Db> {
  if (cache.db) return cache.db;

  if (!cache.promise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error("MONGODB_URI is not defined in environment variables");
    }

    const dbName = process.env.DB_NAME || DEFAULT_DB_NAME;
    const client = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });

    cache.promise = (async () => {
      try {
        await client.connect();
        const db = client.db(dbName);
        await db.command({ ping: 1 });
        cache.client = client;
        cache.db = db;
        console.log("You successfully connected to MongoDB!");
        return db;
      } catch (error) {
        cache.promise = undefined;
        await client.close().catch(() => undefined);
        throw error;
      }
    })();
  }

  return cache.promise;
}

/**
 * Returns the connected Db instance. Throws if connectDB() has not run yet.
 */
export function getDB(): Db {
  if (!cache.db) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return cache.db;
}

/**
 * Closes the MongoClient (used for graceful shutdown / CLI scripts only).
 */
export async function closeDB(): Promise<void> {
  if (cache.promise) {
    await cache.promise.catch(() => undefined);
  }
  const client = cache.client;
  cache.client = undefined;
  cache.db = undefined;
  cache.promise = undefined;
  if (client) {
    await client.close();
  }
}
