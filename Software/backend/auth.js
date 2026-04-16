import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

// Spare demo account (always works)
const DEMO_USER = {
    id: "u_demo",
    email: process.env.DEMO_EMAIL || "demo@shopquick.com",
    password: process.env.DEMO_PASSWORD || "Password123!",
    name: process.env.DEMO_NAME || "Demo User",
};

// Where we store users (file-based, not a DB)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const USERS_PATH = path.join(__dirname, "users.json");

function readUsers() {
    try {
        const raw = fs.readFileSync(USERS_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeUsers(users) {
    fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), "utf-8");
}

function makeToken(user) {
    return jwt.sign({ sub: user.id, email: user.email, name: user.name }, JWT_SECRET, {
        expiresIn: "1h",
    });
}

/**
 * Signup: saves a new user to users.json (no database).
 * Returns { token, user } like login does.
 */
export function signup(name, email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(name || "").trim();

    if (!cleanName) return { error: "Name is required." };
    if (!cleanEmail.includes("@")) return { error: "Valid email is required." };
    if (String(password || "").length < 6) return { error: "Password must be at least 6 characters." };

    // Demo email is reserved as a fallback account
    if (cleanEmail === DEMO_USER.email.toLowerCase()) {
        return { error: "This email is reserved for the demo account." };
    }

    const users = readUsers();

    const exists = users.some((u) => String(u.email).toLowerCase() === cleanEmail);
    if (exists) return { error: "Email already exists. Try logging in." };

    const newUser = {
        id: `u_${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        password: String(password), // demo only (real apps hash passwords)
    };

    users.push(newUser);
    writeUsers(users);

    const token = makeToken(newUser);
    return { token, user: { id: newUser.id, name: newUser.name, email: newUser.email } };
}

/**
 * Login: checks demo user OR users.json.
 * Returns { token, user } if valid, otherwise null.
 */
export function login(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const pass = String(password || "");

    // Demo always works
    if (cleanEmail === DEMO_USER.email.toLowerCase() && pass === DEMO_USER.password) {
        const token = makeToken(DEMO_USER);
        return { token, user: { id: DEMO_USER.id, name: DEMO_USER.name, email: DEMO_USER.email } };
    }

    // File users
    const users = readUsers();
    const found = users.find((u) => String(u.email).toLowerCase() === cleanEmail);

    if (!found) return null;
    if (String(found.password) !== pass) return null;

    const token = makeToken(found);
    return { token, user: { id: found.id, name: found.name, email: found.email } };
}

export function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) return res.status(401).json({ message: "Missing token" });

    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch {
        return res.status(401).json({ message: "Invalid/expired token" });
    }
}