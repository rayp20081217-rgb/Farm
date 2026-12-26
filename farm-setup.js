
document.addEventListener("DOMContentLoaded", async () => {

    const supabase = window.farmSupabase;

    if (!supabase) {
        alert("Database connection unavailable.");
        return;
    }

    const form = document.getElementById("farmForm");
    const message = document.getElementById("farmMessage");
    const button = document.getElementById("createFarmButton");

    function showMessage(text, type = "error") {
        message.hidden = false;
        message.textContent = text;
        message.className = `auth-message ${type}`;
    }

    // Require authenticated user

    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
        window.location.replace("./index.html");
        return;
    }

    // Check whether user already belongs to a farm

    const { data: memberships, error: memberError } =
        await supabase
            .from("farm_members")
            .select("farm_id")
            .eq("user_id", sessionData.session.user.id)
            .eq("status", "active")
            .limit(1);

    if (memberError) {
        showMessage(memberError.message);
        return;
    }

    if (memberships.length > 0) {
        window.location.replace("./dashboard.html");
        return;
    }

    form.addEventListener("submit", async (event) => {

        event.preventDefault();

        const farmName =
            document.getElementById("farmName").value.trim();

        const location =
            document.getElementById("farmLocation").value.trim();

        const district =
            document.getElementById("farmDistrict").value.trim();

        const description =
            document.getElementById("farmDescription").value.trim();

        if (farmName.length < 2) {
            showMessage("Please enter a valid farm name.");
            return;
        }

        button.disabled = true;
        button.textContent = "Creating farm...";
        message.hidden = true;

        try {

            const { data: farmId, error } = await supabase.rpc(
                "create_farm",
                {
                    p_farm_name: farmName,
                    p_location: location || null,
                    p_district: district || null,
                    p_description: description || null
                }
            );

            if (error) throw error;

            if (!farmId) {
                throw new Error("Farm creation returned no ID.");
            }

            window.location.replace("./dashboard.html");

        } catch (error) {

            console.error("Farm creation error:", error);

            showMessage(error.message || "Unable to create farm.");

            button.disabled = false;
            button.textContent = "Create My Farm";
        }
    });

});
