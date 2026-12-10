/* Citizen pages (no login): apply, upload, payment, success, receipt, track, certificate, application copy. */
const main = document.getElementById("main");
const $ = s => main.querySelector(s);
const appId = new URLSearchParams(location.search).get("id");

// Moves to another citizen page.
const go = (page, id) => location.href = page + ".html" + (id ? "?id=" + encodeURIComponent(id) : "");

// Checks whether the application may be edited.
const editable = a => ["DRAFT", "RETURNED"].includes(a.status);

// Returns the application only if this browser session may edit it: the current draft, or a returned file that passed the ID + mobile check.
function editAccess(id) {
    const a = id && getApplication(id);
    if (!a)
        return null;
    if (a.status === "DRAFT" && sessionStorage.getItem(CUR_KEY) === id)
        return a;
    return a.status === "RETURNED" && okList().includes(id) ? a : null;
}

// Returns the application only if this session may view it (ID + mobile check passed, just submitted, or staff logged in).
const viewAccess = id => id && canView(id) ? getApplication(id) : null;

// Shows the unavailable message.
const missing = () => {
    main.innerHTML = pageHead("Application not available", "This page needs an application from your current session.") + `<div class="card empty"><h3>Nothing to show</h3><p>Start a new application, or track an existing one with its Application ID and mobile number.</p><div class="actions" style="justify-content:center"><a class="btn" href="apply.html">Apply for Mutation</a><a class="btn secondary" href="track.html">Track Application</a></div></div>`;
};

// Saves changes to one application.
function patchApp(id, changes) {
    const db = getDB();
    Object.assign(db.apps.find(a => a.id === id), changes);
    saveDB(db);
}

// Checks that every required document is added.
const hasAllDocs = a => requiredDocs(a.mutation.type).every(n => a.docs.some(d => d.name === n));

// Builds a numbered flow indicator that matches the tracking stepper.
const flow = (labels, at) => `<ol class="stepper" aria-label="Progress">${labels.map((s, i) => `<li class="${i < at ? "done" : i === at ? "current" : ""}"${i === at ? ' aria-current="step"' : ""}><span class="dot">${i < at ? ICON.tick : i + 1}</span><span class="lbl">${s}</span></li>`).join("")}</ol>`;
const FLOW = ["Application form", "Upload documents", "Payment", "Done"];

const FORM = [
    ["applicant", "Applicant", [["name", "Full name"], ["father", "Father's name"], ["mother", "Mother's name"], ["nid", "NID number", "text", "10, 13 or 17 digits. Demo: 0000000000"], ["mobile", "Mobile number", "tel", "Format 01XXXXXXXXX. You need it to track the file. Demo: 01700000000"], ["email", "Email (optional)", "email"], ["address", "Address"]]],
    ["land", "Land Details", [["division", "Division", "select"], ["district", "District", "select"], ["upazila", "Upazila", "select"], ["union", "Union", "select"], ["mouza", "Mouza", "select"], ["khatianType", "Khatian type", "select"], ["khatianNo", "Khatian number"], ["dag", "Dag/Plot number"], ["landClass", "Land class", "select"], ["area", "Land area (decimal)", "number"]]],
    ["mutation", "Mutation Details", [["type", "Mutation type", "select"], ["deedNo", "Deed number"], ["deedDate", "Deed date", "date"], ["previousOwner", "Seller or previous owner"], ["remarks", "Short remarks (optional)", "textarea"]]]
];
const PLACES = ["division", "district", "upazila", "union", "mouza"];

// Returns the choices for a dropdown.
function options(key, land) {
    if (key === "khatianType")
        return KHATIAN_TYPES;
    if (key === "landClass")
        return LAND_CLASSES;
    if (key === "type")
        return TYPES;
    let node = LOCATIONS;
    for (const k of PLACES.slice(0, PLACES.indexOf(key)))
        node = node?.[land[k]];
    return Array.isArray(node) ? node : Object.keys(node || {});
}

