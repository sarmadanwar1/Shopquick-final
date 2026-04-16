import { useState } from "react";
import { login as loginApi } from "../api.js";

export default function Login({ onLogin, onGoSignup }) {
    const [email, setEmail] = useState("demo@shopquick.com");
    const [password, setPassword] = useState("Password123!");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const data = await loginApi(email, password);
            localStorage.setItem("token", data.token);
            onLogin(data.token);
        } catch {
            setError("We couldn’t sign you in. Please check your details and try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="center">
            <div className="card loginCard">
                <div className="brand" style={{ marginBottom: 10 }}>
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
                        <p>AI Grocery Savings Assistant</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} style={{ display: "grid", gap: 10 }}>
                    <label className="label">Email</label>
                    <input
                        className="input"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                    />

                    <label className="label">Password</label>
                    <input
                        className="input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Your password"
                        type="password"
                    />

                    <button className="btn btn-primary" type="submit" disabled={loading}>
                        {loading ? "Signing in..." : "Sign in"}
                    </button>

                    {error && <div className="error">{error}</div>}
                </form>

                {/* Spare account info (no “demo/prototype” wording) */}
                <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="subtle">Access account: demo@shopquick.com</span>
                        <span className="badge">Backup</span>
                    </div>

                    <button className="btn btn-ghost" onClick={onGoSignup}>
                        Create an account
                    </button>
                </div>
            </div>
        </div>
    );
}