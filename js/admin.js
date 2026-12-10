/* Main Admin dashboard: staff requests, staff accounts, read-only application monitor, activity log. */
const main = document.getElementById("main");
const $ = s => main.querySelector(s);
const me = requireRole("admin");
let tab = 0;
let reqFilter = "PENDING_ADMIN";
const TABS = ["Staff requests", "Staff accounts", "All applications", "Admin activity log"];
const REQ_PILL = { PENDING_ADMIN: ["Pending", "b-amber"], APPROVED: ["Approved", "b-green"], REJECTED: ["Rejected", "b-red"] };

// Builds the web address of the login page for simulated emails.
const loginUrl = () => new URL(ROOT + "auth/login.html", location.href).href;

// Builds labelled detail lines.
const kv = pairs => pairs.map(([k, v]) => `<div class="kv"><strong>${k}</strong><span>${esc(v) || "Not given"}</span></div>`).join("");

// Draws the whole dashboard.
function render() {
    const db = getDB();
    const cards = [["Pending staff requests", db.requests.filter(r => r.status === "PENDING_ADMIN").length], ["Active staff", db.users.filter(u => u.active && u.role !== "admin").length], ["Total applications", db.apps.length], ["Approved applications", db.apps.filter(a => a.status === "APPROVED").length]];
    main.innerHTML = pageHead("Admin Dashboard", "Verify staff requests, manage staff accounts and watch applications. Admins cannot decide applications.") + `<div class="grid four" style="margin-bottom:24px">${cards.map(([l, n]) => `<div class="card stat"><b>${n}</b><span>${l}</span></div>`).join("")}</div>
      <div class="tabs" role="tablist">${TABS.map((t, i) => `<button role="tab" data-tab="${i}" aria-selected="${i === tab}">${t}</button>`).join("")}</div><div id="pane"></div>`;
    main.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
        tab = Number(b.dataset.tab);
        render();
    });
    [requestsPane, accountsPane, applicationsPane, logPane][tab](db);
}

