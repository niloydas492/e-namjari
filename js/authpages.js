/* Auth pages: staff login, change password, staff registration and registration status. */
const main = document.getElementById("main");
const $ = s => main.querySelector(s);

// Builds one labelled form field with helper text and an error slot.
function fld(id, label, { type = "text", help = "", required = true, extra = "" } = {}) {
    return `<div class="field"><label for="${id}">${label}${required ? ' <span class="req" aria-hidden="true">*</span>' : ""}</label><input id="${id}" name="${id}" type="${type}" ${required ? 'aria-required="true"' : ""} ${extra}>${help ? `<span class="hint">${help}</span>` : ""}<span class="error" id="${id}-err" aria-live="polite"></span></div>`;
}

// Shows the staff login page.
function loginPage() {
    const user = getSession();
    const denied = location.search.includes("denied");
    if (user && !user.mustChange && !denied)
        return location.replace(ROOT + ROLES[user.role].home);
    main.innerHTML = pageHead("Staff Login", "For Union Land Office, AC (Land) Office, Approving Officer and Main Admin accounts.") + `<div class="grid two" style="align-items:start"><div>
      <form class="card" novalidate><p id="msg" role="alert" class="error" style="font-size:16px"></p>${fld("user", "Username", { extra: 'autocomplete="username"' })}${fld("pass", "Password", { type: "password", extra: 'autocomplete="current-password"' })}
      <label class="check"><input type="checkbox" id="show"><span>Show password</span></label><button class="btn" id="go">Log in</button>
      <p class="hint" style="margin-top:16px"><a href="register-staff.html">Register as Staff</a> &nbsp;|&nbsp; <a href="status.html">Check registration status</a></p></form></div>
      <div class="card"><h3>Demo accounts</h3>${pill("Prototype only", "b-amber")}<div style="margin-top:16px">${[["Main Admin", "492 / 492"], ["Union Land Office", "UNI-1001 / Union@1234"], ["AC (Land) Office", "ACL-2001 / AcLand@1234"], ["Approving Officer", "OFC-3001 / Officer@1234"]].map(([k, v]) => `<div class="kv"><strong>${k}</strong><span>${v}</span></div>`).join("")}</div></div></div>`;
    const msg = $("#msg");
    let timer;
    if (denied)
        msg.textContent = user ? "Your account cannot open that page. Log in with a different account, or go back to your own inbox." : "Please log in with an account that can open that page.";
    $("#show").onchange = e => $("#pass").type = e.target.checked ? "text" : "password";
    // Counts down while a username is locked.
    function countdown(until) {
        clearInterval(timer);
        const tick = () => {
            const left = Math.ceil((until - Date.now()) / 1000);
            $("#go").disabled = left > 0;
            msg.textContent = left > 0 ? `Too many attempts. Try again in ${left} seconds.` : "You can try again.";
            if (left <= 0)
                clearInterval(timer);
        };
        tick();
        timer = setInterval(tick, 1000);
    }
    $("#user").oninput = () => {
        clearInterval(timer);
        $("#go").disabled = false;
        msg.textContent = "";
    };
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        if (!$("#user").value.trim() || !$("#pass").value)
            return msg.textContent = "Enter your username and password.";
        const result = login($("#user").value, $("#pass").value);
        if (result.ok)
            return location.href = ROOT + (result.user.mustChange ? "auth/change-password.html" : ROLES[result.user.role].home);
        if (result.until)
            return countdown(result.until);
        msg.textContent = "Incorrect username or password";
    };
}

