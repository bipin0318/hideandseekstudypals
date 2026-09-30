import {readFileSync} from "node:fs";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

export function connectionPool() {
  let connectionString = process.env.DATABASE_URL;
  if (!connectionString)
    throw Error("Set DATABASE_URL to your Supabase Session pooler connection string.");
  const url = new URL(connectionString);
  for (const key of ["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert"])
    url.searchParams.delete(key);
  if (process.env.DATABASE_PASSWORD) url.password = process.env.DATABASE_PASSWORD;
  connectionString = url.href;
  // Certificate checking stays enabled. Add the downloaded CA only if your project needs it.
  return new pg.Pool({
    connectionString,
    ssl: {
      rejectUnauthorized: true,
      ...(process.env.DATABASE_CA_CERT
        ? { ca: process.env.DATABASE_CA_CERT.replaceAll("\\n", "\n") }
        : {ca:readFileSync(new URL("./database-ca.crt",import.meta.url),"utf8")}),
    },
    max: 5,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
  });
}
export function database(client) {
  function prepare(sql) {
    let values = [];
    if (sql.startsWith("INSERT OR IGNORE "))
      sql = sql.replace("INSERT OR IGNORE", "INSERT") + " ON CONFLICT DO NOTHING";
    let parameter = 0;
    sql = sql.replace(/\?/g, () => "$" + ++parameter);
    const query = () => client.query(sql, values);
    return {
      bind(...args) {
        values = args;
        return this;
      },
      async first(column) {
        const row = (await query()).rows[0];
        return column ? row?.[column] : row || null;
      },
      async all() {
        return { results: (await query()).rows, success: true };
      },
      async run() {
        const result = await query();
        return { success: true, meta: { changes: result.rowCount ?? result.affectedRows ?? 0 } };
      },
    };
  }
  return {
    prepare,
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  };
}
export function storageClient() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)
    throw Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY on the server.");
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
export async function checkBucket(supabase, create = false) {
  const name = process.env.STORAGE_BUCKET || "school-files";
  const { data, error } = await supabase.storage.getBucket(name);
  if (error) {
    if (!create)
      throw Error(
        "Private school-files bucket is missing or storage access failed. Run npm run db:setup.",
      );
    const result = await supabase.storage.createBucket(name, {
      public: false,
      fileSizeLimit: 50 * 1024 * 1024,
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    });
    if (result.error)
      throw Error("Could not create the private storage bucket: " + result.error.message);
  } else if (data.public)
    throw Error(
      "The school storage bucket must be private. Disable Public bucket in Supabase Storage.",
    );
  return supabase.storage.from(name);
}
// File replacements use new object keys. A database rollback never destroys the old file.
export function fileStorage(db, bucket) {
  const created = [],
    removed = [];
  async function key(id) {
    return (await db.prepare("SELECT object_key FROM file_objects WHERE id=?").bind(id).first())
      ?.object_key;
  }
  return {
    async put(id, bytes, options = {}) {
      const old = await key(id);
      const name = "school/" + crypto.randomUUID();
      const { error } = await bucket.upload(name, bytes, {
        contentType: options.httpMetadata?.contentType || "application/pdf",
        upsert: false,
      });
      if (error) throw Error("File upload failed. Please try again.");
      created.push(name);
      await db
        .prepare(
          "INSERT INTO file_objects(id,object_key) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET object_key=excluded.object_key",
        )
        .bind(id, name)
        .run();
      if (old) removed.push(old);
    },
    async get(id) {
      const name = await key(id);
      if (!name) return null;
      const { data, error } = await bucket.download(name);
      if (error) throw Error("File storage is unavailable. Please try again.");
      return { body: new Uint8Array(await data.arrayBuffer()) };
    },
    async delete(id) {
      const name = await key(id);
      if (name) removed.push(name);
      await db.prepare("DELETE FROM file_objects WHERE id=?").bind(id).run();
    },
    async finish(committed) {
      if (committed === null) {
        console.error("Commit outcome unknown; private files retained for reconciliation.");
        return;
      }
      const keys = committed ? removed : created;
      for (let i = 0; i < keys.length; i += 100) {
        const { error } = await bucket.remove(keys.slice(i, i + 100));
        if (error) console.error("Unused private file cleanup needs retry.");
      }
    },
  };
}
