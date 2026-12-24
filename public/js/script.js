/**
 * LAVISH Login & Registration Page Controller (script.js)
 */
(function () {
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const tabSignIn = document.getElementById("tabSignIn");
    const tabRegister = document.getElementById("tabRegister");
    const banner = document.getElementById("authBanner");

    function showBanner(msg, type) {
        if (!banner) return;
        banner.textContent = msg;
        banner.className = `auth-status-banner ${type}`;
    }

    function clearBanner() {
        if (!banner) return;
        banner.textContent = "";
        banner.className = "auth-status-banner";
    }

    function switchTab(mode) {
        clearBanner();
        if (mode === "register") {
            loginForm.style.display = "none";
            registerForm.style.display = "block";
            tabRegister.classList.add("active");
            tabSignIn.classList.remove("active");
        } else {
            registerForm.style.display = "none";
            loginForm.style.display = "block";
            tabSignIn.classList.add("active");
            tabRegister.classList.remove("active");
        }
    }

    if (tabSignIn) tabSignIn.addEventListener("click", () => switchTab("login"));
    if (tabRegister) tabRegister.addEventListener("click", () => switchTab("register"));

    const togglePwBtn = document.getElementById("togglePasswordBtn");
    if (togglePwBtn) {
        togglePwBtn.addEventListener("click", () => {
            const pwInput = document.getElementById("password");
            const isHidden = pwInput.type === "password";
            pwInput.type = isHidden ? "text" : "password";
            togglePwBtn.innerHTML = isHidden
                ? '<i class="fa-solid fa-eye-slash" style="position:static;transform:none;"></i>'
                : '<i class="fa-solid fa-eye" style="position:static;transform:none;"></i>';
        });
    }

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            clearBanner();
            const btn = document.getElementById("loginSubmitBtn");
            btn.disabled = true;
            btn.textContent = "Authenticating...";

            const email = document.getElementById("email").value.trim().toLowerCase();
            try {
                const password = document.getElementById("password").value;
                const roleEl = document.getElementById("role");
                const role = roleEl ? roleEl.value : undefined;

                const data = await LavishAuth.login(email, password, role);
                showBanner(`Welcome, ${data.user.full_name}. Redirecting to your ${data.user.role} dashboard...`, "success");
                setTimeout(() => {
                    window.location.href = data.redirectTo;
                }, 450);
            } catch (err) {
                if (err.code === "EMAIL_NOT_CONFIRMED" || /not verified|not confirmed/i.test(err.message || "")) {
                    sessionStorage.setItem("lavish_pending_verify_email", email);
                    showBanner(`${err.message} Redirecting to verification page...`, "error");
                    setTimeout(() => {
                        window.location.href = `/pages/verify.html?email=${encodeURIComponent(email)}`;
                    }, 900);
                } else {
                    showBanner(err.message || "Sign in failed.", "error");
                }
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In to Portal';
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            clearBanner();
            const full_name = document.getElementById("registerName").value.trim();
            const email = document.getElementById("registerEmail").value.trim().toLowerCase();
            const phone = document.getElementById("registerPhone").value.trim();
            const password = document.getElementById("registerPassword").value;
            const confirm = document.getElementById("confirmPassword").value;

            if (password !== confirm) {
                showBanner("Passwords do not match.", "error");
                return;
            }

            const btn = document.getElementById("registerSubmitBtn");
            btn.disabled = true;
            btn.textContent = "Creating Account...";

            try {
                const res = await LavishAuth.registerCustomer({ full_name, email, phone, password });
                showBanner(res.message, "success");
                registerForm.reset();
                if (!res.requiresEmailVerification) {
                    const loginData = await LavishAuth.login(email, password, "Customer");
                    window.location.href = loginData.redirectTo;
                } else {
                    sessionStorage.setItem("lavish_pending_verify_email", email);
                    setTimeout(() => {
                        window.location.href = `/pages/verify.html?email=${encodeURIComponent(email)}&sent=1`;
                    }, 750);
                }
            } catch (err) {
                showBanner(err.message || "Registration failed.", "error");
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Create Customer Account';
            }
        });
    }

    const googleBtn = document.getElementById("googleLoginBtn");
    if (googleBtn) {
        googleBtn.addEventListener("click", async () => {
            clearBanner();
            try {
                await LavishAuth.loginWithGoogle();
            } catch (err) {
                showBanner(err.message || "Google authentication unavailable.", "error");
            }
        });
    }

    document.addEventListener("DOMContentLoaded", async () => {
        if (window.location.hash === "#register") {
            switchTab("register");
        }
        try {
            const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
            const searchParams = new URLSearchParams(window.location.search);
            const oauthErr = hashParams.get("error_description") || searchParams.get("error_description");
            if (oauthErr) {
                showBanner(oauthErr, "error");
                return;
            }

            const oauth = await LavishAuth.handleOAuthCallbackIfPresent();
            if (oauth && oauth.redirectTo) {
                window.location.href = oauth.redirectTo;
                return;
            }
            const existing = await LavishAuth.restoreSession();
            if (existing && existing.redirectTo) {
                window.location.href = existing.redirectTo;
            }
        } catch (err) {
            showBanner(err.message || "Unable to complete authentication.", "error");
        }
    });
})();
