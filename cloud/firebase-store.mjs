// Native Firestore documents; reads are cached and writes are applied at transaction end.
// This keeps existing multi-record attendance and version checks atomic.
export function documentStore(firestore, transaction, generation, { overflow } = {}) {
  const cache = new Map(),
    pending = new Map();
  const reads = new Map(),
    queries = new Map();
  const collection = (table) =>
    firestore.collection("study_pals_schools").doc(generation).collection(table);
  const reference = (table, id) => collection(table).doc(encodeURIComponent(id));
  const key = (table, id) => table + "\0" + id;
  async function decode(row) {
    if (row?._dataObject) {
      row = { ...row, data: await overflow.read(row._dataObject) };
      delete row._dataObject;
    }
    return row;
  }
  async function get(table, id) {
    const k = key(table, id);
    if (pending.has(k)) return pending.get(k)?.row || null;
    if (cache.has(k)) return cache.get(k);
    if (!reads.has(k))
      reads.set(
        k,
        transaction
          .get(reference(table, id))
          .then(async (snap) => (snap.exists ? await decode(snap.data()) : null)),
      );
    const row = await reads.get(k);
    cache.set(k, row);
    return row;
  }
  function matches(row, filters, or = false) {
    const checks = filters.map((f) =>
      f.op === "="
        ? row[f.field] === f.value
        : f.op === ">"
          ? row[f.field] > f.value
          : row[f.field] < f.value,
    );
    return !checks.length || (or ? checks.some(Boolean) : checks.every(Boolean));
  }
  async function rows(table, filters = [], or = false) {
    if (!or && filters.some((f) => f.field === "id" && f.op === "=")) {
      const row = await get(table, filters.find((f) => f.field === "id").value);
      return row && matches(row, filters) ? [row] : [];
    }
    let query = collection(table);
    // Filter unique account/session lookups on the server instead of reading the whole collection.
    if (filters.length === 1 && filters[0].op === "=")
      query = query.where(filters[0].field, "==", filters[0].value);
    const queryKey =
      table +
      ":" +
      (filters.length === 1 && filters[0].op === "=" ? JSON.stringify(filters[0]) : "all");
    const sourceKey = queries.has(table + ":all") ? table + ":all" : queryKey;
    if (!queries.has(sourceKey))
      queries.set(
        sourceKey,
        transaction.get(query).then((snap) =>
          Promise.all(
            snap.docs.map(async (doc) => {
              const row = await decode(doc.data());
              cache.set(key(table, row.id), row);
              return row;
            }),
          ),
        ),
      );
    const found = new Map((await queries.get(sourceKey)).map((row) => [row.id, row]));
    for (const entry of pending.values())
      if (entry.table === table) {
        if (entry.row) found.set(entry.id, entry.row);
        else found.delete(entry.id);
      }
    return [...found.values()].filter((r) => matches(r, filters, or));
  }
  function put(table, id, row) {
    pending.set(key(table, id), { table, id, row });
  }
  const changed = (n) => ({ success: true, meta: { changes: n } });
  async function uniqueUser(row) {
    for (const field of ["login_id", "email"])
      if (row[field]) {
        const duplicates = await rows("users", [{ field, op: "=", value: row[field] }]);
        if (duplicates.some((r) => r.id !== row.id)) throw Error("UNIQUE account " + field);
      }
  }
  const store = {
    get,
    rows,
    async select(
      table,
      {
        filters = [],
        or = false,
        columns = null,
        first = false,
        order = "",
        descending = false,
        limit = 0,
      } = {},
    ) {
      let data = await rows(table, filters, or);
      if (order)
        data.sort(
          (a, b) => String(a[order]).localeCompare(String(b[order])) * (descending ? -1 : 1),
        );
      if (limit) data = data.slice(0, limit);
      if (columns) data = data.map((r) => Object.fromEntries(columns.map((c) => [c, r[c]])));
      return first ? data[0] || null : { results: data };
    },
    async insert(table, row, ignore = false) {
      if (await get(table, row.id)) {
        if (ignore) return changed(0);
        throw Object.assign(Error("This record already exists."), { status: 409 });
      }
      if (table === "users") await uniqueUser(row);
      put(table, row.id, row);
      return changed(1);
    },
    async upsert(table, row) {
      const previous = await get(table, row.id);
      put(table, row.id, { ...previous, ...row });
      return changed(1);
    },
    async update(table, patch, filters, increments = []) {
      const found = await rows(table, filters);
      for (const row of found) {
        const next = { ...row, ...patch };
        for (const field of increments) next[field] = (row[field] || 0) + 1;
        if (table === "users") await uniqueUser(next);
        put(table, row.id, next);
      }
      return changed(found.length);
    },
    async remove(table, filters = []) {
      const found = await rows(table, filters);
      for (const row of found) put(table, row.id, null);
      return changed(found.length);
    },
    async batch(actions) {
      const results = [];
      for (const action of actions) results.push(await action());
      return results;
    },
    async sessionUser(id, now) {
      const session = await get("sessions", id);
      if (!session || session.expires <= now) return null;
      const user = await get("users", session.user_id);
      return user && user.auth_version === session.auth_version && user.password_hash ? user : null;
    },
    async createSession(id, expires, userId, version, passwordHash) {
      const user = await get("users", userId);
      if (
        !user ||
        user.active !== 1 ||
        user.auth_version !== version ||
        user.password_hash !== passwordHash
      )
        return changed(0);
      return store.insert("sessions", { id, expires, user_id: userId, auth_version: version });
    },
    async loginLimit(id, expires, now) {
      const previous = await get("login_limits", id);
      const row = {
        id,
        count: !previous || previous.expires < now ? 1 : previous.count + 1,
        expires: !previous || previous.expires < now ? expires : previous.expires,
      };
      put("login_limits", id, row);
      return row;
    },
    async auditList() {
      // Fetch only the displayed entries, then resolve names together within this request.
      const snapshot = await transaction.get(
        collection("audit").orderBy("created", "desc").limit(100),
      );
      const result = await Promise.all(
        snapshot.docs.map(async (doc) => {
          const entry = doc.data();
          return { ...entry, name: (await get("users", entry.user_id))?.name || null };
        }),
      );
      return { results: result };
    },
    async attendance(serialized, classId, userId, created, updated) {
      const incoming = JSON.parse(serialized),
        existing = [];
      const previous = await Promise.all(incoming.map((row) => get("records", row.id)));
      for (const [index, row] of incoming.entries()) {
        const old = previous[index];
        if (
          (!old && row.version !== 0) ||
          (old && (old.kind !== "attendance" || old.version !== row.version))
        )
          return changed(0);
        existing.push(old);
      }
      incoming.forEach((row, i) =>
        put("records", row.id, {
          id: row.id,
          kind: "attendance",
          class_id: classId,
          student_id: row.studentId,
          parent_id: null,
          data: row.data,
          created_by: existing[i]?.created_by || userId,
          created: existing[i]?.created || created,
          updated,
          version: (existing[i]?.version || 0) + 1,
        }),
      );
      return changed(incoming.length);
    },
    async flush() {
      for (const entry of pending.values()) {
        if (!entry.row) {
          transaction.delete(reference(entry.table, entry.id));
          continue;
        }
        let row = { ...entry.row };
        if (typeof row.data === "string" && Buffer.byteLength(row.data) > 650000) {
          if (!overflow) throw Error("Large record storage is unavailable.");
          row._dataObject = await overflow.write(row.data);
          delete row.data;
        }
        transaction.set(reference(entry.table, entry.id), row);
      }
    },
  };
  return store;
}
