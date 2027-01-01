
"use strict";

(function () {

    // ==========================================
    // 1. INITIALIZATION
    // ==========================================

    const supabase = window.farmSupabase;

    let currentUser = null;
    let availableFarms = [];

    let activeFarmIds = new Set();
    let pendingFarmIds = new Set();
    let rejectedFarmIds = new Set();

    let isRegistering = false;
    let isCreatingFarm = false;

    const $ = id => document.getElementById(id);

    console.log("RAYP Farm registration loaded.");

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
    // 3. FARM NAVIGATION
    // ==========================================

    function showFarmSelection() {
        if ($("registerSection")) {
            $("registerSection").hidden = true;
        }

        if ($("farmSelectionSection")) {
            $("farmSelectionSection").hidden = false;
        }
    }

    function saveSelectedFarm(farmId) {
        if (!farmId) return;

        localStorage.setItem("activeFarmId", farmId);
        window.location.href = "./dashboard.html";
    }

    // ==========================================
    // 4. ACCOUNT REGISTRATION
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
            showMessage(message, "Database connection unavailable.");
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
            showMessage(message, "Enter a valid email address.");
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
                email,
                password,
                options: {
                    data: {
                        full_name: fullname,
                        username
                    }
                }
            });

            if (error) throw error;

            if (!data?.user) {
                throw new Error("Account creation was not confirmed.");
            }

            currentUser = data.user;

            if (!data.session) {
                showMessage(
                    message,
                    "Your account was created. Confirm your email and log in to continue.",
                    "success"
                );
                return;
            }

            showFarmSelection();
            await loadAvailableFarms();

        } catch (error) {
            console.error("REGISTRATION ERROR:", error);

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
    // 5. LOAD ALL FARMS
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
                throw new Error("Please log in to continue.");
            }

            // Load active memberships.
            const {
                data: memberships,
                error: membershipError
            } = await supabase
                .from("farm_members")
                .select("farm_id, role, status")
                .eq("user_id", currentUser.id)
                .eq("status", "active");

            if (membershipError) throw membershipError;

            activeFarmIds = new Set(
                (memberships || []).map(item => item.farm_id)
            );

            // Load previous join requests.
            const {
                data: requests,
                error: requestError
            } = await supabase
                .from("farm_join_requests")
                .select("farm_id, status")
                .eq("user_id", currentUser.id);

            if (requestError) throw requestError;

            pendingFarmIds = new Set(
                (requests || [])
                    .filter(item => item.status === "pending")
                    .map(item => item.farm_id)
            );

            rejectedFarmIds = new Set(
                (requests || [])
                    .filter(item => item.status === "rejected")
                    .map(item => item.farm_id)
            );

            // Load all farms.
            const {
                data: farms,
                error: farmError
            } = await supabase
                .from("farms")
                .select(
                    "id, farm_name, location, district, country"
                )
                .order("farm_name", { ascending: true });

            if (farmError) throw farmError;

            availableFarms = farms || [];

            displayAvailableFarms();

            if (availableFarms.length === 0) {
                showMessage(
                    message,
                    "No farms are available yet. You can create a new farm.",
                    "success"
                );
            }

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
    // 6. REQUEST TO JOIN
    // ==========================================

    async function requestToJoin(farmId, button) {
        if (!currentUser || !farmId) {
            showMessage(
                $("farmMessage"),
                "Please log in before requesting access."
            );
            return;
        }

        if (pendingFarmIds.has(farmId)) return;

        button.disabled = true;
        button.textContent = "Sending Request...";

        try {
            const {
                error
            } = await supabase
                .from("farm_join_requests")
                .insert({
                    farm_id: farmId,
                    user_id: currentUser.id,
                    status: "pending"
                });

            if (error) throw error;

            pendingFarmIds.add(farmId);
            rejectedFarmIds.delete(farmId);

            button.textContent = "Request Pending";

            showMessage(
                $("farmMessage"),
                "Your request has been sent to the farm administrator.",
                "success"
            );

        } catch (error) {
            console.error("JOIN REQUEST ERROR:", error);

            if (error.code === "23505") {
                pendingFarmIds.add(farmId);

                button.textContent = "Request Pending";

                showMessage(
                    $("farmMessage"),
                    "You already have a request for this farm.",
                    "success"
                );

            } else {
                button.disabled = false;
                button.textContent = "Request to Join";

                showMessage(
                    $("farmMessage"),
                    error.message || "Could not send join request."
                );
            }
        }
    }

    // ==========================================
    // 7. DISPLAY AVAILABLE FARMS
    // ==========================================

    function displayAvailableFarms() {
        const farmList = $("farmList");
        const noFarmsMessage = $("noFarmsMessage");

        if (!farmList) return;

        farmList.replaceChildren();

        if (availableFarms.length === 0) {
            if (noFarmsMessage) noFarmsMessage.hidden = false;
            return;
        }

        if (noFarmsMessage) noFarmsMessage.hidden = true;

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

            if (activeFarmIds.has(farm.id)) {

                button.textContent = "Open Farm";

                button.addEventListener("click", () => {
                    saveSelectedFarm(farm.id);
                });

            } else if (pendingFarmIds.has(farm.id)) {

                button.textContent = "Request Pending";
                button.disabled = true;

            } else {

                button.textContent = "Request to Join";

                button.addEventListener("click", () => {
                    requestToJoin(farm.id, button);
                });

            }

            card.append(name, location, button);
            farmList.appendChild(card);
        });
    }

    // ==========================================
    // 8. CREATE NEW FARM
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
            showMessage(message, "Please log in again.");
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

            if (!farm?.id) {
                throw new Error("Could not retrieve the new farm ID.");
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
                console.error("OWNER MEMBERSHIP ERROR:", membershipError);

                throw new Error(
                    "Farm created, but owner membership failed. " +
                    "Please contact the administrator before retrying."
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
    // 9. PAGE INITIALIZATION
    // ==========================================

    async function initializeRegistration() {
        console.log("Initializing RAYP Farm registration...");

        if (!supabase) {
            showMessage(
                $("msg"),
                "Supabase client missing. Check supabase-client.js."
            );
            return;
        }

        // Register form.
        const registerForm = $("registerForm");

        if (registerForm) {
            registerForm.addEventListener("submit", async event => {
                event.preventDefault();
                await register();
            });

            console.log("Registration form connected.");
        } else {
            console.error("registerForm was not found.");
        }

        // Create farm button.
        const createButton = $("createFarmButton");

        if (createButton) {
            createButton.addEventListener("click", createFarm);
        }

        // Check existing session.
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
                error.message || "Could not check login session."
            );
        }
    }

    // ==========================================
    // 10. GLOBAL FUNCTIONS
    // ==========================================

    window.register = register;
    window.createFarm = createFarm;
    window.requestToJoin = requestToJoin;

    console.log(
        "Registration functions ready:",
        typeof window.register,
        typeof window.createFarm,
        typeof window.requestToJoin
    );

    // ==========================================
    // 11. START APPLICATION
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
