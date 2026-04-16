import { useMemo, useState } from "react";
import { compare } from "../api.js";

// --- Google Maps helpers (no API key needed) ---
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

export default function Dashboard({ token, onLogout }) {
    const [postcode, setPostcode] = useState("BD21 1AA");
    const [requestText, setRequestText] = useState("£30 budget, chicken, rice, nappies");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    const DEFAULT_RADIUS = Number(import.meta.env.VITE_RADIUS_MILES || 3);
    const MAX_RADIUS = Number(import.meta.env.VITE_MAX_RADIUS_MILES || 10);
    const [radiusMiles, setRadiusMiles] = useState(DEFAULT_RADIUS);

    // Basket: stores the selected store object from result.comparison
    const [basketStore, setBasketStore] = useState(null);

    const [chat, setChat] = useState([
        {
            role: "ai",
            text: "Hi! Enter your postcode, set your radius, and tell me what you need. I’ll find the cheapest basket.",
        },
    ]);

    async function handleCompare() {
        const userMsg = `Postcode: ${postcode}\nRadius: ${radiusMiles} miles\nRequest: ${requestText}`;
        setChat((prev) => [...prev, { role: "user", text: userMsg }]);

        setLoading(true);
        setResult(null);
        setBasketStore(null); // reset basket on new search (keeps things simple)

        try {
            await new Promise((r) => setTimeout(r, 900));
            const data = await compare(token, { postcode, requestText, radiusMiles });
            setResult(data);
            setChat((prev) => [...prev, { role: "ai", text: data.aiMessage }]);
        } catch {
            const errMsg = "Something went wrong calling the backend. Is it running on :5001?";
            setResult({ aiMessage: errMsg, comparison: [] });
            setChat((prev) => [...prev, { role: "ai", text: errMsg }]);
        } finally {
            setLoading(false);
        }
    }

    const basketSummary = useMemo(() => {
        if (!basketStore) return "";
        const lines = [];
        lines.push(`ShopQuick Basket`);
        lines.push(`Store: ${basketStore.store}${basketStore.distanceMiles != null ? ` (${basketStore.distanceMiles} mi)` : ""}`);
        lines.push(`Postcode: ${postcode}`);
        lines.push(`Radius: ${radiusMiles} miles`);
        lines.push(`Total: £${basketStore.total.toFixed(2)}`);
        lines.push(``);
        lines.push(`Items:`);
        (basketStore.lineItems || []).forEach((li) => {
            const priceText = li.price == null ? "N/A" : `£${li.price.toFixed(2)}`;
            lines.push(`- ${li.item}: ${priceText}`);
        });
        if (basketStore.missing?.length) {
            lines.push(``);
            lines.push(`Missing: ${basketStore.missing.join(", ")}`);
        }
        return lines.join("\n");
    }, [basketStore, postcode, radiusMiles]);

    async function copyBasket() {
        if (!basketSummary) return;
        try {
            await navigator.clipboard.writeText(basketSummary);
            setChat((prev) => [...prev, { role: "ai", text: "Basket summary copied to clipboard ✅" }]);
        } catch {
            setChat((prev) => [...prev, { role: "ai", text: "Could not copy basket (browser blocked clipboard)." }]);
        }
    }

    return (
        <div className="container">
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
                        <h1>ShopQuick Prototype</h1>
                        <p>Bradford demo: compare stores within your chosen radius</p>
                    </div>
                </div>

                <button
                    className="btn btn-ghost"
                    onClick={() => {
                        localStorage.removeItem("token");
                        onLogout();
                    }}
                >
                    Logout
                </button>
            </div>

            {/* Inputs + Chat */}
            <div className="grid">
                {/* Inputs */}
                <div className="card">
                    <h3>Build your basket</h3>
                    <div className="subtle">
                        Enter a postcode, set your search radius, then list items (comma-separated).
                    </div>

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
                        Max radius: {MAX_RADIUS} miles (Bradford demo)
                    </div>

                    <label className="label">Shopping request</label>
                    <textarea
                        className="textarea"
                        value={requestText}
                        onChange={(e) => setRequestText(e.target.value)}
                        rows={5}
                    />

                    <button className="btn btn-primary" onClick={handleCompare} style={{ marginTop: 12 }}>
                        Find cheapest basket
                    </button>

                    <div style={{ marginTop: 10 }} className="subtle">
                        Searching within <b>{radiusMiles}</b> miles of <b>{postcode}</b> (Bradford)
                    </div>
                </div>

                {/* Chat */}
                <div className="card">
                    <h3>ShopQuick Assistant</h3>

                    <div className="chatBox">
                        {chat.map((m, idx) => (
                            <div key={idx} className={`bubble ${m.role}`}>
                                {m.text}
                            </div>
                        ))}
                        {loading && <div className="bubble ai">ShopQuick is comparing stores…</div>}
                    </div>

                    {result?.items && (
                        <div style={{ marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap" }}>
                            <span className="badge">Items: {result.items.join(", ")}</span>
                            <span className="badge">
                Budget: {result.budget != null ? `£${result.budget.toFixed(2)}` : "None"}
              </span>
                            <span className="badge">Radius: {radiusMiles} miles</span>
                        </div>
                    )}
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
                                <th className="right">Diff vs Cheapest</th>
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
                                        {row.diff === 0 ? (
                                            <span className="badge" style={{ marginLeft: 8 }}>
                          Cheapest
                        </span>
                                        ) : null}
                                    </td>
                                    <td className="right">£{row.total.toFixed(2)}</td>
                                    <td className="right">{row.diff === 0 ? "£0.00" : `+£${row.diff.toFixed(2)}`}</td>
                                    <td className="right">{row.distanceMiles != null ? `${row.distanceMiles} mi` : "-"}</td>
                                    <td>
                                        <a href={mapsSearchUrl(row.store, postcode)} target="_blank" rel="noreferrer">
                                            View
                                        </a>
                                        <span style={{ margin: "0 8px", opacity: 0.5 }}>|</span>
                                        <a href={mapsDirectionsUrl(row.store, postcode)} target="_blank" rel="noreferrer">
                                            Directions
                                        </a>
                                    </td>
                                    <td>
                                        <button
                                            className="btn btn-ghost"
                                            onClick={() => setBasketStore(row)}
                                            style={{ padding: "6px 10px", borderRadius: 12 }}
                                        >
                                            Select
                                        </button>
                                    </td>
                                    <td>{row.missing?.length ? row.missing.join(", ") : "-"}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="subtle" style={{ marginTop: 10 }}>
                        Tip: Select a store to generate a basket summary.
                    </div>
                </div>
            )}

            {/* Basket panel */}
            {basketStore && (
                <div className="card" style={{ marginTop: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <div>
                            <h3 style={{ margin: 0 }}>Your Basket</h3>
                            <div className="subtle" style={{ marginTop: 4 }}>
                                Store: <b>{basketStore.store}</b>{" "}
                                {basketStore.distanceMiles != null ? `(${basketStore.distanceMiles} mi)` : ""}
                                {" • "} Total: <b>£{basketStore.total.toFixed(2)}</b>
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            <button className="btn btn-ghost" onClick={copyBasket}>
                                Copy summary
                            </button>
                            <button className="btn btn-ghost" onClick={() => setBasketStore(null)}>
                                Clear basket
                            </button>
                            <a
                                className="btn btn-ghost"
                                href={mapsDirectionsUrl(basketStore.store, postcode)}
                                target="_blank"
                                rel="noreferrer"
                                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                            >
                                Directions
                            </a>
                        </div>
                    </div>

                    <div className="breakGrid" style={{ marginTop: 12 }}>
                        <div className="storeCard">
                            {(basketStore.lineItems || []).map((li) => (
                                <div key={li.item} className="kv">
                                    <span>{li.item}</span>
                                    <span>{li.price == null ? "N/A" : `£${li.price.toFixed(2)}`}</span>
                                </div>
                            ))}

                            {basketStore.missing?.length > 0 && (
                                <div className="missing">Missing: {basketStore.missing.join(", ")}</div>
                            )}
                        </div>
                    </div>

                    <div className="subtle" style={{ marginTop: 12 }}>
                        This basket is generated from mock prices (prototype only).
                    </div>
                </div>
            )}

            {/* No stores in range */}
            {result?.comparison && result.comparison.length === 0 && (
                <div className="card" style={{ marginTop: 16 }}>
                    <h3>No stores in range</h3>
                    <div className="subtle">Try increasing the radius slider and search again.</div>
                </div>
            )}

            {/* Item breakdown */}
            {result?.comparison && result.comparison.length > 0 && (
                <div className="card" style={{ marginTop: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <h3 style={{ margin: 0 }}>Item breakdown (mock prices)</h3>
                        <span className="badge">Demo data</span>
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

                    <div className="subtle" style={{ marginTop: 12 }}>
                        * Prices and distances are mock values for prototype/demo only.
                    </div>
                </div>
            )}
        </div>
    );
}