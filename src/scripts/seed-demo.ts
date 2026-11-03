import { closeDb, exec, initDb, rows } from "../db";

const users = [
  { username: "user1", displayName: "User Satu" },
  { username: "user2", displayName: "User Dua" },
];

export const seedDemo = async (): Promise<void> => {
  await initDb();

  const passwordHash = await Bun.password.hash("user123");

  for (const user of users) {
    await exec(
      `INSERT INTO readers (username, display_name, password_hash, balance)
       VALUES (?, ?, ?, 10000)
       ON DUPLICATE KEY UPDATE
         display_name = VALUES(display_name),
         password_hash = VALUES(password_hash),
         balance = 10000`,
      [user.username, user.displayName, passwordHash]
    );
  }

  const readers = await rows(
    "SELECT id, username, display_name, balance FROM readers WHERE username IN ('user1', 'user2') ORDER BY username"
  );

  console.log("Akun user siap:");
  console.log(readers);
  console.log("Login: username=user1 / user2 password=user123");
  console.log("Saldo: Rp10.000");
};

if (import.meta.main) {
  try {
    await seedDemo();
  } catch (error) {
    console.error("Seed demo gagal:", error);
    process.exitCode = 1;
  } finally {
    await closeDb().catch(() => undefined);
  }
}
