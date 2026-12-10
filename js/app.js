/* Shared logic: storage, notifications, outbox, status engine, UI helpers, header and footer. */
const ROOT = document.body.dataset.root || "";
const CUR_KEY = "enj_cur"; // application being created in this browser session
const OK_KEY = "enj_ok"; // applications this session may view (ID + mobile check passed, or just submitted)
let memoryDB = null; // fallback if localStorage is blocked

// Reads the database, seeding it on first use or when an older layout is found.
function getDB() {
    try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) {
            const db = JSON.parse(raw);
            if (db.schema === DB_SCHEMA)
                return db;
        }
    }
    catch (e) {
        if (memoryDB)
            return memoryDB;
    }
    const db = seedDB();
    saveDB(db);
    return db;
}

// Writes the database to localStorage.
function saveDB(db) {
    memoryDB = db;
    try {
        localStorage.setItem(DB_KEY, JSON.stringify(db));
    }
    catch (e) {
        toast("Browser storage is unavailable. Changes will be lost on page change.", true);
    }
}

// Returns all applications.
const getApplications = () => getDB().apps;

// Finds one application by ID.
const getApplication = id => getApplications().find(a => a.id === id);

// Makes the next application ID.
const generateAppId = db => "ENJ-2026-" + String(db.seq++).padStart(6, "0");

// Makes the next Khatian number.
const generateKhatianNo = db => "KH-2026-" + String(db.khatianSeq++).padStart(5, "0");

/* ---------- Citizen session (no login): current draft and viewing permission ---------- */

// Reads the list of application IDs this browser session may open.
function okList() {
    try {
        return JSON.parse(sessionStorage.getItem(OK_KEY) || "[]");
    }
    catch (e) {
        return [];
    }
}

// Remembers that this session passed the ID + mobile check for an application.
function markOk(id) {
    const list = okList();
    if (!list.includes(id))
        sessionStorage.setItem(OK_KEY, JSON.stringify(list.concat(id)));
}

// True after the citizen check, for the admin, or for staff whose office holds or has handled the file.
function canView(id) {
    if (okList().includes(id))
        return true;
    const user = getSession();
    const a = user && !user.mustChange && getApplication(id);
    if (!a)
        return false;
    const held = { union: "UNION_VERIFICATION", acland: "AC_REVIEW", officer: "OFFICER_DECISION" };
    return user.role === "admin" || a.status === held[user.role] || a.history.some(h => h.role === ROLES[user.role].name);
}

// Finds an application only when the ID and the mobile number both match.
function verifyTracking(id, mobile) {
    const a = getApplication(String(id).trim().toUpperCase());
    return a && a.applicant.mobile === String(mobile).trim() ? a : null;
}

// Returns the application currently being created in this browser session.
function currentApp() {
    const id = sessionStorage.getItem(CUR_KEY);
    return id ? getApplication(id) : null;
}

/* ---------- Records: history, notifications, outbox, admin log ---------- */

// Adds one entry to the timeline.
function addHistory(app, status, actor, role, remarks) {
    app.history.push({ status, rk: role, by: actor, role: ROLES[role] ? ROLES[role].name : "System", at: new Date().toISOString(), remarks: remarks || "" });
}

// Creates a notification for a role (staff or admin).
function notify(db, forRole, message, ref) {
    db.notifications.push(Object.assign({ id: "N-" + db.notifSeq++, forRole, message, at: new Date().toISOString(), read: false }, ref));
}

// Writes a simulated email or SMS to the outbox. Nothing is really sent.
function sendOut(db, type, to, subject, body) {
    db.outbox.push({ id: "O-" + db.outSeq++, type, to, subject, body, at: new Date().toISOString() });
}

// Records one admin action in the activity log.
function logAdmin(db, username, action, target) {
    db.adminLog.push({ at: new Date().toISOString(), username, action, target });
}

