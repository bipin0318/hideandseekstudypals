import initSqlJs from "sql.js";
export const tables = {
  users: [
    "id",
    "email",
    "name",
    "role",
    "active",
    "student_ids",
    "identity",
    "login_id",
    "password_hash",
    "must_change",
    "auth_version",
    "created",
  ],
  records: [
    "id",
    "kind",
    "class_id",
    "student_id",
    "parent_id",
    "data",
    "created_by",
    "created",
    "updated",
    "version",
  ],
  files: [
    "id",
    "name",
    "mime",
    "size",
    "class_id",
    "student_id",
    "parent_id",
    "owner_id",
    "subject",
    "created",
  ],
  settings: ["id", "data"],
  audit: ["id", "user_id", "action", "target", "created"],
  notification_reads: ["id", "user_id", "record_id"],
};
export async function readBackup(text) {
  const source = JSON.parse(text);
  let rows;
  if (source.format === "study-pals-local-backup" && source.version === 1) {
    const SQL = await initSqlJs();
    const sqlite = new SQL.Database(Buffer.from(source.database, "base64"));
    try {
      rows = {};
      for (const table of Object.keys(tables)) {
        const result = sqlite.exec("SELECT * FROM " + table)[0];
        rows[table] = result
          ? result.values.map((values) =>
              Object.fromEntries(result.columns.map((column, i) => [column, values[i]])),
            )
          : [];
      }
    } finally {
      sqlite.close();
    }
  } else if (source.format === "study-pals-cloud-backup" && source.version === 1)
    rows = source.tables;
  else throw Error("Choose a Study Pals local or cloud backup JSON file.");
  const uploads = source.uploads;
  if (!rows || !uploads || typeof uploads !== "object") throw Error("Incomplete backup.");
  for (const [table, columns] of Object.entries(tables)) {
    if (!Array.isArray(rows[table])) throw Error("Missing backup table: " + table);
    const ids = new Set();
    for (const row of rows[table]) {
      if (typeof row.id !== "string" || !row.id || ids.has(row.id))
        throw Error("Invalid or duplicate record in " + table);
      ids.add(row.id);
      for (const column of columns) {
        if (row[column] === undefined) row[column] = null;
        else if (row[column] !== null && !["string", "number"].includes(typeof row[column]))
          throw Error("Invalid backup value.");
      }
    }
  }
  if (!rows.users.some((u) => u.role === "admin" && u.active === 1 && u.password_hash))
    throw Error("The backup must contain an active school administrator.");
  for (const u of rows.users) {
    if (!Array.isArray(JSON.parse(u.student_ids))) throw Error("Invalid account links.");
  }
  const fileIds = new Set(rows.files.map((f) => f.id));
  for (const r of rows.records) {
    const data = JSON.parse(r.data);
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw Error("Invalid school record.");
    for (const id of [data.fileId, data.checkedFileId])
      if (id && !fileIds.has(id)) throw Error("A record refers to a missing uploaded file.");
  }
  for (const f of rows.files) {
    if (typeof uploads[f.id] !== "string") throw Error("A backup upload is missing: " + f.name);
    const bytes = Buffer.from(uploads[f.id], "base64");
    if (bytes.length !== f.size) throw Error("An upload is incomplete: " + f.name);
    if (!["application/pdf", "image/png", "image/jpeg"].includes(f.mime))
      throw Error("Unsupported upload type.");
  }
  return { tables: rows, uploads };
}
export async function importBackup(db, storage, backup, { replace = false } = {}) {
  const count = await db.prepare("SELECT count(*)::integer AS count FROM users").first();
  if (count.count && !replace)
    throw Error(
      "The cloud database already contains school data. Import stopped without overwriting it.",
    );
  if (replace) {
    const old = (await db.prepare("SELECT id FROM file_objects").all()).results;
    for (const f of old) await storage.delete(f.id);
    for (const table of [...Object.keys(tables), "sessions", "login_limits"])
      await db.prepare("DELETE FROM " + table).run();
  }
  for (const [table, columns] of Object.entries(tables))
    for (const row of backup.tables[table])
      await db
        .prepare(
          "INSERT INTO " +
            table +
            " (" +
            columns.join(",") +
            ") VALUES (" +
            columns.map(() => "?").join(",") +
            ")",
        )
        .bind(...columns.map((c) => row[c] ?? null))
        .run();
  for (const f of backup.tables.files)
    await storage.put(f.id, Buffer.from(backup.uploads[f.id], "base64"), {
      httpMetadata: { contentType: f.mime },
    });
  return {
    accounts: backup.tables.users.length,
    records: backup.tables.records.length,
    files: backup.tables.files.length,
  };
}
export async function exportBackup(db, storage) {
  const rows = {};
  for (const table of Object.keys(tables))
    rows[table] = (await db.prepare("SELECT * FROM " + table).all()).results;
  const uploads = {};
  for (const f of rows.files) {
    const file = await storage.get(f.id);
    if (!file) throw Error("Missing cloud file: " + f.name);
    uploads[f.id] = Buffer.from(file.body).toString("base64");
  }
  return {
    format: "study-pals-cloud-backup",
    version: 1,
    created: new Date().toISOString(),
    tables: rows,
    uploads,
  };
}
