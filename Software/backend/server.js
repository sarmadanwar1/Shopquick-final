import "dotenv/config";

import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { login, signup, requireAuth } from "./auth.js";

const app = express();

const PORT = Number(process.env.PORT || 5001);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

const DEFAULT_RADIUS = Number(process.env.RADIUS_MILES || 3);
const MAX_RADIUS = Number(process.env.MAX_RADIUS_MILES || 10);
const DRIVE_FACTOR = Number(process.env.DRIVE_FACTOR || 1.25);

app.use(cors({ origin: FRONTEND_ORIGIN }));
app.use(express.json());

app.get("/", (req, res) => res.send("ShopQuick backend is running ✅"));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prices = JSON.parse(
    fs.readFileSync(path.join(__dirname, "prices.json"), "utf-8")
);

function parseBudget(text) {
    const m = text.match(/£\s*(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : null;
}

function parseItems(text) {
    return text
        .toLowerCase()
        .replace(/£\s*\d+(?:\.\d+)?/g, "")
        .replace(/budget/g, "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

function normalizePostcode(pc) {
    return String(pc || "").trim().toUpperCase().replace(/\s+/g, "");
}

function haversineMiles(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 3958.7613;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const postcodeCache = new Map();

async function getLatLngForPostcode(postcode) {
    const pc = normalizePostcode(postcode);
    if (!pc) return null;
    if (postcodeCache.has(pc)) return postcodeCache.get(pc);

    const url = `https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
        postcodeCache.set(pc, null);
        return null;
    }

    const data = await resp.json();
    const lat = data?.result?.latitude;
    const lon = data?.result?.longitude;
    const result = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;

    postcodeCache.set(pc, result);
    return result;
}

// Bradford demo store points (approx)
const storeLocations = {
    Aldi: { lat: 53.7955, lon: -1.7590 },
    Lidl: { lat: 53.7888, lon: -1.7505 },
    Asda: { lat: 53.7782, lon: -1.7668 },
    Tesco: { lat: 53.8070, lon: -1.7715 },
};

// --- Auth routes ---
app.post("/auth/signup", (req, res) => {
    const { name, email, password } = req.body || {};
    const out = signup(name, email, password);
    if (out?.error) return res.status(400).json({ message: out.error });
    res.json(out);
});

app.post("/auth/login", (req, res) => {
    const { email, password } = req.body || {};
    const result = login(email, password);
    if (!result) return res.status(401).json({ message: "Invalid credentials" });
    res.json(result);
});

app.get("/me", requireAuth, (req, res) => {
    res.json({ ok: true, user: req.user });
});

// --- Compare ---
app.post("/compare", requireAuth, async (req, res) => {
    const { postcode, requestText, radiusMiles } = req.body || {};

    const requestedRadius =
        typeof radiusMiles === "number" ? radiusMiles : Number(radiusMiles);

    const radius =
        Number.isFinite(requestedRadius)
            ? Math.min(Math.max(requestedRadius, 1), MAX_RADIUS)
            : DEFAULT_RADIUS;

    const budget = parseBudget(requestText || "");
    const items = parseItems(requestText || "");

    let userLatLng = null;
    try {
        userLatLng = await getLatLngForPostcode(postcode);
    } catch {
        userLatLng = null;
    }

    const rows = Object.entries(prices).map(([store, storePrices]) => {
        let missing = [];
        let total = 0;

        const lineItems = items.map((item) => {
            const price = storePrices[item];
            if (price == null) {
                missing.push(item);
                return { item, price: null };
            }
            total += price;
            return { item, price: round2(price) };
        });

        let distanceMiles = null;
        if (userLatLng && storeLocations[store]) {
            const s = storeLocations[store];
            const straight = haversineMiles(userLatLng.lat, userLatLng.lon, s.lat, s.lon);
            distanceMiles = round2(straight * DRIVE_FACTOR);
        }

        return { store, total: round2(total), missing, lineItems, distanceMiles };
    });

    const canFilterByDistance = rows.every((r) => typeof r.distanceMiles === "number");
    const withinRadius = canFilterByDistance ? rows.filter((r) => r.distanceMiles <= radius) : rows;

    if (canFilterByDistance && withinRadius.length === 0) {
        return res.json({
            postcode,
            budget,
            items,
            radiusMiles: radius,
            maxRadiusMiles: MAX_RADIUS,
            aiMessage:
                `Searching within ${radius} miles of ${postcode || "your area"}...\n` +
                `No stores found within ${radius} miles. Try increasing the radius.`,
            cheapest: null,
            second: null,
            comparison: [],
        });
    }

    withinRadius.sort((a, b) => a.total - b.total);
    const cheapest = withinRadius[0];
    const second = withinRadius[1] || null;

    const underOver = budget == null ? null : round2(budget - cheapest.total);

    const budgetMessage =
        budget == null
            ? ""
            : underOver >= 0
                ? `You are £${underOver.toFixed(2)} under budget.`
                : `You are £${Math.abs(underOver).toFixed(2)} over budget.`;

    const cheapestDistanceText =
        typeof cheapest.distanceMiles === "number" ? ` (${cheapest.distanceMiles} miles)` : "";

    const secondDistanceText =
        second && typeof second.distanceMiles === "number" ? ` (${second.distanceMiles} miles)` : "";

    const aiMessage =
        `Searching within ${radius} miles of ${postcode || "your area"}...\n` +
        `Cheapest basket is £${cheapest.total.toFixed(2)} at ${cheapest.store}${cheapestDistanceText}. ` +
        (second ? `Second best is ${second.store} at £${second.total.toFixed(2)}${secondDistanceText}. ` : "") +
        (userLatLng ? "" : "Postcode lookup unavailable — distances are hidden. ") +
        budgetMessage;

    const cheapestTotal = cheapest.total;
    const comparison = withinRadius.map((r) => ({
        store: r.store,
        total: r.total,
        diff: round2(r.total - cheapestTotal),
        missing: r.missing,
        lineItems: r.lineItems,
        distanceMiles: r.distanceMiles,
    }));

    res.json({
        postcode,
        budget,
        items,
        radiusMiles: radius,
        maxRadiusMiles: MAX_RADIUS,
        aiMessage,
        cheapest,
        second,
        comparison,
    });
});

app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));