// Creates and saves a new draft. It stays DRAFT only until payment in the same browser session.
function createApplication(data) {
    const db = getDB();
    const app = Object.assign({ docs: [], paid: false, history: [], version: 1 }, data, { id: generateAppId(db), status: "DRAFT", createdAt: new Date().toISOString() });
    addHistory(app, "DRAFT", app.applicant.name, "citizen", "Application started");
    db.apps.push(app);
    saveDB(db);
    sessionStorage.setItem(CUR_KEY, app.id);
    return app;
}

/* ---------- UI helpers ---------- */

// Escapes text before it goes into HTML.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Formats a date for display.
const fmtDate = iso => iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

// Formats a date without time.
const fmtDay = iso => iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }) : "";

// Builds a coloured status pill.
const badge = s => `<span class="badge ${STATUS[s].cls}">${STATUS[s].label}</span>`;

// Builds a pill with any label and colour class.
const pill = (text, cls) => `<span class="badge ${cls}">${esc(text)}</span>`;

const ICON = {
    lock: '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    shield: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5L16 9.5"/></svg>',
    eye: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    route: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/></svg>',
    bell: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/></svg>',
    tick: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>',
    file: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#14694c" stroke-width="2" aria-hidden="true"><path d="M6 2h8l4 4v16H6zM14 2v5h4"/></svg>'
};
const EMBLEM = '<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="21" fill="#0b3d2e"/><path d="M22 9l11 4v9c0 7-5 11-11 13-6-2-11-6-11-13v-9z" fill="none" stroke="#c9a227" stroke-width="2"/><path d="M16 25c0-6 5-10 12-10 0 7-4 11-11 11l6-6" fill="none" stroke="#fff" stroke-width="1.8"/></svg>';

// Builds the breadcrumb and the title block that every page starts with.
function pageHead(title, desc, crumbs) {
    const trail = [["Home", ROOT + "index.html"]].concat(crumbs || []);
    return `<nav class="crumbs no-print" aria-label="Breadcrumb">${trail.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join(" / ")} / <span aria-current="page">${esc(title)}</span></nav><div class="page-head"><h1>${esc(title)}</h1>${desc ? `<p class="lead">${esc(desc)}</p>` : ""}</div>`;
}

// Builds an empty state with a small illustration.
const emptyState = (title, text) => `<div class="card empty"><svg width="72" height="72" viewBox="0 0 72 72" fill="none" stroke="#14694c" stroke-width="2" aria-hidden="true"><rect x="12" y="16" width="48" height="40" rx="6"/><path d="M12 28h48M24 40h16M24 47h10" stroke-linecap="round"/><circle cx="52" cy="14" r="5" stroke="#c9a227"/></svg><h3>${esc(title)}</h3><p>${esc(text || "")}</p></div>`;

// Picks the role key of a history entry (older entries only stored the role name).
const roleKey = h => h.rk || Object.keys(ROLES).find(k => ROLES[k].name === h.role) || "system";

// Describes one history entry in plain words.
function actionText(h) {
    const rk = roleKey(h);
    return ({
        DRAFT: "Application started", SUBMITTED: "Application submitted",
        UNION_VERIFICATION: rk === "system" ? "Received by Union Land Office" : "Sent back to Union Land Office",
        AC_REVIEW: rk === "union" ? "Verified and forwarded to AC (Land) Office" : "Sent back to AC (Land) Office",
        OFFICER_DECISION: "Forwarded to Approving Officer", RETURNED: "Returned to applicant for correction",
        REJECTED: "Application rejected", APPROVED: "Application approved"
    })[h.status];
}

// Builds the vertical timeline: date, office, action and remarks.
const timeline = app => `<ol class="timeline">${app.history.map(h => `<li><span class="muted small">${fmtDate(h.at)}</span><strong>${roleKey(h) === "citizen" ? "Applicant" : esc(h.role)}</strong><span>${esc(actionText(h))}</span>${h.remarks ? `<em>${esc(h.remarks)}</em>` : ""}</li>`).join("")}</ol>`;

