
"use strict";

(function () {

    // ==========================================
    // 1. INITIALIZATION
    // ==========================================

    const supabase = window.farmSupabase;

    let currentUser = null;
    let availableFarms = [];
    let isRegistering = false;
    let isCreatingFarm = false;

    const $ = id => document.getElementById(id);

    console.log("RAYP Farm register.js loaded.");

    // ==========================================
    // 2. MESSAGE HANDLING
    // ==========================================

    function showMessage(element, message, type = "error") {
        if (!element) return;

        element.textContent = message;
        element.style.color =
            type === "success" ? "#16a34a" : "#dc2626";

        element.hidden = false;
    }

    function setRegisterLoading(loading) {
        const button = $("registerButton");

        if (!button) return;

        button.disabled = loading;
        button.textContent = loading
            ? "Creating Account..."
            : "Register";
    }

    // ==========================================
    // 3. FARM SELECTION
    // ==========================================

    function showFarmSelection() {
        const registerSection = $("registerSection");
        const farmSelectionSection = $("farmSelectionSection");

        if (registerSection) {
            registerSection.hidden = true;
        }

        if (farmSelectionSection) {
            farmSelectionSection.hidden = false;
        }
    }

    function saveSelectedFarm(farmId) {
        if (!farmId) {
            showMessage(
                $("farmMessage"),
                "Invalid farm selection."
            );
            return;
        }

        localStorage.setItem("activeFarmId", farmId);

        window.location.href = "./dashboard.html";
    }

    // ==========================================
    // 4. REGISTER ACCOUNT
    // ==========================================

    async function register() {
        if (isRegistering) return;

        const fullname = $("fullname")?.value.trim();
        const username = $("username")?.value.trim();
        const email = $("email")?.value.trim();
        const password = $("password")?.value;
        const confirm = $("confirmPassword")?.value;

        const message = $("msg");

        if (!supabase) {
            showMessage(
                message,
                "Database connection unavailable. Check supabase-client.js."
            );
            return;
        }

        if (!fullname || !username || !email || !password || !confirm) {
            showMessage(message, "Please fill in all fields.");
            return;
        }

        if (password.length < 8) {
            showMessage(
                message,
                "Password must contain at least 8 characters."
            );
            return;
        }

        if (password !== confirm) {
            showMessage(message, "Passwords do not match.");
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showMessage(message, "Please enter a valid email address.");
            return;
        }

        isRegistering = true;
        setRegisterLoading(true);

        showMessage(
            message,
            "Creating your account...",
            "success"
        );

        try {
            const { data, error } = await supabase.auth.signUp({
                email: email,
                password: password,
                options: {
                    data: {
                        full_name: fullname,
                        username: username
                    }
                }
            });

            if (error) throw error;

            if (!data || !data.user) {
                throw new Error(
                    "Supabase did not return a user account."
                );
            }

            currentUser = data.user;

            // Email confirmation may prevent an immediate session.
            if (!data.session) {
                showMessage(
                    message,
                    "Your account was created, but email confirmation is required. Please confirm your email before logging in.",
                    "success"
                );
                return;
            }

            showMessage(
                message,
                "Account created successfully. Loading available farms...",
                "success"
            );

            showFarmSelection();

            await loadAvailableFarms();

        } catch (error) {
            console.error(
                "ACCOUNT REGISTRATION ERROR:",
                error
            );

            showMessage(
                message,
                error.message || "Account registration failed."
            );

        } finally {
            isRegistering = false;
            setRegisterLoading(false);
        }
    }

    // ==========================================
    // 5. LOAD AVAILABLE FARMS
    // ==========================================

    async function loadAvailableFarms() {
        const loading = $("farmLoading");
        const farmList = $("farmList");
        const noFarmsMessage = $("noFarmsMessage");
        const message = $("farmMessage");

        if (!supabase) {
            showMessage(message, "Database connection unavailable.");
            return;
        }

        try {
            if (loading) loading.hidden = false;
            if (farmList) farmList.replaceChildren();
            if (noFarmsMessage) noFarmsMessage.hidden = true;

            if (!currentUser) {
                const {
                    data,
                    error
                } = await supabase.auth.getUser();

                if (error) throw error;

                currentUser = data.user;
            }

            if (!currentUser) {
                throw new Error(
                    "Your session is unavailable. Please log in again."
                );
            }

            const {
                data: memberships,
                error: memberError
            } = await supabase
                .from("farm_members")
                .select("farm_id, role, status")
                .eq("user_id", currentUser.id)
                .eq("status", "active");

            if (memberError) throw memberError;

            const farmIds = (memberships || []).map(
                membership => membership.farm_id
            );

            availableFarms = [];

            if (farmIds.length > 0) {
                const {
                    data: farms,
                    error: farmError
                } = await supabase
                    .from("farms")
                    .select(
                        "id, farm_name, location, district, country"
                    )
                    .in("id", farmIds);

                if (farmError) throw farmError;

                availableFarms = farms || [];
            }

            displayAvailableFarms();

        } catch (error) {
            console.error("FARM LOADING ERROR:", error);

            showMessage(
                message,
                error.message || "Could not load available farms."
            );

        } finally {
            if (loading) loading.hidden = true;
        }
    }

    // ==========================================
    // 6. DISPLAY AVAILABLE FARMS
    // ==========================================

    function displayAvailableFarms() {
        const farmList = $("farmList");
        const noFarmsMessage = $("noFarmsMessage");

        if (!farmList) {
            console.error("Farm list element was not found.");
            return;
        }

        farmList.replaceChildren();

        if (availableFarms.length === 0) {
            if (noFarmsMessage) {
                noFarmsMessage.hidden = false;
            }
            return;
        }

        if (noFarmsMessage) {
            noFarmsMessage.hidden = true;
        }

        availableFarms.forEach(farm => {
            const card = document.createElement("div");
            card.className = "farm-option";

            const name = document.createElement("h3");
            name.textContent = farm.farm_name || "Unnamed Farm";

            const location = document.createElement("p");

            location.textContent = [
                farm.location,
                farm.district,
                farm.country
            ].filter(Boolean).join(", ") || "Location not provided";

            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Open Farm";

            button.addEventListener("click", () => {
                saveSelectedFarm(farm.id);
            });

            card.append(name, location, button);
            farmList.appendChild(card);
        });
    }

    // ==========================================
    // 7. CREATE NEW FARM
    // ==========================================

    async function createFarm() {
        if (isCreatingFarm) return;

        const farmName = $("newFarmName")?.value.trim();
        const location = $("newFarmLocation")?.value.trim();

        const message = $("farmMessage");
        const button = $("createFarmButton");

        if (!supabase) {
            showMessage(message, "Database connection unavailable.");
            return;
        }

        if (!farmName) {
            showMessage(message, "Please enter your farm name.");
            return;
        }

        if (!currentUser) {
            showMessage(
                message,
                "Your session is unavailable. Please log in again."
            );
            return;
        }

        isCreatingFarm = true;

        if (button) {
            button.disabled = true;
            button.textContent = "Creating Farm...";
        }

        try {
            const farmData = {
                farm_name: farmName,
                created_by: currentUser.id
            };

            if (location) {
                farmData.location = location;
            }

            const {
                data: farm,
                error: farmError
            } = await supabase
                .from("farms")
                .insert(farmData)
                .select("id")
                .single();

            if (farmError) throw farmError;

            if (!farm || !farm.id) {
                throw new Error(
                    "Farm was created, but its ID could not be retrieved."
                );
            }

            const {
                error: membershipError
            } = await supabase
                .from("farm_members")
                .insert({
                    farm_id: farm.id,
                    user_id: currentUser.id,
                    role: "owner",
                    status: "active"
                });

            if (membershipError) {
                console.error(
                    "OWNER MEMBERSHIP ERROR:",
                    membershipError
                );

                throw new Error(
                    "The farm was created, but owner membership could not be added. Please contact the administrator before retrying."
                );
            }

            saveSelectedFarm(farm.id);

        } catch (error) {
            console.error("FARM CREATION ERROR:", error);

            showMessage(
                message,
                error.message || "Could not create farm."
            );

        } finally {
            isCreatingFarm = false;

            if (button) {
                button.disabled = false;
                button.textContent = "Create New Farm";
            }
        }
    }

    // ==========================================
    // 8. PAGE INITIALIZATION
    // ==========================================

    async function initializeRegistration() {
        console.log("Initializing RAYP Farm registration...");

        if (!supabase) {
            showMessage(
                $("msg"),
                "Supabase client is missing. Check supabase-client.js."
            );
            return;
        }

        // Connect registration form.
        const registerForm = $("registerForm");

        if (registerForm) {
            registerForm.addEventListener("submit", async event => {
                event.preventDefault();
                await register();
            });

            console.log("Registration form connected.");
        } else {
            console.error(
                "Registration form #registerForm was not found."
            );
        }

        // Connect create farm button.
        const createButton = $("createFarmButton");

        if (createButton) {
            createButton.addEventListener("click", createFarm);
        }

        // Check whether the user is already signed in.
        try {
            const {
                data,
                error
            } = await supabase.auth.getSession();

            if (error) throw error;

            if (data.session) {
                currentUser = data.session.user;

                showFarmSelection();

                await loadAvailableFarms();
            }

        } catch (error) {
            console.error("SESSION ERROR:", error);

            showMessage(
                $("msg"),
                error.message || "Could not check your login session."
            );
        }

        console.log("Registration initialization completed.");
    }

    // ==========================================
    // 9. EXPOSE FUNCTIONS GLOBALLY
    // ==========================================

    window.register = register;
    window.createFarm = createFarm;

    console.log(
        "Registration functions:",
        typeof window.register,
        typeof window.createFarm
    );

    // ==========================================
    // 10. START WHEN PAGE IS READY
    // ==========================================

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeRegistration,
            { once: true }
        );
    } else {
        initializeRegistration();
    }

})();
