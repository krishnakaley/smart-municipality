import mongoose from 'mongoose';

const cache = (globalThis._mongoose ??= {});

export default function connectDB() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  cache.promise ??= mongoose
    .connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'municipality' })
    .catch((error) => {
      cache.promise = undefined;
      throw error;
    });
  return cache.promise;
}