// Tab 1: staff requests with a status filter and the review drawer.
function requestsPane(db) {
    const rows = db.requests.filter(r => r.status === reqFilter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    $("#pane").innerHTML = `<div class="actions" style="margin:0 0 16px">${Object.entries(REQ_PILL).map(([k, [t]]) => `<button class="btn ${k === reqFilter ? "" : "secondary"}" data-f="${k}">${t} (${db.requests.filter(r => r.status === k).length})</button>`).join("")}</div>`
        + (rows.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Request</th><th>Name</th><th>Requested role</th><th>Office</th><th>Date</th><th>Status</th></tr></thead><tbody>${rows.map(r => `<tr data-req="${r.id}"><td data-label="Request">${r.id}</td><td data-label="Name">${esc(r.name)}</td><td data-label="Role">${esc(STAFF_ROLES[r.role])}</td><td data-label="Office">${esc(r.office)}</td><td data-label="Date">${fmtDate(r.createdAt)}</td><td data-label="Status">${pill(...REQ_PILL[r.status])}</td></tr>`).join("")}</tbody></table></div>` : emptyState("No requests here", "Requests with this status will appear in this list."));
    $("#pane").querySelectorAll("[data-f]").forEach(b => b.onclick = () => {
        reqFilter = b.dataset.f;
        render();
    });
    $("#pane").querySelectorAll("[data-req]").forEach(tr => tr.onclick = () => reviewDrawer(tr.dataset.req));
}

// Opens the review drawer for one staff request.
function reviewDrawer(id) {
    const db = getDB();
    const r = db.requests.find(x => x.id === id);
    if (!r)
        return;
    db.notifications.filter(n => n.requestId === id && n.forRole === "admin").forEach(n => n.read = true);
    saveDB(db);
    const pending = r.status === "PENDING_ADMIN";
    const m = openModal(r.id, `<p>${pill(...REQ_PILL[r.status])}</p><h3 class="eyebrow">Submitted information</h3>${kv([["Full name", r.name], ["Father's name", r.father], ["Date of birth", r.dob], ["NID", r.nid], ["Mobile", r.mobile], ["Official email", r.email], ["Designation", r.designation], ["Requested role", STAFF_ROLES[r.role]], ["Office", r.office], ["Submitted", fmtDate(r.createdAt)]])}
      <h3 class="eyebrow">Documents${pending ? " (tick each one after checking it)" : ""}</h3>${r.docs.map(d => `<label class="check">${pending ? '<input type="checkbox" class="chk">' : ""}<span>${esc(d.name)} <span class="muted">(${esc(d.file)}, ${Math.ceil(d.size / 1024)} KB)</span></span></label>`).join("")}
      ${pending ? `<div class="field" style="margin-top:16px"><label for="remarks">Remarks (required to reject)</label><textarea id="remarks" rows="3"></textarea><span class="error" aria-live="polite"></span></div><div class="actions"><button class="btn" data-approve>Approve and create account</button><button class="btn danger" data-reject>Reject</button></div>`
        : `<h3 class="eyebrow">Decision</h3>${kv([["Decided on", fmtDate(r.reviewedAt)], ["Decided by", r.reviewedBy], ["Username", r.username || "None"], ["Remarks", r.remarks]])}`}`, { drawer: true });
    if (!pending)
        return;
    const err = m.el.querySelector(".error");
    m.el.querySelector("[data-approve]").onclick = () => {
        err.textContent = "";
        if ([...m.el.querySelectorAll(".chk")].some(c => !c.checked)) {
            err.textContent = "Tick all four documents before approving.";
            return;
        }
        approve(r.id, m.el.querySelector("#remarks").value.trim());
        m.close();
        render();
    };
    m.el.querySelector("[data-reject]").onclick = () => {
        const why = m.el.querySelector("#remarks").value.trim();
        if (!why) {
            err.textContent = "Write the reason for rejecting.";
            return;
        }
        reject(r.id, why);
        m.close();
        render();
    };
}

// Approves a request: creates the account, a simulated email with the temporary password and a simulated SMS with the username only.
function approve(id, remarks) {
    const db = getDB();
    const r = db.requests.find(x => x.id === id);
    const username = nextUsername(db, r.role);
    const temp = tempPassword();
    db.users.push({ username, hash: hashPassword(temp), role: r.role, name: r.name, office: r.office, email: r.email, mobile: r.mobile, nid: r.nid, designation: r.designation, active: true, mustChange: true });
    Object.assign(r, { status: "APPROVED", username, remarks, reviewedAt: new Date().toISOString(), reviewedBy: me.username });
    sendOut(db, "email", r.email, "Your e-Namjari account is approved", `Dear ${r.name},\n\nYour staff account is approved. Temporary password: ${temp}\nLog in here: ${loginUrl()}\nYou must change the password at first login. Your username was sent to your mobile by SMS.`);
    sendOut(db, "sms", r.mobile, "", `e-Namjari: your account is approved. Username: ${username}. The temporary password was sent to your official email.`);
    logAdmin(db, me.username, "Approved staff request", `${r.id} (created ${username})`);
    saveDB(db);
    toast(`Approved. Account ${username} created. See the Demo Outbox.`);
}

// Rejects a request with a reason and a simulated email.
function reject(id, why) {
    const db = getDB();
    const r = db.requests.find(x => x.id === id);
    Object.assign(r, { status: "REJECTED", remarks: why, reviewedAt: new Date().toISOString(), reviewedBy: me.username });
    sendOut(db, "email", r.email, "Your e-Namjari staff request was not approved", `Dear ${r.name},\n\nYour request ${r.id} was not approved.\nReason: ${why}\nYou may submit a new request with corrected documents.`);
    logAdmin(db, me.username, "Rejected staff request", r.id);
    saveDB(db);
    toast("Request rejected. Email added to the Demo Outbox.");
}

// Tab 2: staff accounts with activate, reset password and add admin.
function accountsPane(db) {
    $("#pane").innerHTML = `<div class="actions" style="margin:0 0 16px"><button class="btn" id="addadmin">Add Admin</button></div><div class="table-wrap"><table class="stack"><thead><tr><th>Username</th><th>Name</th><th>Role</th><th>Office</th><th>Status</th><th>Actions</th></tr></thead><tbody>${db.users.map(u => `<tr><td data-label="Username">${esc(u.username)}</td><td data-label="Name">${esc(u.name)}</td><td data-label="Role">${esc(ROLES[u.role].name)}</td><td data-label="Office">${esc(u.office)}</td><td data-label="Status">${pill(u.active ? "Active" : "Inactive", u.active ? "b-green" : "b-grey")}${u.mustChange ? " " + pill("Password change due", "b-amber") : ""}</td><td data-label="Actions">${u.username === me.username ? '<span class="muted">This is you</span>' : `<span class="actions" style="margin:0"><button class="btn secondary" data-toggle="${u.username}">${u.active ? "Deactivate" : "Activate"}</button><button class="btn secondary" data-reset="${u.username}">Reset Password</button></span>`}</td></tr>`).join("")}</tbody></table></div>`;
    $("#pane").querySelectorAll("[data-toggle]").forEach(b => b.onclick = () => confirmModal(b.textContent + " account", `${b.textContent} ${b.dataset.toggle}?`, () => {
        const d = getDB();
        const u = d.users.find(x => x.username === b.dataset.toggle);
        u.active = !u.active;
        logAdmin(d, me.username, u.active ? "Activated account" : "Deactivated account", u.username);
        saveDB(d);
        toast(`${u.username} is now ${u.active ? "active" : "inactive"}.`);
        render();
    }));
    $("#pane").querySelectorAll("[data-reset]").forEach(b => b.onclick = () => confirmModal("Reset password", `Create a new temporary password for ${b.dataset.reset}? It will be sent by simulated email.`, () => {
        const d = getDB();
        const u = d.users.find(x => x.username === b.dataset.reset);
        const temp = tempPassword();
        u.hash = hashPassword(temp);
        u.mustChange = true;
        sendOut(d, "email", u.email || "test." + u.username.toLowerCase() + "@example.com", "Your e-Namjari password was reset", `Dear ${u.name},\n\nYour new temporary password is: ${temp}\nLog in here: ${loginUrl()}\nYou must change it at first login.`);
        logAdmin(d, me.username, "Reset password", u.username);
        saveDB(d);
        toast("Password reset. Email added to the Demo Outbox.");
        render();
    }));
    $("#addadmin").onclick = addAdminModal;
}

// Opens the Add Admin form.
function addAdminModal() {
    const m = openModal("Add Admin", `<form novalidate>${["name|Full name|text", "email|Official email|email", "mobile|Mobile (01XXXXXXXXX)|tel"].map(s => {
        const [id, l, t] = s.split("|");
        return `<div class="field"><label for="${id}">${l} <span class="req" aria-hidden="true">*</span></label><input id="${id}" type="${t}"><span class="error" id="${id}-err" aria-live="polite"></span></div>`;
    }).join("")}<button class="btn">Create Admin</button></form>`);
    // Runs on the submit event.
    m.el.querySelector("form").onsubmit = e => {
        e.preventDefault();
        const v = id => m.el.querySelector("#" + id).value.trim();
        const errs = { name: v("name") ? "" : "Enter a name.", email: /^\S+@\S+\.\S+$/.test(v("email")) ? "" : "Enter a valid email.", mobile: /^01\d{9}$/.test(v("mobile")) ? "" : "Enter 11 digits starting with 01." };
        Object.keys(errs).forEach(k => fieldState(m.el.querySelector("#" + k), errs[k]));
        if (Object.values(errs).some(Boolean))
            return;
        const db = getDB();
        if (db.users.some(u => u.email && u.email.toLowerCase() === v("email").toLowerCase()))
            return fieldState(m.el.querySelector("#email"), "An account with this email already exists.");
        const username = nextUsername(db, "admin");
        const temp = tempPassword();
        db.users.push({ username, hash: hashPassword(temp), role: "admin", name: v("name"), office: "Test Head Office, Dhaka", email: v("email"), mobile: v("mobile"), active: true, mustChange: true });
        sendOut(db, "email", v("email"), "Your e-Namjari admin account", `Dear ${v("name")},\n\nAn admin account was created for you. Temporary password: ${temp}\nLog in here: ${loginUrl()}\nYou must change the password at first login. Your username was sent by SMS.`);
        sendOut(db, "sms", v("mobile"), "", `e-Namjari: your admin username is ${username}. The temporary password was sent to your email.`);
        logAdmin(db, me.username, "Added admin", username);
        saveDB(db);
        m.close();
        toast(`Admin ${username} created. See the Demo Outbox.`);
        render();
    };
}

// Tab 3: read-only application monitor. There are no approve or reject buttons for applications.
function applicationsPane(db) {
    $("#pane").innerHTML = `<div class="toolbar"><div class="field"><label for="q">Search by ID, name or status</label><input id="q" type="search" placeholder="ENJ-2026-000101, name or Approved"></div></div><div id="list"></div>`;
    // Redraws the filtered list.
    const draw = () => {
        const term = $("#q").value.trim().toLowerCase();
        const rows = db.apps.filter(a => [a.id, a.applicant.name, STATUS[a.status].label, a.status].join(" ").toLowerCase().includes(term)).reverse();
        $("#list").innerHTML = rows.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>ID</th><th>Applicant</th><th>Type</th><th>Status</th><th>Currently with</th></tr></thead><tbody>${rows.map(a => `<tr data-id="${a.id}"><td data-label="ID">${a.id}</td><td data-label="Applicant">${esc(a.applicant.name)}</td><td data-label="Type">${esc(a.mutation.type)}</td><td data-label="Status">${badge(a.status)}</td><td data-label="Currently with">${STATUS[a.status].office}</td></tr>`).join("")}</tbody></table></div>` : emptyState("No applications match", "Try another ID, name or status.");
        $("#list").querySelectorAll("[data-id]").forEach(tr => tr.onclick = () => appDrawer(tr.dataset.id));
    };
    $("#q").oninput = draw;
    draw();
}

// Opens a read-only view of one application.
function appDrawer(id) {
    const a = getApplication(id);
    const p = a.applicant;
    const l = a.land;
    openModal(a.id, `<p>${badge(a.status)} <span class="muted">Version ${a.version || 1}</span></p><p><strong>Currently with: ${STATUS[a.status].office}</strong></p><a class="btn secondary" href="${ROOT}citizen/application-copy.html?id=${a.id}" target="_blank" rel="noopener">View Application Copy</a>
      <h3 class="eyebrow">Applicant</h3>${kv([["Name", p.name], ["Father", p.father], ["NID", p.nid], ["Mobile", p.mobile], ["Address", p.address]])}
      <h3 class="eyebrow">Land and mutation</h3>${kv([["Location", [l.mouza, l.union, l.upazila, l.district, l.division].join(", ")], ["Khatian", l.khatianType + " " + l.khatianNo], ["Dag/Plot", l.dag], ["Type", a.mutation.type], ["Deed", a.mutation.deedNo + ", " + a.mutation.deedDate]])}
      <h3 class="eyebrow">Documents</h3>${a.docs.map(d => `<div>${esc(d.name)} <span class="muted">(${esc(d.file)}, ${Math.ceil(d.size / 1024)} KB)</span></div>`).join("")}
      <h3 class="eyebrow">Payment</h3>${kv([["Status", a.paid ? "Paid (simulated)" : "Not paid"], ["Transaction", a.txn], ["Method", a.method], ["Paid on", fmtDate(a.paidAt)]])}
      <h3 class="eyebrow">History</h3>${timeline(a)}<p class="muted">Read-only. Only the Union, AC (Land) and Approving Officer roles decide applications.</p>`, { drawer: true });
}

// Tab 4: read-only admin activity log, newest first.
function logPane(db) {
    const rows = db.adminLog.slice().reverse();
    $("#pane").innerHTML = rows.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>Date and time</th><th>Username</th><th>Action</th><th>Target</th></tr></thead><tbody>${rows.map(x => `<tr><td data-label="Date">${fmtDate(x.at)}</td><td data-label="Username">${esc(x.username)}</td><td data-label="Action">${esc(x.action)}</td><td data-label="Target">${esc(x.target)}</td></tr>`).join("")}</tbody></table></div>` : emptyState("No admin actions yet", "Approvals, rejections, activations, resets and new admins are recorded here.");
}

if (me) {
    render();
    const wanted = new URLSearchParams(location.search).get("req");
    if (wanted) {
        const r = getDB().requests.find(x => x.id === wanted);
        if (r) {
            reqFilter = r.status;
            render();
            reviewDrawer(wanted);
        }
    }
}
