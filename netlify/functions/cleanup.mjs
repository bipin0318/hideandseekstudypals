import { storageClient } from "../../cloud/database.mjs";
import { firebaseDatabase, activeReference } from "../../cloud/firebase-config.mjs";
export default async function cleanup() {
  const bucket = storageClient().storage.from("school-transfers");
  for (const [prefix, age] of [
    ["transfers", 3 * 3600000],
    ["responses", 10 * 60000],
  ]) {
    const { data, error } = await bucket.list(prefix, {
      limit: 100,
      sortBy: { column: "created_at", order: "asc" },
    });
    if (error) throw Error("Temporary storage cleanup failed");
    const expired = data
      .filter((f) => f.created_at && Date.parse(f.created_at) < Date.now() - age)
      .map((f) => prefix + "/" + f.name);
    if (expired.length) {
      const result = await bucket.remove(expired);
      if (result.error) throw Error("Temporary storage cleanup failed");
    }
  }
  const db = firebaseDatabase(),
    active = await activeReference(db).get();
  if (active.exists) {
    const docs = await db
      .collection("study_pals_schools")
      .doc(active.data().generation)
      .collection("transfers")
      .where("cleanupAfter", "<", Date.now())
      .limit(100)
      .get();
    if (docs.size) {
      const batch = db.batch();
      docs.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  return new Response(null, { status: 204 });
}
export const config = { schedule: "0 * * * *" };
