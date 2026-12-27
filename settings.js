/* =========================================================
   RAYP FARM MANAGEMENT SYSTEM
   SETTINGS MODULE
   File: settings.js
========================================================= */

document.addEventListener("DOMContentLoaded", async () => {
    const supabase = window.farmSupabase;

    let currentUser = null;
    let currentFarmId = null;
    let currentRole = null;
    let farmSettings = null;

    const $ = (id) => document.getElementById(id);

    const farmForm = $("farmSettingsForm");
    const systemForm = $("systemSettingsForm");
    const messageBox = $("settingsMessage");

    const managerRoles = ["owner", "admin", "manager"];

    /* -----------------------------------------------------
       MESSAGE DISPLAY
    ----------------------------------------------------- */

    function showMessage(message, type = "success") {
        if (!messageBox) return;

        messageBox.textContent = message;
        messageBox.className = `settings-message ${type}`;
        messageBox.hidden = false;

        window.clearTimeout(showMessage.timer);

        showMessage.timer = window.setTimeout(() => {
            messageBox.hidden = true;
        }, 5000);
    }

    /* -----------------------------------------------------
       BUTTON LOADING STATE
    ----------------------------------------------------- */

    function setButtonLoading(button, loading, originalText) {
        if (!button) return;

        button.disabled = loading;
        button.textContent = loading ? "Saving..." : originalText;
    }

    /* -----------------------------------------------------
       ACCOUNT INFORMATION
    ----------------------------------------------------- */

    function displayAccount(user, profile, role) {
        const fullName =
            profile?.full_name ||
            user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            "Farm User";

        const email = user.email || "Not available";
        const displayRole = role || "Member";

        if ($("settingsUserName")) {
            $("settingsUserName").textContent = fullName;
        }

        if ($("settingsUserEmail")) {
            $("settingsUserEmail").textContent = email;
        }

        if ($("settingsUserRole")) {
            $("settingsUserRole").textContent = displayRole;
        }

        if ($("userName")) {
            $("userName").textContent = fullName;
        }

        if ($("userRole")) {
            $("userRole").textContent = displayRole;
        }

        if ($("userAvatar")) {
            $("userAvatar").textContent =
                fullName.charAt(0).toUpperCase();
        }

        if ($("settingsUserRole")) {
            $("settingsUserRole").textContent = displayRole;
        }
    }

    /* -----------------------------------------------------
       FARM INFORMATION
    ----------------------------------------------------- */

    function displayFarm(farm) {
        if (!farm) return;

        $("settingsFarmName").value = farm.farm_name || "";
        $("settingsFarmType").value = farm.farm_type || "";
        $("settingsLocation").value = farm.location || "";
        $("settingsDistrict").value = farm.district || "";
        $("settingsCountry").value = farm.country || "Uganda";
        $("settingsDescription").value = farm.description || "";

        if ($("farmName")) {
            $("farmName").textContent =
                farm.farm_name || "Your Farm";
        }

        if ($("farmLocation")) {
            $("farmLocation").textContent =
                [farm.location, farm.district, farm.country]
                    .filter(Boolean)
                    .join(", ") || "Farm location not set";
        }
    }

    /* -----------------------------------------------------
       SYSTEM SETTINGS
    ----------------------------------------------------- */

    function displaySystemSettings(settings, farm) {
        $("settingsCurrency").value =
            settings?.currency || farm?.currency || "UGX";

        $("settingsTimezone").value =
            settings?.timezone || "Africa/Kampala";

        $("settingsFinancialYearStart").value =
            settings?.financial_year_start || "";

        $("settingsDateFormat").value =
            localStorage.getItem("farmDateFormat") || "DD/MM/YYYY";
    }

    /* -----------------------------------------------------
       LOAD CURRENT FARM AND USER
    ----------------------------------------------------- */

    async function loadSettings() {
        if (!supabase) {
            showMessage(
                "Database connection is unavailable. Check supabase-client.js.",
                "error"
            );
            return;
        }

        try {
            const { data: authData, error: authError } =
                await supabase.auth.getUser();

            if (authError) throw authError;

            currentUser = authData.user;

            if (!currentUser) {
                window.location.href = "login.html";
                return;
            }

            // Load the user's profile.
            const { data: profile, error: profileError } =
                await supabase
                    .from("profiles")
                    .select("full_name,email,phone")
                    .eq("id", currentUser.id)
                    .maybeSingle();

            if (profileError) {
                console.warn("Profile loading:", profileError.message);
            }

            // Find an active farm membership.
            const { data: membership, error: memberError } =
                await supabase
                    .from("farm_members")
                    .select("farm_id,role,status")
                    .eq("user_id", currentUser.id)
                    .eq("status", "active")
                    .limit(1)
                    .maybeSingle();

            if (memberError) throw memberError;

            if (!membership) {
                showMessage(
                    "No active farm membership was found for this account.",
                    "error"
                );
                return;
            }

            currentFarmId = membership.farm_id;
            currentRole = membership.role;

            displayAccount(currentUser, profile, currentRole);

            // Load farm information.
            const { data: farm, error: farmError } =
                await supabase
                    .from("farms")
                    .select("*")
                    .eq("id", currentFarmId)
                    .single();

            if (farmError) throw farmError;

            displayFarm(farm);

            // Load farm settings.
            const { data: settings, error: settingsError } =
                await supabase
                    .from("farm_settings")
                    .select("*")
                    .eq("farm_id", currentFarmId)
                    .maybeSingle();

            if (settingsError) throw settingsError;

            farmSettings = settings;

            displaySystemSettings(settings, farm);

            // Restrict saving to authorized farm roles.
            const canEdit = managerRoles.includes(currentRole);

            $("saveFarmSettings").disabled = !canEdit;
            $("saveSystemSettings").disabled = !canEdit;

            if (!canEdit) {
                showMessage(
                    "You can view settings, but only farm owners, admins and managers can edit them.",
                    "error"
                );
            }

        } catch (error) {
            console.error("Settings loading error:", error);

            showMessage(
                error.message || "Unable to load farm settings.",
                "error"
            );
        }
    }

    /* -----------------------------------------------------
       SAVE FARM INFORMATION
    ----------------------------------------------------- */

    farmForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!currentFarmId || !managerRoles.includes(currentRole)) {
            showMessage(
                "You do not have permission to update farm information.",
                "error"
            );
            return;
        }

        const button = $("saveFarmSettings");
        const originalText = "Save Farm Information";

        const farmData = {
            farm_name: $("settingsFarmName").value.trim(),
            farm_type: $("settingsFarmType").value || null,
            location: $("settingsLocation").value.trim() || null,
            district: $("settingsDistrict").value.trim() || null,
            country: $("settingsCountry").value.trim() || "Uganda",
            description: $("settingsDescription").value.trim() || null,
            updated_at: new Date().toISOString()
        };

        if (!farmData.farm_name) {
            showMessage("Please enter your farm name.", "error");
            return;
        }

        setButtonLoading(button, true, originalText);

        try {
            const { error } = await supabase
                .from("farms")
                .update(farmData)
                .eq("id", currentFarmId);

            if (error) throw error;

            displayFarm(farmData);

            showMessage("Farm information saved successfully.");

        } catch (error) {
            console.error("Farm update error:", error);

            showMessage(
                error.message || "Failed to save farm information.",
                "error"
            );

        } finally {
            setButtonLoading(button, false, originalText);
        }
    });

    /* -----------------------------------------------------
       SAVE SYSTEM SETTINGS
    ----------------------------------------------------- */

    systemForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!currentFarmId || !managerRoles.includes(currentRole)) {
            showMessage(
                "You do not have permission to update system settings.",
                "error"
            );
            return;
        }

        const button = $("saveSystemSettings");
        const originalText = "Save System Settings";

        const settingsData = {
            farm_id: currentFarmId,
            currency: $("settingsCurrency").value,
            timezone: $("settingsTimezone").value,
            financial_year_start:
                $("settingsFinancialYearStart").value || null,
            updated_at: new Date().toISOString()
        };

        setButtonLoading(button, true, originalText);

        try {
            let result;

            if (farmSettings?.id) {
                result = await supabase
                    .from("farm_settings")
                    .update({
                        currency: settingsData.currency,
                        timezone: settingsData.timezone,
                        financial_year_start:
                            settingsData.financial_year_start,
                        updated_at: settingsData.updated_at
                    })
                    .eq("id", farmSettings.id)
                    .eq("farm_id", currentFarmId)
                    .select()
                    .single();

            } else {
                result = await supabase
                    .from("farm_settings")
                    .insert(settingsData)
                    .select()
                    .single();
            }

            if (result.error) throw result.error;

            farmSettings = result.data;

            // Keep the farm's currency field synchronized.
            const { error: currencyError } = await supabase
                .from("farms")
                .update({
                    currency: settingsData.currency,
                    updated_at: new Date().toISOString()
                })
                .eq("id", currentFarmId);

            if (currencyError) throw currencyError;

            // Save the date display preference in this browser.
            localStorage.setItem(
                "farmDateFormat",
                $("settingsDateFormat").value
            );

            showMessage("System settings saved successfully.");

        } catch (error) {
            console.error("System settings error:", error);

            showMessage(
                error.message || "Failed to save system settings.",
                "error"
            );

        } finally {
            setButtonLoading(button, false, originalText);
        }
    });

    /* -----------------------------------------------------
       INITIALIZE
    ----------------------------------------------------- */

    await loadSettings();
});
