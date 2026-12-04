import mongoose from "mongoose";

// Prevent MongoDB NoSQL operator injection globally
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __bmwtMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__bmwtMongooseCache ?? {
  conn: null,
  promise: null,
};

if (!globalThis.__bmwtMongooseCache) {
  globalThis.__bmwtMongooseCache = cached;
}

export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (err) {
    cached.promise = null;
    throw err;
  }
}

/**
 * Runs a callback inside a MongoDB transaction when supported (Atlas / replica set),
 * falling back gracefully to non-transactional execution on standalone instances.
 */
export async function withMongoTransaction<T>(
  work: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  await connectDB();
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("Transaction numbers are only allowed on a replica set") ||
      msg.includes("does not support transactions")
    ) {
      return await work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
