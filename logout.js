
document.addEventListener("DOMContentLoaded", () => {

    const logoutButton = document.getElementById("logoutButton");

    if (!logoutButton) return;

    logoutButton.addEventListener("click", async () => {

        if (!confirm("Are you sure you want to log out?")) return;

        logoutButton.disabled = true;

        const { error } = await window.farmSupabase.auth.signOut();

        if (error) {
            console.error("Logout failed:", error.message);
            alert("Unable to log out. Please try again.");
            logoutButton.disabled = false;
            return;
        }

        window.location.replace("./index.html");

    });

});