// Validates one form field.
function check(key, v) {
    if (["email", "remarks"].includes(key) && !v)
        return "";
    if (!v)
        return "This field is required.";
    if (key === "nid" && !/^(\d{10}|\d{13}|\d{17})$/.test(v))
        return "Enter 10, 13 or 17 digits.";
    if (key === "mobile" && !/^01\d{9}$/.test(v))
        return "Enter 11 digits starting with 01.";
    if (key === "email" && !/^\S+@\S+\.\S+$/.test(v))
        return "Enter a valid email address.";
    if (key === "area" && !(Number(v) > 0))
        return "Enter an area greater than zero.";
    if (key === "deedDate" && v > new Date().toLocaleDateString("en-CA"))
        return "The deed date cannot be in the future.";
    return "";
}

// Runs the four-step application form.
function apply() {
    const wanted = appId ? editAccess(appId) : null;
    if (appId && !wanted)
        return missing();
    const cur = wanted || (currentApp()?.status === "DRAFT" ? currentApp() : null);
    const resubmitting = !!wanted && wanted.status === "RETURNED";
    const data = cur ? structuredClone(cur) : { applicant: {}, land: {}, mutation: {} };
    let step = 0;
    // Builds one form field.
    function field([key, label, type = "text", help], group) {
        const v = data[group][key] || "";
        const required = !["email", "remarks"].includes(key);
        const attrs = `id="${key}" name="${key}" ${required ? 'aria-required="true"' : ""}`;
        const control = type === "select" ? `<select ${attrs}><option value="">Select</option>${options(key, data.land).map(o => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select>`
            : type === "textarea" ? `<textarea ${attrs} rows="3">${esc(v)}</textarea>`
                : `<input ${attrs} type="${type}" value="${esc(v)}" ${type === "number" ? 'step="0.01" min="0"' : ""}>`;
        return `<div class="field"><label for="${key}">${label}${required ? ' <span class="req" aria-hidden="true">*</span>' : ""}</label>${control}${help ? `<span class="hint">${help}</span>` : ""}<span class="error" id="${key}-err" aria-live="polite"></span></div>`;
    }
    // Copies form values into the working copy.
    const read = () => main.querySelectorAll("form [name]").forEach(el => data[FORM[step][0]][el.name] = el.value.trim());
    // Saves the application (creates the DRAFT on the first save).
    function save() {
        const parts = { applicant: data.applicant, land: data.land, mutation: data.mutation, docs: (data.docs || []).filter(d => requiredDocs(data.mutation.type).includes(d.name)) };
        if (data.id) {
            patchApp(data.id, parts);
            sessionStorage.setItem(CUR_KEY, data.id);
        }
        else
            data.id = createApplication(parts).id;
    }
    // Redraws the current view.
    function render() {
        const head = pageHead(resubmitting ? "Edit and Resubmit" : "Apply for Mutation", resubmitting ? "Correct the application as asked by the office, then resubmit it. No new fee is needed." : "Fill in four short steps. Nothing is sent until you upload documents and pay.", [["Apply", "apply.html"]]) + flow(FLOW, 0)
            + `<ol class="stepper" style="margin-top:0" aria-label="Form sections">${["Applicant", "Land Details", "Mutation Details", "Review"].map((s, i) => `<li class="${i < step ? "done" : i === step ? "current" : ""}"><span class="dot">${i < step ? ICON.tick : i + 1}</span><span class="lbl">${s}</span></li>`).join("")}</ol>`;
        if (step < 3) {
            const [group, title, fields] = FORM[step];
            main.innerHTML = head + `<form class="card" novalidate><fieldset style="border:0;padding:0;margin:0"><legend>${title}</legend><div class="form-grid">${fields.map(f => field(f, group)).join("")}</div></fieldset><div class="actions">${step ? '<button type="button" class="btn secondary" data-back>Back</button>' : ""}<button class="btn">Next</button></div></form>`;
            // Runs on the change event.
            $("form").onchange = e => {
                const i = PLACES.indexOf(e.target.name);
                if (i < 0 || i === 4)
                    return;
                read();
                PLACES.slice(i + 1).forEach(k => data.land[k] = "");
                render();
                $("#" + PLACES[i + 1]).focus();
            };
            // Validates a field as soon as the user leaves it.
            $("form").addEventListener("focusout", e => {
                if (e.target.name && e.target.tagName !== "BUTTON")
                    fieldState(e.target, check(e.target.name, e.target.value.trim()));
            });
            // Runs on the submit event.
            $("form").onsubmit = e => {
                e.preventDefault();
                read();
                let first;
                fields.forEach(([key]) => {
                    const msg = check(key, data[group][key]);
                    fieldState($("#" + key), msg);
                    if (msg)
                        first ??= $("#" + key);
                });
                if (first) {
                    first.focus();
                    toast("Please correct the highlighted fields.", true);
                    return;
                }
                step++;
                render();
                scrollTo(0, 0);
            };
            $("[data-back]")?.addEventListener("click", () => {
                read();
                step--;
                render();
            });
        }
        else {
            main.innerHTML = head + FORM.map(([group, title, fields], i) => `<div class="card"><h3>${title}</h3>${fields.map(([k, l]) => `<div class="kv"><strong>${l.split(" (")[0]}</strong><span>${esc(data[group][k]) || "Not given"}</span></div>`).join("")}<button class="btn ghost" data-edit="${i}">Edit ${title}</button></div>`).join("")
                + `<div class="card"><label class="check"><input type="checkbox" id="agree"><span>I declare that the information given is correct to the best of my knowledge.</span></label><span class="error" id="agree-err" aria-live="polite"></span><div class="actions"><button class="btn secondary" data-back>Back</button><button class="btn" id="next">Continue to Upload</button></div></div>`;
            // Runs on the click event.
            main.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
                step = Number(b.dataset.edit);
                render();
            });
            $("[data-back]").onclick = () => {
                step--;
                render();
            };
            // Runs on the click event.
            $("#next").onclick = () => {
                if (!$("#agree").checked) {
                    $("#agree-err").textContent = "Please accept the declaration to continue.";
                    return;
                }
                save();
                go("upload", data.id);
            };
        }
    }
    render();
}

