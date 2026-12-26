
document.addEventListener("DOMContentLoaded", async () => {

    const supabase = window.farmSupabase;
    const status = document.getElementById("dashboardStatus");

    if (!supabase) return;

    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData.session) return;

    const userId = sessionData.session.user.id;

    const { data, error } = await supabase
        .from("farm_members")
        .select("farm_id")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1);

    if (error) {
        status.textContent = "Unable to load your farm. Please refresh.";
        console.error(error);
        return;
    }

    if (!data || data.length === 0) {
        window.location.replace("./farm-setup.html");
        return;
    }

    status.textContent = "Your farm is ready! Dashboard setup is next.";

});
