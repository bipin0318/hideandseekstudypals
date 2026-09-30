import { fileURLToPath } from "node:url";
import { firebaseDatabase, activeReference } from "./firebase-config.mjs";
import { connectionPool, storageClient, checkBucket } from "./database.mjs";
import { schoolTables, writeGeneration } from "./firebase-backup.mjs";
if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON && !process.env.FIREBASE_SERVICE_ACCOUNT_FILE)
  process.env.FIREBASE_SERVICE_ACCOUNT_FILE = fileURLToPath(
    new URL("../firebase-admin-PRIVATE.json", import.meta.url),
  );
let pool;
try {
  const firestore = firebaseDatabase(),
    active = activeReference(firestore);
  if ((await active.get()).exists)
    throw Error("Firebase already contains a school. Stopped without overwriting it.");
  const supabase = storageClient();
  await checkBucket(supabase);
  const transferCheck = await supabase.storage.getBucket("school-transfers");
  if (transferCheck.error) {
    const created = await supabase.storage.createBucket("school-transfers", {
      public: false,
      fileSizeLimit: 20 * 1024 * 1024,
      allowedMimeTypes: ["application/octet-stream"],
    });
    if (created.error) throw Error("Could not create private transfer storage.");
  } else if (transferCheck.data.public) throw Error("school-transfers must be private.");
  pool = connectionPool();
  const client = await pool.connect();
  let rows = {};
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    for (const table of schoolTables)
      rows[table] = (await client.query("SELECT * FROM study_pals." + table)).rows;
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  if (!rows.users.some((u) => u.role === "admin" && u.active === 1))
    throw Error("No active administrator found in the existing cloud school.");
  const generation = await writeGeneration(
    firestore,
    rows,
    supabase.storage.from("school-transfers"),
  );
  await firestore.runTransaction(async (tx) => {
    if ((await tx.get(active)).exists)
      throw Error("Another initialization completed. No school was overwritten.");
    tx.create(active, { generation, created: new Date().toISOString(), backend: "firestore" });
  });
  console.log("Firebase ready. Existing administrator passwords preserved.");
  console.log(
    JSON.stringify({
      accounts: rows.users.length,
      records: rows.records.length,
      files: rows.files.length,
    }),
  );
} catch (error) {
  console.error("Firebase setup stopped:", error.code || error.message);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
