/* AC (Land) Office staff inbox */
staffPage({
    role: "acland", step: "AC (Land) Office: Review file", help: "Read the union remarks, then forward the file, send it back to the union office or reject it.", title: "AC (Land) Office Inbox", remarksLabel: "Office remarks",
    actions: [
        { label: "Forward to Officer", to: "OFFICER_DECISION", done: "forwarded to the officer." },
        { label: "Return to Union Office", to: "UNION_VERIFICATION", cls: "secondary", needsRemarks: true, done: "returned to the Union Office." },
        { label: "Reject", to: "REJECTED", cls: "danger", needsRemarks: true, done: "rejected." }
    ]
});
