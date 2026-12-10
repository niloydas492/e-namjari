/* Staff session, login, password rules and route guards. Demo only: a real system must authenticate on a server. */
const SESSION_KEY = "enj_session";

// Demo-only hash (FNV-1a). A real system needs a salted, slow password hash (for example Argon2 or bcrypt) on a server.
function hashPassword(text) {
    let h = 2166136261;
    for (const c of text) {
        h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    }
    return h.toString(16);
}

// Creates the demo staff accounts and the seeded Main Admin.
function seedUsers() {
    const user = (username, password, role, email) => ({ username, hash: hashPassword(password), role, name: ROLES[role].user, office: "Test " + ROLES[role].name + ", Gazipur Sadar", email, mobile: "01700000000", active: true, mustChange: false });
    const admin = user("492", "492", "admin", "test.admin@example.com");
    admin.office = "Test Head Office, Dhaka";
    /* Demo credential for university presentation only. A real system never hardcodes an admin password; the first admin is created during deployment, forced to change the password and protected by 2-factor authentication.
       The password-strength rule is skipped here at seed time only. Change Password enforces the full rules. */
    return [admin, user("UNI-1001", "Union@1234", "union", "test.union@example.com"), user("ACL-2001", "AcLand@1234", "acland", "test.acland@example.com"), user("OFC-3001", "Officer@1234", "officer", "test.officer@example.com")];
}

// Returns the logged-in user if the account is still active.
function getSession() {
    try {
        const s = JSON.parse(sessionStorage.getItem(SESSION_KEY));
        return s && getDB().users.find(u => u.username === s.username && u.active) || null;
    } catch (e) {
        return null;
    }
}

// Checks credentials and locks a username for 60 seconds after five failures.
function login(username, password) {
    const db = getDB();
    const key = username.trim().toUpperCase();
    const fail = db.fails[key] || { count: 0, until: 0 };
    if (fail.until > Date.now()) {
        return { ok: false, until: fail.until };
    }
    const user = db.users.find(u => u.username.toUpperCase() === key && u.active && u.hash === hashPassword(password));
    if (user) {
        delete db.fails[key];
        // A staff login must not inherit citizen access left in this tab.
        sessionStorage.removeItem(OK_KEY);
        sessionStorage.removeItem(CUR_KEY);
        saveDB(db);
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ username: user.username }));
        return { ok: true, user };
    }
    fail.count++;
    if (fail.count >= 5) {
        fail.count = 0;
        fail.until = Date.now() + 60000;
    }
    db.fails[key] = fail;
    saveDB(db);
    return { ok: false, until: fail.until > Date.now() ? fail.until : 0 };
}

// Ends the session.
function logout() {
    sessionStorage.removeItem(SESSION_KEY);
}

// Redirects to the login page unless the session has the required role and no pending password change.
function requireRole(role) {
    const user = getSession();
    if (user && user.mustChange) {
        location.replace(ROOT + "auth/change-password.html");
        return null;
    }
    if (user && user.role === role) {
        return user;
    }
    location.replace(ROOT + "auth/login.html?denied=1");
    return null;
}

// Lists the password rules with a pass or fail flag for each.
function passwordChecks(pw) {
    return [
        [pw.length >= 8, "At least 8 characters"],
        [/[A-Z]/.test(pw), "One uppercase letter"],
        [/[a-z]/.test(pw), "One lowercase letter"],
        [/\d/.test(pw), "One digit"],
        [/[^A-Za-z0-9]/.test(pw), "One symbol"]
    ];
}

// Makes a random temporary password with upper, lower, digit and symbol (10 characters).
function tempPassword() {
    const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%&*?"];
    // Picks a random number below n.
    const rnd = n => {
        const a = new Uint32Array(1);
        (window.crypto || window.msCrypto).getRandomValues(a);
        return a[0] % n;
    };
    const chars = sets.map(s => s[rnd(s.length)]);
    const all = sets.join("");
    while (chars.length < 10) {
        chars.push(all[rnd(all.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join("");
}

// Makes the next unique username for a role, such as UNI-1002.
function nextUsername(db, role) {
    const prefix = ROLES[role].prefix;
    const nums = db.users.filter(u => u.username.startsWith(prefix + "-")).map(u => Number(u.username.split("-")[1]) || 0);
    return prefix + "-" + String(Math.max(prefix === "ADM" ? 4000 : 1000 * (["UNI", "ACL", "OFC"].indexOf(prefix) + 1), ...nums) + 1).padStart(4, "0");
}