// Shows the document upload page.
function upload() {
    const app = editAccess(appId) || (appId ? null : (currentApp()?.status === "DRAFT" ? currentApp() : null));
    if (!app)
        return missing();
    const names = requiredDocs(app.mutation.type);
    main.innerHTML = pageHead("Upload Documents", `${app.id}. PDF, JPG or PNG, up to 2 MB each. Only the file name, size and type are saved in this prototype.`, [["Apply", "apply.html"]]) + flow(FLOW, 1)
        + `<div id="zones"></div><div class="actions"><a class="btn secondary" href="apply.html?id=${app.id}">Back to form</a><button class="btn" id="next" disabled>Continue to Payment</button></div>`;
    // Enables the next button once every document is added.
    const sync = () => {
        patchApp(app.id, { docs: app.docs });
        $("#next").disabled = !up.complete();
    };
    const up = docUploader($("#zones"), names, app.docs, sync);
    $("#next").disabled = !up.complete();
    // Runs on the click event.
    $("#next").onclick = () => go("payment", app.id);
}

// Builds the page shell for the three printable documents: double frame, emblem, watermark, footer.
function paper({ cls = "", title, sub = "Online Land Mutation Service", body, label, generated }) {
    const corner = n => `<svg class="corner c${n}" viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 28V8a6 6 0 0 1 6-6h20"/><path d="M8 28V12a4 4 0 0 1 4-4h16" opacity=".6"/><circle cx="6" cy="6" r="1.6" fill="currentColor"/></svg>`;
    return `<div class="sheet-wrap"><article class="paper ${cls}" aria-label="${esc(title)}"><div class="frame"><div class="inner">${[1, 2, 3, 4].map(corner).join("")}<div class="wm" aria-hidden="true">PROTOTYPE · FAKE DATA</div>
      <div class="body"><div class="pm-head">${EMBLEM}<div class="brandname">e-Namjari</div><p class="sub">${sub}</p><div class="doc-title">${esc(title)}</div></div><hr class="divider">${body}</div>
      <div class="foot"><span>${esc(label)}</span><span>Page 1 of 1</span><span>Generated on ${fmtDate(generated || new Date().toISOString())}</span><span>Prototype for CSE 315. Fake data. Not a legal document.</span></div></div></div></article></div>`;
}

