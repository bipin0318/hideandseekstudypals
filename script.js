/* EDITING GUIDE
 * This file contains all school screens and forms. Search for Portal, AuthPanel,
 * Editor, ClassAttendance, PeoplePanel, or GuestPage.
 * h('tag', {attributes}, children) creates a page element.
 * Example: h('h2', {className: 'title'}, 'Your heading')
 * Support controls live in assets/interface.js. No build step is needed.
 */
const {
  createElement: h,
  Fragment,
  createRoot,
  useState,
  useEffect,
  useCallback,
  BookOpen,
  LayoutDashboard,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  Library,
  BarChart3,
  Award,
  Bell,
  ChevronRight,
  Video,
  Clock,
  ArrowUpRight,
  Star,
  Users,
  Plus,
  Download,
  ExternalLink,
  Settings,
  LogOut,
  ShieldCheck,
  FolderOpen,
  Check,
  RefreshCw,
  Trash2,
  Pencil,
  ArrowLeft,
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarInset,
  useSidebar,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Progress,
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
  Toaster,
  toast,
  ArrowRight,
  LockKeyhole,
  useId,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Checkbox,
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} = StudyPalsUI;

// The hosted site uses a shared server; file mode remains for recovering local backups.
const cloudMode = StudyPalsData.mode === "cloud";
const fileMode = location.protocol === "file:";
const sessionKey = "study-pals-session:" + location.pathname;
let localSession = "";
{
  try {
    localSession = cloudMode ? "" : localStorage.getItem(sessionKey) || "";
  } catch {}
}
function rememberSession(token) {
  if (cloudMode) return; // Hosted sessions use a secure HttpOnly cookie.
  localSession = token;
  try {
    if (token) localStorage.setItem(sessionKey, token);
    else localStorage.removeItem(sessionKey);
  } catch {}
}
function assetUrl(name) {
  return fileMode ? "./" + name : "/" + name;
}
function homeUrl(query = "") {
  if (!fileMode) return "/" + query;
  const url = new URL(location.href);
  url.hash = "";
  url.search = query;
  return url.href;
}
async function portalFetch(url, options = {}) {
  return StudyPalsData.request(url, {
    ...options,
    headers: {
      ...options.headers,
      ...(localSession ? { Authorization: "Bearer " + localSession } : {}),
    },
  });
}

// Load PDF support only when a download or upload needs it. Classic scripts
// work from a local file; browser module imports do not.
let pdfSupport;
function loadPdfSupport() {
  if (!pdfSupport)
    pdfSupport = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = assetUrl("assets/pdf.js");
      script.onload = () => resolve(window.StudyPalsPdf);
      script.onerror = () => {
        pdfSupport = null;
        script.remove();
        reject(new Error("PDF support could not load. Check assets/pdf.js."));
      };
      document.head.appendChild(script);
    });
  return pdfSupport;
}

// Private downloads use the same session as the file-based interface.
document.addEventListener("click", async (event) => {
  const link = event.target.closest?.("a");
  const href = link?.getAttribute("href") || "";
  if (!href.startsWith("/api/files?")) return;
  event.preventDefault();
  try {
    const response = await portalFetch(href);
    if (!response.ok) throw new Error((await response.json()).error || "Download failed.");
    const name =
      response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "download";
    const url = URL.createObjectURL(await response.blob());
    const download = document.createElement("a");
    download.href = url;
    download.download = name;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    toast.error(error.message);
  }
});

// PASSWORD FIELDS

function PasswordInput({ label, ...props }) {
  const [visible, setVisible] = useState(false),
    id = useId();
  return h(
    "div",
    { className: "field" },
    h("label", { htmlFor: id }, label),
    h(
      "div",
      { className: "password-input" },
      h("input", { ...props, id, type: visible ? "text" : "password" }),
      h(
        "button",
        {
          type: "button",
          className: "password-toggle",
          "aria-label": (visible ? "Hide " : "Show ") + label.toLowerCase(),
          "aria-controls": id,
          "aria-pressed": visible,
          onClick: () => setVisible((v) => !v),
        },
        visible ? h(EyeOff, { size: 18 }) : h(Eye, { size: 18 }),
        h("span", null, visible ? "Hide" : "Show"),
      ),
    ),
  );
}

// HELPERS: server requests, school dates, uploads, certificates
async function api(url, body, method = "POST") {
  if (!cloudMode && url === "/api/portal" && !localSession) return { user: null };
  const res = await portalFetch(
    url,
    body === void 0
      ? { cache: "no-store" }
      : {
          method,
          headers: body instanceof FormData ? {} : { "Content-Type": "application/json" },
          body: body instanceof FormData ? body : JSON.stringify(body),
        },
  );
  const data = await res.json();
  if (res.ok) {
    const token = res.headers.get("X-Study-Pals-Session");
    if (token) rememberSession(token);
    if (
      url === "/api/logout" ||
      url === "/api/auth/password" ||
      (url === "/api/portal" && !data.user)
    )
      rememberSession("");
  }
  if (!res.ok) throw new Error(data.error || "Please try again.");
  return data;
}
var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function nepalDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
function dateLabel(s) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(s));
}
function clock(t) {
  const [h3, m] = t.split(":").map(Number);
  return (h3 % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h3 >= 12 ? "PM" : "AM");
}
function upcoming(classes) {
  const now = new Date();
  const today = nepalDate(now);
  const result = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(today + "T00:00:00+05:45");
    d.setUTCDate(d.getUTCDate() + i);
    const day = days.indexOf(
      new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kathmandu", weekday: "long" }).format(d),
    );
    const ds = nepalDate(d);
    for (const c of classes)
      for (const s of c.data.schedules) {
        if (s.day === day) {
          const start = new Date(ds + "T" + s.start + ":00+05:45"),
            end = new Date(ds + "T" + s.end + ":00+05:45");
          if (end > now)
            result.push({
              class: c,
              ...s,
              date: ds,
              startAt: start.toISOString(),
              endAt: end.toISOString(),
              live: start <= now,
            });
        }
      }
  }
  return result.sort((a, b) => a.startAt.localeCompare(b.startAt));
}
async function combineFiles(files, name) {
  if (!files.length) throw new Error("Choose at least one file.");
  if (files.length > 10 || files.reduce((s, f) => s + f.size, 0) > 18 * 1024 * 1024)
    throw new Error("Choose up to 10 files, under 18 MB in total.");
  const { PDFDocument } = await loadPdfSupport();
  const pdf = await PDFDocument.create();
  for (const f of files) {
    const b = await f.arrayBuffer();
    if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
      const source = await PDFDocument.load(b);
      if (source.getPageCount() > 100) throw new Error("Each document may have up to 100 pages.");
      for (const p of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(p);
    } else if (["image/jpeg", "image/png"].includes(f.type)) {
      const img = f.type === "image/png" ? await pdf.embedPng(b) : await pdf.embedJpg(b);
      const p = pdf.addPage([595.28, 841.89]);
      const scale = Math.min(555 / img.width, 801 / img.height);
      p.drawImage(img, {
        x: (595.28 - img.width * scale) / 2,
        y: (841.89 - img.height * scale) / 2,
        width: img.width * scale,
        height: img.height * scale,
      });
    } else throw new Error("Use JPG, PNG, or PDF files.");
  }
  const bytes = await pdf.save();
  return new File([bytes], name + ".pdf", { type: "application/pdf" });
}
async function awardPdf(award, student, teacher) {
  await loadPdfSupport();
  const { PDFDocument, rgb } = await loadPdfSupport();
  const fontkit = (await loadPdfSupport()).default;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const res = await portalFetch("/fonts/NotoSansDevanagari-Regular.ttf");
  if (!res.ok) throw new Error("Certificate font is unavailable. Use Print to save a PDF instead.");
  const font = await pdf.embedFont(await res.arrayBuffer(), { subset: true });
  const page = pdf.addPage([842, 595]);
  page.drawRectangle({
    x: 25,
    y: 25,
    width: 792,
    height: 545,
    borderWidth: 3,
    borderColor: rgb(0.8, 0.65, 0.3),
  });
  const line = (s, y2, size) => {
    s = s.replace(/[\r\n]/g, " ");
    let actual = size;
    while (font.widthOfTextAtSize(s, actual) > 740 && actual > 9) actual--;
    page.drawText(s, {
      x: Math.max(45, (842 - font.widthOfTextAtSize(s, actual)) / 2),
      y: y2,
      size: actual,
      font,
      color: rgb(0.15, 0.22, 0.35),
    });
  };
  line("HIDE AND SEEK STUDY PALS", 500, 18);
  line(award.type.toUpperCase(), 440, 32);
  line(award.title, 387, 22);
  line("Presented to", 335, 14);
  line(student, 288, 30);
  const words = award.message.split(/\s+/);
  let row = "",
    y = 235;
  const lines = [];
  for (const w of words) {
    if (font.widthOfTextAtSize(row + w, 13) > 720) {
      lines.push(row);
      row = "";
    }
    row += w + " ";
  }
  if (row) lines.push(row);
  if (lines.length > 5)
    throw new Error("For a long certificate message, use Print to preserve the full text.");
  for (const text of lines) {
    line(text, y, 13);
    y -= 22;
  }
  line(award.month + "   |   " + award.stars + " stars", 100, 15);
  line("Teacher: " + teacher, 65, 13);
  const blob = new Blob([await pdf.save()], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    student.replace(/[^a-zA-Z0-9_-]/g, "_") + "_" + award.type.replace(/ /g, "_") + ".pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}

// PORTAL CHOOSER AND SIGN-IN
var portals = [
  {
    id: "family",
    name: "Student/Parent",
    description: "Your classes, learning and progress.",
    Icon: Users,
  },
  {
    id: "teacher",
    name: "Teacher",
    description: "Your teaching groups and student work.",
    Icon: BookOpen,
  },
  {
    id: "admin",
    name: "Administration",
    description: "Manage your school and accounts.",
    Icon: ShieldCheck,
  },
];
function AuthPanel({ onSignedIn, contact }) {
  const [portal, setPortal] = useState(""),
    [loginId, setLoginId] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [forgot, setForgot] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/auth/login", { loginId, password, portal });
      setPassword("");
      await onSignedIn();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }
  return h(
    "main",
    { className: "auth-page" },
    typeof window !== "undefined" &&
      new URLSearchParams(location.search).get("passwordChanged") === "1" &&
      h(
        "div",
        { className: "notice-inline", role: "status" },
        "Password changed. Sign in with your new password.",
      ),
    h(
      "div",
      { className: "auth-brand" },
      h("img", {
        src: assetUrl("school-logo.png"),
        width: "110",
        height: "110",
        alt: "Hide & Seek Study Pals",
      }),
      h("span", { className: "eyebrow" }, "HIDE & SEEK STUDY PALS"),
    ),
    h(
      "section",
      { className: "auth-card " + (!portal ? "auth-chooser" : "") },
      h("span", { className: "eyebrow" }, "YOUR SCHOOL. ONE LEARNING SPACE."),
      h(
        "h1",
        null,
        portal ? portals.find((p) => p.id === portal)?.name + " Portal" : "Choose Who You Are",
      ),
      h(
        "p",
        { className: "body-muted" },
        portal
          ? "Sign in with the login ID and password provided by administration."
          : "A welcoming place to learn, teach, and grow together.",
      ),
      !portal
        ? h(
            "div",
            { className: "portal-options" },
            portals.map(({ id, name, description, Icon }) =>
              h(
                "button",
                {
                  key: id,
                  className: "portal-option",
                  onClick: () => {
                    setPortal(id);
                    setError("");
                    setForgot(false);
                  },
                },
                h("span", { className: "portal-icon" }, h(Icon, { size: 28 })),
                h("h2", null, name),
                h("p", null, description),
                h(
                  "span",
                  { className: "text-button" },
                  "Open portal ",
                  h(ArrowRight, { size: 16 }),
                ),
              ),
            ),
          )
        : h(
            Fragment,
            null,
            h(
              "button",
              {
                className: "text-button auth-back",
                onClick: () => {
                  setPortal("");
                  setPassword("");
                  setError("");
                },
              },
              h(ArrowLeft, { size: 16 }),
              "Choose another portal",
            ),
            h(
              "form",
              { className: "form-grid", onSubmit: submit },
              h(
                "label",
                { className: "field" },
                h("span", null, "Login ID"),
                h("input", {
                  autoComplete: "username",
                  autoCapitalize: "none",
                  spellCheck: false,
                  required: true,
                  maxLength: 80,
                  value: loginId,
                  onChange: (e) => setLoginId(e.target.value),
                }),
              ),
              h(PasswordInput, {
                label: "Password",
                autoComplete: "current-password",
                required: true,
                maxLength: 128,
                value: password,
                onChange: (e) => setPassword(e.target.value),
              }),
              error && h("p", { className: "error", role: "alert" }, error),
              h(
                "button",
                { className: "button", disabled: busy },
                busy ? "Signing in\u2026" : "Sign in",
                h(ArrowRight, { size: 16 }),
              ),
              h(
                "button",
                { type: "button", className: "text-button", onClick: () => setForgot(!forgot) },
                "Forgot Password?",
              ),
              forgot &&
                h(
                  "div",
                  { className: "notice-inline", role: "status" },
                  "Please contact administration to reset your password.",
                  contact && h(Fragment, null, " ", h("a", { href: "mailto:" + contact }, contact)),
                  " They will provide a temporary password for your account.",
                ),
            ),
          ),
      !portal &&
        h(
          "a",
          { className: "text-button justify-center mt-5", href: "#guest" },
          "Continue as guest ",
          h(ArrowRight, { size: 16 }),
        ),
      h(
        "div",
        { className: "auth-footer" },
        h(LockKeyhole, { size: 14 }),
        "Private access for your school community",
      ),
    ),
  );
}
function PasswordChange({ onChanged }) {
  const [currentPassword, setCurrent] = useState(""),
    [newPassword, setNew] = useState(""),
    [confirm, setConfirm] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirm) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/password", { currentPassword, newPassword });
      setCurrent("");
      setNew("");
      setConfirm("");
      await onChanged();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }
  return h(
    "section",
    { className: "panel password-panel" },
    h("h2", null, "Change Password"),
    h(
      "p",
      { className: "body-copy" },
      "Choose a unique password you do not use elsewhere. Use 8\u2013128 characters. You will sign in again after saving.",
    ),
    h(
      "form",
      { className: "form-grid", onSubmit: submit },
      [
        ["Current password", currentPassword, setCurrent, "current-password"],
        ["New password", newPassword, setNew, "new-password"],
        ["Confirm new password", confirm, setConfirm, "new-password"],
      ].map(([label, value, setter, complete]) =>
        h(PasswordInput, {
          key: label,
          label,
          autoComplete: complete,
          required: true,
          minLength: complete === "new-password" ? 8 : void 0,
          maxLength: 128,
          value,
          onChange: (e) => setter(e.target.value),
        }),
      ),
      error && h("p", { className: "error", role: "alert" }, error),
      h(
        "button",
        { className: "button", disabled: busy },
        busy ? "Saving\u2026" : "Save new password",
      ),
    ),
  );
}

