const API = import.meta.env.VITE_API_BASE_URL;

export async function signup(name, email, password) {
    const res = await fetch(`${API}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
    });

    if (!res.ok) {
        const msg = (await res.json().catch(() => null))?.message || "Signup failed";
        throw new Error(msg);
    }
    return res.json();
}

export async function login(email, password) {
    const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
    });

    if (!res.ok) throw new Error("Login failed");
    return res.json();
}

export async function compare(token, payload) {
    const res = await fetch(`${API}/compare`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    });

    if (!res.ok) throw new Error("Compare failed");
    return res.json();
}