// Builds the toolbar shown above a printable document (hidden when printing).
function printBar(a, backText, backHref) {
    return `<div class="print-bar no-print"><button class="btn" id="print">Print / Save as PDF</button><a class="btn secondary" href="${backHref}">${backText}</a><span class="tip">Tip: choose "Save as PDF" in the print window to keep a digital copy.</span></div>`;
}

// Decides where the "back" button of a printable goes: tracking for citizens, the inbox for staff.
function backLink(a) {
    const u = getSession();
    return u ? ["Back to dashboard", ROOT + ROLES[u.role].home] : ["Back to Tracking", "track.html?id=" + a.id];
}

// Shows the simulated payment page, or the resubmit page for a returned file whose fee is paid.
function payment() {
    const app = editAccess(appId) || (appId ? null : (currentApp()?.status === "DRAFT" ? currentApp() : null));
    if (!app)
        return missing();
    if (!hasAllDocs(app))
        return go("upload", app.id);
    if (app.paid) {
        main.innerHTML = pageHead("Resubmit Application", `${app.id} already has its fee paid.`, [["Apply", "apply.html"]]) + `<div class="card narrow"><h3>Fee already paid</h3><p>Send ${app.id} back to the Union Land Office. Its version will become ${(app.version || 1) + 1}.</p><button class="btn" id="resubmit">Resubmit Application</button></div>`;
        // Runs on the click event.
        $("#resubmit").onclick = () => {
            if (submitApplication(app.id)) {
                toast("Application resubmitted.");
                go("success", app.id);
            }
        };
        return;
    }
    let method = "bKash";
    const total = FEES.mutation + FEES.service;
    main.innerHTML = pageHead("Fee Payment", "Simulated payment. No real money is charged. Do not enter real details.", [["Apply", "apply.html"]]) + flow(FLOW, 2)
        + `<div class="grid two"><div><div class="card"><h3>Fee summary</h3><div class="kv"><strong>Mutation fee</strong><span>Tk ${FEES.mutation}</span></div><div class="kv"><strong>Service charge</strong><span>Tk ${FEES.service}</span></div><div class="kv"><strong>Total</strong><span><b>Tk ${total}</b></span></div><p class="hint">Assumed amounts for the prototype.</p></div></div>
        <div><div class="methods">${["bKash", "Nagad", "Rocket", "Debit/Credit Card"].map(m => `<button type="button" class="card" data-method="${m}" aria-pressed="${m === method}"><h3>${m}</h3></button>`).join("")}</div><form class="card" novalidate></form></div></div>`;
    // Builds one payment field.
    const input = (id, label, hint, help) => `<div class="field"><label for="${id}">${label} <span class="req" aria-hidden="true">*</span></label><input id="${id}" inputmode="numeric" placeholder="${hint}" autocomplete="off"><span class="hint">${help || ""}</span><span class="error" aria-live="polite"></span></div>`;
    const rules = {
        phone: [v => /^01\d{9}$/.test(v), "Enter 11 digits starting with 01."],
        otp: [v => v === "123456", "Use the demo OTP 123456."],
        card: [v => /^\d{16}$/.test(v.replace(/\s/g, "")), "Enter 16 digits."],
        expiry: [v => {
                const m = v.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
                return m && new Date(2000 + +m[2], +m[1]) > new Date();
            }, "Enter a future date as MM/YY."],
        cvv: [v => /^\d{3}$/.test(v), "Enter 3 digits."]
    };
    // Draws the fields for the chosen method.
    const draw = () => $("form").innerHTML = (method.includes("Card") ? input("card", "Card number (fake)", "4111 1111 1111 1111") + input("expiry", "Expiry", "12/29") + input("cvv", "CVV", "123") : input("phone", method + " mobile number", "01700000000", "Demo number: 01700000000") + input("otp", "OTP", "123456", "Demo OTP: 123456")) + `<button class="btn" id="pay">Pay Tk ${total}</button>`;
    draw();
    // Runs on the click event.
    main.querySelectorAll("[data-method]").forEach(b => b.onclick = () => {
        method = b.dataset.method;
        main.querySelectorAll("[data-method]").forEach(x => x.setAttribute("aria-pressed", x === b));
        draw();
    });
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        let ok = true;
        $("form").querySelectorAll("input").forEach(el => {
            const [test, msg] = rules[el.id];
            const good = !!test(el.value.trim());
            fieldState(el, good ? "" : msg);
            ok = ok && good;
        });
        if (!ok)
            return toast("Please check the payment details.", true);
        busy($("#pay"), true, "Processing");
        setTimeout(() => {
            patchApp(app.id, { paid: true, method, paidAt: new Date().toISOString(), txn: "TXN" + Math.floor(10000000 + Math.random() * 90000000) });
            if (submitApplication(app.id)) {
                markOk(app.id);
                sessionStorage.removeItem(CUR_KEY);
                go("success", app.id);
            }
        }, 1500);
    };
}

