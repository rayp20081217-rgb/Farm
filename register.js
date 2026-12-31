
"use strict";

const supabase = window.farmSupabase;

let currentUser = null;
let availableFarms = [];

const $ = id => document.getElementById(id);

function showMessage(element, message, type = "error") {
    if (!element) return;

    element.textContent = message;
    element.style.color =
        type === "success" ? "#16a34a" : "#dc2626";
}

function showFarmSelection() {
    const registerSection = $("registerSection");
    const farmSelectionSection = $("farmSelectionSection");

    if (registerSection) registerSection.hidden = true;
    if (farmSelectionSection) farmSelectionSection.hidden = false;
}

function saveSelectedFarm(farmId) {
    localStorage.setItem("activeFarmId", farmId);
    window.location.href = "dashboard.html";
}

// REGISTER ACCOUNT
async function register() {
    const fullname = $("fullname")?.value.trim();
    const username = $("username")?.value.trim();
    const email = $("email")?.value.trim();
    const password = $("password")?.value;
    const confirm = $("confirmPassword")?.value;

    const msg = $("msg");

    if (!fullname || !username || !email || !password || !confirm) {
        showMessage(msg, "Please fill in all fields.");
        return;
    }

    if (password !== confirm) {
        showMessage(msg, "Passwords do not match.");
        return;
    }

    if (password.length < 8) {
        showMessage(msg, "Password must be at least 8 characters.");
        return;
    }

    if (!supabase) {
        showMessage(msg, "Database connection unavailable.");
        return;
    }

    showMessage(msg, "Creating your account...", "success");

    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullname,
                    username: username
                }
            }
        });

        if (error) throw error;

        if (!data.user) {
            throw new Error("Account registration could not be completed.");
        }

        currentUser = data.user;

        // Email confirmation may be required by Supabase.
        if (!data.session) {
            showMessage(
                msg,
                "Account created. Please verify your email, then log in to continue.",
                "success"
            );

            return;
        }

        showFarmSelection();
        await loadAvailableFarms();

    } catch (error) {
        console.error("Registration error:", error);
        showMessage(msg, error.message || "Registration failed.");
    }
}

// LOAD FARMS AVAILABLE TO THE USER
async function loadAvailableFarms() {
    const loading = $("farmLoading");
    const farmList = $("farmList");
    const noFarmsMessage = $("noFarmsMessage");

    if (!currentUser) {
        const { data } = await supabase.auth.getUser();
        currentUser = data?.user;
    }

    if (!currentUser) {
        showMessage(
            $("farmMessage"),
            "Please log in to view your available farms."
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
        console.error("Farm loading error:", error);
        showMessage(
            $("farmMessage"),
            error.message || "Could not load available farms."
        );
    } finally {
        if (loading) loading.hidden = true;
    }
}

// DISPLAY AVAILABLE FARMS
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

        const details = document.createElement("div");

        const name = document.createElement("h3");
        name.textContent = farm.farm_name;

        const location = document.createElement("p");
        location.textContent = [
            farm.location,
            farm.district,
            farm.country
        ].filter(Boolean).join(", ") || "Location not provided";

        details.append(name, location);

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Open Farm";

        button.addEventListener("click", () => {
            saveSelectedFarm(farm.id);
        });

        card.append(details, button);
        farmList.appendChild(card);
    });
}

// CREATE A NEW FARM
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
        showMessage(message, "Your login session has expired. Please log in again.");
        return;
    }

    button.disabled = true;
    button.textContent = "Creating farm...";

    try {
        // Generate the ID first so the membership can reference it.
        const farmId = crypto.randomUUID();

        const farmData = {
            id: farmId,
            farm_name: farmName,
            created_by: currentUser.id
        };

        if (location) {
            farmData.location = location;
        }

        // Create the farm.
        const { error: farmError } = await supabase
            .from("farms")
            .insert(farmData);

        if (farmError) throw farmError;

        // Assign the creator as the active owner.
        const { error: membershipError } = await supabase
            .from("farm_members")
            .insert({
                farm_id: farmId,
                user_id: currentUser.id,
                role: "owner",
                status: "active"
            });

        if (membershipError) {
            console.error("Membership creation error:", membershipError);

            throw new Error(
                "Farm was created, but owner membership could not be added. " +
                "Please contact the administrator before creating another farm."
            );
        }

        showMessage(message, "Farm created successfully!", "success");

        saveSelectedFarm(farmId);

    } catch (error) {
        console.error("Farm creation error:", error);
        showMessage(message, error.message || "Could not create farm.");
    } finally {
        button.disabled = false;
        button.textContent = "Create New Farm";
    }
}

// INITIALIZE
document.addEventListener("DOMContentLoaded", async () => {
    if (!supabase) {
        showMessage($("msg"), "Database connection unavailable.");
        return;
    }

    const createButton = $("createFarmButton");

    if (createButton) {
        createButton.addEventListener("click", createFarm);
    }

    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("Session error:", error);
        return;
    }

    if (data.session) {
        currentUser = data.session.user;

        showFarmSelection();
        await loadAvailableFarms();
    }
});

// Make register available to the HTML onclick.
window.register = register;
window.createFarm = createFarm;
