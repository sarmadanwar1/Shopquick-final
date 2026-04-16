import { useMemo, useState } from "react";
import { compare } from "../api.js";

// Maps helpers
function encode(str) {
    return encodeURIComponent(String(str || "").trim());
}
function mapsSearchUrl(storeName, postcode) {
    return `https://www.google.com/maps/search/?api=1&query=${encode(`${storeName} near ${postcode}`)}`;
}
function mapsDirectionsUrl(storeName, postcode) {
    return `https://www.google.com/maps/dir/?api=1&origin=${encode(postcode)}&destination=${encode(
        `${storeName} near ${postcode}`
    )}`;
}

// Checkout input helpers
function digitsOnly(s) {
    return String(s || "").replace(/\D/g, "");
}
function formatCardNumber(s) {
    const d = digitsOnly(s).slice(0, 16);
    return d.replace(/(.{4})/g, "$1 ").trim();
}
function formatExpiry(s) {
    const d = digitsOnly(s).slice(0, 4);
    if (d.length <= 2) return d;
    return `${d.slice(0, 2)}/${d.slice(2)}`;
}

// Receipts helpers
function loadReceipts() {
    try {
        const raw = localStorage.getItem("receipts");
        const parsed = JSON.parse(raw || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}
function saveReceipts(arr) {
    localStorage.setItem("receipts", JSON.stringify(arr));
}
function formatDateTime(ts) {
    try {
        return new Date(ts).toLocaleString();
    } catch {
        return "";
    }
}

export default function Dashboard({ token, onLogout }) {
    // Core inputs
    const [postcode, setPostcode] = useState("BD21 1AA");
    const [requestText, setRequestText] = useState("£30 budget, chicken, rice, nappies");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    // Receipts (multiple)
    const [receipts, setReceipts] = useState(() => loadReceipts());
    const [receiptsOpen, setReceiptsOpen] = useState(false);
    const [activeReceipt, setActiveReceipt] = useState(null);

    // New upload (temporary)
    const [uploadFile, setUploadFile] = useState(null);
    const [uploadPreviewUrl, setUploadPreviewUrl] = useState(null);

    // Radius slider
    const DEFAULT_RADIUS = Number(import.meta.env.VITE_RADIUS_MILES || 3);
    const MAX_RADIUS = Number(import.meta.env.VITE_MAX_RADIUS_MILES || 10);
    const [radiusMiles, setRadiusMiles] = useState(DEFAULT_RADIUS);

    // Basket
    const [basketStore, setBasketStore] = useState(null);
    const [qty, setQty] = useState({});

    // Dark mode
    const [darkMode, setDarkMode] = useState(() => localStorage.getItem("theme") === "dark");
    if (darkMode) document.body.classList.add("dark");
    else document.body.classList.remove("dark");
    localStorage.setItem("theme", darkMode ? "dark" : "light");

    // Checkout modals
    const [showCheckout, setShowCheckout] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    // Checkout form
    const [fullName, setFullName] = useState("Mohammed Harris");
    const [email, setEmail] = useState("demo@shopquick.com");
    const [address, setAddress] = useState("Bradford, UK");
    const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
    const [expiry, setExpiry] = useState("12/28");
    const [cvc, setCvc] = useState("123");
    const [payError, setPayError] = useState("");

    const [chat, setChat] = useState([
        { role: "ai", text: "Tell me what you need and your budget (optional). I’ll find the best-value basket near you." },
    ]);

    // Upload receipt (temporary preview)
    function onPickReceipt(e) {
        const file = e.target.files?.[0];
        if (!file) return;

        if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);

        const url = URL.createObjectURL(file);
        setUploadPreviewUrl(url);
        setUploadFile(file);
    }

    function clearUpload() {
        if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
        setUploadPreviewUrl(null);
        setUploadFile(null);
    }

    function saveUploadedReceipt() {
        if (!uploadFile || !uploadPreviewUrl) return;

        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = reader.result;
            if (typeof dataUrl !== "string") return;

            const newReceipt = {
                id: `r_${Date.now()}`,
                name: uploadFile.name || "receipt",
                dataUrl,
                savedAt: Date.now(),
            };

            const next = [newReceipt, ...receipts];
            setReceipts(next);
            saveReceipts(next);

            clearUpload();
            setReceiptsOpen(false); // keep page clean; user can open gallery whenever
        };

        reader.readAsDataURL(uploadFile);
    }

    function deleteReceipt(id) {
        const next = receipts.filter((r) => r.id !== id);
        setReceipts(next);
        saveReceipts(next);
        if (activeReceipt?.id === id) setActiveReceipt(null);
    }

    // Compare
    async function handleCompare() {
        const userMsg = `Postcode: ${postcode}\nRadius: ${radiusMiles} miles\nRequest: ${requestText}`;
        setChat((prev) => [...prev, { role: "user", text: userMsg }]);

        setLoading(true);
        setResult(null);
        setBasketStore(null);
        setQty({});
        setShowCheckout(false);
        setShowSuccess(false);

        try {
            await new Promise((r) => setTimeout(r, 900));
            const data = await compare(token, { postcode, requestText, radiusMiles });
            setResult(data);
            setChat((prev) => [...prev, { role: "ai", text: data.aiMessage }]);
        } catch {
            const errMsg = "We couldn’t complete that search right now. Please try again.";
            setResult({ aiMessage: errMsg, comparison: [] });
            setChat((prev) => [...prev, { role: "ai", text: errMsg }]);
        } finally {
            setLoading(false);
        }
    }

    // Basket
    function selectStore(row) {
        setBasketStore(row);
        const initial = {};
        (row?.lineItems || []).forEach((li) => {
            if (li.price != null) initial[li.item] = 1;
        });
        setQty(initial);
    }

    function dec(item) {
        setQty((prev) => {
            const next = { ...prev };
            const current = Number(next[item] || 1);
            next[item] = Math.max(1, current - 1);
            return next;
        });
    }

    function inc(item) {
        setQty((prev) => {
            const next = { ...prev };
            const current = Number(next[item] || 1);
            next[item] = Math.min(99, current + 1);
            return next;
        });
    }

    function setQtyDirect(item, value) {
        const v = Number(value);
        if (!Number.isFinite(v)) return;
        setQty((prev) => ({ ...prev, [item]: Math.min(99, Math.max(1, Math.floor(v))) }));
    }

    const basketComputed = useMemo(() => {
        if (!basketStore) return null;

        let subtotal = 0;
        const lines = (basketStore.lineItems || []).map((li) => {
            const q = li.price == null ? 0 : Number(qty[li.item] || 1);
            const lineTotal = li.price == null ? null : Number((li.price * q).toFixed(2));
            if (lineTotal != null) subtotal += lineTotal;
            return { ...li, qty: q, lineTotal };
        });

        subtotal = Number(subtotal.toFixed(2));
        return {
            store: basketStore.store,
            distanceMiles: basketStore.distanceMiles ?? null,
            missing: basketStore.missing || [],
            lines,
            subtotal,
        };
    }, [basketStore, qty]);

    // Checkout
    function openCheckout() {
        if (!basketComputed) return;
        setPayError("");
        setShowCheckout(true);
    }
    function closeCheckout() {
        setShowCheckout(false);
        setPayError("");
    }
    function validateCheckout() {
        if (!fullName.trim()) return "Please enter your full name.";
        if (!email.includes("@")) return "Please enter a valid email.";
        if (!address.trim()) return "Please enter an address.";
        if (digitsOnly(cardNumber).length < 16) return "Card number looks too short.";
        if (digitsOnly(expiry).length < 4) return "Expiry must be MM/YY.";
        if (digitsOnly(cvc).length < 3) return "CVC must be 3 digits.";
        return "";
    }
    async function handleBuy() {
        const err = validateCheckout();
        if (err) {
            setPayError(err);
            return;
        }

        setPayError("");
        await new Promise((r) => setTimeout(r, 900));
        setShowCheckout(false);
        setShowSuccess(true);
        setChat((prev) => [...prev, { role: "ai", text: "Order confirmed ✅" }]);
    }

    const modalOpen = showCheckout || showSuccess || receiptsOpen || Boolean(activeReceipt);

    return (
        <>
            <div className={modalOpen ? "pageBlur" : ""}>
                <div className="container">
                    {/* Header */}
                    <div className="topbar">
                        <div className="brand">
                            <div className="logo" aria-hidden="true">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                                    <path
                                        d="M7 18c-.6 0-1 .4-1 1s.4 1 1 1 1-.4 1-1-.4-1-1-1Zm10 0c-.6 0-1 .4-1 1s.4 1 1 1 1-.4 1-1-.4-1-1-1Z"
                                        stroke="white"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                    />
                                    <path
                                        d="M3 4h2l2.2 10.5a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L22 7H6"
                                        stroke="white"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                            </div>
                            <div>
                                <h1>ShopQuick</h1>
                                <p>Smart grocery savings assistant</p>
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            <button className="btn btn-ghost" style={{ width: "auto" }} onClick={() => setReceiptsOpen(true)}>
                                Receipts ({receipts.length})
                            </button>

                            <button className="themeToggle" onClick={() => setDarkMode((v) => !v)} title="Toggle dark mode">
                                {darkMode ? "🌙 Dark" : "☀️ Light"}
                            </button>

                            <button className="btn btn-ghost" onClick={onLogout}>
                                Logout
                            </button>
                        </div>
                    </div>

                    {/* Inputs + Chat */}
                    <div className="grid">
                        <div className="card">
                            <h3>Build your list</h3>
                            <div className="subtle">Add a postcode, choose a radius, then enter items (comma-separated).</div>

                            <label className="label">Postcode</label>
                            <input className="input" value={postcode} onChange={(e) => setPostcode(e.target.value)} />

                            <label className="label">
                                Search radius: <b>{radiusMiles}</b> miles
                            </label>
                            <input
                                className="input"
                                type="range"
                                min={1}
                                max={MAX_RADIUS}
                                value={radiusMiles}
                                onChange={(e) => setRadiusMiles(Number(e.target.value))}
                            />
                            <div className="subtle" style={{ marginTop: 6 }}>
                                Max radius: {MAX_RADIUS} miles
                            </div>

                            <label className="label">Shopping request</label>
                            <textarea className="textarea" value={requestText} onChange={(e) => setRequestText(e.target.value)} rows={5} />

                            <button className="btn btn-primary" onClick={handleCompare} style={{ marginTop: 12 }}>
                                Find best basket
                            </button>

                            <div style={{ marginTop: 10 }} className="subtle">
                                Searching within <b>{radiusMiles}</b> miles of <b>{postcode}</b>
                            </div>
                        </div>

                        <div className="card">
                            <h3>Assistant</h3>

                            <div className="chatBox">
                                {chat.map((m, idx) => (
                                    <div key={idx} className={`bubble ${m.role}`}>
                                        {m.text}
                                    </div>
                                ))}
                                {loading && <div className="bubble ai">Searching stores…</div>}
                            </div>
                        </div>
                    </div>

                    {/* Store comparison */}
                    {result?.comparison && result.comparison.length > 0 && (
                        <div className="card" style={{ marginTop: 16 }}>
                            <h3>Store comparison</h3>

                            <div className="tableWrap">
                                <table>
                                    <thead>
                                    <tr>
                                        <th>Store</th>
                                        <th className="right">Total</th>
                                        <th className="right">Diff vs Best</th>
                                        <th className="right">Distance</th>
                                        <th>Map</th>
                                        <th>Basket</th>
                                        <th>Missing</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {result.comparison.map((row) => (
                                        <tr key={row.store} className={row.diff === 0 ? "rowCheapest" : ""}>
                                            <td>
                                                {row.store}
                                                {row.diff === 0 ? <span className="badge" style={{ marginLeft: 8 }}>Best</span> : null}
                                            </td>
                                            <td className="right">£{row.total.toFixed(2)}</td>
                                            <td className="right">{row.diff === 0 ? "£0.00" : `+£${row.diff.toFixed(2)}`}</td>
                                            <td className="right">{row.distanceMiles != null ? `${row.distanceMiles} mi` : "-"}</td>
                                            <td>
                                                <a href={mapsSearchUrl(row.store, postcode)} target="_blank" rel="noreferrer">View</a>
                                                <span style={{ margin: "0 8px", opacity: 0.5 }}>|</span>
                                                <a href={mapsDirectionsUrl(row.store, postcode)} target="_blank" rel="noreferrer">Directions</a>
                                            </td>
                                            <td>
                                                <button className="btn btn-ghost" style={{ width: "auto" }} onClick={() => selectStore(row)}>
                                                    Select
                                                </button>
                                            </td>
                                            <td>{row.missing?.length ? row.missing.join(", ") : "-"}</td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Basket w/ quantities */}
                    {basketComputed && (
                        <div className="card" style={{ marginTop: 16 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                                <div>
                                    <h3 style={{ margin: 0 }}>Your basket</h3>
                                    <div className="subtle" style={{ marginTop: 4 }}>
                                        Store: <b>{basketComputed.store}</b>{" "}
                                        {basketComputed.distanceMiles != null ? `(${basketComputed.distanceMiles} mi)` : ""} •
                                        Subtotal: <b>£{basketComputed.subtotal.toFixed(2)}</b>
                                    </div>
                                </div>

                                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                                    <button className="btn btn-primary" style={{ width: "auto" }} onClick={openCheckout}>
                                        Checkout
                                    </button>
                                    <button
                                        className="btn btn-ghost"
                                        onClick={() => {
                                            setBasketStore(null);
                                            setQty({});
                                        }}
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>

                            <div className="tableWrap" style={{ marginTop: 12 }}>
                                <table>
                                    <thead>
                                    <tr>
                                        <th>Item</th>
                                        <th className="right">Unit</th>
                                        <th className="right">Qty</th>
                                        <th className="right">Line total</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {basketComputed.lines.map((li) => {
                                        const disabled = li.price == null;
                                        return (
                                            <tr key={li.item}>
                                                <td>{li.item}</td>
                                                <td className="right">{disabled ? "N/A" : `£${li.price.toFixed(2)}`}</td>
                                                <td className="right">
                                                    {disabled ? (
                                                        "-"
                                                    ) : (
                                                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                                                            <button
                                                                className="btn btn-ghost"
                                                                style={{ padding: "6px 10px", width: "auto" }}
                                                                onClick={() => dec(li.item)}
                                                            >
                                                                −
                                                            </button>

                                                            <input
                                                                className="input"
                                                                style={{ width: 72, padding: "8px 10px", textAlign: "center" }}
                                                                value={li.qty}
                                                                onChange={(e) => setQtyDirect(li.item, e.target.value)}
                                                            />

                                                            <button
                                                                className="btn btn-ghost"
                                                                style={{ padding: "6px 10px", width: "auto" }}
                                                                onClick={() => inc(li.item)}
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="right">{li.lineTotal == null ? "-" : `£${li.lineTotal.toFixed(2)}`}</td>
                                            </tr>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Basket breakdown */}
                    {result?.comparison && result.comparison.length > 0 && (
                        <div className="card" style={{ marginTop: 16 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                <h3 style={{ margin: 0 }}>Basket breakdown</h3>
                                <span className="badge">Details</span>
                            </div>

                            <div className="breakGrid" style={{ marginTop: 12 }}>
                                {result.comparison.map((store) => (
                                    <div key={store.store} className="storeCard">
                                        <div className="storeHead">
                                            <b>
                                                {store.store} {store.distanceMiles != null ? `(${store.distanceMiles} mi)` : ""}
                                            </b>
                                            <b>£{store.total.toFixed(2)}</b>
                                        </div>

                                        <div style={{ marginTop: 6 }}>
                                            <a
                                                href={mapsSearchUrl(store.store, postcode)}
                                                target="_blank"
                                                rel="noreferrer"
                                                style={{ fontWeight: 600, fontSize: 12 }}
                                            >
                                                View on Google Maps
                                            </a>
                                        </div>

                                        <div style={{ marginTop: 8 }}>
                                            {store.lineItems?.map((li) => (
                                                <div key={li.item} className="kv">
                                                    <span>{li.item}</span>
                                                    <span>{li.price == null ? "N/A" : `£${li.price.toFixed(2)}`}</span>
                                                </div>
                                            ))}
                                        </div>

                                        {store.missing?.length > 0 && <div className="missing">Missing: {store.missing.join(", ")}</div>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Receipts gallery modal */}
            {receiptsOpen && (
                <div className="modalOverlay" onMouseDown={() => { setReceiptsOpen(false); clearUpload(); }}>
                    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="modalHeader">
                            <div>
                                <div className="modalTitle">Receipts</div>
                                <div className="subtle">{receipts.length} saved</div>
                            </div>
                            <button className="btn btn-ghost" style={{ width: "auto" }} onClick={() => { setReceiptsOpen(false); clearUpload(); }}>
                                ✕
                            </button>
                        </div>

                        {/* Upload area inside the receipts modal (saves main page space) */}
                        <div className="card" style={{ boxShadow: "none", marginBottom: 12 }}>
                            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                                <label className="btn btn-ghost" style={{ width: "auto" }}>
                                    Upload receipt
                                    <input type="file" accept="image/*" onChange={onPickReceipt} style={{ display: "none" }} />
                                </label>

                                {uploadPreviewUrl && (
                                    <>
                                        <button className="btn btn-ghost" style={{ width: "auto" }} onClick={saveUploadedReceipt}>
                                            Save
                                        </button>
                                        <button className="btn btn-ghost" style={{ width: "auto" }} onClick={clearUpload}>
                                            Cancel
                                        </button>
                                    </>
                                )}
                            </div>

                            {uploadPreviewUrl && (
                                <img
                                    src={uploadPreviewUrl}
                                    alt="Receipt preview"
                                    style={{
                                        width: "100%",
                                        maxHeight: 320,
                                        objectFit: "contain",
                                        borderRadius: 16,
                                        border: "1px solid var(--border)",
                                        marginTop: 12,
                                    }}
                                />
                            )}
                        </div>

                        {/* Receipts list */}
                        <div className="tableWrap">
                            <table>
                                <thead>
                                <tr>
                                    <th>Receipt</th>
                                    <th>Saved</th>
                                    <th className="right">Actions</th>
                                </tr>
                                </thead>
                                <tbody>
                                {receipts.length === 0 ? (
                                    <tr>
                                        <td colSpan={3} className="subtle" style={{ padding: 14 }}>
                                            No receipts saved yet.
                                        </td>
                                    </tr>
                                ) : (
                                    receipts.map((r) => (
                                        <tr key={r.id}>
                                            <td>{r.name}</td>
                                            <td className="subtle">{formatDateTime(r.savedAt)}</td>
                                            <td className="right">
                                                <button
                                                    className="btn btn-ghost"
                                                    style={{ width: "auto", padding: "6px 10px", borderRadius: 12, marginRight: 8 }}
                                                    onClick={() => setActiveReceipt(r)}
                                                >
                                                    View
                                                </button>
                                                <button
                                                    className="btn btn-ghost"
                                                    style={{ width: "auto", padding: "6px 10px", borderRadius: 12 }}
                                                    onClick={() => deleteReceipt(r.id)}
                                                >
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                                </tbody>
                            </table>
                        </div>

                        <div className="subtle" style={{ marginTop: 10 }}>
                            Receipts are stored on this device for quick access.
                        </div>
                    </div>
                </div>
            )}


            {activeReceipt && (
                <div className="modalOverlay" onMouseDown={() => setActiveReceipt(null)}>
                    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="modalHeader">
                            <div>
                                <div className="modalTitle">Receipt</div>
                                <div className="subtle">{activeReceipt.name}</div>
                            </div>
                            <button className="btn btn-ghost" style={{ width: "auto" }} onClick={() => setActiveReceipt(null)}>
                                ✕
                            </button>
                        </div>

                        <img
                            src={activeReceipt.dataUrl}
                            alt="Saved receipt"
                            style={{
                                width: "100%",
                                maxHeight: 520,
                                objectFit: "contain",
                                borderRadius: 16,
                                border: "1px solid var(--border)",
                            }}
                        />
                    </div>
                </div>
            )}


            {showCheckout && basketComputed && (
                <div className="modalOverlay" onMouseDown={closeCheckout}>
                    <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="modalHeader">
                            <div>
                                <div className="modalTitle">Checkout</div>
                                <div className="subtle">
                                    Store: <b>{basketComputed.store}</b>{" "}
                                    {basketComputed.distanceMiles != null ? `(${basketComputed.distanceMiles} mi)` : ""} • Subtotal:{" "}
                                    <b>£{basketComputed.subtotal.toFixed(2)}</b>
                                </div>
                            </div>
                            <button className="btn btn-ghost" onClick={closeCheckout} style={{ width: "auto" }}>
                                ✕
                            </button>
                        </div>

                        <div className="modalGrid">
                            <div>
                                <h3 style={{ marginTop: 0 }}>Your details</h3>

                                <label className="label">Full name</label>
                                <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />

                                <label className="label">Email</label>
                                <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />

                                <label className="label">Address</label>
                                <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
                            </div>

                            <div>
                                <h3 style={{ marginTop: 0 }}>Payment</h3>

                                <label className="label">Card number</label>
                                <input
                                    className="input"
                                    value={cardNumber}
                                    onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                                    placeholder="1234 5678 9012 3456"
                                />

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                    <div>
                                        <label className="label">Expiry</label>
                                        <input className="input" value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} placeholder="MM/YY" />
                                    </div>
                                    <div>
                                        <label className="label">CVC</label>
                                        <input className="input" value={cvc} onChange={(e) => setCvc(digitsOnly(e.target.value).slice(0, 3))} placeholder="123" />
                                    </div>
                                </div>

                                {payError && <div className="error" style={{ marginTop: 10 }}>{payError}</div>}

                                <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={handleBuy}>
                                    Place order — £{basketComputed.subtotal.toFixed(2)}
                                </button>

                                <div className="subtle" style={{ marginTop: 8 }}>
                                    Payments are currently unavailable.
                                </div>
                            </div>
                        </div>

                        <div className="modalFooter">
                            <div className="subtle">
                                Postcode: <b>{postcode}</b> • Radius: <b>{radiusMiles} miles</b>
                            </div>
                            <div className="badge">Subtotal: £{basketComputed.subtotal.toFixed(2)}</div>
                        </div>
                    </div>
                </div>
            )}


            {showSuccess && (
                <div className="modalOverlay" onMouseDown={() => setShowSuccess(false)}>
                    <div className="successModal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="tickCircle" aria-hidden="true">✓</div>
                        <div className="modalTitle" style={{ marginTop: 10 }}>Purchase complete</div>
                        <div className="subtle" style={{ textAlign: "center", marginTop: 6 }}>
                            Thanks — your order has been confirmed.
                        </div>

                        <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => setShowSuccess(false)}>
                            Done
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}