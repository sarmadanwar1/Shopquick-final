import { useState } from "react";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Dashboard from "./pages/Dashboard.jsx";

export default function App() {
    const [token, setToken] = useState(localStorage.getItem("token"));
    const [authPage, setAuthPage] = useState("login"); // login | signup

    if (!token) {
        return authPage === "login" ? (
            <Login
                onLogin={(t) => setToken(t)}
                onGoSignup={() => setAuthPage("signup")}
            />
        ) : (
            <Signup
                onSignup={(t) => setToken(t)}
                onGoLogin={() => setAuthPage("login")}
            />
        );
    }

    return (
        <Dashboard
            token={token}
            onLogout={() => {
                localStorage.removeItem("token");
                setToken(null);
                setAuthPage("login");
            }}
        />
    );
}