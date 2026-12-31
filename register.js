
"use strict";

// ==========================================
// 1. INITIALIZATION
// ==========================================

const supabase = window.farmSupabase;

let currentUser = null;
let availableFarms = [];
let isRegistering = false;

const $ = id => document.getElementById(id);

function showMessage(element, message, type = "error") {
    if (!element) return;

    element.textContent = message;
    element.style.color =
        type === "success" ? "#16a34a" : "#dc2626";

    element.hidden = false;
}

function setRegisterLoading(loading) {
    const button = $("registerButton");

    if (button) {
        button.disabled = loading;
        button.textContent = loading
            ? "Creating Account..."
            : "Register";
    }
}

// ==========================================
// 2. FARM SELECTION SCREEN
// ==========================================

function showFarmSelection() {
    const registerSection = $("registerSection");
    const farmSelectionSection = $("farmSelectionSection");

    if (registerSection) registerSection.hidden = true;
    if (farmSelectionSection) farmSelectionSection.hidden = false;
}

function saveSelectedFarm(farmId) {
    localStorage.setItem("activeFarmId", farmId);
    window.location.href = "./dashboard.html";
}

// ==========================================
// 3. REGISTER NEW ACCOUNT
// ==========================================

async function register() {
    if (isRegistering) return;

    const fullname = $("fullname")?.value.trim();
    const username = $("username")?.value.trim();
    const email = $("email")?.value.trim();
    const password = $("password")?.value;
    const confirm = $("confirmPassword")?.value;

    const msg = $("msg");

    if (!supabase) {
        showMessage(msg, "Supabase connection is unavailable.");
        return;
    }

    if (!fullname || !username || !email || !password || !confirm) {
        showMessage(msg, "Please fill in all fields.");
        return;
    }

    if (password.length < 8) {
        showMessage(msg, "Password must contain at least 8 characters.");
        return;
    }

    if (password !== confirm) {
        showMessage(msg, "Passwords do not match.");
        return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage(msg, "Please enter a valid email address.");
        return;
    }

    isRegistering = true;
    setRegisterLoading(true);

    showMessage(msg, "Creating your account...", "success");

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

        if (!data.user) {
            throw new Error("Supabase did not return a user account.");
        }

        currentUser = data.user;

        // Check whether Supabase created an active session.
        if (!data.session) {
            showMessage(
                msg,
                "Your account was created, but email confirmation is still required. Check your Supabase email settings.",
                "success"
            );

            return;
        }

        showMessage(
            msg,
            "Account created successfully. Loading your farms...",
            "success"
        );

        showFarmSelection();

        await loadAvailableFarms();

    } catch (error) {
        console.error("ACCOUNT REGISTRATION ERROR:", error);

        showMessage(
            msg,
            error.message || "Account registration failed."
        );

    } finally {
        isRegistering = false;
        setRegisterLoading(false);
    }
}

// ==========================================
// 4. LOAD AVAILABLE FARMS
// ==========================================

async function loadAvailableFarms() {
    const loading = $("farmLoading");
    const farmList = $("farmList");
    const noFarmsMessage = $("noFarmsMessage");

    if (!currentUser) {
        const { data, error } = await supabase.auth.getUser();

        if (error) {
            showMessage($("farmMessage"), error.message);
            return;
        }

        currentUser = data.user;
    }

    if (!currentUser) {
        showMessage(
            $("farmMessage"),
            "Please log in to continue."
        );
        return;
    }

    if (loading) loading.hidden = false;
    if (farmList) farmList.replaceChildren();
    if (noFarmsMessage) noFarmsMessage.hidden = true;

    try {
        const { data: memberships, error: memberError } =
            await supabase
                .from("farm_members")
                .select("farm_id,role,status")
                .eq("user_id", currentUser.id)
                .eq("status", "active");

        if (memberError) throw memberError;

        const farmIds = (memberships || []).map(
            item => item.farm_id
        );

        availableFarms = [];

        if (farmIds.length > 0) {
            const { data: farms, error: farmError } =
                await supabase
                    .from("farms")
                    .select("id,farm_name,location,district,country")
                    .in("id", farmIds);

            if (farmError) throw farmError;

            availableFarms = farms || [];
        }

        displayAvailableFarms();

    } catch (error) {
        console.error("FARM LOADING ERROR:", error);

        showMessage(
            $("farmMessage"),
            error.message || "Could not load available farms."
        );

    } finally {
        if (loading) loading.hidden = true;
    }
}

// ==========================================
// 5. DISPLAY AVAILABLE FARMS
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
        name.textContent = farm.farm_name;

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
// 6. CREATE NEW FARM
// ==========================================

async function createFarm() {
    const farmName = $("newFarmName")?.value.trim();
    const location = $("newFarmLocation")?.value.trim();

    const message = $("farmMessage");
    const button = $("createFarmButton");

    if (!farmName) {
        showMessage(message, "Please enter your farm name.");
        return;
    }

    if (!currentUser) {
        showMessage(message, "Please log in again.");
        return;
    }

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

        const { data: farm, error: farmError } =
            await supabase
                .from("farms")
                .insert(farmData)
                .select("id")
                .single();

        if (farmError) throw farmError;

        const { error: membershipError } =
            await supabase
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
        if (button) {
            button.disabled = false;
            button.textContent = "Create New Farm";
        }
    }
}

// ==========================================
// 7. INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    if (!supabase) {
        showMessage(
            $("msg"),
            "Database connection unavailable. Check supabase-client.js."
        );
        return;
    }

    const createButton = $("createFarmButton");

    if (createButton) {
        createButton.addEventListener("click", createFarm);
    }

    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("SESSION ERROR:", error);
        showMessage($("msg"), error.message);
        return;
    }

    if (data.session) {
        currentUser = data.session.user;

        showFarmSelection();
        await loadAvailableFarms();
    }
});

// ==========================================
// 8. GLOBAL FUNCTIONS
// ==========================================

window.register = register;
window.createFarm = createFarm;