// Shows the success page with the Application ID.
function success() {
    const a = viewAccess(appId);
    if (!a || !a.paid)
        return missing();
    main.innerHTML = pageHead("Application Submitted", "Your payment was received and your file is with the Union Land Office.") + `<div class="card success"><div class="tickbig"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg></div>
      <span class="muted">Your Application ID</span><br><span class="bigid" id="bigid">${a.id}</span><p class="muted">Transaction ID: <strong>${esc(a.txn)}</strong>${a.version > 1 ? ` &middot; Version ${a.version}` : ""}</p>
      <p><strong>Save this Application ID. You need it and your mobile number to track your application.</strong></p>
      <div class="actions"><a class="btn lg" href="application-copy.html?id=${a.id}">View and Print Application Copy</a><a class="btn secondary" href="receipt.html?id=${a.id}">Print Payment Receipt</a><a class="btn secondary" href="track.html?id=${a.id}">Track this Application</a></div>
      <p class="hint" style="margin-top:16px">A simulated SMS with this ID was added to the <a href="../outbox.html">Demo Outbox</a>.</p></div>`;
}

// Shows the printable payment receipt.
function receipt() {
    const a = viewAccess(appId);
    if (!a || !a.paid)
        return missing();
    const [bt, bh] = backLink(a);
    const total = FEES.mutation + FEES.service;
    const rows = [["Application ID", a.id], ["Applicant", a.applicant.name], ["Transaction ID", a.txn], ["Payment method", a.method || "Sample record"], ["Paid on", fmtDate(a.paidAt || a.createdAt)], ["Mutation fee", "Tk " + FEES.mutation.toLocaleString("en-GB")], ["Service charge", "Tk " + FEES.service], ["Total paid", "Tk " + total.toLocaleString("en-GB")]];
    main.innerHTML = pageHead("Payment Receipt", "Print this receipt or save it as a PDF.", [["Track", "track.html?id=" + a.id]]) + printBar(a, bt, bh)
        + paper({ cls: "cert", title: "PAYMENT RECEIPT", label: "Applicant's Receipt", generated: a.paidAt, body: `<table><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table><p style="text-align:center;margin-top:16px"><span class="stamp">PAID</span></p><p style="text-align:center;margin:12px auto"><em>Simulated payment. No real money was charged.</em></p>` });
    $("#print").onclick = () => print();
}

