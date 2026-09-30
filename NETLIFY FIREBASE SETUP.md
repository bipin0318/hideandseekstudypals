# Netlify + Firebase setup

**Status, 30 September 2026:** Firebase initialized and existing cloud accounts copied (one administrator, one teacher). Administrator sign-in verified. Continue with section 3. Do not run initialization again. Changes made on the Render site after migration will not appear in Firebase.

This is the current setup. CLOUD SETUP.md and Study-Pals-Cloud-Deploy.zip belong to the earlier Render version. Use the new Study-Pals-Netlify-Firebase.zip for this version.

Your page design remains in index.html, style.css and script.js. School records and accounts use Firestore through private Netlify Functions. Uploaded images, PDFs and large annotation data remain in private Supabase storage. Existing school login IDs and passwords are preserved during migration; Firebase Authentication is not needed.

## 1. Create Firebase (do this first)

1. Open https://console.firebase.google.com/ and sign in with Google.
2. Choose Create a project / Add project. Give it a name such as Hide and Seek Study Pals. Google Analytics is optional; you can turn it off.
3. In the project, open Build > Firestore Database > Create database.
4. Select Standard edition and the default database. Choose a nearby available region (Mumbai / asia-south1 if available). The database location cannot be changed later.
5. Choose Production mode, then create the database. Do not choose Test mode.
6. Open the gear beside Project overview > Project settings > Service accounts.
7. Under Firebase Admin SDK, click Generate new private key, then Generate key. A JSON file downloads.
8. Move and rename that downloaded JSON file to:

   C:\Users\acer\Documents\AI Works\Hide and Seek\Codex2.0\firebase-admin-PRIVATE.json

   Keep the entire JSON file unchanged. Check that the file ends in .json, not .json.txt. This is a secret server key: do not upload it to GitHub or paste its contents into chat.
9. Tell me the file is saved. I can check the connection and copy the current cloud school for you.

Do not enable Firebase Storage or upgrade to Blaze for this setup. Leave Firestore Rules in production/deny-all mode. The supplied firestore.rules contains the intended rules; the server uses its private Admin SDK credentials, and checks each school user's permissions itself.

## 2. Copy the current school into Firebase

Arrange a short pause in school edits on the Render site while copying and switching websites. Changes made on Render after the copy will not synchronize to Firebase.

I can do this after you save the JSON key. If doing it yourself: in this project folder, run npm install, then npm run firebase:setup. The local .env must still contain the existing Supabase connection and storage credentials.

This copies current accounts, password hashes, classes, timetables, homework, submissions, attendance, exams, marks, notifications and file references. It leaves the old database unchanged, and creates a private school-transfers bucket for larger uploads/downloads. It refuses to replace an already initialized Firebase school.

Wait for the Firebase ready message before deploying. Do not delete the Supabase project: it still stores your files. No new .cmd or .ps1 launcher is required.

## 3. Put the new code on GitHub

1. Extract Study-Pals-Netlify-Firebase.zip into a new folder.
2. Create a new private GitHub repository (for example study-pals-netlify).
3. Upload the extracted contents, so package.json and netlify.toml are at the repository's top level. Do not upload the ZIP itself or a surrounding folder.

Use only the files from this new ZIP. Do not upload .env, firebase-admin-PRIVATE.json, login text files, your local data folder, node_modules, or the old Render ZIP.

## 4. Set up Netlify

1. Sign in at https://app.netlify.com/ and choose Add new project / Import an existing project.
2. Choose GitHub and the new repository.
3. Use the main branch. Leave Base directory blank.
4. Build command: npm run build:netlify
5. Publish directory: public
6. Functions directory: netlify/functions (also defined in netlify.toml).
7. Add the environment variables below, then deploy. If Netlify deploys immediately, add them under Project configuration > Environment variables, then trigger a new deploy.

| Name | Value |
| --- | --- |
| FIREBASE_SERVICE_ACCOUNT_JSON | The complete contents of firebase-admin-PRIVATE.json, including opening/closing braces. Paste as one variable value, with no extra wrapping quotes. |
| SUPABASE_URL | Copy the value already in your local .env. |
| SUPABASE_SECRET_KEY | Copy the server-only secret value already in your local .env. |
| STORAGE_BUCKET | school-files |

For easier entry, the four values are saved in NETLIFY-ENV-PRIVATE.env in this folder. In Netlify Environment variables, use Add a variable > Import from an .env file if available, or copy each value into its named variable. Do not upload this private file to GitHub.

Use server/function scope if Netlify offers scopes. Never put these secrets in the public folder, script.js, or GitHub. Keep private_key's literal backslash-n escapes exactly as they appear in the downloaded JSON.

You do not need DATABASE_URL, DATABASE_PASSWORD or DATABASE_CA_CERT on Netlify. APP_ORIGIN can be left unset: the code uses Netlify's production URL automatically. If you later attach a custom domain, set APP_ORIGIN to that exact HTTPS origin with no path, then redeploy. Do not carry over a Render APP_ORIGIN.

Use Git-connected deployment, not Netlify's drag-and-drop static-only upload: this site requires its Functions.

## 5. Check before sharing the new address

1. Open the new HTTPS .netlify.app address.
2. Sign in with your existing cloud administrator credentials from Cloud-Admin-Login-PRIVATE.txt (or your current password if changed).
3. In Netlify's Functions list, confirm api and cleanup are deployed.
4. Use different browsers/devices for teacher and student. Create one homework item and attendance entry; refresh the other device, or wait for the portal's normal refresh when no form is open.
5. Preview a PDF with several pages. Submit homework, mark every page, finish checking, and publish it. Verify the student can open the checked copy and its marks. Check the same flow for exams.
6. Use the new Netlify address for everyone after checking. Stop using Render for school changes; its database is separate now. Retire the Render service after confirming the switch.

Opening index.html directly remains a local recovery copy and does not share data. Use the Netlify address for the shared school.

## Limits and troubleshooting

The selected services have free quotas, not unlimited free usage. Firestore reads increase with school size and active users; Netlify and Supabase also have usage/storage limits. Keep billing disabled if you do not want paid usage. This setup avoids Render's free web-service sleep page, but function startup delays or quota limits are still possible.

- School connection not configured: check the four Netlify variables and redeploy. Do not use Firebase's browser config as the Admin SDK key.
- School service unavailable before first login: finish the Firebase initialization and ensure the default Firestore database exists.
- Login not accepted: use your current cloud account and correct portal (Administrator / Teacher / Family), not old demo accounts. Repeated failures pause attempts for 15 minutes.
- File upload fails: keep both Supabase buckets private; confirm the Supabase server key remains valid. school-files must allow the existing PDF/image sizes; the setup creates school-transfers automatically.
- Large uploads travel through private temporary storage to avoid Netlify's small request-body limit. Downloads use short-lived signed links. The hourly cleanup function removes expired temporary files. Very large backup operations may exceed a function's execution limit; ask for a local restore if that happens.

39 local checks passed using the Firestore emulator, including shared records, permissions, three-page previews, large annotated PDFs and backup restore. Desktop and phone sign-in screenshots matched the existing version. The actual Netlify bundles were built and their sign-in/backup reader tested. A live Supabase signed-upload/download check also passed and its temporary test file was removed. Live Firebase migration and administrator sign-in are now verified. Netlify deployment is still pending.

Official references: https://firebase.google.com/docs/admin/setup ; https://firebase.google.com/docs/firestore/quickstart ; https://docs.netlify.com/build/functions/configuration/
