/* Fake seed data and constants. No real personal data anywhere. */
const DB_KEY = "enamjari_db_v2";
const DB_SCHEMA = 3;
const STATUS = {
    DRAFT: { label: "Draft", cls: "b-grey", office: "Citizen" },
    SUBMITTED: { label: "Submitted", cls: "b-amber", office: "Union Land Office" },
    UNION_VERIFICATION: { label: "Pending at Union", cls: "b-amber", office: "Union Land Office" },
    AC_REVIEW: { label: "In Review", cls: "b-blue", office: "AC (Land) Office" },
    OFFICER_DECISION: { label: "Awaiting Decision", cls: "b-blue", office: "Approving Officer" },
    RETURNED: { label: "Returned", cls: "b-orange", office: "Citizen" },
    APPROVED: { label: "Approved", cls: "b-green", office: "Completed" },
    REJECTED: { label: "Rejected", cls: "b-red", office: "Closed" }
};
const ROLES = {
    citizen: { name: "Citizen", user: "Applicant" },
    system: { name: "System", user: "e-Namjari" },
    union: { name: "Union Land Office", user: "Test Union Tahsildar", home: "union/inbox.html", prefix: "UNI" },
    acland: { name: "AC (Land) Office Staff", user: "Test AC Land Staff", home: "ac-land/inbox.html", prefix: "ACL" },
    officer: { name: "Approving Officer", user: "Test Assistant Commissioner (Land)", home: "officer/approval.html", prefix: "OFC" },
    admin: { name: "Main Admin", user: "Test Main Admin", home: "admin/dashboard.html", prefix: "ADM" }
};
/* Roles a person may request on the staff registration form. */
const STAFF_ROLES = { union: "Union Land Office", acland: "AC (Land) Office", officer: "Approving Officer" };
/* Allowed moves: TRANSITIONS[role][currentStatus] */
const TRANSITIONS = {
    citizen: { DRAFT: ["SUBMITTED"], RETURNED: ["SUBMITTED"] },
    system: { SUBMITTED: ["UNION_VERIFICATION"] },
    union: { UNION_VERIFICATION: ["AC_REVIEW", "RETURNED"] },
    acland: { AC_REVIEW: ["OFFICER_DECISION", "UNION_VERIFICATION", "REJECTED"] },
    officer: { OFFICER_DECISION: ["APPROVED", "REJECTED", "AC_REVIEW"] }
};
const FEES = { mutation: 1100, service: 0 };
const TYPES = ["Sale/Purchase", "Inheritance", "Gift", "Partition", "Government lease"];
const KHATIAN_TYPES = ["CS", "SA", "RS", "BS"];
const LAND_CLASSES = ["Agricultural", "Residential", "Commercial", "Pond", "Orchard"];
const BASE_DOCS = ["Deed copy", "Previous khatian (record of rights)", "Land development tax (khajna) receipt", "NID copy", "Passport photo"];
const EXTRA_DOCS = { "Inheritance": ["Heirship certificate"], "Partition": ["Partition deed"], "Government lease": ["Lease order"] };
const STAFF_DOCS = ["NID copy", "Official ID card", "Appointment or posting order", "Passport photo"];

// Lists documents needed for a mutation type.
const requiredDocs = type => BASE_DOCS.concat(EXTRA_DOCS[type] || []);

/* Division > District > Upazila > Union > [Mouza] */
const LOCATIONS = {};
[["Dhaka", "Gazipur", "Narsingdi"], ["Chattogram", "Cumilla", "Feni"], ["Rajshahi", "Bogura", "Pabna"]].forEach(([division, ...districts]) => {
    LOCATIONS[division] = {};
    districts.forEach(d => {
        LOCATIONS[division][d] = {};
        ["Sadar", "Test"].forEach(u => {
            LOCATIONS[division][d][u + " Upazila"] = {
                "Test Union 1": ["Test Mouza", "North Test Mouza"],
                "Test Union 2": ["South Test Mouza", "East Test Mouza"]
            };
        });
    });
});

// Lists fake office names for a staff role, one per district.
function officesFor(role) {
    const label = { union: "Union Land Office", acland: "AC (Land) Office", officer: "Approving Officer" }[role];
    const out = [];
    Object.values(LOCATIONS).forEach(districts => Object.keys(districts).forEach(d => out.push("Test " + label + ", " + d + " Sadar")));
    return out;
}

// Builds a sample document list for a staff request.
const sampleStaffDocs = () => STAFF_DOCS.map(name => ({ name, file: "sample.pdf", size: 98000, type: "application/pdf" }));

