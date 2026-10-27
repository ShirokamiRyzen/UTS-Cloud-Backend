import mysql from "mysql2/promise";
import { env } from "../config/env";
import { closeDb, initDb } from "../db";
import { seedDemo } from "./seed-demo";

const quotedName = (name: string): string => `\`${name.replace(/`/g, "")}\``;

const dropDatabase = async (): Promise<void> => {
  const admin = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
  });

  try {
    await admin.query(`DROP DATABASE IF EXISTS ${quotedName(env.db.name)}`);
  } finally {
    await admin.end();
  }
};

const shouldSeed = process.argv.includes("--seed");

try {
  await dropDatabase();
  await initDb();
  console.log(`Database ${env.db.name} berhasil dibuat ulang.`);

  if (shouldSeed) {
    await seedDemo();
    console.log("Seed demo berhasil.");
  }
} catch (error) {
  console.error("migrate:fresh gagal:", error);
  process.exitCode = 1;
} finally {
  await closeDb().catch(() => undefined);
}
