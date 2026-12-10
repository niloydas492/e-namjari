/* Union Land Office inbox */

staffPage({
    role: "union", step: "Union Land Office: Verify documents", help: "Open a file, check each document, record field findings, then forward it or return it to the citizen.", title: "Union Land Office Inbox", checklist: true, remarksLabel: "Field verification remarks",
    actions: [
        { label: "Verify and Forward", to: "AC_REVIEW", needsDocs: true, done: "verified and forwarded." },
        { label: "Return to Citizen", to: "RETURNED", cls: "secondary", needsRemarks: true, done: "returned to the citizen." }
    ]
});