// Builds the horizontal stepper for the five public stages.
function stepper(a) {
    const order = ["SUBMITTED", "UNION_VERIFICATION", "AC_REVIEW", "OFFICER_DECISION", "APPROVED"];
    const last = [...a.history].reverse().find(h => order.includes(h.status));
    const now = a.status === "APPROVED" ? 5 : a.status === "DRAFT" ? -1 : order.indexOf(["RETURNED", "REJECTED"].includes(a.status) ? last?.status : a.status);
    return `<ol class="stepper" aria-label="Progress">${["Submitted", "Union Land Office", "AC (Land) Office", "Approving Officer", "Approved"].map((s, i) => `<li class="${i < now ? "done" : i === now ? "current" : ""}"${i === now ? ' aria-current="step"' : ""}><span class="dot">${i < now ? ICON.tick : i + 1}</span><span class="lbl">${s}</span></li>`).join("")}</ol>`;
}

// Shows a short message.
function toast(msg, isError) {
    let box = document.querySelector(".toasts");
    if (!box) {
        box = document.createElement("div");
        box.className = "toasts";
        box.setAttribute("aria-live", "polite");
        document.body.append(box);
    }
    const t = document.createElement("div");
    t.className = "toast" + (isError ? " error" : "");
    t.textContent = msg;
    box.append(t);
    setTimeout(() => t.remove(), 4000);
}

// Opens a dialog or side drawer. Returns {el, close}.
function openModal(title, html, opts = {}) {
    const last = document.activeElement;
    const el = document.createElement("div");
    el.className = "overlay" + (opts.drawer ? " drawer" : "");
    el.innerHTML = `<div class="modal card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${esc(title)}</h2><button class="btn ghost" data-close>Close</button></div>${html}</div>`;
    // Closes the dialog and restores focus.
    const close = () => {
        el.remove();
        document.removeEventListener("keydown", onKey);
        last?.focus();
    };
    // Handles Escape and Tab inside the dialog.
    const onKey = e => {
        if (e.key === "Escape")
            close();
        if (e.key !== "Tab")
            return;
        const f = [...el.querySelectorAll("button:not(:disabled),input:not(:disabled),select,textarea,a[href]")];
        const first = f[0];
        const end = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            end.focus();
        }
        else if (!e.shiftKey && document.activeElement === end) {
            e.preventDefault();
            first.focus();
        }
    };
    el.addEventListener("click", e => {
        if (e.target === el || e.target.closest("[data-close]"))
            close();
    });
    document.addEventListener("keydown", onKey);
    document.body.append(el);
    (el.querySelector("input,textarea") || el.querySelector("button")).focus();
    return { el, close };
}

// Asks the user to confirm an action.
function confirmModal(title, text, onYes) {
    const m = openModal(title, `<p>${esc(text)}</p><div class="actions"><button class="btn" data-yes>Confirm</button><button class="btn secondary" data-close>Cancel</button></div>`);
    // Runs on the click event.
    m.el.querySelector("[data-yes]").onclick = () => {
        m.close();
        onYes();
    };
}

// Shows or clears the error and valid state of a form control.
function fieldState(el, msg) {
    el.classList.toggle("invalid", !!msg);
    el.classList.toggle("valid", !msg && !!el.value);
    el.setAttribute("aria-invalid", !!msg);
    const err = document.getElementById(el.id + "-err") || el.closest(".field")?.querySelector(".error");
    if (err)
        err.textContent = msg || "";
}

// Puts a button into or out of its loading state.
function busy(btn, on, text) {
    btn.disabled = on;
    btn.classList.toggle("loading", on);
    if (text)
        btn.dataset.text = btn.dataset.text || btn.textContent;
    btn.textContent = on && text ? text : btn.dataset.text || btn.textContent;
}