// Shows the change password page.
function changePasswordPage() {
    const user = getSession();
    if (!user)
        return location.replace(ROOT + "auth/login.html?denied=1");
    main.innerHTML = pageHead("Change Password", user.mustChange ? "You must replace your temporary password before you can use e-Namjari." : "Choose a new password for your account.") + `<form class="card narrow" novalidate>${user.mustChange ? '<p class="help card">First login: no other page can be used until the password is changed.</p>' : ""}
      ${fld("old", "Current password", { type: "password", extra: 'autocomplete="current-password"' })}${fld("pw", "New password", { type: "password", extra: 'autocomplete="new-password"' })}
      <ul class="pwchecks" id="rules" aria-label="Password rules"></ul>${fld("pw2", "Confirm new password", { type: "password", extra: 'autocomplete="new-password"' })}
      <label class="check"><input type="checkbox" id="show"><span>Show passwords</span></label><button class="btn" id="save">Change Password</button></form>`;
    // Updates the live checklist.
    const rules = () => {
        const pw = $("#pw").value;
        const list = passwordChecks(pw).concat([[!!pw && pw !== $("#old").value, "Different from the old password"], [!!pw && pw === $("#pw2").value, "Confirmation matches"]]);
        $("#rules").innerHTML = list.map(([ok, t]) => `<li class="${ok ? "ok" : ""}">${t}</li>`).join("");
        return list.every(r => r[0]);
    };
    rules();
    $("form").oninput = rules;
    $("#show").onchange = e => ["old", "pw", "pw2"].forEach(i => $("#" + i).type = e.target.checked ? "text" : "password");
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        const db = getDB();
        const me = db.users.find(u => u.username === user.username);
        const pw = $("#pw").value;
        const wrongOld = me.hash !== hashPassword($("#old").value);
        fieldState($("#old"), wrongOld ? "The current password is not correct." : "");
        fieldState($("#pw"), !wrongOld && pw === $("#old").value ? "Choose a password that differs from the old one." : "");
        fieldState($("#pw2"), pw === $("#pw2").value ? "" : "The two passwords do not match.");
        if (!rules() || wrongOld || $("#pw").classList.contains("invalid") || $("#pw2").classList.contains("invalid"))
            return toast("Please fix the password problems first.", true);
        me.hash = hashPassword($("#pw").value);
        me.mustChange = false;
        saveDB(db);
        toast("Password changed.");
        setTimeout(() => location.href = ROOT + ROLES[me.role].home, 700);
    };
}

// Shows the staff registration form.
function registerPage() {
    const docs = [];
    main.innerHTML = pageHead("Register as Staff", "Request a staff account. The Main Admin checks your documents before an account is created.", [["Staff Login", "login.html"]]) + `<form novalidate>
      <fieldset><legend>Personal information</legend><div class="form-grid">${fld("name", "Full name")}${fld("father", "Father's name")}${fld("dob", "Date of birth", { type: "date" })}${fld("nid", "NID number", { help: "10, 13 or 17 digits. Demo: use a fake number such as 0000000010", extra: 'inputmode="numeric"' })}${fld("mobile", "Mobile number", { type: "tel", help: "Format 01XXXXXXXXX. Demo: 01700000000" })}${fld("email", "Official email", { type: "email", help: "Demo: new.staff@example.com" })}</div></fieldset>
      <fieldset><legend>Office and role</legend><div class="form-grid">${fld("designation", "Designation")}
      <div class="field"><label for="role">Requested role <span class="req" aria-hidden="true">*</span></label><select id="role" name="role" aria-required="true"><option value="">Select</option>${Object.entries(STAFF_ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><span class="error" id="role-err" aria-live="polite"></span></div>
      <div class="field"><label for="office">Office name <span class="req" aria-hidden="true">*</span></label><select id="office" name="office" aria-required="true" disabled><option value="">Select a role first</option></select><span class="error" id="office-err" aria-live="polite"></span></div></div></fieldset>
      <fieldset><legend>Required documents (PDF, JPG or PNG, up to 2 MB)</legend><div id="zones"></div><span class="error" id="docs-err" aria-live="polite"></span></fieldset>
      <div class="card"><label class="check"><input type="checkbox" id="agree"><span>I declare that the information and documents are true and that I hold the post stated above.</span></label><span class="error" id="agree-err" aria-live="polite"></span><div class="actions"><button class="btn" id="send">Submit Request</button><a class="btn secondary" href="login.html">Cancel</a></div></div></form>`;
    docUploader($("#zones"), STAFF_DOCS, docs, () => $("#docs-err").textContent = "");
    // Checks one field and returns the error text.
    const rule = {
        name: v => v ? "" : "Enter your full name.", father: v => v ? "" : "Enter your father's name.", designation: v => v ? "" : "Enter your designation.",
        dob: v => !v ? "Enter your date of birth." : v >= new Date().toLocaleDateString("en-CA") ? "The date must be in the past." : new Date(v) > new Date(Date.now() - 18 * 365.25 * 864e5) ? "You must be at least 18 years old." : "",
        nid: v => /^(\d{10}|\d{13}|\d{17})$/.test(v) ? "" : "Enter 10, 13 or 17 digits.",
        mobile: v => /^01\d{9}$/.test(v) ? "" : "Enter 11 digits starting with 01.",
        email: v => /^\S+@\S+\.\S+$/.test(v) ? "" : "Enter a valid official email address.",
        role: v => v ? "" : "Select a role.", office: v => v ? "" : "Select an office."
    };
    // Fills the office list for the chosen role.
    $("#role").onchange = e => {
        $("#office").disabled = !e.target.value;
        $("#office").innerHTML = '<option value="">Select</option>' + (e.target.value ? officesFor(e.target.value).map(o => `<option>${o}</option>`).join("") : "");
    };
    $("form").addEventListener("focusout", e => {
        if (rule[e.target.name])
            fieldState(e.target, rule[e.target.name](e.target.value.trim()));
    });
    // Looks for an existing pending or active request or account with the same NID or email.
    function duplicate(db, nid, email) {
        const e = email.toLowerCase();
        const req = db.requests.find(r => ["PENDING_ADMIN", "APPROVED"].includes(r.status) && (r.nid === nid || r.email.toLowerCase() === e));
        const usr = db.users.find(u => (u.nid && u.nid === nid) || (u.email && u.email.toLowerCase() === e));
        return req || usr ? "A pending request or an account already exists for this NID or email." : "";
    }
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        let first;
        Object.keys(rule).forEach(k => {
            const el = $("#" + k);
            const msg = rule[k](el.value.trim());
            fieldState(el, msg);
            if (msg)
                first ??= el;
        });
        const db = getDB();
        if (!first) {
            const dup = duplicate(db, $("#nid").value.trim(), $("#email").value.trim());
            if (dup) {
                fieldState($("#nid"), dup);
                fieldState($("#email"), dup);
                first = $("#nid");
            }
        }
        $("#docs-err").textContent = docs.length === STAFF_DOCS.length ? "" : "Add all four documents.";
        $("#agree-err").textContent = $("#agree").checked ? "" : "Please accept the declaration.";
        if (first || $("#docs-err").textContent || $("#agree-err").textContent) {
            (first || $("#docs-err")).scrollIntoView?.({ block: "center" });
            return toast("Please correct the highlighted items.", true);
        }
        const req = { id: "REQ-2026-" + String(db.reqSeq++).padStart(4, "0"), status: "PENDING_ADMIN", docs: docs.slice(), createdAt: new Date().toISOString() };
        ["name", "father", "dob", "nid", "mobile", "email", "designation", "role", "office"].forEach(k => req[k] = $("#" + k).value.trim());
        db.requests.push(req);
        notify(db, "admin", `New staff account request ${req.id} needs review`, { requestId: req.id });
        saveDB(db);
        main.innerHTML = pageHead("Request Sent", "Your staff account request was recorded.") + `<div class="card success"><div class="tickbig"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg></div><span class="muted">Your request number</span><br><span class="bigid">${req.id}</span>
          <p><strong>Your request is sent to the Main Admin. After verification your login details will be sent to your official email and mobile.</strong></p><p class="muted">Keep the request number and your mobile number to check the status.</p><div class="actions"><a class="btn" href="status.html?req=${req.id}">Check registration status</a><a class="btn secondary" href="login.html">Staff Login</a></div></div>`;
        scrollTo(0, 0);
    };
}

