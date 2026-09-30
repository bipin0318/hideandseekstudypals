// The same school permissions and features, using native Firestore documents.
import { z } from "zod";
const StudyPalsValidation = { z };
export function createFirebasePortal(env, requestHeaders) {
  const __export = (target, entries) => {
    for (const [name, get] of Object.entries(entries)) Object.defineProperty(target, name, { get });
  };
  const headers = async () => requestHeaders;
  // Web Crypto preserves the original PBKDF2 password format and existing passwords.
  function checkPassword(password, minimum = 8) {
    if (typeof password !== "string" || password.length < minimum || password.length > 128)
      throw Object.assign(new Error(`Use a password between ${minimum} and 128 characters.`), {
        status: 400,
      });
  }
  async function passwordBytes(password, salt) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
      "deriveBits",
    ]);
    return new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: encoder.encode(salt), iterations: 600000, hash: "SHA-256" },
        key,
        256,
      ),
    );
  }
  function hex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function hashPassword(password, minimum = 8) {
    checkPassword(password, minimum);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    return "pbkdf2$600000$" + salt + "$" + hex(await passwordBytes(password, salt));
  }
  async function verifyPassword(password, encoded) {
    const parts = (encoded || "").split("$");
    const valid =
      parts.length === 4 &&
      parts[0] === "pbkdf2" &&
      parts[1] === "600000" &&
      /^[a-f0-9]{32}$/.test(parts[2]) &&
      /^[a-f0-9]{64}$/.test(parts[3]);
    const actual = hex(
      await passwordBytes(password, valid ? parts[2] : "00000000000000000000000000000000"),
    );
    let difference = 0;
    for (let i = 0; i < actual.length; i++)
      difference |= actual.charCodeAt(i) ^ (valid ? parts[3].charCodeAt(i) : 0);
    return valid && difference === 0;
  }

  // API: admin
  var route_exports = {};
  __export(route_exports, {
    GET: () => GET,
    POST: () => POST,
  });

  // HELPERS: server
  function db() {
    if (!env.DB) throw new Error("Database unavailable");
    return env.DB;
  }

  function parsed(r) {
    return { ...r, data: JSON.parse(r.data) };
  }
  async function records() {
    return (
      await db()
        .select("records", {
          filters: [],
          or: false,
          columns: null,
          first: false,
          order: "created",
          descending: true,
          limit: 0,
        })
        .then((result) => result.results)
    ).map(parsed);
  }
  function fail(message, status = 400) {
    throw Object.assign(new Error(message), { status });
  }
  function response(data, status = 200) {
    return Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Study-Pals-Project": "codex-study-pals",
      },
    });
  }
  function error(e) {
    console.error("Portal request failed", e.message);
    return response(
      {
        error: e.status
          ? e.message
          : "The school portal is temporarily unavailable. Please try again.",
      },
      e.status || 503,
    );
  }
  async function hash(s) {
    return Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))),
    )
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  function cookie(h, key) {
    return h
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(key + "="))
      ?.slice(key.length + 1);
  }
  async function currentUser() {
    const h = await headers();
    const token = cookie(h.get("cookie") || "", "school_session");
    if (!token) return null;
    const u = await db().sessionUser(await hash(token), Date.now());
    return u?.active ? u : null;
  }
  async function requireUser() {
    const u = await currentUser();
    if (!u) fail("Please sign in with your school login ID and password.", 401);
    return u;
  }
  function staff(u) {
    return u.role === "admin" || u.role === "teacher";
  }
  function studentIds(u) {
    return JSON.parse(u.student_ids);
  }
  function canClass(u, id, rs) {
    if (u.role === "admin") return true;
    const c = rs.find((r) => r.id === id && r.kind === "class");
    if (!c) return false;
    if (u.role === "teacher") return c.data.teacherId === u.id;
    return rs.some(
      (r) => r.kind === "student" && studentIds(u).includes(r.id) && r.data.classIds.includes(id),
    );
  }
  function canStudent(u, id, rs) {
    if (u.role === "admin") return true;
    if (!staff(u)) return studentIds(u).includes(id);
    const s = rs.find((r) => r.kind === "student" && r.id === id);
    return !!s && s.data.classIds.some((c) => canClass(u, c, rs));
  }
  function canRead(u, r, rs) {
    if (u.role === "admin") return true;
    if (r.kind === "student") return canStudent(u, r.id, rs);
    if (r.kind === "class") return canClass(u, r.id, rs);
    if (r.class_id && !canClass(u, r.class_id, rs)) return false;
    if (u.role === "teacher" && r.class_id) {
      const subject =
        r.kind === "submission"
          ? rs.find((x) => x.id === r.parent_id)?.data.subject
          : r.data.subject;
      if (!canSubject(u, r.class_id, subject || "", rs)) return false;
    }
    if (r.student_id && !canStudent(u, r.student_id, rs)) return false;
    if (r.kind === "award" && !staff(u) && !r.data.published) return false;
    return !!r.class_id || r.kind === "announcement";
  }
  function originCheck(req) {
    const o = req.headers.get("origin");
    if (!o || o !== new URL(req.url).origin)
      fail("This request must come from the school portal.", 403);
  }
  async function audit(u, action, target) {
    await db().insert(
      "audit",
      {
        id: crypto.randomUUID(),
        user_id: u.id,
        action: action,
        target: target,
        created: new Date().toISOString(),
      },
      false,
    );
  }
  function canSubject(u, classId, subject, rs) {
    if (!canClass(u, classId, rs)) return false;
    if (u.role !== "teacher" || !subject) return true;
    const c = rs.find((r) => r.id === classId);
    const allowed = c?.data.teacherSubjects;
    return (allowed?.length ? allowed : (c?.data.schedules || []).map((s) => s.subject)).includes(
      subject,
    );
  }
  function safeRecord(u, r, rs) {
    let result = { ...r, data: { ...r.data } };
    if (r.kind === "class" && u.role === "teacher")
      result.data.schedules = r.data.schedules.filter((s) => canSubject(u, r.id, s.subject, rs));
    if (r.kind === "student" && u.role !== "admin")
      result.data.classIds = r.data.classIds.filter((id) => canClass(u, id, rs));
    if (r.kind === "submission" && !staff(u) && !r.data.published)
      result.data = {
        ...r.data,
        score: null,
        feedback: "",
        stars: 0,
        checkedFileId: "",
        annotations: [],
        checkedAt: "",
      };
    return result;
  }
  function canFile(u, f, rs) {
    if (!canClass(u, f.class_id, rs) || (f.student_id && !canStudent(u, f.student_id, rs)))
      return false;
    const parent = rs.find((r) => r.id === f.parent_id);
    const linked = rs.filter((r) => r.data.fileId === f.id || r.data.checkedFileId === f.id);
    if (
      f.id.startsWith("checked:") &&
      !staff(u) &&
      !linked.some((r) => r.data.checkedFileId === f.id && r.data.published && canRead(u, r, rs))
    )
      return false;
    if (parent && !canRead(u, parent, rs)) return false;
    if (linked.length && !linked.some((r) => canRead(u, r, rs))) return false;
    return canSubject(u, f.class_id, f.subject || "", rs);
  }

  // API: admin
  const z = StudyPalsValidation.z;
  async function POST(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      if (u.role !== "admin") fail("Administrator access required", 403);
      const b = await req.json();
      if (b.action === "settings") {
        const d2 = z
          .object({
            name: z.string().min(1).max(100),
            welcome: z.string().max(300),
            contact: z.string().email().or(z.literal("")),
          })
          .parse(b.data);
        await db().upsert("settings", { id: "school", data: JSON.stringify(d2) }, false);
        await audit(u, "settings", "school");
        return response({ ok: true });
      }
      if (b.action === "reset-password") {
        if (b.id === u.id) fail("Use Change Password to change your own password.");
        checkPassword(b.password, 7);
        const target = await db().select("users", {
          filters: [{ field: "id", op: "=", value: b.id }],
          or: false,
          columns: ["id"],
          first: true,
          order: "",
          descending: false,
          limit: 0,
        });
        if (!target) fail("Account not found.", 404);
        await db().batch([
          async () =>
            db().update(
              "users",
              { password_hash: await hashPassword(b.password, 7), must_change: 1 },
              [{ field: "id", op: "=", value: b.id }],
              ["auth_version"],
            ),
          async () => db().remove("sessions", [{ field: "user_id", op: "=", value: b.id }]),
        ]);
        await audit(u, "password-reset", b.id);
        return response({ ok: true });
      }
      const d = z
        .object({
          id: z.string().optional(),
          loginId: z
            .string()
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9_.@-]{3,80}$/),
          name: z.string().trim().min(1).max(100),
          role: z.enum(["admin", "teacher", "student", "parent"]),
          active: z.boolean(),
          studentIds: z.array(z.string()).max(1),
          password: z.string().optional(),
        })
        .parse(b);
      const id = d.id || crypto.randomUUID(),
        old = await db().select("users", {
          filters: [{ field: "id", op: "=", value: id }],
          or: false,
          columns: null,
          first: true,
          order: "",
          descending: false,
          limit: 0,
        });
      if (d.id && !old) fail("Account not found.", 404);
      if (d.id === u.id && (!d.active || d.role !== "admin" || d.loginId !== u.login_id))
        fail("You cannot remove your own administrator access or change your own login ID.");
      if (["student", "parent"].includes(d.role) && d.studentIds.length !== 1)
        fail("Link this account to exactly one student profile.");
      if (["admin", "teacher"].includes(d.role) && d.studentIds.length)
        fail("Only family accounts link to student profiles.");
      const rs = await records();
      if (!d.studentIds.every((x) => rs.some((r) => r.id === x && r.kind === "student")))
        fail("Choose a valid student profile.");
      if (
        old?.role === "teacher" &&
        (!d.active || d.role !== "teacher") &&
        rs.some((r) => r.kind === "class" && r.data.teacherId === id)
      )
        fail("Reassign this teacher\u2019s classes first.");
      if (old) {
        await db().batch([
          async () =>
            db().update(
              "users",
              {
                login_id: d.loginId,
                name: d.name,
                role: d.role,
                active: d.active ? 1 : 0,
                student_ids: JSON.stringify(d.studentIds),
              },
              [{ field: "id", op: "=", value: id }],
              ["auth_version"],
            ),
          async () => db().remove("sessions", [{ field: "user_id", op: "=", value: id }]),
        ]);
      } else {
        checkPassword(d.password, 7);
        await db().insert(
          "users",
          {
            id: id,
            email: id + "@accounts.invalid",
            login_id: d.loginId,
            password_hash: await hashPassword(d.password, 7),
            name: d.name,
            role: d.role,
            active: d.active ? 1 : 0,
            student_ids: JSON.stringify(d.studentIds),
            must_change: 1,
            auth_version: 1,
            created: new Date().toISOString(),
          },
          false,
        );
      }
      await audit(u, old ? "account-updated" : "account-created", id);
      return response({ id });
    } catch (e) {
      if (e.name === "ZodError")
        return response(
          {
            error:
              "Check the login ID and account details. Login IDs use 3\u201380 letters, numbers, dots, underscores, @ or hyphens.",
          },
          400,
        );
      if (e.message?.includes("UNIQUE"))
        return response({ error: "This login ID is already in use." }, 409);
      return error(e);
    }
  }
  async function GET() {
    try {
      const u = await requireUser();
      if (u.role !== "admin") fail("Administrator access required", 403);
      return response({
        audit: await db()
          .auditList()
          .then((result) => result.results),
      });
    } catch (e) {
      return error(e);
    }
  }

  // API: attendance
  var route_exports2 = {};
  __export(route_exports2, {
    POST: () => POST2,
  });
  const z2 = StudyPalsValidation.z;
  var schema = z2.object({
    classId: z2.string().min(1),
    date: z2
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s,
        "Choose a valid date",
      ),
    subject: z2.string().trim().min(1).max(300),
    rows: z2
      .array(
        z2.object({
          studentId: z2.string().min(1),
          status: z2.enum(["Present", "Absent", "Late"]),
          version: z2.number().int().min(0),
        }),
      )
      .min(1)
      .max(200),
  });
  async function POST2(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      if (!staff(u)) fail("Teacher access required.", 403);
      const parsed2 = schema.safeParse(await req.json());
      if (!parsed2.success) fail("Check the class, date, subject and attendance list.");
      const b = parsed2.data;
      const rs = await records(),
        c = rs.find((r) => r.id === b.classId && r.kind === "class");
      if (!c || !canSubject(u, b.classId, b.subject, rs))
        fail("You are not assigned to this class or subject.", 403);
      if (!c.data.schedules.some((s) => s.subject === b.subject))
        fail("Choose a subject from this class timetable.");
      const enrolled = rs.filter(
        (r) => r.kind === "student" && r.data.classIds.includes(b.classId),
      );
      if (
        new Set(b.rows.map((r) => r.studentId)).size !== b.rows.length ||
        b.rows.length !== enrolled.length ||
        b.rows.some((r) => !enrolled.some((s) => s.id === r.studentId))
      )
        fail("The class roster has changed. Refresh and mark the whole class again.", 409);
      const incoming = b.rows.map((r) => ({
        id: "attendance:" + b.classId + ":" + r.studentId + ":" + b.date + ":" + b.subject,
        studentId: r.studentId,
        version: r.version,
        data: JSON.stringify({ date: b.date, subject: b.subject, status: r.status }),
      }));
      const result = await db().attendance(
        JSON.stringify(incoming),
        b.classId,
        u.id,
        new Date().toISOString(),
        new Date().toISOString(),
      );
      if (result.meta.changes !== incoming.length)
        fail("Attendance changed since you opened it. Reload the sheet before saving.", 409);
      await audit(u, "class-attendance-saved", b.classId + ":" + b.date + ":" + b.subject);
      return response({ ok: true, count: incoming.length });
    } catch (e) {
      return error(e);
    }
  }

  // API: files
  var route_exports3 = {};
  __export(route_exports3, {
    DELETE: () => DELETE,
    GET: () => GET2,
    POST: () => POST3,
  });
  async function POST3(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      if (Number(req.headers.get("content-length") || 0) > 21 * 1024 * 1024)
        fail("Files must be smaller than 20 MB.", 413);
      const form = await req.formData();
      const f = form.get("file");
      if (!(f instanceof File) || f.size === 0 || f.size > 20 * 1024 * 1024)
        fail("Choose a PDF, JPG, or PNG up to 20 MB.");
      const classId = String(form.get("classId") || "");
      const studentId = String(form.get("studentId") || "") || null;
      const parentId = String(form.get("parentId") || "") || null;
      const rs = await records();
      if (!canClass(u, classId, rs)) fail("Class access denied", 403);
      if (studentId && !canStudent(u, studentId, rs)) fail("Student access denied", 403);
      const parent = parentId
        ? rs.find((r) => r.id === parentId && r.kind === "assignment" && r.class_id === classId)
        : null;
      const subject = parent?.data.subject || String(form.get("subject") || "").trim();
      if (parentId && !parent) fail("Assignment not found", 404);
      if ((parent && !canRead(u, parent, rs)) || !canSubject(u, classId, subject, rs))
        fail("Subject access denied", 403);
      if (!staff(u)) {
        if (!studentId || !parentId) fail("Choose a student and assignment.");
        const a = rs.find(
          (r) => r.id === parentId && r.kind === "assignment" && r.class_id === classId,
        );
        if (!a) fail("Assignment not found", 404);
        if (
          !rs.some(
            (r) => r.kind === "student" && r.id === studentId && r.data.classIds.includes(classId),
          )
        )
          fail("Student is not enrolled.");
        const submitted = rs.find(
          (r) => r.kind === "submission" && r.parent_id === parentId && r.student_id === studentId,
        );
        if (submitted?.data.published) fail("This work has already been marked.");
      }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pdf = new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
      const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
      const mime = pdf ? "application/pdf" : jpg ? "image/jpeg" : png ? "image/png" : null;
      if (!mime) fail("Only valid PDF, JPG, and PNG files are accepted.");
      if (!env.BUCKET) fail("File storage is unavailable.", 503);
      const id = crypto.randomUUID();
      const name = f.name.replace(/[^a-zA-Z0-9_. -]/g, "_").slice(0, 180);
      await env.BUCKET.put(id, bytes, { httpMetadata: { contentType: mime } });
      try {
        await db().insert(
          "files",
          {
            id: id,
            name: name,
            mime: mime,
            size: f.size,
            class_id: classId,
            student_id: studentId,
            parent_id: parentId,
            owner_id: u.id,
            created: new Date().toISOString(),
            subject: subject,
          },
          false,
        );
      } catch (e) {
        await env.BUCKET.delete(id);
        throw e;
      }
      await audit(u, "upload", id);
      return response({ id, name, size: f.size });
    } catch (e) {
      return error(e);
    }
  }
  async function GET2(req) {
    try {
      const u = await requireUser();
      const id = new URL(req.url).searchParams.get("id");
      const f = await db().select("files", {
        filters: [{ field: "id", op: "=", value: id }],
        or: false,
        columns: null,
        first: true,
        order: "",
        descending: false,
        limit: 0,
      });
      if (!f) fail("File not found", 404);
      const rs = await records();
      if (!canFile(u, f, rs)) fail("File access denied", 403);
      const obj = await env.BUCKET?.get(f.id);
      if (!obj) fail("File unavailable", 404);
      return new Response(obj.body, {
        headers: {
          "Content-Type": f.mime,
          "Content-Disposition": 'attachment; filename="' + f.name.replace(/["\r\n]/g, "_") + '"',
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (e) {
      return error(e);
    }
  }
  async function DELETE(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      const { id } = await req.json();
      const f = await db().select("files", {
        filters: [{ field: "id", op: "=", value: id }],
        or: false,
        columns: null,
        first: true,
        order: "",
        descending: false,
        limit: 0,
      });
      if (!f) fail("File not found", 404);
      const rs = await records();
      if (u.role !== "admin" && !(staff(u) && canFile(u, f, rs))) fail("Access denied", 403);
      if (rs.some((r) => r.data.fileId === id || r.data.checkedFileId === id))
        fail(
          "This file is attached to learning material or submitted work. Remove that record first.",
        );
      await env.BUCKET?.delete(id);
      await db().remove("files", [{ field: "id", op: "=", value: id }]);
      await audit(u, "delete-file", id);
      return response({ ok: true });
    } catch (e) {
      return error(e);
    }
  }

  // API: import
  var route_exports4 = {};
  __export(route_exports4, {
    POST: () => POST4,
  });

  async function initializeSchool() {
    return { alreadyImported: true };
  }

  // API: import
  async function POST4(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      if (u.role !== "admin") fail("Administrator access required", 403);
      return response(await initializeSchool(u));
    } catch (e) {
      return error(e);
    }
  }

  // API: logout
  var route_exports5 = {};
  __export(route_exports5, {
    POST: () => POST5,
  });
  async function POST5(req) {
    try {
      originCheck(req);
      const t = cookie(req.headers.get("cookie") || "", "school_session");
      if (t) await db().remove("sessions", [{ field: "id", op: "=", value: await hash(t) }]);
      return new Response("{}", {
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": "school_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax",
          "Cache-Control": "no-store",
        },
      });
    } catch (e) {
      return error(e);
    }
  }

  // API: notifications
  var route_exports6 = {};
  __export(route_exports6, {
    POST: () => POST6,
  });
  async function POST6(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      const { ids } = await req.json();
      const rs = await records();
      const allowed = new Set(
        rs.filter((r) => canRead(u, r, rs)).map((r) => r.id + "@" + r.version),
      );
      const safe = (Array.isArray(ids) ? ids : [])
        .filter((id) => typeof id === "string" && allowed.has(id))
        .slice(0, 200);
      if (safe.length)
        await db().batch(
          safe.map(
            (id) => async () =>
              db().insert(
                "notification_reads",
                { id: u.id + ":" + id, user_id: u.id, record_id: id },
                true,
              ),
          ),
        );
      return response({ ok: true });
    } catch (e) {
      return error(e);
    }
  }

  // API: portal
  var route_exports7 = {};
  __export(route_exports7, {
    GET: () => GET3,
    dynamic: () => dynamic,
  });
  var dynamic = "force-dynamic";
  async function GET3() {
    try {
      const u = await currentUser();
      if (!u) return response({ user: null });
      const settings = await db()
        .select("settings", {
          filters: [{ field: "id", op: "=", value: "school" }],
          or: false,
          columns: null,
          first: false,
          order: "",
          descending: false,
          limit: 0,
        })
        .then((result) => result.results);
      const school = settings[0] ? JSON.parse(settings[0].data) : null;
      const user = {
        id: u.id,
        name: u.name,
        loginId: u.login_id,
        role: u.role,
        studentIds: JSON.parse(u.student_ids),
        passwordReminder: !!u.must_change,
      };
      if (u.role === "admin") await initializeSchool(u);
      const rs = await records();
      const visible = rs.filter((r) => canRead(u, r, rs)).map((r) => safeRecord(u, r, rs));
      const users =
        u.role === "admin"
          ? await db()
              .select("users", {
                filters: [],
                or: false,
                columns: [
                  "id",
                  "login_id",
                  "name",
                  "role",
                  "active",
                  "student_ids",
                  "must_change",
                  "created",
                ],
                first: false,
                order: "",
                descending: false,
                limit: 0,
              })
              .then((result) => result.results)
          : staff(u)
            ? [{ id: u.id, name: u.name, role: u.role }]
            : [];
      const files = (
        await db()
          .select("files", {
            filters: [],
            or: false,
            columns: null,
            first: false,
            order: "",
            descending: false,
            limit: 0,
          })
          .then((result) => result.results)
      ).filter((f) => canFile(u, f, rs));
      const reads = await db()
        .select("notification_reads", {
          filters: [{ field: "user_id", op: "=", value: u.id }],
          or: false,
          columns: ["record_id"],
          first: false,
          order: "",
          descending: false,
          limit: 0,
        })
        .then((result) => result.results);
      return response({
        user,
        records: visible,
        users,
        files,
        readIds: reads.map((r) => r.record_id),
        school,
      });
    } catch (e) {
      return error(e);
    }
  }

  // API: records
  var route_exports8 = {};
  __export(route_exports8, {
    DELETE: () => DELETE2,
    POST: () => POST7,
  });

  // HELPERS: validation
  const z3 = StudyPalsValidation.z;
  var text = z3.string().trim().min(1).max(300);
  var note = z3.string().max(5e3).default("");
  var url = z3
    .union([
      z3.literal(""),
      z3
        .string()
        .url()
        .refine((v) => /^https:\/\//.test(v), "Use an https link"),
    ])
    .default("");
  var schemas = {
    class: z3.object({
      name: text,
      teacher: text,
      teacherId: z3.string().default(""),
      teacherSubjects: z3.array(text).max(30).default([]),
      platform: z3.enum(["Zoom", "Google Meet"]),
      meetingId: z3.string().max(100).default(""),
      passcode: z3.string().max(100).default(""),
      url,
      classroom: url,
      schedules: z3
        .array(
          z3
            .object({
              day: z3.number().int().min(0).max(6),
              subject: text,
              start: z3.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
              end: z3.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
            })
            .refine((s) => s.end > s.start, "End time must follow start time"),
        )
        .max(14),
      notes: note,
    }),
    student: z3.object({ name: text, classIds: z3.array(z3.string()).max(20), notes: note }),
    assignment: z3.object({
      title: text,
      type: z3.enum(["homework", "exam"]),
      subject: text,
      instructions: note,
      due: z3.string().datetime({ offset: true }),
      maxMarks: z3.number().int().min(1).max(1e3),
      fileId: z3.string().default(""),
    }),
    resource: z3
      .object({
        subject: z3.string().trim().max(300).default(""),
        title: text,
        type: z3.enum(["Book", "PDF", "Notes", "Video", "Website", "Google Drive"]),
        url,
        fileId: z3.string().default(""),
        description: note,
      })
      .refine((x) => !!x.url || !!x.fileId, "Add a link or a file"),
    announcement: z3.object({
      title: text,
      message: note.refine((v) => v.trim().length > 0),
      priority: z3.enum(["Normal", "Important"]),
    }),
    submission: z3.object({
      fileId: text,
      note,
      submitted: z3.string(),
      checkedFileId: z3.string().default(""),
      checkedAt: z3.string().default(""),
      annotations: z3
        .array(
          z3
            .array(
              z3.object({
                tool: z3.enum(["pen", "tick", "cross"]),
                points: z3
                  .array(z3.tuple([z3.number().min(0).max(1), z3.number().min(0).max(1)]))
                  .max(20000),
              }),
            )
            .max(2000),
        )
        .max(1000)
        .default([]),
      score: z3.number().nullable().default(null),
      feedback: note,
      stars: z3.number().int().min(0).max(5).default(0),
      published: z3.boolean().default(false),
    }),
    attendance: z3.object({
      date: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      status: z3.enum(["Present", "Absent", "Late"]),
      subject: text,
    }),
    award: z3.object({
      subject: z3.string().trim().max(300).default(""),
      title: text,
      type: z3.enum(["Merit card", "Certificate", "Achievement"]),
      message: note,
      month: z3.string().regex(/^\d{4}-\d{2}$/),
      stars: z3.number().int().min(0).max(5),
      published: z3.boolean(),
    }),
  };
  function validate(kind, data) {
    const schema2 = schemas[kind];
    if (!schema2) throw Object.assign(new Error("Unknown record type"), { status: 400 });
    const v = schema2.safeParse(data);
    if (!v.success)
      throw Object.assign(
        new Error(
          v.error.issues
            .slice(0, 10)
            .map((i) => i.path.join(".") + ": " + i.message)
            .join("; "),
        ),
        { status: 400 },
      );
    return v.data;
  }

  // API: records
  async function POST7(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      const body = await req.json();
      const rs = await records();
      const existing = body.id ? rs.find((r) => r.id === body.id) : null;
      const kind = existing?.kind || body.kind;
      let classId = existing?.class_id || body.classId || null;
      let studentId = existing?.student_id || body.studentId || null;
      let parentId = existing?.parent_id || body.parentId || null;
      if (body.id && !existing) fail("Record not found", 404);
      if (existing && !canRead(u, existing, rs)) fail("Access denied", 403);
      let raw = body.data;
      if (kind === "class" || kind === "student") {
        if (u.role !== "admin") fail("Only an administrator can manage this record.", 403);
      } else if (kind === "submission") {
        const task = rs.find((r) => r.id === parentId && r.kind === "assignment");
        if (!task) fail("Assignment not found", 404);
        classId = task.class_id;
        if (!canRead(u, task, rs) || !canClass(u, classId, rs) || !canStudent(u, studentId, rs))
          fail("Access denied", 403);
        const pupil = rs.find((r) => r.id === studentId && r.kind === "student");
        if (!pupil?.data.classIds.includes(classId)) fail("Student is not in this class.");
        if (staff(u)) {
          if (!existing) fail("Wait for the student to submit their work.");
          raw = {
            ...existing.data,
            score: body.data.score,
            feedback: body.data.feedback,
            stars: body.data.stars,
            published: body.data.published,
            annotations: body.checkedPdf ? body.data.annotations : existing.data.annotations,
          };
          if (raw.score !== null && (raw.score < 0 || raw.score > task.data.maxMarks))
            fail("Marks must be between 0 and " + task.data.maxMarks);
          if (raw.published && raw.score === null) fail("Enter marks before publishing.");
        } else {
          if (!studentIds(u).includes(studentId)) fail("Access denied", 403);
          if (existing?.data.published)
            fail("This work is marked. Ask your teacher before replacing it.");
          raw = {
            fileId: body.data.fileId,
            note: body.data.note || "",
            submitted: new Date().toISOString(),
            score: null,
            feedback: "",
            stars: 0,
            published: false,
          };
        }
      } else {
        if (!staff(u)) fail("Only teachers can make this change.", 403);
        if (classId && !canClass(u, classId, rs)) fail("You are not assigned to this class.", 403);
        if (!classId && u.role !== "admin")
          fail("Only administration can post school-wide announcements.", 403);
        if (!classId && kind !== "announcement") fail("Choose a class.");
        if (studentId && !canStudent(u, studentId, rs)) fail("Student access denied.", 403);
      }
      const data = validate(kind, raw);
      if (classId && !canSubject(u, classId, data.subject || "", rs))
        fail("You are not assigned to this subject.", 403);
      if (kind === "class") {
        if (
          !data.teacherSubjects.every((subject) =>
            data.schedules.some((s) => s.subject === subject),
          )
        )
          fail("Assigned subjects must appear in the timetable.");
        if (u.role === "teacher" && data.teacherId !== existing.data.teacherId)
          fail("Only an administrator can reassign teachers.", 403);
        if (data.teacherId) {
          const teacher = await db().select("users", {
            filters: [{ field: "id", op: "=", value: data.teacherId }],
            or: false,
            columns: ["role", "active"],
            first: true,
            order: "",
            descending: false,
            limit: 0,
          });
          if (!teacher || !teacher.active || !["teacher", "admin"].includes(teacher.role))
            fail("Choose an active teacher.");
        }
      }
      if (
        kind === "student" &&
        !data.classIds.every((id2) => rs.some((r) => r.id === id2 && r.kind === "class"))
      )
        fail("Unknown class selected.");
      if (
        (kind === "attendance" || kind === "award") &&
        (!studentId ||
          !rs.some(
            (r) => r.id === studentId && r.kind === "student" && r.data.classIds.includes(classId),
          ))
      )
        fail("Choose a student enrolled in this class.");
      if (kind === "assignment" && existing) {
        const graded = rs.filter((r) => r.kind === "submission" && r.parent_id === existing.id);
        if (graded.some((r) => r.data.score > data.maxMarks))
          fail("Maximum marks cannot be lower than an existing score.");
      }
      if (data.fileId) {
        const f = await db().select("files", {
          filters: [{ field: "id", op: "=", value: data.fileId }],
          or: false,
          columns: null,
          first: true,
          order: "",
          descending: false,
          limit: 0,
        });
        if (
          !f ||
          !canFile(u, f, rs) ||
          f.class_id !== classId ||
          (kind === "submission"
            ? f.student_id !== studentId || f.parent_id !== parentId
            : !!f.student_id)
        )
          fail("This file does not belong to this class or submission.", 403);
      }
      let id = existing?.id || crypto.randomUUID();
      if (kind === "submission") id = "submission:" + parentId + ":" + studentId;
      if (kind === "attendance")
        id = "attendance:" + classId + ":" + studentId + ":" + data.date + ":" + data.subject;
      const collision = rs.find((r) => r.id === id);
      if (collision && !existing) fail("This record already exists. Open it to update it.", 409);
      if (existing && existing.id !== id)
        fail("Create a new attendance entry to change its date or subject.");
      const now = new Date().toISOString();
      // A checked PDF and its record are committed together by the browser storage queue.
      if (body.checkedPdf) {
        if (kind !== "submission" || !existing || !staff(u)) fail("Teacher access required", 403);
        if (body.version !== existing.version)
          fail("This record changed. Refresh and try again.", 409);
        if (typeof body.checkedPdf !== "string" || body.checkedPdf.length > 56e6)
          fail("Checked PDF is too large.");
        const bytes = Uint8Array.from(atob(body.checkedPdf), (c) => c.charCodeAt(0));
        if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") fail("Invalid checked PDF.");
        const checkedId = "checked:" + crypto.randomUUID();
        await env.BUCKET.put(checkedId, bytes, {
          httpMetadata: { contentType: "application/pdf" },
        });
        await db().insert(
          "files",
          {
            id: checkedId,
            name: "Checked-homework-or-exam.pdf",
            mime: "application/pdf",
            size: bytes.length,
            class_id: classId,
            student_id: studentId,
            parent_id: parentId,
            owner_id: u.id,
            created: now,
            subject: rs.find((r) => r.id === parentId)?.data.subject || "",
          },
          false,
        );
        data.checkedFileId = checkedId;
        data.checkedAt = now;
      }
      if (existing) {
        if (body.version !== existing.version)
          fail("This record changed. Refresh and try again.", 409);
        const out = await db().update(
          "records",
          { data: JSON.stringify(data), updated: now },
          [
            { field: "id", op: "=", value: id },
            { field: "version", op: "=", value: body.version },
          ],
          ["version"],
        );
        if (!out.meta.changes) fail("This record changed. Refresh and try again.", 409);
      } else
        await db().insert(
          "records",
          {
            id: id,
            kind: kind,
            class_id: classId,
            student_id: studentId,
            parent_id: parentId,
            data: JSON.stringify(data),
            created_by: u.id,
            created: now,
            updated: now,
            version: 1,
          },
          false,
        );
      if (existing?.data.checkedFileId && existing.data.checkedFileId !== data.checkedFileId) {
        await env.BUCKET.delete(existing.data.checkedFileId);
        await db().remove("files", [{ field: "id", op: "=", value: existing.data.checkedFileId }]);
      }
      await audit(u, existing ? "update" : "create", id);
      return response({ id });
    } catch (e) {
      return error(e);
    }
  }
  async function DELETE2(req) {
    try {
      originCheck(req);
      const u = await requireUser();
      const { id } = await req.json();
      const rs = await records();
      const r = rs.find((x) => x.id === id);
      if (!r) fail("Record not found", 404);
      if (!staff(u) || (u.role !== "admin" && (!r.class_id || !canRead(u, r, rs))))
        fail("Access denied", 403);
      if (["class", "student"].includes(r.kind) && u.role !== "admin")
        fail("Administrator access required", 403);
      if (
        rs.some(
          (x) =>
            x.parent_id === id ||
            x.class_id === id ||
            x.student_id === id ||
            (x.kind === "student" && x.data.classIds.includes(id)),
        )
      )
        fail("This record has linked work or students. Remove those links first.");
      if (r.kind === "student") {
        const users = await db().select("users", {
          filters: [],
          or: false,
          columns: ["student_ids"],
          first: false,
          order: "",
          descending: false,
          limit: 0,
        });
        if (users.results.some((x) => JSON.parse(x.student_ids).includes(id)))
          fail("Unlink the student from family accounts first.");
      }
      const f = await db().select("files", {
        filters: [
          { field: "class_id", op: "=", value: id },
          { field: "student_id", op: "=", value: id },
          { field: "parent_id", op: "=", value: id },
        ],
        or: true,
        columns: ["id"],
        first: true,
        order: "",
        descending: false,
        limit: 0,
      });
      if (f) fail("Remove linked uploaded files first.");
      await db().remove("records", [{ field: "id", op: "=", value: id }]);
      await audit(u, "delete", id);
      return response({ ok: true });
    } catch (e) {
      return error(e);
    }
  }

  // API: auth/login
  var route_exports9 = {};
  __export(route_exports9, {
    POST: () => POST8,
  });

  // HELPERS: auth
  async function rateLimit(key, max = 8) {
    const id = await hash(key),
      now = Date.now(),
      expires = now + 15 * 6e4;
    const row = await db().loginLimit(id, expires, now);
    if (row.count > max) fail("Too many attempts. Please wait 15 minutes and try again.", 429);
  }
  async function sessionFor(req, u) {
    const token = crypto.randomUUID() + crypto.randomUUID();
    const result = await db().createSession(
      await hash(token),
      Date.now() + 8 * 36e5,
      u.id,
      u.auth_version,
      u.password_hash,
    );
    if (!result.meta.changes) fail("Your account changed. Please sign in again.", 401);
    return (
      "school_session=" +
      token +
      "; HttpOnly; Path=/; Max-Age=28800; SameSite=Strict" +
      (new URL(req.url).protocol === "https:" ? "; Secure" : "")
    );
  }

  // API: auth/login
  async function POST8(req) {
    try {
      originCheck(req);
      if (Number(req.headers.get("content-length") || 0) > 2048) fail("Invalid sign-in request.");
      const b = await req.json();
      const loginId = String(b.loginId || "")
        .trim()
        .toLowerCase();
      if (
        !/^[a-z0-9_.@-]{3,80}$/.test(loginId) ||
        typeof b.password !== "string" ||
        b.password.length > 128 ||
        !["family", "teacher", "admin"].includes(b.portal)
      )
        fail("Check your login ID, password, and portal.", 401);
      await rateLimit("login:" + loginId);
      await rateLimit("network:" + (req.headers.get("cf-connecting-ip") || "local"), 80);
      const u = await db().select("users", {
        filters: [{ field: "login_id", op: "=", value: loginId }],
        or: false,
        columns: null,
        first: true,
        order: "",
        descending: false,
        limit: 0,
      });
      const valid = await verifyPassword(b.password, u?.password_hash);
      const roles = b.portal === "family" ? ["student", "parent"] : [b.portal];
      if (!valid || !u?.active || !roles.includes(u.role))
        fail("Check your login ID, password, and portal.", 401);
      const session = await sessionFor(req, u);
      await audit(u, "login", u.id);
      const res = response({ ok: true, passwordReminder: !!u.must_change });
      res.headers.set("Set-Cookie", session);
      return res;
    } catch (e) {
      return error(e);
    }
  }

  // API: auth/password
  var route_exports10 = {};
  __export(route_exports10, {
    POST: () => POST9,
  });
  async function POST9(req) {
    try {
      originCheck(req);
      const u = await currentUser();
      if (!u) fail("Please sign in.", 401);
      await rateLimit("password:" + u.id);
      const b = await req.json();
      checkPassword(b.newPassword);
      if (
        typeof b.currentPassword !== "string" ||
        b.currentPassword.length > 128 ||
        !(await verifyPassword(b.currentPassword, u.password_hash))
      )
        fail("Your current password is incorrect.", 400);
      if (b.currentPassword === b.newPassword) fail("Choose a different new password.");
      const next = await hashPassword(b.newPassword);
      const changed = await db().update(
        "users",
        { password_hash: next, must_change: 0 },
        [
          { field: "id", op: "=", value: u.id },
          { field: "auth_version", op: "=", value: u.auth_version },
        ],
        ["auth_version"],
      );
      if (!changed.meta.changes) fail("Your account changed. Please sign in again.", 409);
      await db().remove("sessions", [{ field: "user_id", op: "=", value: u.id }]);
      await audit(u, "password-changed", u.id);
      const res = response({ ok: true });
      res.headers.set(
        "Set-Cookie",
        "school_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict",
      );
      return res;
    } catch (e) {
      return error(e);
    }
  }

  // API: auth/[provider]
  var route_exports11 = {};
  __export(route_exports11, {
    GET: () => GET4,
    POST: () => POST10,
  });
  async function GET4() {
    return Response.json(
      { error: "Social sign-in has been removed. Use your school login ID and password." },
      { status: 410 },
    );
  }
  var POST10 = GET4;

  // API ROUTES
  var routes = {
    "/api/admin": route_exports,
    "/api/attendance": route_exports2,
    "/api/files": route_exports3,
    "/api/import": route_exports4,
    "/api/logout": route_exports5,
    "/api/notifications": route_exports6,
    "/api/portal": route_exports7,
    "/api/records": route_exports8,
    "/api/auth/login": route_exports9,
    "/api/auth/password": route_exports10,
    "/api/auth/[provider]": route_exports11,
  };

  return { routes, requireUser, staff };
}
