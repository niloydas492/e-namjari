# e-Namjari: Online Land Mutation Service

A prototype of Bangladesh's online land mutation (Namjari) service for CSE 315, Group 5.
Plain HTML5, CSS3 and vanilla JavaScript. Times New Roman only. No frameworks, CDN, external fonts or images.

## Features
- **Public citizen flow (no login):** apply, upload documents, simulated payment, success page with the Application ID, then track with Application ID + mobile number.
- **Printable family:** Application Copy, Payment Receipt and Mutation Certificate share one A4 paper style (double frame, emblem, watermark). Application Copy prints on one page.
- **Returned files:** the citizen edits and resubmits after the ID + mobile check; the application version increases by 1.
- **Staff inboxes** for Union Land Office, AC (Land) Office and Approving Officer, with office locking (Needs my action, Handled by my office, Upcoming (locked)).
- **Staff registration** with four documents, status check page, and Main Admin approval that creates the account.
- **Login upgrades:** 5 wrong attempts lock a username for 60 seconds; first login forces a password change; inactive accounts are blocked.
- **Main Admin dashboard:** staff requests, staff accounts (activate, deactivate, reset password, add admin), read-only application monitor, activity log. Admin cannot approve or reject applications.
- **Notifications and Demo Outbox:** header bell for each role; simulated email and SMS listed in `outbox.html`.

## How to run
Unzip and double-click `index.html`. No server or installation is needed. Use one browser for the whole demo.
**Reset Demo Data** (footer) restores all samples and clears the session.

## Deploy
**Netlify:** open https://app.netlify.com/drop and drag the `e-namjari` folder onto the page.
**Vercel:** push the folder to GitHub, import it in Vercel, set Framework Preset to Other, leave the build command empty, Deploy.
**GitHub Pages:** upload the folder contents so `index.html` is at the root, then Settings > Pages > Deploy from a branch (`main`, `/ (root)`).

## Demo accounts (prototype only)
| Role | Username | Password |
|---|---|---|
| Main Admin | 492 | 492 |
| Union Land Office | UNI-1001 | Union@1234 |
| AC (Land) Office | ACL-2001 | AcLand@1234 |
| Approving Officer | OFC-3001 | Officer@1234 |

Citizen tracking: every seeded application uses mobile `01700000000`. Payment OTP: `123456`.
Fake NIDs and emails already used by seeded requests/accounts (so they trigger the duplicate check): `0000000001`, `0000000002` (pending), `test.pending1@example.com`, `test.pending2@example.com`, and the demo staff emails `test.union@example.com`, `test.acland@example.com`, `test.officer@example.com`, `test.admin@example.com`. Use new values such as `0000000010` and `new.staff@example.com` to register.

## Demo walkthrough
1. Citizen applies (no login), uploads documents and pays (01700000000, OTP 123456).
2. On the success page, open and print the Application Copy (choose Save as PDF).
3. Register as Staff with four documents.
4. Log in as admin 492 / 492, tick all four documents and approve.
5. Open Demo Outbox: copy the temporary password (email) and username (SMS).
6. Staff logs in, changes the password, reaches the inbox.
7. File moves office by office: Union, AC (Land), Approving Officer.
8. Citizen tracks with ID + mobile, then prints the certificate.

## Folder structure
    e-namjari/
    ├── index.html
    ├── outbox.html
    ├── css/style.css
    ├── js/        data.js, auth.js, app.js, citizen.js, authpages.js, admin.js, union.js, acland.js, officer.js
    ├── citizen/   apply, upload, payment, success, receipt, track, certificate, application-copy (.html)
    ├── auth/      login, register-staff, status, change-password (.html)
    ├── admin/dashboard.html
    ├── union/inbox.html
    ├── ac-land/inbox.html
    ├── officer/approval.html
    ├── assets/    (empty: all graphics are inline SVG)
    └── README.md

## Recent changes (Stage 2)
Removed the citizen dashboard, role switcher, language toggle and Save as Draft. Added the public citizen flow, printable documents, staff registration and approval, forced password change, Main Admin dashboard, notifications and outbox, and a new design system. Storage layout moved to schema 3 (same key `enamjari_db_v2`; older data is re-seeded automatically).

## Known limitations
- Prototype only: no backend, real login or security. All checks run in the browser and can be bypassed. The demo hash is not a real password hash.
- The admin password `492` is a demo credential for a university presentation. A real system never hardcodes one.
- Data stays in one browser. Uploaded files are not stored, only name, size and type.
- Payment, OTP, email and SMS are simulated. The QR pattern is decorative and encodes nothing.
- Staff emails in the Demo Outbox show temporary passwords on purpose, to demonstrate the two-channel delivery.

## Notice
All data is fake. Do not enter real personal or payment details. This is not a government website and nothing here has legal value.
