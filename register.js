
"use strict";

// ==========================================
// 1. INITIALIZATION
// ==========================================

const supabase = window.farmSupabase;

let currentUser = null;
let availableFarms = [];
let isRegistering = false;

const $ = id => document.getElementById(id);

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
// 3. FARM SELECTION SCREEN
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
// 4. REGISTER NEW ACCOUNT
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
        showMessage(msg, "Database connection unavailable.");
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

        if (!data.user) {
            throw new Error("Supabase did not return a user account.");
        }

        currentUser = data.user;

        if (!data.session) {
            showMessage(
                msg,
                "Your account was created. Email confirmation is required before you can continue. Check your email.",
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
// 5. LOAD AVAILABLE FARMS
// ==========================================

async function loadAvailableFarms() {
    const loading = $("farmLoading");
    const farmList = $("farmList");
    const noFarmsMessage = $("noFarmsMessage");

    if (!supabase) {
        showMessage($("farmMessage"), "Database connection unavailable.");
        return;
    }

    try {
        if (!currentUser) {
            const { data, error } = await supabase.auth.getUser();

            if (error) throw error;

            currentUser = data.user;
        }

        if (!currentUser) {
            throw new Error("Please log in to continue.");
        }

        if (loading) loading.hidden = false;
        if (farmList) farmList.replaceChildren();
        if (noFarmsMessage) noFarmsMessage.hidden = true;

        const { data: memberships, error: memberError } =
            await supabase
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
            const { data: farms, error: farmError } =
                await supabase
                    .from("farms")
                    .select("id, farm_name, location, district, country")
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
// 6. DISPLAY AVAILABLE FARMS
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
                "Farm was created, but owner membership failed. " +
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
// 8. PAGE INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {

    console.log("RAYP Farm registration script loaded.");

    if (!supabase) {
        showMessage(
            $("msg"),
            "Database connection unavailable. Check supabase-client.js."
        );
        return;
    }

    // IMPORTANT: CONNECT THE REGISTRATION FORM
    const registerForm = $("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", async event => {
            event.preventDefault();
            await register();
        });
    } else {
        console.error("Registration form with ID registerForm was not found.");
    }

    // CONNECT CREATE FARM BUTTON
    const createButton = $("createFarmButton");

    if (createButton) {
        createButton.addEventListener("click", createFarm);
    }

    // CHECK EXISTING LOGIN SESSION
    try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (data.session) {
            currentUser = data.session.user;

            showFarmSelection();

            await loadAvailableFarms();
        }

    } catch (error) {
        console.error("SESSION ERROR:", error);
        showMessage($("msg"), error.message);
    }
});

// ==========================================
// 9. GLOBAL FUNCTIONS
// ==========================================

window.register = register;
window.createFarm = createFarm;