// Draws drag-and-drop file boxes. Only name, size and type are stored. Mutates the docs array.
function docUploader(host, names, docs, onChange) {
    // Validates and records one file.
    function add(name, file) {
        if (!file)
            return;
        if (!/\.(pdf|jpe?g|png)$/i.test(file.name))
            return toast("Only PDF, JPG or PNG files are accepted.", true);
        if (file.size > 2 * 1024 * 1024 || !file.size)
            return toast("The file must be between 1 byte and 2 MB.", true);
        const at = docs.findIndex(d => d.name === name);
        if (at >= 0)
            docs.splice(at, 1);
        docs.push({ name, file: file.name, size: file.size, type: file.type });
        onChange();
        draw(name);
        toast(name + " added.");
    }
    // Redraws all boxes.
    function draw(fresh) {
        host.innerHTML = names.map((n, i) => {
            const d = docs.find(x => x.name === n);
            return `<div class="dropzone${d ? " has" : ""}" data-doc="${i}"><h3>${esc(n)} <span class="req" aria-hidden="true">*</span></h3>${d ? `<div class="filerow">${ICON.file}<span>${esc(d.file)} (${Math.ceil(d.size / 1024)} KB)</span><span class="ok">${ICON.tick} Added</span></div>${fresh === n ? '<div class="progress"><i></i></div>' : ""}<button type="button" class="btn ghost" data-remove="${i}">Remove</button>` : `<p class="hint">Drag a file here or</p><label class="btn secondary" for="${host.id}-f${i}">Browse</label><input type="file" id="${host.id}-f${i}" accept=".pdf,.jpg,.jpeg,.png" aria-label="${esc(n)}">`}</div>`;
        }).join("");
        host.querySelectorAll("[data-doc]").forEach(zone => {
            const name = names[zone.dataset.doc];
            // Runs on the dragover event.
            zone.ondragover = e => {
                e.preventDefault();
                zone.classList.add("over");
            };
            // Runs on the dragleave event.
            zone.ondragleave = () => zone.classList.remove("over");
            // Runs on the drop event.
            zone.ondrop = e => {
                e.preventDefault();
                zone.classList.remove("over");
                add(name, e.dataTransfer.files[0]);
            };
            // Runs on the change event.
            zone.onchange = e => add(name, e.target.files[0]);
        });
        // Runs on the click event.
        host.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => {
            docs.splice(docs.findIndex(d => d.name === names[b.dataset.remove]), 1);
            onChange();
            draw();
            toast("File removed.");
        });
    }
    draw();
    return { draw, complete: () => names.every(n => docs.some(d => d.name === n)) };
}

/* ---------- Status engine ---------- */

// Applies one allowed transition, records who did it, and creates notifications and simulated SMS.
function applyTransition(id, newStatus, actor, role, remarks) {
    const db = getDB();
    const app = db.apps.find(a => a.id === id);
    // Shows an error and returns false.
    const fail = msg => {
        toast(msg, true);
        return false;
    };
    if (!app)
        return fail("Application not found.");
    if (!(TRANSITIONS[role]?.[app.status] || []).includes(newStatus))
        return fail("This action is not allowed at the current stage.");
    if (["RETURNED", "REJECTED"].includes(newStatus) && !remarks.trim())
        return fail("Please write the reason first.");
    if (role === "citizen" && !app.paid)
        return fail("Pay the fee before submitting.");
    const resubmit = role === "citizen" && app.status === "RETURNED";
    if (resubmit)
        app.version = (app.version || 1) + 1;
    app.status = newStatus;
    addHistory(app, newStatus, actor, role, resubmit ? "Resubmitted after correction (version " + app.version + "). " + remarks.trim() : remarks.trim());
    const mobile = app.applicant.mobile;
    if (newStatus === "SUBMITTED") {
        app.status = "UNION_VERIFICATION";
        addHistory(app, app.status, ROLES.system.user, "system", "Routed to Union Land Office");
        notify(db, "union", `New file ${id} ${resubmit ? "resubmitted by the applicant (version " + app.version + ")" : "submitted by a citizen"}`, { appId: id });
        sendOut(db, "sms", mobile, "", `e-Namjari: Application ${id} ${resubmit ? "was resubmitted (version " + app.version + ")" : "is received"}. Track it with your ID and mobile number.`);
    }
    const from = ROLES[role].name;
    if (newStatus === "UNION_VERIFICATION" && role !== "system")
        notify(db, "union", `File ${id} was returned to your office by the ${from}`, { appId: id });
    if (newStatus === "AC_REVIEW")
        notify(db, "acland", role === "union" ? `New file ${id} arrived from the Union Land Office` : `File ${id} was returned to your office by the ${from}`, { appId: id });
    if (newStatus === "OFFICER_DECISION")
        notify(db, "officer", `New file ${id} arrived from the AC (Land) Office`, { appId: id });
    if (newStatus === "RETURNED")
        sendOut(db, "sms", mobile, "", `e-Namjari: Application ${id} was returned for correction. Reason: ${remarks.trim()} Track it to edit and resubmit.`);
    if (newStatus === "REJECTED")
        sendOut(db, "sms", mobile, "", `e-Namjari: Application ${id} was rejected. Reason: ${remarks.trim()}`);
    if (newStatus === "APPROVED") {
        app.khatianNew = generateKhatianNo(db);
        app.approvedAt = new Date().toISOString();
        sendOut(db, "sms", mobile, "", `e-Namjari: Application ${id} is approved. New Khatian ${app.khatianNew}. Track it to print your certificate.`);
    }
    saveDB(db);
    return true;
}