// ADD AND EDIT FORMS

function Pick({ value, onChange, options, placeholder = "Choose", disabled = false }) {
  return h(
    Select,
    { value: value || void 0, onValueChange: onChange, disabled },
    h(SelectTrigger, { className: "w-full h-11" }, h(SelectValue, { placeholder })),
    h(
      SelectContent,
      null,
      options.filter((o) => o[0]).map(([v, l]) => h(SelectItem, { key: v, value: v }, l)),
    ),
  );
}
function Field({ label, children }) {
  return h("label", { className: "field" }, h("span", null, label), children);
}
// File preview and checking share the same page renderer. Coordinates are relative
// to the page, so marks stay aligned when the preview changes size.
let previewSupport;
function loadPreviewSupport() {
  if (!previewSupport)
    previewSupport = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = assetUrl("assets/preview.js");
      script.onload = () => resolve(StudyPalsPreview);
      script.onerror = () => {
        previewSupport = null;
        script.remove();
        reject(Error("Could not load the preview tools."));
      };
      document.head.append(script);
    });
  return previewSupport;
}
async function openPageDocument(id) {
  const response = await portalFetch("/api/files?id=" + encodeURIComponent(id));
  if (!response.ok) throw Error("This file is unavailable or you do not have access.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") {
    const lib = await loadPreviewSupport();
    const loading = lib.getDocument({
      data: bytes,
      isEvalSupported: false,
      useSystemFonts: true,
      isOffscreenCanvasSupported: false,
      useWorkerFetch: false,
      BinaryDataFactory: lib.BinaryDataFactory,
    });
    const pdf = await loading.promise;
    return {
      count: pdf.numPages,
      close: () => loading.destroy(),
      async render(number, canvas) {
        const page = await pdf.getPage(number),
          base = page.getViewport({ scale: 1 });
        const scale = Math.min(1.7, 2200 / Math.max(base.width, base.height));
        const view = page.getViewport({ scale });
        canvas.width = Math.ceil(view.width);
        canvas.height = Math.ceil(view.height);
        await page.render({
          canvasContext: canvas.getContext("2d"),
          viewport: view,
          background: "white",
        }).promise;
        return [base.width, base.height];
      },
    };
  }
  const url = URL.createObjectURL(
    new Blob([bytes], { type: response.headers.get("Content-Type") }),
  );
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw Error("This image could not be previewed.");
  }
  return {
    count: 1,
    close: () => URL.revokeObjectURL(url),
    async render(number, canvas) {
      const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
      canvas.width = Math.ceil(img.width * scale);
      canvas.height = Math.ceil(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return [canvas.width * 0.6, canvas.height * 0.6];
    },
  };
}
function drawPageMarks(canvas, marks, clear = true) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  if (clear) c.clearRect(0, 0, w, h);
  c.strokeStyle = "#df1729";
  c.lineWidth = Math.max(2, w * 0.0035);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const mark of marks || []) {
    const [x, y] = mark.points[0] || [0, 0];
    let points = mark.points;
    if (mark.tool === "tick")
      points = [
        [x - 0.015, y],
        [x - 0.003, y + 0.012],
        [x + 0.022, y - 0.018],
      ];
    if (mark.tool === "cross") {
      c.beginPath();
      c.moveTo((x - 0.014) * w, (y - 0.014) * h);
      c.lineTo((x + 0.014) * w, (y + 0.014) * h);
      c.stroke();
      points = [
        [x - 0.014, y + 0.014],
        [x + 0.014, y - 0.014],
      ];
    }
    c.beginPath();
    points.forEach(([px, py], i) => (i ? c.lineTo(px * w, py * h) : c.moveTo(px * w, py * h)));
    if (points.length === 1) c.lineTo(x * w + 0.1, y * h + 0.1);
    c.stroke();
  }
}
function FileActions({ id, label = "Download PDF" }) {
  const [open, setOpen] = useState(false);
  if (!id) return null;
  return h(
    Fragment,
    null,
    h(
      "span",
      { className: "file-actions" },
      h(
        "button",
        { type: "button", className: "button secondary", onClick: () => setOpen(true) },
        "Preview",
      ),
      h(
        "a",
        { className: "button secondary", href: "/api/files?id=" + encodeURIComponent(id) },
        h(Download, { size: 16 }),
        label,
      ),
    ),
    open && h(WorkPreview, { fileId: id, onClose: () => setOpen(false) }),
  );
}
function WorkPreview({ fileId, record, task, onClose, onSaved, preview = false }) {
  const checking = !!record;
  const [state] = useState(() => ({
    base: null,
    overlay: null,
    doc: null,
    marks: structuredClone(record?.data.annotations || []),
    active: null,
    dirty: false,
  }));
  const [page, setPage] = useState(1),
    [count, setCount] = useState(0),
    [tool, setTool] = useState("pen"),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [row, setRow] = useState(record),
    [score, setScore] = useState(record?.data.score ?? ""),
    [feedback, setFeedback] = useState(record?.data.feedback || ""),
    [stars, setStars] = useState(record?.data.stars || 0),
    [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const warn = (e) => {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    let cancelled = false;
    openPageDocument(fileId)
      .then((doc) => {
        if (cancelled) {
          doc.close();
          return;
        }
        state.doc = doc;
        setCount(doc.count);
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
      state.doc?.close();
    };
  }, [fileId]);
  useEffect(() => {
    if (!count) return;
    let cancelled = false;
    setReady(false);
    setError("");
    // Render offscreen so quick page changes cannot race on the visible canvas.
    const canvas = document.createElement("canvas");
    state.doc
      .render(page, canvas)
      .then(() => {
        if (cancelled) return;
        state.base.width = canvas.width;
        state.base.height = canvas.height;
        state.base.getContext("2d").drawImage(canvas, 0, 0);
        state.overlay.width = canvas.width;
        state.overlay.height = canvas.height;
        drawPageMarks(state.overlay, state.marks[page - 1]);
        setReady(true);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [count, page]);
  const changed = () => {
    state.dirty = true;
    setDirty(true);
    setSaved(false);
  };
  function pointer(e) {
    const box = state.overlay.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)),
      Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)),
    ];
  }
  function start(e) {
    if (!checking || !ready || busy || preview || e.button !== 0) return;
    e.preventDefault();
    const mark = { tool, points: [pointer(e)] };
    (state.marks[page - 1] ||= []).push(mark);
    state.active = mark;
    state.overlay.setPointerCapture(e.pointerId);
    changed();
    drawPageMarks(state.overlay, state.marks[page - 1]);
  }
  function move(e) {
    if (!state.active || busy) return;
    if (state.active.tool === "pen") {
      state.active.points.push(pointer(e));
      drawPageMarks(state.overlay, state.marks[page - 1]);
    }
  }
  function stop() {
    state.active = null;
  }
  function close() {
    if (busy) return;
    if (state.dirty && !confirm("Close without saving your changes?")) return;
    onClose();
  }
  async function finish() {
    setBusy(true);
    setError("");
    try {
      const { PDFDocument } = await loadPdfSupport(),
        pdf = await PDFDocument.create();
      for (let n = 1; n <= count; n++) {
        const canvas = document.createElement("canvas"),
          size = await state.doc.render(n, canvas);
        drawPageMarks(canvas, state.marks[n - 1], false);
        const image = await pdf.embedJpg(canvas.toDataURL("image/jpeg", 0.94));
        pdf.addPage(size).drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] });
        canvas.width = canvas.height = 1;
      }
      const bytes = await pdf.save();
      if (bytes.length > 40e6) throw Error("The checked PDF is too large to save (40 MB maximum).");
      let binary = "";
      for (let i = 0; i < bytes.length; i += 32768)
        binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      await api("/api/records", {
        id: row.id,
        version: row.version,
        checkedPdf: btoa(binary),
        data: {
          ...row.data,
          score: score === "" ? null : Number(score),
          feedback,
          stars: Number(stars),
          published: false,
          annotations: Array.from({ length: count }, (_, i) => state.marks[i] || []),
        },
      });
      const data = await api("/api/portal");
      setRow(data.records.find((r) => r.id === row.id));
      state.dirty = false;
      setDirty(false);
      setSaved(true);
      await onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    if (state.dirty) {
      setError("Finish Checking to save your changes before submitting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/api/records", {
        id: row.id,
        version: row.version,
        data: { ...row.data, published: true },
      });
      const data = await api("/api/portal");
      setRow(data.records.find((r) => r.id === row.id));
      await onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return h(
    Dialog,
    { open: true, onOpenChange: (v) => !v && close() },
    h(
      DialogContent,
      { className: "work-preview", onInteractOutside: (e) => e.preventDefault() },
      h(
        DialogHeader,
        null,
        h(
          DialogTitle,
          null,
          checking ? "Check " + (task?.data.title || "submitted work") : "File preview",
        ),
        h(
          DialogDescription,
          null,
          checking
            ? "Mark each page, then finish checking to save a checked PDF."
            : "View every page here, or use Download to keep a copy.",
        ),
      ),
      h(
        "div",
        { className: "checking-toolbar" },
        h(
          "button",
          {
            type: "button",
            className: "button secondary",
            disabled: page <= 1 || busy,
            onClick: () => setPage(page - 1),
          },
          "Previous",
        ),
        h(
          "label",
          null,
          "Page ",
          h(
            "select",
            {
              "aria-label": "Preview page",
              value: page,
              disabled: busy || !count,
              onChange: (e) => setPage(Number(e.target.value)),
            },
            Array.from({ length: count }, (_, i) => h("option", { key: i, value: i + 1 }, i + 1)),
          ),
          " of " + count,
        ),
        h(
          "button",
          {
            type: "button",
            className: "button secondary",
            disabled: page >= count || busy,
            onClick: () => setPage(page + 1),
          },
          "Next",
        ),
        h(
          "a",
          { className: "button secondary", href: "/api/files?id=" + encodeURIComponent(fileId) },
          "Download original",
        ),
      ),
      checking &&
        h(
          "div",
          { className: "checking-toolbar" },
          ...["pen", "tick", "cross"].map((t) =>
            h(
              "button",
              {
                key: t,
                type: "button",
                className: "button " + (tool === t ? "" : "secondary"),
                "aria-pressed": tool === t,
                disabled: busy || preview,
                onClick: () => setTool(t),
              },
              t === "pen" ? "Red pen" : t === "tick" ? "✓ Tick" : "✗ Cross",
            ),
          ),
          h(
            "button",
            {
              type: "button",
              className: "button secondary",
              disabled: busy || !ready || preview,
              onClick: () => {
                state.marks[page - 1]?.pop();
                changed();
                drawPageMarks(state.overlay, state.marks[page - 1]);
              },
            },
            "Undo",
          ),
          h(
            "button",
            {
              type: "button",
              className: "button secondary",
              disabled: busy || !ready || preview,
              onClick: () => {
                if (confirm("Clear all marks on this page?")) {
                  state.marks[page - 1] = [];
                  changed();
                  drawPageMarks(state.overlay, []);
                }
              },
            },
            "Clear page",
          ),
        ),
      error && h("p", { role: "alert", className: "error" }, error),
      !ready && !error && h("p", { role: "status" }, "Loading page…"),
      h(
        "div",
        { className: "page-scroll" },
        h(
          "div",
          { className: "page-surface", style: { visibility: ready ? "visible" : "hidden" } },
          h("canvas", { ref: (el) => (state.base = el), "aria-label": "Uploaded page " + page }),
          h("canvas", {
            ref: (el) => (state.overlay = el),
            className: "marking-layer " + (checking ? "can-mark" : ""),
            "aria-label": "Annotation canvas",
            onPointerDown: start,
            onPointerMove: move,
            onPointerUp: stop,
            onPointerCancel: stop,
          }),
        ),
      ),
      checking &&
        h(
          "div",
          { className: "checking-fields" },
          h(
            "label",
            null,
            "Marks (maximum " + task?.data.maxMarks + ")",
            h("input", {
              type: "number",
              min: 0,
              max: task?.data.maxMarks,
              value: score,
              disabled: busy || preview,
              onChange: (e) => {
                setScore(e.target.value);
                changed();
              },
            }),
          ),
          h(
            "label",
            null,
            "Stars",
            h("input", {
              type: "number",
              min: 0,
              max: 5,
              value: stars,
              disabled: busy || preview,
              onChange: (e) => {
                setStars(e.target.value);
                changed();
              },
            }),
          ),
          h(
            "label",
            { className: "checking-feedback" },
            "Feedback",
            h("textarea", {
              value: feedback,
              maxLength: 5000,
              disabled: busy || preview,
              onChange: (e) => {
                setFeedback(e.target.value);
                changed();
              },
            }),
          ),
        ),
      checking &&
        h(
          "div",
          { className: "checking-toolbar" },
          h(
            "button",
            {
              type: "button",
              className: "button",
              disabled: busy || !ready || preview,
              onClick: finish,
            },
            busy ? "Saving…" : "Finish Checking",
          ),
          row?.data.checkedFileId &&
            h(
              Fragment,
              null,
              h(
                "a",
                {
                  className: "button secondary",
                  href: "/api/files?id=" + encodeURIComponent(row.data.checkedFileId),
                },
                "Download checked PDF",
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "button secondary",
                  disabled: busy || dirty || preview || row.data.published,
                  onClick: publish,
                },
                row.data.published ? "Checking submitted" : "Submit checking",
              ),
            ),
        ),
      checking &&
        saved &&
        h(
          "p",
          { role: "status" },
          "Checked pages saved. You can download the PDF, submit checking to the student, or do both.",
        ),
      checking &&
        row?.data.checkedFileId &&
        h(FileActions, { id: row.data.checkedFileId, label: "Checked version" }),
      h(
        "button",
        { type: "button", className: "button secondary", disabled: busy, onClick: close },
        "Close",
      ),
    ),
  );
}