// Shows the registration status page (request number and mobile).
function statusPage() {
    const pre = new URLSearchParams(location.search).get("req") || "";
    main.innerHTML = pageHead("Registration Status", "Enter your request number and the mobile number used in the request.", [["Staff Login", "login.html"]]) + `<form class="card narrow" novalidate>${fld("rid", "Request number", { extra: `value="${esc(pre)}" placeholder="REQ-2026-0001"` })}${fld("rmob", "Mobile number", { type: "tel" })}<button class="btn">Check status</button></form><div id="result"></div>`;
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        const r = getDB().requests.find(x => x.id === $("#rid").value.trim().toUpperCase() && x.mobile === $("#rmob").value.trim());
        $("#rmob-err").textContent = r ? "" : "No request found for these details";
        if (!r)
            return $("#result").innerHTML = "";
        const text = { PENDING_ADMIN: ["Pending", "b-amber", "The Main Admin has not reviewed your request yet."], APPROVED: ["Approved", "b-green", "Approved. Login details were sent to your official email and mobile."], REJECTED: ["Rejected", "b-red", "Your request was not approved."] }[r.status];
        $("#result").innerHTML = `<div class="card narrow"><h2>${r.id} ${pill(text[0], text[1])}</h2><p>${text[2]}</p>${r.status === "REJECTED" ? `<p><strong>Reason:</strong> ${esc(r.remarks)}</p>` : ""}<div class="kv"><strong>Name</strong><span>${esc(r.name)}</span></div><div class="kv"><strong>Role</strong><span>${esc(STAFF_ROLES[r.role])}</span></div><div class="kv"><strong>Office</strong><span>${esc(r.office)}</span></div><div class="kv"><strong>Submitted</strong><span>${fmtDate(r.createdAt)}</span></div>${r.status === "APPROVED" ? '<div class="actions"><a class="btn" href="login.html">Go to Staff Login</a></div>' : ""}</div>`;
    };
}
({ login: loginPage, password: changePasswordPage, register: registerPage, status: statusPage })[document.body.dataset.page]();