// Staff action: the actor and role always come from the logged-in session.
function updateStatus(id, newStatus, remarks = "") {
    const user = getSession();
    if (!user) {
        toast("Please log in again.", true);
        return false;
    }
    return applyTransition(id, newStatus, user.name, user.role, remarks);
}

// Citizen submission needs no login.
function submitApplication(id) {
    const a = getApplication(id);
    return applyTransition(id, "SUBMITTED", a ? a.applicant.name : "Applicant", "citizen", "");
}

// Lists files that have not reached this office, without personal details.
function lockedView(rows) {
    return `<p class="muted">Locked until the earlier office accepts and forwards the file.</p><div class="table-wrap"><table class="stack"><thead><tr><th>ID</th><th>Mutation type</th><th>Mouza</th><th>Date</th><th>Currently with</th></tr></thead><tbody>${rows.map(a => `<tr><td data-label="ID">${ICON.lock} ${a.id}</td><td data-label="Type">${esc(a.mutation.type)}</td><td data-label="Mouza">${esc(a.land.mouza)}</td><td data-label="Date">${fmtDate(a.createdAt)}</td><td data-label="Currently with">${pill("Locked: " + STATUS[a.status].office, "b-grey")}</td></tr>`).join("")}</tbody></table></div>`;
}

/* ---------- Shared staff workspace ---------- */