function Editor({ edit, onClose, data, onSaved, preview }) {
  const { kind, record, task } = edit;
  if (kind === "review")
    return h(WorkPreview, { fileId: record.data.fileId, record, task, onClose, onSaved, preview });
  const classes = data.records.filter((r) => r.kind === "class"),
    students = data.records.filter((r) => r.kind === "student");
  const existing = record?.data;
  const defaultData = {
    class: {
      name: "",
      teacher: "Renuka Aryal",
      teacherId: "",
      teacherSubjects: [],
      platform: "Zoom",
      meetingId: "",
      passcode: "",
      url: "",
      classroom: "",
      schedules: [{ day: 1, subject: "Nepali", start: "15:15", end: "16:15" }],
      notes: "",
    },
    student: {
      name: "",
      classIds: edit.classId ? [edit.classId] : classes.length === 1 ? [classes[0].id] : [],
      notes: "",
    },
    assignment: {
      title: "",
      type: edit.type || "homework",
      subject: "Nepali",
      instructions: "",
      due: nepalDate() + "T23:59:00+05:45",
      maxMarks: 100,
      fileId: "",
    },
    resource: { subject: "", title: "", type: "Book", url: "", fileId: "", description: "" },
    announcement: { title: "", message: "", priority: "Normal" },
    attendance: { date: nepalDate(), subject: "Nepali", status: "Present" },
    award: {
      subject: "",
      title: "",
      type: "Merit card",
      message: "",
      month: nepalDate().slice(0, 7),
      stars: 5,
      published: true,
    },
    submission: { fileId: "", note: "" },
    review: existing || {},
    user:
      kind === "user" && record
        ? {
            ...record,
            loginId: record.login_id || "",
            active: !!record.active,
            studentIds: JSON.parse(record.student_ids),
          }
        : { name: "", loginId: "", password: "", role: "parent", active: true, studentIds: [] },
    reset: { password: "" },
    settings: data.school || {
      name: "Hide and Seek Study Pals",
      welcome: "All your learning, in one happy place.",
      contact: "",
    },
  };
  const [form, setForm] = useState(
    kind === "user" ? defaultData.user : existing || defaultData[kind],
  );
  const [classId, setClassId] = useState(
    record?.class_id || edit.classId || task?.class_id || classes[0]?.id || "",
  );
  const [studentId, setStudentId] = useState(
    record?.student_id || edit.studentId || data.user.studentIds?.[0] || "",
  );
  const [files, setFiles] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const input = (key, label, type = "text", required = false) =>
    type === "password"
      ? h(PasswordInput, {
          label,
          required,
          autoComplete: "new-password",
          minLength: 7,
          maxLength: 128,
          value: form[key] ?? "",
          onChange: (e) => set(key, e.target.value),
        })
      : h(
          Field,
          { label },
          h("input", {
            type,
            required,
            value: form[key] ?? "",
            onChange: (e) => set(key, type === "number" ? Number(e.target.value) : e.target.value),
            min: type === "number" ? 0 : void 0,
          }),
        );
  const area = (key, label) =>
    h(
      Field,
      { label },
      h("textarea", { value: form[key] || "", onChange: (e) => set(key, e.target.value) }),
    );
  const pick = (key, label, values) =>
    h(
      Field,
      { label },
      h(Pick, {
        value: form[key],
        onChange: (v) => set(key, v),
        options: values.map((v) => [v, v]),
      }),
    );
  const toggle = (key, id) =>
    set(key, form[key].includes(id) ? form[key].filter((x) => x !== id) : [...form[key], id]);
  async function save(e) {
    e.preventDefault();
    if (preview) {
      setError("This is a read-only preview. Sign in to save school records.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let d = { ...form };
      if (
        kind === "student" &&
        (d.classIds.some((id) => !id) || new Set(d.classIds).size !== d.classIds.length)
      )
        throw new Error("Choose a different class for each enrolment, or remove the empty row.");
      if (files.length) {
        let f;
        if (kind === "submission") {
          const student = students.find((s) => s.id === studentId);
          f = await combineFiles(
            files,
            [student?.data.name || "Student", task.data.subject, task.data.title]
              .join("_")
              .replace(/[^a-zA-Z0-9_-]/g, "_"),
          );
        } else if (kind === "assignment" && files.length > 1) {
          f = await combineFiles(files, "Question-paper");
        } else {
          if (files.length > 1) throw new Error("Choose one resource file.");
          f = files[0];
        }
        const fd = new FormData();
        fd.set("file", f);
        fd.set("classId", classId);
        fd.set("subject", d.subject || task?.data.subject || "");
        if (kind === "submission") {
          fd.set("studentId", studentId);
          fd.set("parentId", task.id);
        }
        const uploaded = await api("/api/files", fd);
        d.fileId = uploaded.id;
        setForm((old) => ({ ...old, fileId: uploaded.id }));
        setFiles([]);
      }
      if (kind === "user")
        await api("/api/admin", {
          ...d,
          studentIds: ["parent", "student"].includes(d.role) ? d.studentIds : [],
          id: record?.id,
        });
      else if (kind === "reset")
        await api("/api/admin", { action: "reset-password", id: record.id, password: d.password });
      else if (kind === "settings") await api("/api/admin", { action: "settings", data: d });
      else {
        if (kind === "assignment") {
          if (!d.due.endsWith("Z") && !/[+-]\d\d:\d\d$/.test(d.due)) d.due = d.due + ":00+05:45";
        }
        await api("/api/records", {
          id: record?.id,
          version: record?.version,
          kind: kind === "review" ? "submission" : kind,
          classId: kind === "announcement" && classId === "all" ? null : classId,
          studentId: ["award", "attendance", "submission", "review"].includes(kind)
            ? studentId
            : null,
          parentId: task?.id || record?.parent_id,
          data: d,
        });
      }
      await onSaved();
      onClose();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }
  const enrolled = students.filter((s) => s.data.classIds.includes(classId));
  const isFile = ["assignment", "resource", "submission"].includes(kind);
  return h(
    Dialog,
    {
      open: true,
      onOpenChange: (v) => {
        if (!v && !busy) onClose();
      },
    },
    h(
      DialogContent,
      { className: "max-w-xl" },
      h(
        DialogHeader,
        null,
        h(
          DialogTitle,
          null,
          kind === "reset"
            ? "Reset password for " + record.name
            : kind === "review"
              ? "Mark submitted work"
              : kind === "submission"
                ? "Submit your work"
                : kind === "settings"
                  ? "School settings"
                  : (record ? "Edit " : "Add ") +
                    {
                      class: "class",
                      student: "student profile",
                      assignment: form.type,
                      resource: "study material",
                      announcement: "announcement",
                      attendance: "attendance",
                      award: "achievement",
                      user: "account",
                    }[kind],
        ),
        h(
          DialogDescription,
          null,
          kind === "submission"
            ? "Add photos in page order. We\u2019ll combine them into one PDF."
            : "Changes are saved to your school portal.",
        ),
      ),
      h(
        "form",
        { onSubmit: save, className: "form-grid" },
        !["class", "student", "user", "settings", "review", "reset"].includes(kind) &&
          h(
            Field,
            { label: "Class" },
            h(Pick, {
              disabled: !!record || kind === "submission",
              value: classId,
              onChange: (v) => {
                setClassId(v);
                setStudentId("");
              },
              options: [
                ...(kind === "announcement" ? [["all", "Whole school"]] : []),
                ...classes.map((r) => [r.id, r.data.name]),
              ],
            }),
          ),
        ["attendance", "award", "submission"].includes(kind) &&
          h(
            Field,
            { label: "Student" },
            h(Pick, {
              disabled: !!record,
              value: studentId,
              onChange: setStudentId,
              options: enrolled.map((s) => [s.id, s.data.name]),
            }),
          ),
        kind === "class" &&
          h(
            Fragment,
            null,
            input("name", "Class name", "text", true),
            input("teacher", "Teacher display name", "text", true),
            data.user.role === "admin" &&
              h(
                Field,
                { label: "Teacher account" },
                h(Pick, {
                  value: form.teacherId || "unassigned",
                  onChange: (v) => set("teacherId", v === "unassigned" ? "" : v),
                  options: [
                    ["unassigned", "Not assigned yet"],
                    ...data.users
                      .filter((u) => u.active && ["teacher", "admin"].includes(u.role))
                      .map((u) => [u.id, u.name]),
                  ],
                }),
              ),
            pick("platform", "Online platform", ["Zoom", "Google Meet"]),
            input("url", "Meeting link", "url"),
            input("meetingId", "Meeting ID"),
            input("passcode", "Passcode"),
            input("classroom", "Google Classroom link", "url"),
            h(
              "div",
              { className: "field" },
              h("span", null, "Weekly schedule \xB7 Nepal time"),
              form.schedules.map((s, i) =>
                h(
                  "div",
                  { key: i, className: "schedule-edit" },
                  h(Pick, {
                    value: String(s.day),
                    onChange: (v) =>
                      set(
                        "schedules",
                        form.schedules.map((x, j) => (j === i ? { ...x, day: Number(v) } : x)),
                      ),
                    options: days.map((d, j) => [String(j), d]),
                  }),
                  ["subject", "start", "end"].map((k) =>
                    h("input", {
                      key: k,
                      "aria-label": k,
                      type: k === "subject" ? "text" : "time",
                      value: s[k],
                      onChange: (e) =>
                        set(
                          "schedules",
                          form.schedules.map((x, j) =>
                            j === i ? { ...x, [k]: e.target.value } : x,
                          ),
                        ),
                      required: true,
                    }),
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      "aria-label": "Remove schedule",
                      className: "text-button",
                      onClick: () =>
                        set(
                          "schedules",
                          form.schedules.filter((_, j) => j !== i),
                        ),
                    },
                    h(Trash2, { size: 16 }),
                  ),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "text-button",
                  onClick: () =>
                    set("schedules", [
                      ...form.schedules,
                      { day: 1, subject: "Nepali", start: "15:15", end: "16:15" },
                    ]),
                },
                h(Plus, { size: 16 }),
                "Add weekly class",
              ),
            ),
            h(
              "div",
              { className: "field" },
              h("span", null, "Subjects assigned to this teacher"),
              h("small", null, "Leave all unchecked to assign all scheduled subjects."),
              Array.from(new Set(form.schedules.map((s) => s.subject))).map((subject) =>
                h(
                  "label",
                  { className: "check-row", key: subject },
                  h(Checkbox, {
                    checked: (form.teacherSubjects || []).includes(subject),
                    onCheckedChange: () =>
                      set(
                        "teacherSubjects",
                        (form.teacherSubjects || []).includes(subject)
                          ? form.teacherSubjects.filter((s) => s !== subject)
                          : [...(form.teacherSubjects || []), subject],
                      ),
                  }),
                  subject,
                ),
              ),
            ),
            area("notes", "Class notes"),
          ),
        kind === "student" &&
          h(
            Fragment,
            null,
            input("name", "Student name", "text", true),
            record &&
              h(
                "div",
                { className: "notice-inline" },
                h("b", null, "Current classes"),
                h(
                  "p",
                  null,
                  (existing?.classIds || [])
                    .map((id) => classes.find((c) => c.id === id)?.data.name || "Unknown class")
                    .join(", ") || "No class assigned",
                ),
              ),
            h(
              "div",
              { className: "field" },
              h("span", null, "Classes after saving"),
              h(
                "small",
                null,
                "To move up next year, replace the current class with the new class below. Add new class details in People & permissions first if needed.",
              ),
              form.classIds.map((id, i) => {
                const c = classes.find((c2) => c2.id === id);
                return h(
                  "div",
                  { className: "enrolment-card", key: i },
                  h(
                    Field,
                    { label: "Class " + (i + 1) },
                    h(Pick, {
                      value: id,
                      onChange: (next) =>
                        set(
                          "classIds",
                          form.classIds.map((old, j) => (j === i ? next : old)),
                        ),
                      options: classes
                        .filter((c2) => c2.id === id || !form.classIds.includes(c2.id))
                        .map((c2) => [c2.id, c2.data.name]),
                    }),
                  ),
                  c &&
                    h(
                      "div",
                      { className: "body-muted" },
                      h("p", null, c.data.teacher, " \xB7 ", c.data.platform),
                      c.data.schedules.map((s, j) =>
                        h(
                          "p",
                          { key: j },
                          days[s.day],
                          " \xB7 ",
                          s.subject,
                          " \xB7 ",
                          clock(s.start),
                          "\u2013",
                          clock(s.end),
                          " NPT",
                        ),
                      ),
                    ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "text-button danger",
                      onClick: () =>
                        set(
                          "classIds",
                          form.classIds.filter((_, j) => j !== i),
                        ),
                    },
                    "Remove enrolment",
                  ),
                );
              }),
              h(
                "button",
                {
                  type: "button",
                  className: "text-button",
                  disabled: form.classIds.length >= classes.length || form.classIds.includes(""),
                  onClick: () => set("classIds", [...form.classIds, ""]),
                },
                h(Plus, { size: 16 }),
                "Add class enrolment",
              ),
              !form.classIds.length &&
                h(
                  "small",
                  null,
                  "No class assigned. Add an enrolment to give this student class access.",
                ),
            ),
            record &&
              JSON.stringify(form.classIds) !== JSON.stringify(existing.classIds) &&
              h(
                "p",
                { className: "notice-inline" },
                "Saving updates this student's class access. Their login stays the same. Earlier work stays stored under its original class and is available to administration.",
              ),
            area("notes", "School notes (visible to linked family)"),
          ),
        kind === "assignment" &&
          h(
            Fragment,
            null,
            input("title", "Title", "text", true),
            pick("type", "Type", ["homework", "exam"]),
            input("subject", "Subject", "text", true),
            area("instructions", "Instructions"),
            h(
              Field,
              { label: "Due date and time \xB7 Nepal time" },
              h("input", {
                required: true,
                type: "datetime-local",
                value: form.due?.includes("T")
                  ? new Date(new Date(form.due).getTime() + 345 * 6e4).toISOString().slice(0, 16)
                  : form.due,
                onChange: (e) => set("due", e.target.value + ":00+05:45"),
              }),
            ),
            input("maxMarks", "Maximum marks", "number", true),
          ),
        kind === "resource" &&
          h(
            Fragment,
            null,
            input("subject", "Subject (blank for whole class)"),
            input("title", "Title", "text", true),
            pick("type", "Material type", [
              "Book",
              "PDF",
              "Notes",
              "Video",
              "Website",
              "Google Drive",
            ]),
            input("url", "Resource link (https)", "url"),
            area("description", "Description"),
          ),
        kind === "announcement" &&
          h(
            Fragment,
            null,
            input("title", "Title", "text", true),
            area("message", "Announcement"),
            pick("priority", "Priority", ["Normal", "Important"]),
          ),
        kind === "attendance" &&
          h(
            Fragment,
            null,
            input("date", "Class date", "date", true),
            input("subject", "Subject", "text", true),
            pick("status", "Attendance", ["Present", "Absent", "Late"]),
          ),
        kind === "award" &&
          h(
            Fragment,
            null,
            input("subject", "Subject (blank for whole class)"),
            pick("type", "Award type", ["Merit card", "Certificate", "Achievement"]),
            input("title", "Title", "text", true),
            area("message", "Teacher\u2019s message"),
            input("month", "Month", "month", true),
            input("stars", "Stars (0\u20135)", "number", true),
            h(
              "label",
              { className: "check-row" },
              h(Checkbox, { checked: form.published, onCheckedChange: (v) => set("published", v) }),
              "Publish for student and parents",
            ),
          ),
        kind === "review" &&
          h(
            Fragment,
            null,
            h(
              "a",
              { className: "button secondary", href: "/api/files?id=" + form.fileId },
              "Download answer sheet",
            ),
            input("score", "Marks (maximum " + task?.data.maxMarks + ")", "number", true),
            area("feedback", "Feedback and answer-by-answer marking notes"),
            input("stars", "Stars (0\u20135)", "number"),
            h(
              "label",
              { className: "check-row" },
              h(Checkbox, { checked: form.published, onCheckedChange: (v) => set("published", v) }),
              "Publish marks and feedback",
            ),
          ),
        kind === "submission" &&
          h(
            Fragment,
            null,
            task && h("div", { className: "notice-inline" }, task.data.title),
            area("note", "Message for your teacher (optional)"),
          ),
        isFile &&
          h(
            "div",
            { className: "field" },
            h("span", null, kind === "submission" ? "Answer sheet" : "PDF or image attachment"),
            h("input", {
              type: "file",
              accept: ".pdf,.jpg,.jpeg,.png",
              multiple: kind === "submission" || kind === "assignment",
              onChange: (e) => setFiles(Array.from(e.target.files || [])),
            }),
            h(
              "small",
              null,
              ["submission", "assignment"].includes(kind)
                ? "Up to 10 files \xB7 18 MB total \xB7 JPG, PNG, PDF"
                : "One PDF, JPG, or PNG \xB7 up to 20 MB",
            ),
            form.fileId &&
              !files.length &&
              h(FileActions, { id: form.fileId, label: "Download attachment" }),
            files.map((f, i) =>
              h(
                "div",
                { key: i, className: "file-line" },
                h("span", null, i + 1, ". ", f.name),
                h(
                  "button",
                  {
                    type: "button",
                    "aria-label": "Move " + f.name + " up",
                    disabled: !i,
                    onClick: () =>
                      setFiles((fs) => {
                        const a = [...fs];
                        [a[i - 1], a[i]] = [a[i], a[i - 1]];
                        return a;
                      }),
                  },
                  h(ArrowUp, { size: 16 }),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    "aria-label": "Move " + f.name + " down",
                    disabled: i === files.length - 1,
                    onClick: () =>
                      setFiles((fs) => {
                        const a = [...fs];
                        [a[i + 1], a[i]] = [a[i], a[i + 1]];
                        return a;
                      }),
                  },
                  h(ArrowDown, { size: 16 }),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    "aria-label": "Remove " + f.name,
                    onClick: () => setFiles((fs) => fs.filter((_, j) => i !== j)),
                  },
                  h(Trash2, { size: 16 }),
                ),
              ),
            ),
          ),
        kind === "user" &&
          h(
            Fragment,
            null,
            input("name", "Full name", "text", true),
            input("loginId", "Login ID", "text", true),
            !record &&
              h(
                Fragment,
                null,
                input("password", "Temporary password (7\u2013128 characters)", "password", true),
                h(
                  "small",
                  null,
                  "The user will see a reminder to change this password, but can continue without changing it.",
                ),
              ),
            pick("role", "Role", ["parent", "student", "teacher", "admin"]),
            h(
              "div",
              { className: "notice-inline" },
              {
                parent: "Can see and submit work for one linked student.",
                student: "Can access their own classes and work.",
                teacher: "Can manage assigned classes, mark work, and give feedback.",
                admin: "Can manage all school records and permissions.",
              }[form.role],
            ),
            ["parent", "student"].includes(form.role) &&
              h(
                Field,
                { label: "Linked student" },
                h(Pick, {
                  value: form.studentIds[0] || "",
                  onChange: (id) => set("studentIds", [id]),
                  options: students.map((s) => [s.id, s.data.name]),
                }),
              ),
            h(
              "label",
              { className: "check-row" },
              h(Checkbox, { checked: form.active, onCheckedChange: (v) => set("active", v) }),
              "Account active",
            ),
          ),
        kind === "reset" &&
          h(
            Fragment,
            null,
            h(
              "p",
              { className: "notice-inline" },
              "This signs out the account on every device. Give this temporary password privately to the user. They will see an optional reminder to change it on their next sign-in.",
            ),
            input("password", "New temporary password (7\u2013128 characters)", "password", true),
          ),
        kind === "settings" &&
          h(
            Fragment,
            null,
            input("name", "School name", "text", true),
            input("welcome", "Dashboard welcome message"),
            input("contact", "School support email", "email"),
          ),
        error && h("p", { role: "alert", className: "error" }, error),
        h(
          "div",
          { className: "actions" },
          h(
            "button",
            { className: "button", disabled: busy },
            busy ? "Saving\u2026" : kind === "submission" ? "Submit answer sheet" : "Save changes",
          ),
          h(
            "button",
            { type: "button", className: "button secondary", disabled: busy, onClick: onClose },
            "Cancel",
          ),
        ),
      ),
    ),
  );
}

