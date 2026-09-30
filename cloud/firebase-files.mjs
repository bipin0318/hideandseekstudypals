// Files remain private in Supabase. Firestore holds only their access-controlled metadata.
export function firebaseFiles(store, bucket, transfers) {
  const created = [],
    removed = [],
    metadata = [];
  return {
    async put(id, bytes, options = {}) {
      const old = await store.get("file_objects", id);
      const name = "school/" + crypto.randomUUID();
      const { error } = await bucket.upload(name, bytes, {
        contentType: options.httpMetadata?.contentType || "application/pdf",
        upsert: false,
      });
      if (error) throw Error("File upload failed. Please try again.");
      created.push(name);
      await store.upsert("file_objects", { id, object_key: name });
      if (old) removed.push(old.object_key);
    },
    async get(id) {
      const row = await store.get("file_objects", id);
      if (!row) return null;
      const { data, error } = await bucket.download(row.object_key);
      if (error) throw Error("File storage is unavailable.");
      return { body: new Uint8Array(await data.arrayBuffer()) };
    },
    async delete(id) {
      const row = await store.get("file_objects", id);
      if (row) removed.push(row.object_key);
      await store.remove("file_objects", [{ field: "id", op: "=", value: id }]);
    },
    overflow: {
      async read(name) {
        const { data, error } = await transfers.download(name);
        if (error) throw Error("Annotation data is unavailable.");
        return data.text();
      },
      async write(text) {
        const name = "records/" + crypto.randomUUID();
        const { error } = await transfers.upload(name, Buffer.from(text), {
          contentType: "application/octet-stream",
        });
        if (error) throw Error("Annotation data could not be saved.");
        metadata.push(name);
        return name;
      },
    },
    async finish(committed) {
      if (committed === null) return;
      const targets = committed ? removed : created;
      for (let i = 0; i < targets.length; i += 100) {
        const { error } = await bucket.remove(targets.slice(i, i + 100));
        if (error) console.error("Unused file cleanup needs retry.");
      }
      if (!committed && metadata.length) await transfers.remove(metadata);
    },
  };
}