// Builds a staff office workspace. cfg: {role, title, step, help, actions, checklist, cards, remarksLabel}
function staffPage(cfg) {
    const me = requireRole(cfg.role);
    if (!me) {
        return;
    }
    const mineStatus = { union: "UNION_VERIFICATION", acland: "AC_REVIEW", officer: "OFFICER_DECISION" }[cfg.role];
    const earlier = { union: [], acland: ["UNION_VERIFICATION"], officer: ["UNION_VERIFICATION", "AC_REVIEW"] }[cfg.role];
    // Checks whether this office already acted on a file that has moved on.
    const handled = a => a.status !== mineStatus && a.history.some(h => h.role === ROLES[cfg.role].name);
    // Checks whether a file is still with an earlier office.
    const locked = a => earlier.includes(a.status) && !handled(a);
    cfg.tabs = [["Needs my action", a => a.status === mineStatus], ["Handled by my office", handled]];
    if (earlier.length) {
        cfg.tabs.push(["Upcoming (locked)", locked]);
    }
    const main = document.getElementById("main");
    let tab = 0;
    main.innerHTML = `${pageHead(cfg.title, "Files for " + ROLES[cfg.role].name + ". Other offices' files stay locked until they reach you.")}
    <div class="tabs" role="tablist"></div>
    <aside class="card help"><strong>Activity (BPMN step): ${cfg.step}</strong><br>${cfg.help}</aside>
    <div class="toolbar"><div class="field"><label for="q">Search files</label><input id="q" type="search" placeholder="ID, applicant or mouza"></div><div class="field"><label for="type">Mutation type</label><select id="type"><option value="">All mutation types</option>${TYPES.map(t => `<option>${t}</option>`).join("")}</select></div></div><div id="list"></div>`;
    const q = main.querySelector("#q");
    const type = main.querySelector("#type");
    const list = main.querySelector("#list");
    // Redraws the current view.
    function render() {
        const all = getApplications();
        main.querySelector(".tabs").innerHTML = cfg.tabs.map(([name, test], i) => `<button role="tab" data-tab="${i}" aria-selected="${i === tab}">${name} (${all.filter(test).length})</button>`).join("");
        const term = q.value.trim().toLowerCase();
        const rows = all.filter(cfg.tabs[tab][1]).filter(a => (!type.value || a.mutation.type === type.value) && [a.id, locked(a) ? "" : a.applicant.name, a.land.mouza].join(" ").toLowerCase().includes(term));
        // Builds the button that opens a file.
        const open = a => `<button class="btn secondary" data-id="${a.id}">Open file</button>`;
        list.innerHTML = tab === 2 && rows.length ? lockedView(rows) : !rows.length ? emptyState("No files to show here", "New files appear when they reach this stage.")
            : cfg.cards ? `<div class="grid">${rows.map(a => `<div class="card lift"><h3>${a.id}</h3><p>${esc(a.applicant.name)}<br>${esc(a.mutation.type)}, ${esc(a.land.mouza)}</p><p>${badge(a.status)}</p>${open(a)}</div>`).join("")}</div>`
                : `<div class="table-wrap"><table class="stack"><thead><tr><th>ID</th><th>Applicant</th><th>Mutation type</th><th>Mouza</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(a => `<tr data-id="${a.id}"><td data-label="ID">${a.id}</td><td data-label="Applicant">${esc(a.applicant.name)}</td><td data-label="Type">${esc(a.mutation.type)}</td><td data-label="Mouza">${esc(a.land.mouza)}</td><td data-label="Status">${badge(a.status)}</td><td data-label="Action">${open(a)}</td></tr>`).join("")}</tbody></table></div>`;
    }
    // Opens one file for review.
    function detail(id) {
        const file = getApplication(id);
        if (!file || (file.status !== mineStatus && !handled(file))) {
            return toast("This file is locked for your office.", true);
        }
        const a = file;
        const p = a.applicant;
        const l = a.land;
        const d = a.mutation;
        const actions = cfg.actions.filter(x => (TRANSITIONS[cfg.role][a.status] || []).includes(x.to));
        // Builds labelled detail lines.
        const rows = pairs => pairs.map(([k, v]) => `<div class="kv"><strong>${k}</strong><span>${esc(v) || "Not given"}</span></div>`).join("");
        const docs = a.docs.map(x => `${esc(x.name)} <span class="muted">(${esc(x.file)}, ${Math.ceil(x.size / 1024)} KB)</span>`);
        const m = openModal(a.id, `<p>${badge(a.status)} <span class="muted">Version ${a.version || 1}. Currently with: ${STATUS[a.status].office}</span></p>
      <a class="btn secondary" href="${ROOT}citizen/application-copy.html?id=${a.id}" target="_blank" rel="noopener">View Application Copy</a>
      <h3 class="eyebrow">Applicant</h3>${rows([["Name", p.name], ["Father", p.father], ["Mother", p.mother], ["NID", p.nid], ["Mobile", p.mobile], ["Address", p.address]])}
      <h3 class="eyebrow">Land and mutation</h3>${rows([["Location", [l.mouza, l.union, l.upazila, l.district, l.division].join(", ")], ["Khatian", l.khatianType + " " + l.khatianNo], ["Dag/Plot", l.dag], ["Class and area", l.landClass + ", " + l.area + " decimal"], ["Type", d.type], ["Deed", d.deedNo + ", " + d.deedDate], ["Previous owner", d.previousOwner], ["Remarks", d.remarks]])}
      <h3 class="eyebrow">Documents</h3>${docs.map(x => cfg.checklist && actions.length ? `<label class="check"><input type="checkbox" class="chk">${x}</label>` : `<div>${x}</div>`).join("")}
      <h3 class="eyebrow">History and remarks</h3>${timeline(a)}
      ${actions.length ? `<div class="field"><label for="remarks">${cfg.remarksLabel}</label><textarea id="remarks" rows="3"></textarea><span class="error" aria-live="polite"></span></div><div class="actions">${actions.map((x, i) => `<button class="btn ${x.cls || ""}" data-act="${i}">${x.label}</button>`).join("")}</div>` : '<p class="muted">No action is needed from your office.</p>'}`, { drawer: true });
        // Runs on the click event.
        m.el.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
            const x = actions[b.dataset.act];
            const box = m.el.querySelector("#remarks");
            const error = m.el.querySelector(".error");
            const remarks = box.value.trim();
            error.textContent = "";
            if (x.needsDocs && [...m.el.querySelectorAll(".chk")].some(c => !c.checked)) {
                error.textContent = "Tick every document before forwarding.";
                return;
            }
            if (x.needsRemarks && !remarks) {
                error.textContent = "Write the reason before you continue.";
                box.focus();
                return;
            }
            // Performs the chosen office action.
            const run = () => {
                if (!updateStatus(a.id, x.to, remarks))
                    return;
                m.close();
                render();
                toast(`${a.id}: ${x.done}`);
            };
            if (x.confirm) {
                m.close();
                confirmModal(x.label, x.confirm, run);
            }
            else
                run();
        });
    }
    // Runs on the click event.
    list.onclick = e => {
        const el = e.target.closest("[data-id]");
        if (el)
            detail(el.dataset.id);
    };
    main.addEventListener("click", e => {
        const t = e.target.closest("[data-tab]");
        if (t) {
            tab = Number(t.dataset.tab);
            render();
        }
    });
    q.oninput = type.onchange = render;
    render();
    const wanted = new URLSearchParams(location.search).get("open");
    if (wanted) {
        const a = getApplication(wanted);
        tab = a && a.status === mineStatus ? 0 : tab;
        render();
        detail(wanted);
    }
}

