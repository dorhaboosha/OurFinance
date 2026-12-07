import "dotenv/config";

// Runs before each test file imports app code, so every Prisma client the app
// creates points at the test database, never the development one.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

// Never the real Pusher, whatever .env says (realtime.test.ts sets its own values).
for (const name of ["PUSHER_APP_ID", "PUSHER_KEY", "PUSHER_SECRET", "PUSHER_CLUSTER"]) {
  process.env[name] = "";
}
