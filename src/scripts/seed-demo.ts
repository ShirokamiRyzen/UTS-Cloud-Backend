import { closeDb, exec, initDb, one } from "../db";

const main = async (): Promise<void> => {
  await initDb();

  const passwordHash = await Bun.password.hash("demo12345");

  await exec(
    `INSERT INTO readers (username, display_name, password_hash, balance)
     VALUES ('demo', 'Demo Reader', ?, 10000)
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       password_hash = VALUES(password_hash),
       balance = 10000`,
    [passwordHash]
  );

  const reader = await one(
    "SELECT id, username, display_name, balance FROM readers WHERE username = 'demo' LIMIT 1"
  );

  console.log("Akun demo siap:");
  console.log(reader);
  console.log("Login: username=demo password=demo12345");
  console.log("Saldo: Rp10.000");

  await closeDb();
};

await main().catch(async (error) => {
  console.error("Seed demo gagal:", error);
  await closeDb().catch(() => undefined);
  process.exit(1);
});
