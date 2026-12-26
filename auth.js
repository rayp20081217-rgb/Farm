
document.addEventListener("DOMContentLoaded", () => {

    const supabase = window.farmSupabase;

    if (!supabase) {
        alert("Database connection unavailable.");
        return;
    }

    const authForm = document.getElementById("authForm");
    const authTitle = document.getElementById("authTitle");
    const authDescription = document.getElementById("authDescription");
    const authMessage = document.getElementById("authMessage");
    const authSubmit = document.getElementById("authSubmit");
    const switchAuth = document.getElementById("switchAuth");
    const switchText = document.getElementById("switchText");
    const nameGroup = document.getElementById("nameGroup");

    let isRegistering = false;

    function showMessage(message, type = "error") {
        authMessage.hidden = false;
        authMessage.textContent = message;
        authMessage.className = `auth-message ${type}`;
    }

    function setMode(registering) {
        isRegistering = registering;

        authTitle.textContent = registering
            ? "Create your account"
            : "Welcome back";

        authDescription.textContent = registering
            ? "Register to start managing your farm."
            : "Sign in to access your farm.";

        authSubmit.textContent = registering
            ? "Create Account"
            : "Sign In";

        switchText.textContent = registering
            ? "Already have an account?"
            : "Don't have an account?";

        switchAuth.textContent = registering
            ? "Sign In"
            : "Create account";

        nameGroup.hidden = !registering;

        document.getElementById("fullName").required = registering;

        document.getElementById("password").autocomplete =
            registering ? "new-password" : "current-password";

        authMessage.hidden = true;
    }

    switchAuth.addEventListener("click", () => {
        setMode(!isRegistering);
    });

    // Check existing session

    supabase.auth.getSession().then(({ data, error }) => {
        if (error) {
            console.error(error);
            return;
        }

        if (data.session) {
            window.location.replace("./dashboard.html");
        }
    });

    // LOGIN AND REGISTRATION

    authForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("email")
            .value.trim().toLowerCase();

        const password = document.getElementById("password").value;

        const fullName = document.getElementById("fullName")
            .value.trim();

        if (isRegistering && fullName.length < 2) {
            showMessage("Please enter your full name.");
            return;
        }

        if (password.length < 8) {
            showMessage("Password must contain at least 8 characters.");
            return;
        }

        authSubmit.disabled = true;
        authSubmit.textContent = "Please wait...";

        authMessage.hidden = true;

        try {

            if (isRegistering) {

                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName
                        },
                        emailRedirectTo: window.location.origin
                            + window.location.pathname.replace(
                                /[^/]*$/,
                                "index.html"
                            )
                    }
                });

                if (error) throw error;

                if (data.session) {
                    showMessage(
                        "Account created successfully! Continue to set up your farm.",
                        "success"
                    );

                    window.location.replace("./dashboard.html");

                } else {
                    showMessage(
                        "Registration received. Check your email to verify your account before signing in.",
                        "success"
                    );
                }

            } else {

                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password
                });

                if (error) throw error;

                window.location.replace("./dashboard.html");
            }

        } catch (error) {

            showMessage(error.message || "Authentication failed.");

        } finally {

            authSubmit.disabled = false;
            authSubmit.textContent = isRegistering
                ? "Create Account"
                : "Sign In";
        }
    });

});
