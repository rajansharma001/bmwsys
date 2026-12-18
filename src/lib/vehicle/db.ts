import mongoose from "mongoose";

/**
 * Dedicated Mongoose connection for the Vehicle Management System (VMS).
 * Connects to the same MongoDB database as MONGODB_URI (unless VEHICLE_MONGODB_URI is set),
 * while storing all VMS data strictly inside separate `vms_*` collections so Ticket System
 * collections, counters, reports, backups, and restores can NEVER collide or be harmed.
 */
interface VehicleMongooseCache {
  conn: mongoose.Connection | null;
  promise: Promise<mongoose.Connection> | null;
}

declare global {
  var __bmwtVehicleDbCache: VehicleMongooseCache | undefined;
}

const cached: VehicleMongooseCache = globalThis.__bmwtVehicleDbCache ?? {
  conn: null,
  promise: null,
};

if (!globalThis.__bmwtVehicleDbCache) {
  globalThis.__bmwtVehicleDbCache = cached;
}

export async function connectVehicleDB(): Promise<mongoose.Connection> {
  const uri =
    process.env.VEHICLE_MONGODB_URI?.trim() || process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  if (cached.conn && cached.conn.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const conn = mongoose.createConnection(uri, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    cached.promise = conn.asPromise();
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (err) {
    cached.promise = null;
    throw err;
  }
}
