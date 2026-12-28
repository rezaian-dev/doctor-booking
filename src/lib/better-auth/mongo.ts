// 🗄️ Native MongoDB client for Better Auth's adapter.
//    Cached on globalThis so warm serverless invocations reuse one connection.
import { MongoClient, type Db } from "mongodb";

type AuthMongo = { client: MongoClient; db: Db };

const globalForAuthMongo = globalThis as typeof globalThis & {
  betterAuthMongo?: AuthMongo;
};

export function getAuthMongo(): AuthMongo {
  if (globalForAuthMongo.betterAuthMongo) return globalForAuthMongo.betterAuthMongo;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    // 🚫 No dummy fallback: a missing URI must fail loudly.
    throw new Error("MONGODB_URI is not set");
  }

  const client = new MongoClient(uri);
  // `client.db()` uses the database named in the URI (sepehr_doctor).
  const created: AuthMongo = { client, db: client.db() };
  globalForAuthMongo.betterAuthMongo = created;
  return created;
}