// Draws a decorative QR-like pattern. It encodes nothing.
function fakeQR(text, size = 96) {
    let seed = [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    let cells = "";
    for (let y = 0; y < 21; y++)
        for (let x = 0; x < 21; x++) {
            seed = (seed * 1103515245 + 12345) >>> 0;
            const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
            if (!corner && (seed >>> 16) % 2)
                cells += `M${x} ${y}h1v1h-1z`;
        }
    // Draws one QR corner square.
    const eye = (x, y) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 21 21" role="img" aria-label="Decorative QR pattern"><path fill="#0b3d2e" fill-rule="evenodd" d="${cells}${eye(0, 0)}${eye(14, 0)}${eye(0, 14)}"/></svg>`;
}

// Hides most digits of an NID number.
const maskNid = n => String(n).slice(0, 4) + "*".repeat(Math.max(String(n).length - 4, 0));

// Shows the printable Application Copy. Opens with ?id=. Needs the ID + mobile check, a fresh submission, or a staff login.
function copyPage() {
    const a = appId && getApplication(appId);
    if (!a || !canView(appId)) {
        location.replace("track.html" + (appId ? "?id=" + encodeURIComponent(appId) : ""));
        return;
    }
    const [bt, bh] = backLink(a);
    const p = a.applicant;
    const l = a.land;
    const m = a.mutation;
    const sent = a.history.find(h => h.status === "SUBMITTED");
    const when = sent ? sent.at : a.createdAt;
    // Builds a four-column row from two label and value pairs.
    const row = (k1, v1, k2, v2) => `<tr><th scope="row">${k1}</th><td>${esc(v1) || "Not given"}</td>${k2 ? `<th scope="row">${k2}</th><td>${esc(v2) || "Not given"}</td>` : `<td colspan="2"></td>`}</tr>`;
    // Builds a full-width row.
    const wide = (k, v) => `<tr><th scope="row">${k}</th><td colspan="3">${v}</td></tr>`;
    const total = FEES.mutation + FEES.service;
    const body = `<div class="band"><div class="meta"><div class="appid">${a.id}</div><div><strong>Submitted:</strong> ${fmtDate(when)}</div><div><strong>Version:</strong> ${a.version || 1} &nbsp; <strong>Status:</strong> ${badge(a.status)}</div><div><strong>Currently with:</strong> ${STATUS[a.status].office}</div></div><div class="qr">${fakeQR(a.id)}Scan to track (demo)</div></div>
      <h4>1. Applicant Information</h4><table><tbody>${row("Full name", p.name, "Father's name", p.father)}${row("Mother's name", p.mother, "NID (masked)", maskNid(p.nid))}${row("Mobile", p.mobile, "Email", p.email)}${wide("Address", esc(p.address))}</tbody></table>
      <h4>2. Land Details</h4><table><tbody>${row("Division", l.division, "District", l.district)}${row("Upazila", l.upazila, "Union", l.union)}${row("Mouza", l.mouza, "Khatian", l.khatianType + " " + l.khatianNo)}${row("Dag/Plot no.", l.dag, "Land class", l.landClass)}${row("Area (decimal)", l.area)}</tbody></table>
      <h4>3. Mutation Details</h4><table><tbody>${row("Mutation type", m.type, "Deed number", m.deedNo)}${row("Deed date", m.deedDate, "Previous owner", m.previousOwner)}${wide("Remarks", esc(m.remarks) || "None")}</tbody></table>
      <h4>4. Documents Submitted</h4><table class="docs"><thead><tr><th>No.</th><th>Document</th><th>File</th><th>Size</th><th>Status</th></tr></thead><tbody>${a.docs.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.name)}</td><td>${esc(d.file)}</td><td>${Math.ceil(d.size / 1024)} KB</td><td>Received</td></tr>`).join("")}</tbody></table>
      <h4>5. Fee and Payment</h4><table><tbody>${row("Mutation fee", "Tk " + FEES.mutation.toLocaleString("en-GB"), "Service charge", "Tk " + FEES.service)}${row("Total", "Tk " + total.toLocaleString("en-GB"), "Method", a.method || "Not paid")}${row("Transaction ID", a.txn || "None", "Payment date", fmtDate(a.paidAt))}${wide("Status", a.paid ? '<span class="stamp">PAID</span> &nbsp;<em>Simulated payment, no real money charged.</em>' : "Not paid")}</tbody></table>
      <div class="decl"><strong>Declaration.</strong> I declare that the information and documents given in this application are true and correct to the best of my knowledge. <em>Declared electronically on ${fmtDay(when)}.</em></div>
      <div class="sigs"><div class="sig">Applicant</div><div class="sig">Receiving Officer (Union Land Office)</div><div class="sig">Date and Seal</div></div>
      <div class="track-box"><strong>How to track:</strong> open the e-Namjari Track Application page and enter your Application ID <strong>${a.id}</strong> and the mobile number used in this application.</div>`;
    main.innerHTML = pageHead("Application Copy", "A printable copy of the application, to keep.", [["Track", "track.html?id=" + a.id]]) + printBar(a, bt, bh)
        + paper({ title: "APPLICATION FOR LAND MUTATION (NAMJARI)", body, label: "Applicant's Copy", generated: new Date().toISOString() });
    $("#print").onclick = () => print();
}

// Shows the public tracking page: Application ID and the mobile number must both match.
function track() {
    main.innerHTML = pageHead("Track Application", "Enter the Application ID and the mobile number used in the application.") + `<form class="card narrow" novalidate><div class="field"><label for="tid">Application ID <span class="req" aria-hidden="true">*</span></label><input id="tid" value="${esc(appId)}" placeholder="ENJ-2026-000101" autocomplete="off"><span class="error" id="tid-err"></span></div>
      <div class="field"><label for="tmob">Mobile number <span class="req" aria-hidden="true">*</span></label><input id="tmob" inputmode="numeric" placeholder="01700000000" autocomplete="off"><span class="hint">Demo: 01700000000</span><span class="error" id="tmob-err" aria-live="polite"></span></div><button class="btn" id="go">Track</button></form><div id="result"></div>`;
    // Displays one application's progress.
    function show(a) {
        const note = [...a.history].reverse().find(h => h.status === a.status);
        const sent = a.history.find(h => h.status === "SUBMITTED");
        $("#result").innerHTML = `<div class="card"><h2>${a.id} ${badge(a.status)}</h2>${[["Applicant", a.applicant.name], ["Mutation type", a.mutation.type], ["Mouza", a.land.mouza], ["Submitted", sent ? fmtDate(sent.at) : "Not submitted"], ["Version", a.version || 1], ["Payment status", a.paid ? "Paid (simulated), " + a.txn : "Not paid"]].map(([k, v]) => `<div class="kv"><strong>${k}</strong><span>${esc(v)}</span></div>`).join("")}
        <p style="margin-top:16px"><strong>Currently with: ${STATUS[a.status].office}</strong></p>${stepper(a)}
        <div class="actions"><a class="btn" href="application-copy.html?id=${a.id}">View and Print Application Copy</a>${a.status === "APPROVED" ? `<a class="btn secondary" href="certificate.html?id=${a.id}">Download / Print Certificate</a>` : ""}${a.paid ? `<a class="btn secondary" href="receipt.html?id=${a.id}">Payment Receipt</a>` : ""}</div></div>`
            + (a.status === "RETURNED" ? `<div class="card" role="alert" style="border-left:4px solid #c9561a"><h3>Returned for correction</h3><p><strong>Office remarks:</strong> ${esc(note.remarks)}</p><a class="btn" href="apply.html?id=${a.id}">Edit and Resubmit</a></div>` : "")
            + (a.status === "REJECTED" ? `<div class="card" role="alert" style="border-left:4px solid var(--red-600)"><h3>Application rejected</h3><p><strong>Reason:</strong> ${esc(note.remarks)}</p></div>` : "")
            + (a.status === "APPROVED" ? `<div class="card" style="border-left:4px solid var(--green-500)"><h3>Approved</h3><p>New Khatian number <strong>${esc(a.khatianNew)}</strong>, approved on ${fmtDate(a.approvedAt)}.</p><a class="btn" href="certificate.html?id=${a.id}">Download / Print Certificate</a></div>` : "")
            + `<div class="grid two"><div class="card"><h3>Timeline</h3>${timeline(a)}</div><div class="card"><h3>Documents</h3><ul>${a.docs.map(d => `<li>${esc(d.name)}: ${esc(d.file)}</li>`).join("") || "<li>No documents added yet.</li>"}</ul></div></div>`;
    }
    // Runs on the submit event.
    $("form").onsubmit = e => {
        e.preventDefault();
        const a = verifyTracking($("#tid").value, $("#tmob").value);
        $("#tmob-err").textContent = "";
        $("#tid-err").textContent = "";
        if (!a) {
            $("#result").innerHTML = "";
            $("#tmob-err").textContent = "No application found for these details";
            return;
        }
        markOk(a.id);
        history.replaceState(null, "", "track.html?id=" + a.id);
        show(a);
    };
    if (appId && okList().includes(appId) && getApplication(appId))
        show(getApplication(appId));
}

// Shows the printable certificate.
function certificate() {
    const a = viewAccess(appId);
    if (!a || a.status !== "APPROVED") {
        main.innerHTML = pageHead("Certificate not available", "A certificate is issued only after an application is approved.") + `<div class="card empty"><h3>Certificate not available</h3><p>Track the application to see its status.</p><a class="btn" href="track.html${a ? "?id=" + a.id : ""}">Track Application</a></div>`;
        return;
    }
    const [bt, bh] = backLink(a);
    const officer = [...a.history].reverse().find(h => h.status === "APPROVED").by;
    const l = a.land;
    const rows = [["Application ID", a.id], ["New Khatian number", a.khatianNew], ["Recorded owner", a.applicant.name], ["Father's name", a.applicant.father], ["Mutation type", a.mutation.type], ["Previous owner", a.mutation.previousOwner], ["Deed number and date", a.mutation.deedNo + ", " + a.mutation.deedDate], ["Location", [l.mouza, l.union, l.upazila, l.district, l.division].join(", ")], ["Previous khatian", l.khatianType + " " + l.khatianNo], ["Dag/Plot number", l.dag], ["Land class and area", l.landClass + ", " + l.area + " decimal"], ["Approval date", fmtDate(a.approvedAt)]];
    main.innerHTML = pageHead("Mutation Certificate", "Print this certificate or save it as a PDF.", [["Track", "track.html?id=" + a.id]]) + printBar(a, bt, bh)
        + paper({ cls: "cert", title: "CERTIFICATE OF MUTATION (NAMJARI)", label: "Applicant's Certificate", generated: a.approvedAt, body: `<table><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:24px;flex-wrap:wrap"><div class="qr" style="text-align:center">${fakeQR(a.id, 96)}<div style="font-size:12px;color:#5f6b76">Scan to track (demo)</div></div><div style="text-align:center;border-top:1px solid #1b1f23;padding-top:6px;min-width:220px">${esc(officer)}<br>Approving Officer</div></div>` });
    $("#print").onclick = () => print();
}
({ apply, upload, payment, success, receipt, track, certificate, copy: copyPage })[document.body.dataset.page]();