// Creates the fake sample data.
function seedDB() {
    const path = ["SUBMITTED", "UNION_VERIFICATION", "AC_REVIEW", "OFFICER_DECISION", "APPROVED"];
    const states = ["UNION_VERIFICATION", "AC_REVIEW", "OFFICER_DECISION", "APPROVED", "RETURNED", "REJECTED", "UNION_VERIFICATION"];
    const actor = { SUBMITTED: "citizen", UNION_VERIFICATION: "system", AC_REVIEW: "union", OFFICER_DECISION: "acland", APPROVED: "officer", RETURNED: "union", REJECTED: "acland" };
    const apps = states.map((status, i) => {
        // Returns a sample date offset by n days.
        const day = n => new Date(Date.UTC(2026, 10, 2 + i * 3 + n, 4)).toISOString();
        let steps = path.slice(0, path.indexOf(status) + 1);
        if (status === "RETURNED")
            steps = ["SUBMITTED", "UNION_VERIFICATION", "RETURNED"];
        if (status === "REJECTED")
            steps = ["SUBMITTED", "UNION_VERIFICATION", "AC_REVIEW", "REJECTED"];
        const type = TYPES[i % TYPES.length];
        const citizen = "Test Citizen 0" + (i % 3 + 1);
        return {
            id: "ENJ-2026-" + String(101 + i).padStart(6, "0"), version: 1, status, createdAt: day(0), paid: true, method: "bKash", paidAt: day(0),
            txn: "TXN" + (48210000 + i), khatianNew: status === "APPROVED" ? "KH-2026-00041" : "", approvedAt: status === "APPROVED" ? day(4) : "",
            applicant: { name: citizen, father: "Test Father", mother: "Test Mother", nid: "0000000000", mobile: "01700000000", email: "test.applicant@example.com", address: "Test Village, Test Upazila" },
            land: { division: "Dhaka", district: "Gazipur", upazila: "Test Upazila", union: "Test Union 1", mouza: "Test Mouza", khatianType: "RS", khatianNo: String(210 + i), dag: String(455 + i), landClass: "Agricultural", area: "5.50" },
            mutation: { type, deedNo: "D-" + (900 + i), deedDate: "2026-09-15", previousOwner: "Test Previous Owner", remarks: "" },
            docs: requiredDocs(type).map(name => ({ name, file: "sample.pdf", size: 120000, type: "application/pdf" })),
            history: steps.map((s, n) => ({
                status: s, rk: actor[s], by: actor[s] === "citizen" ? citizen : ROLES[actor[s]].user, role: ROLES[actor[s]].name, at: day(n),
                remarks: s === "RETURNED" ? "Deed copy is not readable. Please upload a clear scan." : s === "REJECTED" ? "Dag number does not match the record of rights." : ""
            }))
        };
    });
    const req = (n, status, name, role, nid, email, extra) => Object.assign({
        id: "REQ-2026-" + String(n).padStart(4, "0"), status, name, father: "Test Father", dob: "1990-05-10", nid, mobile: "01700000000", email,
        designation: "Test Designation", role, office: "Test " + { union: "Union Land Office", acland: "AC (Land) Office", officer: "Approving Officer" }[role] + ", Gazipur Sadar",
        docs: sampleStaffDocs(), createdAt: new Date(Date.UTC(2026, 10, 20 + n, 5)).toISOString()
    }, extra);
    const requests = [
        req(1, "PENDING_ADMIN", "Test Applicant Staff One", "union", "0000000001", "test.pending1@example.com"),
        req(2, "PENDING_ADMIN", "Test Applicant Staff Two", "acland", "0000000002", "test.pending2@example.com"),
        req(3, "REJECTED", "Test Applicant Staff Three", "officer", "0000000003", "test.rejected@example.com", { remarks: "Posting order is not clear. Please upload a readable copy.", reviewedAt: new Date(Date.UTC(2026, 10, 24, 6)).toISOString(), reviewedBy: "492" })
    ];
    const at = n => new Date(Date.UTC(2026, 10, 22, 4 + n)).toISOString();
    const notifications = [
        { id: "N-1", forRole: "union", appId: "ENJ-2026-000101", message: "New file ENJ-2026-000101 submitted by a citizen", at: at(0), read: false },
        { id: "N-2", forRole: "acland", appId: "ENJ-2026-000102", message: "New file ENJ-2026-000102 arrived from the Union Land Office", at: at(1), read: false },
        { id: "N-3", forRole: "officer", appId: "ENJ-2026-000103", message: "New file ENJ-2026-000103 arrived from the AC (Land) Office", at: at(2), read: false },
        { id: "N-4", forRole: "admin", requestId: "REQ-2026-0001", message: "New staff account request REQ-2026-0001 needs review", at: at(3), read: false },
        { id: "N-5", forRole: "admin", requestId: "REQ-2026-0002", message: "New staff account request REQ-2026-0002 needs review", at: at(4), read: false }
    ];
    const outbox = [
        { id: "O-1", type: "sms", to: "01700000000", subject: "", body: "e-Namjari: Application ENJ-2026-000104 is approved. Khatian KH-2026-00041. Track it with your ID and mobile number.", at: at(5) },
        { id: "O-2", type: "email", to: "test.rejected@example.com", subject: "Your e-Namjari staff request was not approved", body: "Your request REQ-2026-0003 was not approved. Reason: Posting order is not clear. Please upload a readable copy.", at: at(6) }
    ];
    return { schema: DB_SCHEMA, seq: 108, khatianSeq: 42, reqSeq: 4, notifSeq: 6, outSeq: 3, users: seedUsers(), fails: {}, apps, requests, notifications, outbox, adminLog: [] };
}