/* ---------- Header and footer ---------- */

// Builds the notification bell and its dropdown for the logged-in user.
function bellHTML(user) {
    const items = getDB().notifications.filter(n => n.forRole === user.role).sort((a, b) => b.at.localeCompare(a.at));
    const unread = items.filter(n => !n.read).length;
    return `<div class="dropdown"><button class="iconbtn" aria-haspopup="true" aria-expanded="false" aria-label="Notifications, ${unread} unread" data-drop>${ICON.bell}${unread ? `<span class="count">${unread}</span>` : ""}</button>
      <div class="drop-panel notices" hidden><div class="drop-head"><strong>Notifications</strong><button class="linkbtn dark" data-readall>Mark all read</button></div>${items.length ? items.slice(0, 12).map(n => `<button class="notice${n.read ? "" : " unread"}" data-notice="${n.id}"><span>${esc(n.message)}</span><small>${fmtDate(n.at)}</small></button>`).join("") : '<p class="muted pad">No notifications yet.</p>'}</div></div>`;
}

// Adds the shared header and footer, public or staff.
function injectLayout() {
    const user = getSession();
    if (user && user.mustChange && !location.pathname.endsWith("change-password.html")) {
        location.replace(ROOT + "auth/change-password.html");
        return;
    }
    const link = (href, text) => `<a href="${ROOT}${href}"${location.pathname.endsWith(href) ? ' aria-current="page"' : ""}>${text}</a>`;
    const skip = document.createElement("a");
    skip.className = "skip";
    skip.href = "#main";
    skip.textContent = "Skip to content";
    const header = document.createElement("header");
    header.className = "header";
    header.innerHTML = `<div class="container hbar"><a class="brand" href="${ROOT}index.html">${EMBLEM}<span><b>e-Namjari</b><small>Online Land Mutation Service</small></span></a>
        <button class="btn secondary burger" aria-expanded="false" aria-controls="nav">Menu</button><nav class="nav" id="nav" aria-label="Main">${user
        ? `${link(ROLES[user.role].home, user.role === "admin" ? "Admin dashboard" : "My inbox")}${bellHTML(user)}<span class="who"><b>${esc(user.name)}</b><small>${esc(ROLES[user.role].name)}, ${esc(user.office)}</small></span>
        <div class="dropdown"><button class="btn secondary" aria-haspopup="true" aria-expanded="false" data-drop>Account menu</button><div class="drop-panel menu" hidden>${link("auth/change-password.html", "Change Password")}<button class="menu-item" data-logout>Logout</button></div></div>`
        : link("index.html", "Home") + link("citizen/apply.html", "Apply") + link("citizen/track.html", "Track Application") + link("auth/login.html", "Staff Login")}</nav></div>`;
    const footer = document.createElement("footer");
    footer.className = "footer";
    footer.innerHTML = `<div class="container"><div class="grid">
        <div><h3>e-Namjari</h3><p>An online land mutation service. This is a university prototype.</p></div>
        <div><h3>Citizens</h3><p>${link("citizen/apply.html", "Apply for mutation")}<br>${link("citizen/track.html", "Track application")}</p></div>
        <div><h3>Information</h3><p>${link("index.html#how", "How it works")}<br>${link("index.html#documents", "Required documents")}<br>${link("index.html#faq", "FAQ")}</p></div>
        <div><h3>Staff and demo</h3><p>${link("auth/login.html", "Staff Login")}<br>${link("auth/register-staff.html", "Register as Staff")}<br>${link("outbox.html", "Demo Outbox (simulated email and SMS)")}<br><button class="linkbtn" data-reset>Reset Demo Data</button></p></div>
        </div><div class="base"><strong>Prototype notice:</strong> all data is fake, payment is simulated and nothing here is legally valid. &copy; 2026 e-Namjari, Group 5, CSE 315.</div></div>`;
    document.body.prepend(header);
    document.body.prepend(skip);
    document.body.append(footer);
    const burger = header.querySelector(".burger");
    const nav = header.querySelector(".nav");
    // Opens or closes the mobile menu.
    burger.onclick = () => burger.setAttribute("aria-expanded", nav.classList.toggle("open"));
    header.querySelector("[data-logout]")?.addEventListener("click", () => {
        logout();
        location.href = ROOT + "auth/login.html";
    });
    // Opens or closes dropdowns and closes them on outside click or Escape.
    header.querySelectorAll("[data-drop]").forEach(b => b.onclick = e => {
        e.stopPropagation();
        const panel = b.nextElementSibling;
        const open = panel.hidden;
        header.querySelectorAll(".drop-panel").forEach(p => p.hidden = true);
        header.querySelectorAll("[data-drop]").forEach(x => x.setAttribute("aria-expanded", "false"));
        panel.hidden = !open;
        b.setAttribute("aria-expanded", open);
    });
    document.addEventListener("click", e => {
        if (!e.target.closest(".drop-panel"))
            header.querySelectorAll(".drop-panel").forEach(p => p.hidden = true);
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape")
            header.querySelectorAll(".drop-panel").forEach(p => p.hidden = true);
    });
    header.querySelector("[data-readall]")?.addEventListener("click", () => {
        const db = getDB();
        db.notifications.filter(n => n.forRole === user.role).forEach(n => n.read = true);
        saveDB(db);
        location.reload();
    });
    // Marks one notice read and opens its file or request.
    header.querySelectorAll("[data-notice]").forEach(b => b.onclick = () => {
        const db = getDB();
        const n = db.notifications.find(x => x.id === b.dataset.notice);
        n.read = true;
        saveDB(db);
        location.href = ROOT + ROLES[user.role].home + (n.appId ? "?open=" + encodeURIComponent(n.appId) : n.requestId ? "?req=" + encodeURIComponent(n.requestId) : "");
    });
    // Restores the sample data and ends the session.
    footer.querySelector("[data-reset]").onclick = () => confirmModal("Reset demo data", "All changes will be erased, the sample data restored and you will be logged out.", () => {
        logout();
        sessionStorage.removeItem(CUR_KEY);
        sessionStorage.removeItem(OK_KEY);
        saveDB(seedDB());
        location.href = ROOT + "index.html";
    });
}

injectLayout();
