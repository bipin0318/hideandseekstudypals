import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";
export function firebaseDatabase() {
  let app = getApps().find((a) => a.name === "study-pals");
  if (!app) {
    let config;
    if (process.env.FIRESTORE_EMULATOR_HOST)
      config = { projectId: process.env.FIREBASE_PROJECT_ID || "demo-study-pals" };
    else {
      const raw =
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        (process.env.FIREBASE_SERVICE_ACCOUNT_FILE
          ? fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, "utf8")
          : null);
      if (!raw) throw Error("Firebase service account has not been configured.");
      const service = JSON.parse(raw);
      config = { credential: cert(service), projectId: service.project_id };
    }
    app = initializeApp(config, "study-pals");
  }
  return getFirestore(app);
}
export const activeReference = (firestore) => firestore.collection("study_pals_meta").doc("active");
