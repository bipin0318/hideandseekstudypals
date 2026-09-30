import { activeReference } from "./firebase-config.mjs";
import { tables, readBackup } from "./backup.mjs";
export const schoolTables = [...Object.keys(tables), "file_objects"];
export async function writeGeneration(firestore, rows, transfers) {
  const generation = crypto.randomUUID(),
    root = firestore.collection("study_pals_schools").doc(generation);
  let batch = firestore.batch(),
    count = 0;
  for (const table of schoolTables)
    for (const source of rows[table] || []) {
      const row = { ...source };
      if (typeof row.data === "string" && Buffer.byteLength(row.data) > 650000) {
        const key = "records/" + crypto.randomUUID();
        const { error } = await transfers.upload(key, Buffer.from(row.data), {
          contentType: "application/octet-stream",
        });
        if (error) throw Error("Could not store large annotation data.");
        row._dataObject = key;
        delete row.data;
      }
      batch.set(root.collection(table).doc(encodeURIComponent(row.id)), row);
      if (++count === 350) {
        await batch.commit();
        batch = firestore.batch();
        count = 0;
      }
    }
  if (count) await batch.commit();
  return generation;
}
export async function exportFirebaseBackup(store, files) {
  const rows = {};
  for (const table of Object.keys(tables)) rows[table] = await store.rows(table);
  const uploads = {};
  for (const file of rows.files) {
    const data = await files.get(file.id);
    if (!data) throw Error("Missing backup file");
    uploads[file.id] = Buffer.from(data.body).toString("base64");
  }
  return {
    format: "study-pals-cloud-backup",
    version: 1,
    created: new Date().toISOString(),
    tables: rows,
    uploads,
  };
}
export async function prepareRestore(firestore, bucket, transfers, text) {
  const backup = await readBackup(text);
  const rows = { ...backup.tables, file_objects: [] };
  for (const file of rows.files) {
    const key = "school/" + crypto.randomUUID();
    const { error } = await bucket.upload(key, Buffer.from(backup.uploads[file.id], "base64"), {
      contentType: file.mime,
      upsert: false,
    });
    if (error)
      throw Error(
        "A backup file could not be uploaded. Existing school data has not been replaced.",
      );
    rows.file_objects.push({ id: file.id, object_key: key });
  }
  return writeGeneration(firestore, rows, transfers);
}