// CLASS ATTENDANCE
function ClassAttendance({ group, students, records, onSaved, preview }) {
  const [date, setDate] = useState(nepalDate()),
    [subject, setSubject] = useState("");
  const subjects = Array.from(new Set(group.data.schedules.map((s) => s.subject)));
  const selected = subject || subjects[0] || "";
  return h(
    "section",
    { className: "panel mb-5 attendance-sheet" },
    h("h2", null, "Mark class attendance \xB7 ", group.data.name),
    h(
      "p",
      { className: "body-copy" },
      "Tick students who attended. Unticked students are saved as absent. Choose Late for students who arrived late.",
    ),
    h(
      "div",
      { className: "toolbar" },
      h(
        Field,
        { label: "Class date \xB7 Nepal time" },
        h("input", {
          type: "date",
          required: true,
          value: date,
          onChange: (e) => setDate(e.target.value),
        }),
      ),
      h(
        Field,
        { label: "Subject" },
        h(Pick, { value: selected, onChange: setSubject, options: subjects.map((s) => [s, s]) }),
      ),
    ),
    selected && date
      ? h(AttendanceSheet, {
          key: group.id + date + selected,
          classId: group.id,
          date,
          subject: selected,
          students,
          records,
          onSaved,
          preview,
        })
      : h(
          "p",
          { className: "body-muted" },
          "Add a subject to this class timetable before marking attendance.",
        ),
  );
}
function AttendanceSheet({ classId, date, subject, students, records, onSaved, preview }) {
  const saved = (id) =>
    records.find(
      (r) =>
        r.kind === "attendance" &&
        r.class_id === classId &&
        r.student_id === id &&
        r.data.date === date &&
        r.data.subject === subject,
    );
  const [rows, setRows] = useState(() =>
      students.map((s) => ({
        studentId: s.id,
        name: s.data.name,
        status: saved(s.id)?.data.status || "Present",
        version: saved(s.id)?.version || 0,
      })),
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const all = rows.length > 0 && rows.every((r) => r.status !== "Absent");
  async function save() {
    if (preview) {
      setError("Sign in to save attendance.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/attendance", {
        classId,
        date,
        subject,
        rows: rows.map(({ studentId, status, version }) => ({ studentId, status, version })),
      });
      setRows((rs) => rs.map((r) => ({ ...r, version: r.version + 1 })));
      await onSaved();
      setMessage("Attendance saved for " + rows.length + " students.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return h(
    Fragment,
    null,
    h(
      "div",
      { className: "section-head" },
      h(
        "label",
        { className: "check-row" },
        h("input", {
          type: "checkbox",
          checked: all,
          disabled: busy || !rows.length,
          onChange: (e) => {
            setMessage("");
            setRows((rs) =>
              rs.map((r) => ({
                ...r,
                status: e.target.checked ? (r.status === "Late" ? "Late" : "Present") : "Absent",
              })),
            );
          },
        }),
        "Select all as present",
      ),
      h(
        "span",
        { className: "pill" },
        rows.filter((r) => r.status !== "Absent").length,
        " / ",
        rows.length,
        " attended",
      ),
    ),
    rows.map((row) =>
      h(
        "div",
        { className: "item-line", key: row.studentId },
        h(
          "label",
          { className: "check-row" },
          h("input", {
            type: "checkbox",
            checked: row.status !== "Absent",
            disabled: busy,
            onChange: (e) => {
              setMessage("");
              setRows((rs) =>
                rs.map((r) =>
                  r.studentId === row.studentId
                    ? { ...r, status: e.target.checked ? "Present" : "Absent" }
                    : r,
                ),
              );
            },
          }),
          row.name,
        ),
        h(
          "select",
          {
            "aria-label": "Attendance status for " + row.name,
            value: row.status,
            disabled: busy,
            onChange: (e) => {
              setMessage("");
              setRows((rs) =>
                rs.map((r) =>
                  r.studentId === row.studentId ? { ...r, status: e.target.value } : r,
                ),
              );
            },
          },
          ["Present", "Absent", "Late"].map((s) => h("option", { key: s }, s)),
        ),
      ),
    ),
    !rows.length && h("p", { className: "body-copy" }, "No students are enrolled in this class."),
    error &&
      h(
        "p",
        { className: "error", role: "alert" },
        error,
        " Reload this page to load the latest sheet.",
      ),
    message && h("p", { className: "notice-inline mt-3", role: "status" }, message),
    h(
      "div",
      { className: "actions" },
      h(
        "button",
        { className: "button", onClick: save, disabled: busy || !rows.length },
        busy ? "Saving\u2026" : "Save class attendance",
      ),
    ),
  );
}

// PEOPLE AND ACCOUNTS

function PeoplePanel({ data, editRecord, controls }) {
  const [group, setGroup] = useState(""),
    [search, setSearch] = useState("");
  const classes = data.records.filter((r) => r.kind === "class"),
    students = data.records.filter((r) => r.kind === "student");
  const inGroup = (s) =>
    group === "all"
      ? true
      : group === "unassigned"
        ? !s.data.classIds.length
        : s.data.classIds.includes(group);
  const selected = classes.find((c) => c.id === group);
  const roster = group ? students.filter(inGroup) : [];
  const visible = roster.filter((s) =>
    (
      s.data.name +
      " " +
      data.users
        .filter((u) => JSON.parse(u.student_ids).includes(s.id))
        .map((u) => u.login_id || "")
        .join(" ")
    )
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const className = (id) => classes.find((c) => c.id === id)?.data.name || "Unknown class";
  const studentName = (id) => students.find((s) => s.id === id)?.data.name || "Student";
  const accounts = data.users.filter((u) => {
    const linked = JSON.parse(u.student_ids);
    const family = ["student", "parent"].includes(u.role);
    return (
      (!family || (group && linked.some((id) => roster.some((s) => s.id === id)))) &&
      (u.name + " " + (u.login_id || "") + " " + linked.map(studentName).join(" "))
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  return h(
    Fragment,
    null,
    h(
      "div",
      { className: "toolbar people-toolbar" },
      h(
        Field,
        { label: "Choose class" },
        h(Pick, {
          value: group,
          onChange: setGroup,
          placeholder: "Choose a class to see students",
          options: [
            ...classes.map((c) => [
              c.id,
              c.data.name +
                " (" +
                students.filter((s) => s.data.classIds.includes(c.id)).length +
                ")",
            ]),
            ["unassigned", "No class assigned"],
            ["all", "All classes"],
          ],
        }),
      ),
      h(
        Field,
        { label: "Search people" },
        h("input", {
          placeholder: "Student name or login ID",
          value: search,
          onChange: (e) => setSearch(e.target.value),
        }),
      ),
    ),
    h(
      "div",
      { className: "actions mb-5" },
      h(
        "button",
        {
          className: "button",
          onClick: () => editRecord("student", null, { classId: selected?.id }),
        },
        h(Plus, { size: 16 }),
        "Add student profile",
      ),
      h(
        "button",
        { className: "button secondary", onClick: () => editRecord("class") },
        h(Plus, { size: 16 }),
        "Add class details",
      ),
      h(
        "button",
        { className: "button secondary", onClick: () => editRecord("user") },
        h(Plus, { size: 16 }),
        "Add account",
      ),
    ),
    selected &&
      h(
        "section",
        { className: "panel mb-5" },
        h(
          "div",
          { className: "section-head" },
          h(
            "div",
            null,
            h("h2", null, selected.data.name),
            h(
              "p",
              { className: "body-muted" },
              selected.data.teacher,
              " \xB7 ",
              selected.data.platform,
              " \xB7 ",
              roster.length,
              " students",
            ),
          ),
          h(
            "button",
            { className: "text-button", onClick: () => editRecord("class", selected) },
            "Edit class details",
          ),
        ),
        selected.data.schedules.map((s, i) =>
          h(
            "p",
            { className: "body-muted", key: i },
            days[s.day],
            " \xB7 ",
            s.subject,
            " \xB7 ",
            clock(s.start),
            "\u2013",
            clock(s.end),
            " NPT",
          ),
        ),
      ),
    h(
      Tabs,
      { defaultValue: "students" },
      h(
        TabsList,
        { className: "mb-5" },
        h(TabsTrigger, { value: "students" }, "Students (", roster.length, ")"),
        h(TabsTrigger, { value: "accounts" }, "Accounts & permissions"),
      ),
      h(
        TabsContent,
        { value: "students" },
        h(
          "section",
          { className: "panel" },
          !group
            ? h(
                "div",
                { className: "empty" },
                h(Users, null),
                h("p", null, "Choose a class above to view its students."),
              )
            : h(
                Fragment,
                null,
                h(
                  "div",
                  { className: "section-head" },
                  h(
                    "h2",
                    null,
                    selected?.data.name ||
                      (group === "all" ? "All students" : "Students without a class"),
                  ),
                  h("span", { className: "pill" }, visible.length, " students"),
                ),
                visible.map((s) =>
                  h(
                    "div",
                    { className: "item-line", key: s.id },
                    h(
                      "div",
                      null,
                      h("h3", null, s.data.name),
                      h(
                        "p",
                        { className: "body-muted" },
                        s.data.classIds.map(className).join(", ") || "No class assigned",
                      ),
                    ),
                    controls(s),
                  ),
                ),
                !visible.length &&
                  h("p", { className: "body-copy" }, "No students match this class and search."),
              ),
        ),
      ),
      h(
        TabsContent,
        { value: "accounts" },
        h(
          "p",
          { className: "body-copy mb-5" },
          "Family accounts follow the class selection. Teacher and administration accounts are always included.",
        ),
        h(
          "section",
          { className: "panel table-wrap" },
          h(
            Table,
            null,
            h(
              TableHeader,
              null,
              h(
                TableRow,
                null,
                ["Name / login ID", "Role", "Linked student", "Status", "Manage"].map((s) =>
                  h(TableHead, { key: s }, s),
                ),
              ),
            ),
            h(
              TableBody,
              null,
              accounts.map((u) =>
                h(
                  TableRow,
                  { key: u.id },
                  h(
                    TableCell,
                    null,
                    h("b", null, u.name),
                    h("small", { className: "block" }, u.login_id || "Login ID needed"),
                  ),
                  h(TableCell, null, u.role),
                  h(
                    TableCell,
                    null,
                    JSON.parse(u.student_ids).map(studentName).join(", ") || "\u2014",
                  ),
                  h(TableCell, null, u.active ? "Active" : "Disabled"),
                  h(
                    TableCell,
                    null,
                    h(
                      "button",
                      { className: "text-button", onClick: () => editRecord("user", u) },
                      "Edit account",
                    ),
                    u.id !== data.user.id &&
                      h(
                        "button",
                        { className: "text-button", onClick: () => editRecord("reset", u) },
                        "Reset password",
                      ),
                  ),
                ),
              ),
            ),
          ),
          !accounts.length && h("p", { className: "body-copy" }, "No matching accounts."),
        ),
      ),
    ),
  );
}

// MAIN PORTAL: NAVIGATION, DASHBOARD AND SCHOOL PAGES
var nav = [
  ["Dashboard", LayoutDashboard],
  ["My classes", BookOpen],
  ["Schedule", CalendarDays],
  ["Homework", ClipboardList],
  ["Examinations", GraduationCap],
  ["Study library", Library],
  ["Attendance", Users],
  ["Results & progress", BarChart3],
  ["Achievements", Award],
  ["Announcements", Bell],
];
function SchoolMenuButton(props) {
  const { setOpenMobile } = useSidebar();
  return h(SidebarMenuButton, {
    ...props,
    onClick: (e) => {
      props.onClick?.(e);
      setOpenMobile(false);
    },
  });
}
function Brand() {
  return h(
    "div",
    { className: "brand school-brand" },
    h("img", {
      src: assetUrl("school-logo.png"),
      width: 512,
      height: 512,
      alt: "Hide & Seek Study Pals school logo",
      className: "school-logo",
      fetchPriority: "high",
    }),
  );
}
function Empty({ children = "Nothing here yet." }) {
  return h("div", { className: "empty" }, h(BookOpen, { size: 27 }), h("p", null, children));
}
function Portal() {
  const [passwordReminderDismissed, setPasswordReminderDismissed] = useState(false);
  const [attendanceClass, setAttendanceClass] = useState(""),
    [resultsClass, setResultsClass] = useState("");
  const [data, setData] = useState(null),
    [loadError, setLoadError] = useState(""),
    [preview, setPreview] = useState(false),
    [page, setPage] = useState("Dashboard"),
    [classId, setClassId] = useState(""),
    [child, setChild] = useState("all"),
    [edit, setEdit] = useState(null),
    [remove, setRemove] = useState(null),
    [search, setSearch] = useState(""),
    [month, setMonth] = useState(nepalDate().slice(0, 7)),
    [busy, setBusy] = useState(false),
    [audit, setAudit] = useState([]);
  const reload = useCallback(async () => {
    try {
      setData(await api("/api/portal"));
      setLoadError("");
    } catch (e) {
      setLoadError(e.message);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (!cloudMode || !data?.user || edit || busy || page === "Attendance") return;
    const refresh = () => {
      if (
        document.visibilityState === "visible" &&
        !document.activeElement?.matches("input,textarea,select,[contenteditable=true]")
      )
        reload();
    };
    const timer = setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [data?.user?.id, edit, busy, page, reload]);
  const navigate = (name) => {
    setPage(name);
    setClassId("");
    setSearch("");
    history.replaceState(null, "", "#" + encodeURIComponent(name));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    const go = () => {
      const h3 = decodeURIComponent(location.hash.slice(1));
      if (h3) setPage(h3);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  useEffect(() => {
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    Promise.resolve(
      context.registerTool(
        {
          name: "open_learning_section",
          title: "Open learning section",
          description: "Navigate to a school portal section without changing records.",
          inputSchema: {
            type: "object",
            properties: { section: { type: "string", enum: nav.map((n) => n[0]) } },
            required: ["section"],
            additionalProperties: false,
          },
          annotations: { readOnlyHint: true, untrustedContentHint: false },
          execute: async (input) => {
            if (!nav.some((n) => n[0] === input.section))
              throw new Error("Unknown learning section");
            navigate(input.section);
            return { section: input.section };
          },
        },
        { signal: controller.signal },
      ),
    ).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!data)
    return h(
      "main",
      { className: "login" },
      h(Brand, null),
      h(
        "h1",
        null,
        loadError ? "We couldn\u2019t load the portal" : "Opening your learning space\u2026",
      ),
      loadError &&
        h(
          Fragment,
          null,
          h("p", { role: "alert" }, loadError),
          h("button", { className: "button", onClick: reload }, "Try again"),
        ),
    );
  if (!data.user) return h(AuthPanel, { onSignedIn: reload, contact: data.school?.contact });
  const user = data.user,
    staff = ["admin", "teacher"].includes(user.role),
    admin = user.role === "admin",
    records = data.records || [],
    classes = records.filter((r) => r.kind === "class"),
    students = records.filter((r) => r.kind === "student"),
    mine = students.filter((s) => user.studentIds.includes(s.id));
  const activeClasses =
    child === "all"
      ? classes
      : classes.filter((c) => students.find((s) => s.id === child)?.data.classIds.includes(c.id));
  const scoped = records.filter(
    (r) =>
      (!r.student_id || child === "all" || r.student_id === child) &&
      (!r.class_id || activeClasses.some((c) => c.id === r.class_id)),
  );
  const assignments = scoped.filter((r) => r.kind === "assignment"),
    submissions = scoped.filter((r) => r.kind === "submission"),
    attendance = scoped.filter((r) => r.kind === "attendance"),
    awards = scoped.filter((r) => r.kind === "award"),
    notices = scoped.filter((r) => r.kind === "announcement");
  const next = upcoming(activeClasses),
    today = nepalDate(),
    todayClasses = next.filter((s) => s.date === today),
    present = attendance.filter((r) => ["Present", "Late"].includes(r.data.status)).length,
    rate = attendance.length ? Math.round((100 * present) / attendance.length) : 0,
    published = submissions.filter((r) => r.data.published),
    stars =
      published.reduce((a, r) => a + r.data.stars, 0) +
      awards.filter((r) => r.data.published).reduce((a, r) => a + r.data.stars, 0);
  const find = (id) => records.find((r) => r.id === id),
    studentName = (id) => find(id)?.data.name || "Student",
    className = (id) => find(id)?.data.name || "Whole school",
    currentClass = find(classId),
    matches = (r) => JSON.stringify(r.data).toLowerCase().includes(search.toLowerCase());
  const notifications = scoped
      .filter(
        (r) =>
          ["announcement", "assignment", "resource", "award", "submission"].includes(r.kind) &&
          (!["award", "submission"].includes(r.kind) || staff || r.data.published),
      )
      .slice(0, 100),
    unread = notifications.filter((r) => !data.readIds.includes(r.id + "@" + r.version));
  const editRecord = (kind, record, extra = {}) => setEdit({ kind, record, ...extra });
  async function perform(fn, success) {
    if (preview) {
      toast("Sign in to make changes. This preview is read-only.");
      return;
    }
    setBusy(true);
    try {
      await fn();
      await reload();
      toast.success(success);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  const fileLink = (id, label = "Download PDF") => h(FileActions, { id, label });
  const controls = (r) =>
    h(
      "div",
      { className: "actions" },
      h(
        "button",
        { className: "text-button", onClick: () => editRecord(r.kind, r) },
        h(Pencil, { size: 14 }),
        "Edit",
      ),
      h(
        "button",
        {
          className: "text-button danger",
          onClick: () =>
            setRemove({
              id: r.id,
              title: r.data.title || r.data.name || "this record",
              url: "/api/records",
            }),
        },
        h(Trash2, { size: 14 }),
        "Delete",
      ),
    );
  const lesson = (s, i) =>
    h(
      "div",
      { className: "class-row", key: s.class.id + s.startAt },
      h(
        "div",
        { className: "subject-icon tone-" + (i % 3) },
        s.subject.startsWith("Nepali") ? "\u0915" : "\u0938",
      ),
      h(
        "div",
        { className: "class-info" },
        h("span", { className: "eyebrow" }, s.class.data.name),
        h(
          "button",
          {
            className: "class-title",
            onClick: () => {
              setClassId(s.class.id);
              setPage("My classes");
            },
          },
          s.subject,
        ),
        h("p", null, s.class.data.teacher),
        h(
          "span",
          { className: "meta" },
          h(Clock, { size: 14 }),
          s.date !== today ? s.date + " \xB7 " : "",
          clock(s.start),
          " \u2013 ",
          clock(s.end),
        ),
      ),
      s.class.data.url
        ? h(
            "a",
            {
              className: "button",
              href: s.class.data.url,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            h(Video, { size: 16 }),
            h("span", null, s.live ? "Join now" : "Join class"),
          )
        : h("span", { className: "pill" }, "Preview"),
    );
  function assignmentCards(type) {
    const list = assignments.filter((a) => a.data.type === type && matches(a));
    return h(
      Fragment,
      null,
      h(
        "div",
        { className: "toolbar" },
        h("input", {
          "aria-label": "Search assignments",
          value: search,
          onChange: (e) => setSearch(e.target.value),
          placeholder: "Find assigned work",
        }),
        staff &&
          h(
            "button",
            { className: "button", onClick: () => editRecord("assignment", null, { type }) },
            h(Plus, { size: 17 }),
            "Create ",
            type,
          ),
      ),
      h(
        "div",
        { className: "grid-cards" },
        list.map((a) => {
          const submitted = submissions.filter((s) => s.parent_id === a.id);
          return h(
            "article",
            { key: a.id, className: "panel" },
            h(
              "div",
              { className: "section-head" },
              h("span", { className: "pill" }, a.data.subject),
              h(
                "span",
                { className: "meta" },
                new Date(a.data.due) < new Date() ? "Past due" : "Upcoming",
              ),
            ),
            h("h2", null, a.data.title),
            h("p", { className: "body-muted" }, className(a.class_id)),
            h("p", { className: "body-copy whitespace-pre-wrap" }, a.data.instructions),
            h(
              "div",
              { className: "meta" },
              h(Clock, { size: 15 }),
              "Due ",
              dateLabel(a.data.due),
              " NPT",
            ),
            h(
              "div",
              { className: "actions" },
              fileLink(
                a.data.fileId,
                type === "exam" ? "Download question paper" : "Download homework",
              ),
              !a.data.fileId &&
                h("span", { className: "body-muted" }, "No question paper attached."),
            ),
            staff
              ? h(
                  Fragment,
                  null,
                  h(
                    "div",
                    { className: "item-line" },
                    h("span", null, submitted.length, " submitted"),
                    h("span", null, submitted.filter((s) => s.data.published).length, " marked"),
                  ),
                  submitted.map((s) =>
                    h(
                      "div",
                      { className: "item-line", key: s.id },
                      h(
                        "div",
                        null,
                        h("b", null, studentName(s.student_id)),
                        h(
                          "small",
                          { className: "block" },
                          dateLabel(s.data.submitted),
                          new Date(s.data.submitted) > new Date(a.data.due) ? " \xB7 Late" : "",
                        ),
                      ),
                      h(
                        "button",
                        {
                          className: "text-button",
                          onClick: () => editRecord("review", s, { task: a }),
                        },
                        s.data.published ? s.data.score + "/" + a.data.maxMarks : "Mark work",
                        h(ChevronRight, { size: 16 }),
                      ),
                      fileLink(s.data.checkedFileId, "Checked PDF"),
                    ),
                  ),
                  controls(a),
                )
              : mine
                  .filter(
                    (s) =>
                      s.data.classIds.includes(a.class_id) && (child === "all" || child === s.id),
                  )
                  .map((p) => {
                    const s = submitted.find((x) => x.student_id === p.id);
                    return h(
                      "div",
                      { className: "submission-block", key: p.id },
                      h("b", null, p.data.name),
                      s
                        ? h(
                            Fragment,
                            null,
                            h(
                              "p",
                              { className: "meta" },
                              h(Check, { size: 15 }),
                              "Submitted ",
                              dateLabel(s.data.submitted),
                            ),
                            s.data.published
                              ? h(
                                  "div",
                                  { className: "feedback" },
                                  h(
                                    "b",
                                    null,
                                    s.data.score,
                                    " / ",
                                    a.data.maxMarks,
                                    " \xB7 ",
                                    "\u2605".repeat(s.data.stars),
                                  ),
                                  h("p", { className: "whitespace-pre-wrap" }, s.data.feedback),
                                )
                              : h(
                                  "button",
                                  {
                                    className: "text-button",
                                    onClick: () =>
                                      editRecord("submission", s, { task: a, studentId: p.id }),
                                  },
                                  "Replace answer sheet",
                                ),
                            fileLink(s.data.fileId, "Your submitted work"),
                            fileLink(s.data.checkedFileId, "Checked PDF"),
                          )
                        : h(
                            "button",
                            {
                              className: "button",
                              onClick: () =>
                                editRecord("submission", null, { task: a, studentId: p.id }),
                            },
                            h(Plus, { size: 16 }),
                            "Upload answer sheet",
                          ),
                    );
                  }),
          );
        }),
      ),
      !list.length &&
        h(Empty, null, "No ", type === "exam" ? "examinations" : "homework", " assigned yet."),
    );
  }
  function resourcesView(filterClass) {
    const list = scoped.filter(
      (r) => r.kind === "resource" && (!filterClass || r.class_id === filterClass) && matches(r),
    );
    return h(
      Fragment,
      null,
      h(
        "div",
        { className: "toolbar" },
        h("input", {
          "aria-label": "Search materials",
          placeholder: "Find a book or resource",
          value: search,
          onChange: (e) => setSearch(e.target.value),
        }),
        staff &&
          h(
            "button",
            {
              className: "button",
              onClick: () => editRecord("resource", null, { classId: filterClass }),
            },
            h(Plus, { size: 17 }),
            "Add material",
          ),
      ),
      h(
        "div",
        { className: "grid-cards" },
        list.map((r) =>
          h(
            "article",
            { className: "panel", key: r.id },
            h("span", { className: "pill" }, r.data.type),
            h("h2", { className: "mt-4" }, r.data.title),
            h("p", { className: "body-muted" }, className(r.class_id)),
            h("p", { className: "body-copy" }, r.data.description),
            h(
              "div",
              { className: "actions" },
              r.data.url &&
                h(
                  "a",
                  {
                    href: r.data.url,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    className: "button secondary",
                  },
                  "Open resource ",
                  h(ExternalLink, { size: 15 }),
                ),
              fileLink(r.data.fileId, "Download material"),
            ),
            staff && controls(r),
          ),
        ),
      ),
      !list.length && h(Empty, null, "Your books, PDFs, notes, and videos will appear here."),
    );
  }
  return h(
    SidebarProvider,
    null,
    h(Toaster, { richColors: true, position: "top-center" }),
    h(
      Sidebar,
      { className: "school-sidebar" },
      h(SidebarHeader, null, h(Brand, null)),
      h(
        SidebarContent,
        null,
        h("div", { className: "nav-label" }, staff ? "SCHOOL WORKSPACE" : "MY LEARNING SPACE"),
        h(
          SidebarMenu,
          null,
          !staff &&
            h(
              SidebarMenuItem,
              null,
              h(
                SchoolMenuButton,
                { isActive: page === "My profile", onClick: () => navigate("My profile") },
                h(Users, null),
                h("span", null, "My profile"),
              ),
            ),
          nav.map(([label, Icon]) =>
            h(
              SidebarMenuItem,
              { key: label },
              h(
                SchoolMenuButton,
                { isActive: page === label, onClick: () => navigate(label) },
                h(Icon, null),
                h("span", null, label === "My classes" && staff ? "Classes" : label),
              ),
            ),
          ),
          admin &&
            [
              ["People & permissions", Users],
              ["Files", FolderOpen],
              ["School settings", Settings],
            ].map(([label, Icon]) =>
              h(
                SidebarMenuItem,
                { key: label },
                h(
                  SchoolMenuButton,
                  { isActive: page === label, onClick: () => navigate(label) },
                  h(Icon, null),
                  h("span", null, label),
                ),
              ),
            ),
          h(
            SidebarMenuItem,
            null,
            h(
              SchoolMenuButton,
              { isActive: page === "Change Password", onClick: () => navigate("Change Password") },
              h(ShieldCheck, null),
              h("span", null, "Change Password"),
            ),
          ),
        ),
      ),
      h(
        SidebarFooter,
        null,
        h(
          "div",
          { className: "support-card" },
          h(Star, { size: 23 }),
          h("b", null, "A little progress, every day."),
          h("p", null, "Your next adventure starts with one class."),
          data.school?.contact &&
            h(
              "a",
              { className: "text-button mt-3", href: "mailto:" + data.school.contact },
              "Contact school",
            ),
        ),
        h(
          "div",
          { className: "profile" },
          h("span", { className: "avatar" }, user.name.slice(0, 2).toUpperCase()),
          h("div", null, user.name, h("small", null, preview ? "Preview account" : user.role)),
          h(
            "button",
            {
              className: "text-button ml-auto",
              "aria-label": "Sign out",
              onClick: async () => {
                if (preview) {
                  location.href = homeUrl();
                  return;
                }
                await api("/api/logout", {});
                location.href = homeUrl();
              },
            },
            h(LogOut, { size: 17 }),
          ),
        ),
      ),
    ),
    h(
      SidebarInset,
      null,
      h(
        "header",
        { className: "topbar" },
        h(
          "div",
          { className: "flex items-center gap-3" },
          h(SidebarTrigger, null),
          h(
            "span",
            null,
            staff ? "School workspace" : "My learning space",
            " ",
            h("span", { className: "muted" }, "/ ", page),
          ),
        ),
        h(
          "div",
          { className: "top-actions" },
          h("span", { className: "timezone" }, "Nepal time \xB7 NPT"),
          h(
            "button",
            {
              "aria-label": "Notifications",
              className: "notification-button",
              onClick: () => navigate("Notifications"),
            },
            h(Bell, { size: 20 }),
            unread.length > 0 && h("span", null, unread.length),
          ),
          h("span", { className: "avatar small" }, user.name.slice(0, 2).toUpperCase()),
        ),
      ),
      h(
        "main",
        { className: "workspace" },
        h(
          "div",
          { className: "page-title" },
          h(
            "div",
            null,
            h(
              "span",
              { className: "eyebrow" },
              page === "Dashboard"
                ? "LET\u2019S MAKE TODAY A GOOD DAY"
                : data.school?.name || "HIDE AND SEEK STUDY PALS",
            ),
            h(
              "h1",
              null,
              page === "Dashboard"
                ? "Hello, " + user.name.split(" ")[0] + "!"
                : currentClass && page === "My classes"
                  ? currentClass.data.name
                  : page,
              " ",
              page === "Dashboard" && h("span", { className: "sun" }, "\u2726"),
            ),
            h(
              "p",
              null,
              page === "Dashboard"
                ? data.school?.welcome || "All your learning, in one happy place."
                : "Everything you need, a little closer.",
            ),
          ),
          h(
            "span",
            { className: "date-chip" },
            h(CalendarDays, { size: 17 }),
            new Intl.DateTimeFormat("en-GB", {
              timeZone: "Asia/Kathmandu",
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date()),
          ),
        ),
        preview &&
          h(
            "div",
            { className: "notice-inline" },
            "Read-only preview \xB7 Fictional learning activities ",
            h("a", { href: homeUrl(), className: "underline ml-2" }, "Sign in to your school"),
          ),
        loadError &&
          h(
            "div",
            { className: "error" },
            loadError,
            h("button", { onClick: reload }, "Try again"),
          ),
        !staff &&
          mine.length > 1 &&
          h(
            "div",
            { className: "toolbar child-picker" },
            h("span", null, "Viewing"),
            h(Pick, {
              value: child,
              onChange: setChild,
              options: [["all", "All my children"], ...mine.map((s) => [s.id, s.data.name])],
            }),
          ),
        user.passwordReminder &&
          !passwordReminderDismissed &&
          page !== "Change Password" &&
          h(
            "section",
            { className: "notice-inline password-reminder", role: "status" },
            h(
              "div",
              null,
              h("b", null, "Make this password your own"),
              h(
                "p",
                null,
                "You are using a password provided by administration. We recommend changing it, but you can keep using the portal without changing it.",
              ),
            ),
            h(
              "div",
              { className: "actions" },
              h(
                "button",
                { className: "button", onClick: () => navigate("Change Password") },
                "Change Password",
              ),
              h(
                "button",
                {
                  className: "button secondary",
                  onClick: () => setPasswordReminderDismissed(true),
                },
                "Continue without changing",
              ),
            ),
          ),
        page === "Dashboard" &&
          h(
            Fragment,
            null,
            admin &&
              !classes.length &&
              h(
                "div",
                { className: "panel mt-5" },
                h("h2", null, "Welcome to your school portal"),
                h(
                  "p",
                  { className: "body-copy" },
                  "Import the six groups and 43 student profiles supplied for Renuka Aryal, then add accounts for teachers and families.",
                ),
                h(
                  "button",
                  {
                    className: "button",
                    disabled: busy,
                    onClick: () => perform(() => api("/api/import", {}), "School groups imported"),
                  },
                  "Import school groups",
                ),
              ),
            h(
              "section",
              { className: "welcome" },
              h(
                "div",
                null,
                h(
                  "span",
                  { className: "pill light" },
                  staff ? "A GOOD DAY TO INSPIRE" : "YOUR LEARNING ADVENTURE",
                ),
                h("h2", null, "Small steps.", h("br", null), "Wonderful discoveries."),
                h(
                  "p",
                  null,
                  staff
                    ? "Make room for questions, curiosity, and progress."
                    : "Get ready to learn, ask questions, and shine.",
                ),
                h(
                  "button",
                  { className: "button white", onClick: () => navigate("My classes") },
                  "Explore my classes ",
                  h(ChevronRight, { size: 18 }),
                ),
              ),
              h(
                "div",
                { className: "welcome-mark" },
                h(BookOpen, { size: 102, strokeWidth: 1 }),
                h("span", null, "Learn \u2022 Explore \u2022 Grow"),
              ),
            ),
            h(
              "div",
              { className: "stats" },
              (staff
                ? [
                    ["Active classes", classes.length, "Your learning groups", Video],
                    ["Students", students.length, "Learning together", Users],
                    [
                      "To mark",
                      submissions.filter((s) => !s.data.published).length,
                      "Submitted work",
                      ClipboardList,
                    ],
                    ["Published results", published.length, "Progress shared", Star],
                  ]
                : [
                    ["Today\u2019s classes", todayClasses.length, "Ready for discoveries", Video],
                    [
                      "Homework to do",
                      assignments.filter(
                        (a) =>
                          a.data.type === "homework" &&
                          mine.some(
                            (p) =>
                              (child === "all" || p.id === child) &&
                              p.data.classIds.includes(a.class_id) &&
                              !submissions.some(
                                (s) => s.parent_id === a.id && s.student_id === p.id,
                              ),
                          ),
                      ).length,
                      "One step at a time",
                      ClipboardList,
                    ],
                    [
                      "Attendance",
                      attendance.length ? rate + "%" : "\u2014",
                      "Present and late classes",
                      CalendarDays,
                    ],
                    ["Stars earned", stars, "Keep being curious", Star],
                  ]
              ).map(([title, value, sub, Icon]) =>
                h(
                  "div",
                  { className: "stat", key: title },
                  h("span", { className: "stat-icon" }, h(Icon, { size: 22 })),
                  h("span", null, title, h("strong", null, value), h("small", null, sub)),
                ),
              ),
            ),
            h(
              "div",
              { className: "dashboard-grid" },
              h(
                "section",
                { className: "panel" },
                h(
                  "div",
                  { className: "section-head" },
                  h("h2", null, todayClasses.length ? "Today\u2019s classes" : "Next classes"),
                  h(
                    "button",
                    { className: "text-button", onClick: () => navigate("Schedule") },
                    "View schedule ",
                    h(ArrowUpRight, { size: 16 }),
                  ),
                ),
                (todayClasses.length ? todayClasses : next).slice(0, 3).map(lesson),
                !next.length &&
                  h(Empty, null, "No upcoming classes. Your teacher will add the schedule here."),
              ),
              h(
                "section",
                { className: "panel" },
                h(
                  "div",
                  { className: "section-head" },
                  h("h2", null, "Notice board"),
                  h(
                    "button",
                    { className: "text-button", onClick: () => navigate("Announcements") },
                    "View all",
                  ),
                ),
                notices
                  .slice(0, 2)
                  .map((r) =>
                    h(
                      "div",
                      { className: "announcement mb-3", key: r.id },
                      h("span", { className: "pill amber" }, r.data.priority.toUpperCase()),
                      h("h3", null, r.data.title),
                      h("p", null, r.data.message),
                      h("small", null, className(r.class_id), " \xB7 ", dateLabel(r.created)),
                    ),
                  ),
                !notices.length && h(Empty, null, "No new announcements."),
              ),
              h(
                "section",
                { className: "panel" },
                h(
                  "div",
                  { className: "section-head" },
                  h("h2", null, "A little work, a lot of growth"),
                  h(
                    "button",
                    { className: "text-button", onClick: () => navigate("Homework") },
                    "See homework",
                  ),
                ),
                assignments
                  .filter((a) => a.data.type === "homework")
                  .slice(0, 2)
                  .map((a) =>
                    h(
                      "div",
                      { className: "item-line", key: a.id },
                      h(
                        "div",
                        null,
                        h("h3", null, a.data.title),
                        h(
                          "p",
                          { className: "meta" },
                          a.data.subject,
                          " \xB7 Due ",
                          dateLabel(a.data.due),
                        ),
                      ),
                      h(
                        "button",
                        {
                          className: "text-button",
                          "aria-label": "Open homework",
                          onClick: () => navigate("Homework"),
                        },
                        h(ChevronRight, { size: 20 }),
                      ),
                    ),
                  ),
                !assignments.some((a) => a.data.type === "homework") &&
                  h(Empty, null, "You\u2019re all caught up. Check back after class."),
              ),
              h(
                "section",
                { className: "panel" },
                h(
                  "div",
                  { className: "section-head" },
                  h("h2", null, "Worth celebrating"),
                  h(Star, { size: 20, className: "sun" }),
                ),
                awards[0]
                  ? h(
                      "div",
                      { className: "achievement-mini" },
                      h(Award, { size: 40 }),
                      h("h3", null, awards[0].data.title),
                      h("p", null, awards[0].data.message),
                      h(
                        "button",
                        { className: "text-button", onClick: () => navigate("Achievements") },
                        "View achievements ",
                        h(ArrowUpRight, { size: 16 }),
                      ),
                    )
                  : h(Empty, null, "Every little achievement has a home here."),
              ),
            ),
          ),
        page === "My profile" &&
          !staff &&
          h(
            "div",
            { className: "grid-cards" },
            mine.map((s) =>
              h(
                "section",
                { className: "panel", key: s.id },
                h("span", { className: "pill" }, "Student profile"),
                h("h2", { className: "mt-4" }, s.data.name),
                h("p", { className: "body-muted" }, "Login ID: ", user.loginId),
                s.data.notes && h("p", { className: "body-copy" }, s.data.notes),
                h("h3", { className: "mt-4" }, "My classes and subjects"),
                classes
                  .filter((c) => s.data.classIds.includes(c.id))
                  .map((c) =>
                    h(
                      "div",
                      { className: "item-line", key: c.id },
                      h(
                        "div",
                        null,
                        h("b", null, c.data.name),
                        h(
                          "p",
                          { className: "body-muted" },
                          Array.from(new Set(c.data.schedules.map((x) => x.subject))).join(", "),
                        ),
                      ),
                      h(
                        "button",
                        {
                          className: "text-button",
                          onClick: () => {
                            setClassId(c.id);
                            setPage("My classes");
                          },
                        },
                        "Open class",
                      ),
                    ),
                  ),
              ),
            ),
          ),
        page === "My classes" &&
          !currentClass &&
          h(
            Fragment,
            null,
            h(
              "div",
              { className: "toolbar" },
              h("input", {
                "aria-label": "Search classes",
                placeholder: "Find a class",
                value: search,
                onChange: (e) => setSearch(e.target.value),
              }),
              admin &&
                h(
                  "button",
                  { className: "button", onClick: () => editRecord("class") },
                  h(Plus, { size: 16 }),
                  "Add class",
                ),
            ),
            h(
              "div",
              { className: "grid-cards" },
              activeClasses.filter(matches).map((c, i) =>
                h(
                  "article",
                  { className: "panel class-card", key: c.id },
                  h(
                    "div",
                    { className: "class-card-top" },
                    h(
                      "span",
                      { className: "subject-icon tone-" + (i % 3) },
                      c.data.name.includes("LKG")
                        ? "\u0905"
                        : c.data.name.includes("2")
                          ? "\u0968"
                          : "\u0967",
                    ),
                    h("span", { className: "pill" }, c.data.platform),
                  ),
                  h("h2", null, c.data.name),
                  h("p", null, c.data.teacher),
                  h(
                    "div",
                    { className: "class-schedules" },
                    c.data.schedules.map((s, j) =>
                      h(
                        "div",
                        { key: j },
                        h("span", null, days[s.day], " \xB7 ", s.subject),
                        h("small", null, clock(s.start), " \u2013 ", clock(s.end), " NPT"),
                      ),
                    ),
                  ),
                  h(
                    "button",
                    { className: "button secondary w-full", onClick: () => setClassId(c.id) },
                    "Open class ",
                    h(ChevronRight, { size: 17 }),
                  ),
                ),
              ),
            ),
            !activeClasses.length &&
              h(Empty, null, "No classes assigned yet. Contact your school administrator."),
          ),
        page === "My classes" &&
          currentClass &&
          h(
            Fragment,
            null,
            h(
              "button",
              { className: "text-button mb-5", onClick: () => setClassId("") },
              h(ArrowLeft, { size: 17 }),
              "All classes",
            ),
            h(
              "section",
              { className: "panel mb-6" },
              h(
                "div",
                { className: "section-head" },
                h("h2", null, "Ready for class?"),
                h("span", { className: "pill" }, currentClass.data.platform),
              ),
              h(
                "dl",
                { className: "detail-grid" },
                [
                  ["Teacher", currentClass.data.teacher],
                  ["Online platform", currentClass.data.platform],
                  ["Meeting ID", currentClass.data.meetingId],
                  ["Passcode", currentClass.data.passcode],
                ]
                  .filter((x) => x[1])
                  .map(([k, v]) => h("div", { key: k }, h("dt", null, k), h("dd", null, v))),
              ),
              h(
                "div",
                { className: "actions" },
                currentClass.data.url &&
                  h(
                    "a",
                    {
                      href: currentClass.data.url,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      className: "button",
                    },
                    h(Video, { size: 17 }),
                    "Join ",
                    currentClass.data.platform,
                  ),
                currentClass.data.classroom &&
                  h(
                    "a",
                    {
                      href: currentClass.data.classroom,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      className: "button secondary",
                    },
                    "Google Classroom ",
                    h(ExternalLink, { size: 17 }),
                  ),
              ),
              currentClass.data.notes &&
                h("p", { className: "body-copy" }, currentClass.data.notes),
              admin && controls(currentClass),
            ),
            h(
              Tabs,
              { defaultValue: "schedule" },
              h(
                TabsList,
                { className: "mb-5" },
                h(TabsTrigger, { value: "schedule" }, "Schedule"),
                h(TabsTrigger, { value: "materials" }, "Study materials"),
                h(TabsTrigger, { value: "students" }, staff ? "Students" : "My children"),
              ),
              h(
                TabsContent,
                { value: "schedule" },
                h(
                  "section",
                  { className: "panel" },
                  currentClass.data.schedules.map((s, i) =>
                    h(
                      "div",
                      { className: "item-line", key: i },
                      h("div", null, h("h3", null, days[s.day]), h("p", null, s.subject)),
                      h("span", null, clock(s.start), " \u2013 ", clock(s.end), " NPT"),
                    ),
                  ),
                ),
              ),
              h(TabsContent, { value: "materials" }, resourcesView(currentClass.id)),
              h(
                TabsContent,
                { value: "students" },
                h(
                  "section",
                  { className: "panel" },
                  students
                    .filter((s) => s.data.classIds.includes(currentClass.id))
                    .map((s) =>
                      h(
                        "div",
                        { className: "item-line", key: s.id },
                        h("span", null, s.data.name),
                        admin &&
                          h(
                            "button",
                            { className: "text-button", onClick: () => editRecord("student", s) },
                            "Edit profile",
                          ),
                      ),
                    ),
                ),
              ),
            ),
          ),
        page === "Schedule" &&
          h(
            Fragment,
            null,
            h(
              "div",
              { className: "notice-inline mb-5" },
              "All class times are shown in Nepal time (UTC +05:45).",
            ),
            h(
              "section",
              { className: "panel" },
              h("h2", null, "Coming up this week"),
              next.map(lesson),
              !next.length && h(Empty, null, "Your weekly schedule will appear here."),
            ),
          ),
        page === "Homework" && assignmentCards("homework"),
        page === "Examinations" && assignmentCards("exam"),
        page === "Study library" && resourcesView(),
        page === "Attendance" &&
          h(
            Fragment,
            null,
            h(
              "div",
              { className: "toolbar" },
              staff &&
                h(
                  "label",
                  { className: "field" },
                  h("span", null, "Choose class"),
                  h(Pick, {
                    value: attendanceClass,
                    onChange: setAttendanceClass,
                    placeholder: "Choose a class",
                    options: classes.map((c) => [c.id, c.data.name]),
                  }),
                ),
              h(
                "label",
                null,
                "Month ",
                h("input", {
                  "aria-label": "Attendance month",
                  type: "month",
                  value: month,
                  onChange: (e) => setMonth(e.target.value),
                }),
              ),
            ),
            staff &&
              (classes.find((c) => c.id === attendanceClass)
                ? h(ClassAttendance, {
                    key: attendanceClass,
                    group: find(attendanceClass),
                    students: students.filter((s) => s.data.classIds.includes(attendanceClass)),
                    records,
                    onSaved: reload,
                    preview,
                  })
                : h(Empty, null, "Choose a class to view and mark its students\u2019 attendance.")),
            h(
              "div",
              { className: "grid-cards" },
              students
                .filter((s) =>
                  staff
                    ? s.data.classIds.includes(attendanceClass)
                    : child === "all" || s.id === child,
                )
                .map((s) => {
                  const rows = attendance.filter(
                      (a) =>
                        a.student_id === s.id &&
                        (!staff || a.class_id === attendanceClass) &&
                        a.data.date.startsWith(month),
                    ),
                    p = rows.filter((a) => a.data.status === "Present").length,
                    l = rows.filter((a) => a.data.status === "Late").length;
                  return h(
                    "section",
                    { className: "panel", key: s.id },
                    h("h2", null, s.data.name),
                    h(
                      "div",
                      { className: "attendance-stats" },
                      [
                        [rows.length, "Total"],
                        [p, "Present"],
                        [rows.length - p - l, "Absent"],
                        [l, "Late"],
                      ].map(([n, t]) => h("div", { key: t }, h("b", null, n), h("span", null, t))),
                    ),
                    h(Progress, { value: rows.length ? (100 * (p + l)) / rows.length : 0 }),
                    h(
                      "p",
                      { className: "body-muted mt-3" },
                      rows.length
                        ? Math.round((100 * (p + l)) / rows.length) +
                            "% attendance (present + late)"
                        : "No attendance recorded this month.",
                    ),
                    rows.map((a) =>
                      h(
                        "div",
                        { className: "item-line", key: a.id },
                        h(
                          "div",
                          null,
                          h("b", null, a.data.date),
                          h("p", { className: "meta" }, a.data.subject),
                        ),
                        staff
                          ? h(
                              "button",
                              {
                                className: "text-button",
                                onClick: () => editRecord("attendance", a),
                              },
                              a.data.status,
                              h(Pencil, { size: 14 }),
                            )
                          : h("span", { className: "pill" }, a.data.status),
                      ),
                    ),
                  );
                }),
            ),
          ),
        page === "Results & progress" &&
          h(
            Fragment,
            null,
            h(
              "div",
              { className: "toolbar" },
              staff &&
                h(
                  "label",
                  { className: "field" },
                  h("span", null, "Choose class"),
                  h(Pick, {
                    value: resultsClass,
                    onChange: setResultsClass,
                    placeholder: "Choose a class",
                    options: classes.map((c) => [c.id, c.data.name]),
                  }),
                ),
              h(
                "label",
                null,
                "Month ",
                h("input", {
                  "aria-label": "Results month",
                  type: "month",
                  value: month,
                  onChange: (e) => setMonth(e.target.value),
                }),
              ),
            ),
            staff &&
              !resultsClass &&
              h(Empty, null, "Choose a class to view its students\u2019 results and progress."),
            h(
              "div",
              { className: "grid-cards" },
              students
                .filter((s) =>
                  staff
                    ? s.data.classIds.includes(resultsClass)
                    : child === "all" || s.id === child,
                )
                .map((s) => {
                  const result = published.filter(
                    (r) =>
                      r.student_id === s.id &&
                      (!staff || r.class_id === resultsClass) &&
                      nepalDate(new Date(r.updated)).startsWith(month),
                  );
                  const avg = result.length
                    ? Math.round(
                        result.reduce(
                          (a, r) =>
                            a + (100 * r.data.score) / (find(r.parent_id)?.data.maxMarks || 100),
                          0,
                        ) / result.length,
                      )
                    : null;
                  return h(
                    "section",
                    { className: "panel", key: s.id },
                    h(
                      "div",
                      { className: "section-head" },
                      h(
                        "div",
                        null,
                        h("h2", null, s.data.name),
                        h("p", { className: "body-muted" }, "Monthly performance"),
                      ),
                      h("span", { className: "score" }, avg === null ? "\u2014" : avg + "%"),
                    ),
                    avg !== null && h(Progress, { value: avg }),
                    h(
                      "p",
                      { className: "body-muted mt-3" },
                      result.length,
                      " published results \xB7 ",
                      result.reduce((a, r) => a + r.data.stars, 0),
                      " stars",
                    ),
                    result.map((r) =>
                      h(
                        "div",
                        { className: "result-item", key: r.id },
                        h(
                          "div",
                          { className: "section-head" },
                          h("h3", null, find(r.parent_id)?.data.title),
                          h("b", null, r.data.score, "/", find(r.parent_id)?.data.maxMarks),
                        ),
                        h(
                          "p",
                          { className: "body-copy whitespace-pre-wrap" },
                          r.data.feedback || "No written feedback yet.",
                        ),
                        h("div", { className: "sun" }, "\u2605".repeat(r.data.stars)),
                        fileLink(r.data.fileId, "View submitted work"),
                        fileLink(r.data.checkedFileId, "Checked PDF"),
                      ),
                    ),
                    !result.length &&
                      h(Empty, null, "Published marks and teacher feedback will appear here."),
                  );
                }),
            ),
          ),
        page === "Achievements" &&
          h(
            Fragment,
            null,
            staff &&
              h(
                "div",
                { className: "toolbar" },
                h(
                  "button",
                  { className: "button", onClick: () => editRecord("award") },
                  h(Plus, { size: 17 }),
                  "Create merit card or certificate",
                ),
              ),
            h(
              "div",
              { className: "grid-cards" },
              awards.map((a) =>
                h(
                  "article",
                  { className: "award-card", key: a.id },
                  h(Award, { size: 58 }),
                  h(
                    "span",
                    { className: "eyebrow" },
                    a.data.type.toUpperCase(),
                    " \xB7 ",
                    a.data.month,
                  ),
                  h("h2", null, a.data.title),
                  h("p", null, "Presented to"),
                  h("h3", null, studentName(a.student_id)),
                  h("p", { className: "whitespace-pre-wrap" }, a.data.message),
                  h("div", { className: "sun text-2xl" }, "\u2605".repeat(a.data.stars)),
                  h("p", null, className(a.class_id), " \xB7 ", find(a.class_id)?.data.teacher),
                  !a.data.published &&
                    h("span", { className: "pill" }, "Draft \xB7 not yet shared"),
                  h(
                    "div",
                    { className: "actions justify-center" },
                    h(
                      "button",
                      {
                        className: "button secondary",
                        onClick: () =>
                          awardPdf(
                            a.data,
                            studentName(a.student_id),
                            find(a.class_id)?.data.teacher || "Teacher",
                          ).catch((e) => toast.error(e.message)),
                      },
                      h(Download, { size: 16 }),
                      "Download PDF",
                    ),
                    h(
                      "button",
                      { className: "text-button", onClick: () => window.print() },
                      "Print",
                    ),
                  ),
                  staff && controls(a),
                ),
              ),
            ),
            !awards.length &&
              h(Empty, null, "Your merit cards, certificates, and achievements will appear here."),
          ),
        page === "Announcements" &&
          h(
            Fragment,
            null,
            staff &&
              h(
                "div",
                { className: "toolbar" },
                h(
                  "button",
                  {
                    className: "button",
                    onClick: () => editRecord("announcement", null, { classId: "all" }),
                  },
                  h(Plus, { size: 16 }),
                  "Create announcement",
                ),
              ),
            h(
              "div",
              { className: "stack" },
              notices.map((r) =>
                h(
                  "article",
                  { className: "panel", key: r.id },
                  h(
                    "div",
                    { className: "section-head" },
                    h(
                      "span",
                      { className: "pill " + (r.data.priority === "Important" ? "amber" : "") },
                      r.data.priority,
                    ),
                    h("span", { className: "meta" }, dateLabel(r.created), " NPT"),
                  ),
                  h("h2", null, r.data.title),
                  h("p", { className: "body-copy whitespace-pre-wrap" }, r.data.message),
                  h("small", null, className(r.class_id)),
                  staff && controls(r),
                ),
              ),
            ),
            !notices.length &&
              h(Empty, null, "You\u2019re up to date. New notices will appear here."),
          ),
        page === "Notifications" &&
          h(
            "section",
            { className: "panel" },
            h(
              "div",
              { className: "section-head" },
              h("h2", null, "Your updates"),
              h(
                "button",
                {
                  className: "text-button",
                  disabled: busy,
                  onClick: () =>
                    perform(
                      () =>
                        api("/api/notifications", {
                          ids: notifications.map((r) => r.id + "@" + r.version),
                        }),
                      "Updates marked as read",
                    ),
                },
                "Mark all as read",
              ),
            ),
            next
              .slice(0, 2)
              .map((s) =>
                h(
                  "div",
                  { className: "item-line", key: s.startAt + s.class.id },
                  h(
                    "div",
                    null,
                    h("b", null, "Upcoming class \xB7 ", s.subject),
                    h(
                      "p",
                      { className: "body-muted" },
                      className(s.class.id),
                      " \xB7 ",
                      dateLabel(s.startAt),
                      " NPT",
                    ),
                  ),
                  h(
                    "button",
                    { className: "text-button", onClick: () => navigate("Schedule") },
                    "Open",
                  ),
                ),
              ),
            notifications.map((r) =>
              h(
                "div",
                { className: "item-line", key: r.id },
                h(
                  "div",
                  null,
                  h(
                    "span",
                    { className: "pill" },
                    {
                      assignment: r.data.type === "exam" ? "New examination" : "Homework",
                      resource: "Study material uploaded",
                      announcement: "Announcement",
                      award: r.data.type,
                      submission: r.data.published ? "Result published" : "Work submitted",
                    }[r.kind],
                  ),
                  h("h3", { className: "mt-2" }, r.data.title || find(r.parent_id)?.data.title),
                  h("small", null, dateLabel(r.updated)),
                ),
                h(
                  "button",
                  {
                    className: "text-button",
                    onClick: () => {
                      if (!preview)
                        api("/api/notifications", { ids: [r.id + "@" + r.version] })
                          .then(reload)
                          .catch((e) => toast.error(e.message));
                      navigate(
                        {
                          assignment: r.data.type === "exam" ? "Examinations" : "Homework",
                          resource: "Study library",
                          announcement: "Announcements",
                          award: "Achievements",
                          submission: staff
                            ? find(r.parent_id)?.data.type === "exam"
                              ? "Examinations"
                              : "Homework"
                            : "Results & progress",
                        }[r.kind],
                      );
                    },
                  },
                  data.readIds.includes(r.id + "@" + r.version) ? "Open" : "New \xB7 Open",
                ),
              ),
            ),
            !notifications.length && !next.length && h(Empty, null, "No notifications yet."),
          ),
        page === "People & permissions" && admin && h(PeoplePanel, { data, editRecord, controls }),
        page === "Change Password" &&
          h(PasswordChange, {
            onChanged: () => {
              location.href = homeUrl("?passwordChanged=1");
            },
          }),
        page === "Files" &&
          admin &&
          h(
            "section",
            { className: "panel" },
            h("h2", null, "School file storage"),
            h(
              "p",
              { className: "body-copy" },
              data.files.length,
              " files \xB7 ",
              (data.files.reduce((n, f) => n + f.size, 0) / 1024 / 1024).toFixed(1),
              " MB",
            ),
            data.files.map((f) =>
              h(
                "div",
                { className: "item-line", key: f.id },
                h(
                  "div",
                  null,
                  h("h3", null, f.name),
                  h(
                    "p",
                    { className: "meta" },
                    className(f.class_id),
                    " \xB7 ",
                    f.student_id ? studentName(f.student_id) : "Class material",
                    " \xB7 ",
                    (f.size / 1024).toFixed(0),
                    " KB",
                  ),
                ),
                h(
                  "div",
                  { className: "actions" },
                  fileLink(f.id, "Download"),
                  h(
                    "button",
                    {
                      "aria-label": "Delete " + f.name,
                      className: "text-button danger",
                      onClick: () => setRemove({ id: f.id, title: f.name, url: "/api/files" }),
                    },
                    h(Trash2, { size: 16 }),
                  ),
                ),
              ),
            ),
            !data.files.length && h(Empty, null, "No files uploaded yet."),
          ),
        page === "School settings" &&
          admin &&
          h(
            "div",
            { className: "stack" },
            h(LocalDataBackup),
            h(
              "section",
              { className: "panel" },
              h("h2", null, data.school?.name || "Hide and Seek Study Pals"),
              h("p", { className: "body-copy" }, "Manage school content and sign-in readiness."),
              h(
                "div",
                { className: "detail-grid" },
                [
                  ["School sign-in", "Login ID and password"],
                  ["Password recovery", "Contact administration"],
                  ["School time zone", "Asia/Kathmandu \xB7 UTC +05:45"],
                  ["Email / push notifications", "Not connected \xB7 in-app updates active"],
                ].map(([k, v]) =>
                  h("div", { key: k }, h("span", { className: "body-muted" }, k), h("p", null, v)),
                ),
              ),
              h(
                "div",
                { className: "actions" },
                h(
                  "button",
                  { className: "button", onClick: () => editRecord("settings") },
                  "Edit school details",
                ),
                h(
                  "button",
                  {
                    className: "button secondary",
                    disabled: busy,
                    onClick: () => perform(() => api("/api/import", {}), "School groups imported"),
                  },
                  "Import supplied class groups",
                ),
              ),
            ),
            h(
              "section",
              { className: "panel" },
              h("h2", null, "System overview"),
              h(
                "div",
                { className: "attendance-stats" },
                [
                  [students.length, "Students"],
                  [data.users.filter((u) => u.role === "teacher").length, "Teachers"],
                  [classes.length, "Classes"],
                  [assignments.length, "Assignments"],
                ].map(([n, t]) => h("div", { key: t }, h("b", null, n), h("span", null, t))),
              ),
            ),
            h(
              "section",
              { className: "panel" },
              h(
                "div",
                { className: "section-head" },
                h("h2", null, "Recent school activity"),
                h(
                  "button",
                  {
                    className: "text-button",
                    onClick: () =>
                      api("/api/admin")
                        .then((d) => setAudit(d.audit))
                        .catch((e) => toast.error(e.message)),
                  },
                  h(RefreshCw, { size: 15 }),
                  "Load activity",
                ),
              ),
              audit.map((a) =>
                h(
                  "div",
                  { className: "item-line", key: a.id },
                  h("span", null, a.name, " \xB7 ", a.action),
                  h("small", null, dateLabel(a.created)),
                ),
              ),
              !audit.length &&
                h("p", { className: "body-muted" }, "Load the latest account and record changes."),
            ),
          ),
      ),
    ),
    edit &&
      h(Editor, {
        key: (edit.record?.id || "new") + edit.kind,
        edit,
        data,
        preview,
        onClose: () => setEdit(null),
        onSaved: async () => {
          await reload();
          toast.success("Saved successfully");
        },
      }),
    h(
      AlertDialog,
      { open: !!remove, onOpenChange: (v) => !v && setRemove(null) },
      h(
        AlertDialogContent,
        null,
        h(
          AlertDialogHeader,
          null,
          h(AlertDialogTitle, null, "Delete ", remove?.title, "?"),
          h(
            AlertDialogDescription,
            null,
            "This permanently removes the record. Linked work or files must be removed first.",
          ),
        ),
        h(
          AlertDialogFooter,
          null,
          h(AlertDialogCancel, null, "Keep it"),
          h(
            AlertDialogAction,
            {
              onClick: () => {
                const r = remove;
                perform(() => api(r.url, { id: r.id }, "DELETE"), "Deleted");
                setRemove(null);
              },
            },
            "Delete",
          ),
        ),
      ),
    ),
  );
}

// Local records belong to this browser. Backups let you move or recover them.
function LocalDataBackup() {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const backup = await StudyPalsData.exportBackup(localSession);
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "Study-Pals-Backup-" + nepalDate() + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function restore(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      !confirm(
        cloudMode
          ? "Replace the shared school records and uploads for ALL devices with this backup? Download a current cloud backup first. Everyone will need to sign in again."
          : "Replace the records and uploads in this browser with this backup? Download a current backup first if you want to keep them. You will sign in again after restoring.",
      )
    )
      return;
    setBusy(true);
    try {
      await StudyPalsData.restoreBackup(await file.text(), localSession);
      rememberSession("");
      location.href = homeUrl();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }
  return h(
    "section",
    { className: "panel" },
    h("h2", null, cloudMode ? "Shared school data and backups" : "Local data and backups"),
    h(
      "p",
      { className: "body-copy" },
      cloudMode
        ? "School records and files are shared online. Sign in at this same website address on any device. Download a backup before restoring older data."
        : "This is a local recovery copy. Changes here stay in this browser. Download a backup to migrate your latest records, then use the hosted website for shared school work.",
    ),
    h(
      "div",
      { className: "actions" },
      h(
        "button",
        { className: "button", disabled: busy, onClick: download },
        h(Download, { size: 16 }),
        "Download backup",
      ),
      h(
        "label",
        { className: "button secondary", style: { cursor: busy ? "wait" : "pointer" } },
        "Restore backup",
        h("input", {
          type: "file",
          accept: ".json,application/json",
          hidden: true,
          disabled: busy,
          onChange: restore,
          "aria-label": "Choose Study Pals backup",
        }),
      ),
    ),
  );
}

// PUBLIC GUEST PAGE

function GuestPage() {
  return h(
    "main",
    { className: "auth-page" },
    h(
      "div",
      { className: "auth-brand" },
      h("img", {
        src: assetUrl("school-logo.png"),
        width: "110",
        height: "110",
        alt: "Hide & Seek Study Pals",
      }),
      h("span", { className: "eyebrow" }, "HIDE & SEEK STUDY PALS"),
    ),
    h(
      "section",
      { className: "auth-card auth-chooser" },
      h("span", { className: "pill" }, "Guest view"),
      h("h1", null, "Welcome to our learning space"),
      h(
        "p",
        { className: "body-muted" },
        "One place for classes, learning and progress. This guest area contains no school records.",
      ),
      h(
        "div",
        { className: "portal-options" },
        [
          { name: "Classes & timetable", Icon: CalendarDays },
          { name: "Learning resources", Icon: BookOpen },
          { name: "Assignments & results", Icon: ClipboardList },
        ].map(({ name, Icon }) =>
          h(
            "section",
            { className: "portal-option", key: name },
            h("span", { className: "portal-icon" }, h(Icon, { size: 28 })),
            h("h2", null, name),
            h("p", null, "Sign in with your school account to access your assigned information."),
            h("span", { className: "meta" }, h(LockKeyhole, { size: 16 }), "Sign-in required"),
          ),
        ),
      ),
      h(
        "p",
        { className: "body-copy mt-5" },
        "Student profiles, teacher details, class links, files and announcements are private. Guests cannot view, download or change them.",
      ),
      h(
        "a",
        { className: "button mt-5", href: homeUrl() },
        h(ArrowLeft, { size: 16 }),
        "Back to sign in",
      ),
    ),
  );
}

// Start the appropriate page.
const pageRoot = createRoot(document.getElementById("app"));
function renderPage() {
  const guest = location.hash === "#guest" || location.pathname.startsWith("/guest");
  pageRoot.render(h(guest ? GuestPage : Portal));
}
renderPage();
window.addEventListener("hashchange", renderPage);
