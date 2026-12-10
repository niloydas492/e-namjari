/* Approving Officer */
staffPage({
    role: "officer", step: "Approving Officer: Decide on mutation", help: "Read the full history, then approve, reject or return the file. Approval creates the Khatian number and certificate.", title: "Files Awaiting Approval", cards: true, remarksLabel: "Decision remarks",
    actions: [
        { label: "Approve", to: "APPROVED", confirm: "Approve this mutation? A Khatian number and certificate will be generated.", done: "approved. Certificate generated." },
        { label: "Reject", to: "REJECTED", cls: "danger", needsRemarks: true, done: "rejected." },
        { label: "Return to AC Office", to: "AC_REVIEW", cls: "secondary", needsRemarks: true, done: "returned to the AC (Land) Office." }
    ]
});
