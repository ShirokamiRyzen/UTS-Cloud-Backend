import mysql from "mysql2/promise";
import type { PoolConnection } from "mysql2/promise";
import { env } from "../config/env";

export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: "utf8mb4",
  dateStrings: true,
  multipleStatements: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
});

(pool as any).on("error", (error: unknown) => {
  console.error("[db] pool error:", error);
});

let initialized = false;

export async function initDb(): Promise<void> {
  if (initialized) return;

  const admin = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    const database = env.db.name.replace(/`/g, "");
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await admin.end();
  }

  const schema = await Bun.file(new URL("../../schema.sql", import.meta.url)).text();
  await pool.query(schema);
  initialized = true;
}

export async function rows(sql: string, params: any[] = []): Promise<any[]> {
  const [result] = await pool.query(sql, params);
  return result as any[];
}

export async function one(sql: string, params: any[] = []): Promise<any | null> {
  const result = await rows(sql, params);
  return result[0] ?? null;
}

export async function exec(sql: string, params: any[] = []): Promise<any> {
  const [result] = await pool.execute(sql, params);
  return result;
}

export async function withTransaction<T>(
  handler: (connection: PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await handler(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // ignore rollback failure, original error is more useful
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
