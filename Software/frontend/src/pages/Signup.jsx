import { useState } from "react";
import { signup as signupApi } from "../api.js";

export default function Signup({ onSignup, onGoLogin }) {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const data = await signupApi(name, email, password);
            localStorage.setItem("token", data.token);
            onSignup(data.token);
        } catch (err) {
            setError(err.message || "We couldn’t create your account. Please try again.");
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
                        <h1>Create account</h1>
                        <p>Get started with ShopQuick</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} style={{ display: "grid", gap: 10 }}>
                    <label className="label">Name</label>
                    <input
                        className="input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                    />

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
                        placeholder="At least 6 characters"
                        type="password"
                    />

                    <button className="btn btn-primary" type="submit" disabled={loading}>
                        {loading ? "Creating account..." : "Create account"}
                    </button>

                    {error && <div className="error">{error}</div>}
                </form>

                <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                    <button className="btn btn-ghost" onClick={onGoLogin}>
                        Back to sign in
                    </button>

                    <div className="subtle">
                        By continuing, you agree to our terms and privacy policy.
                    </div>
                </div>
            </div>
        </div>
    );
}