
document.documentElement.classList.add("auth-checking");

document.addEventListener("DOMContentLoaded", async () => {

    const supabase = window.farmSupabase;

    if (!supabase) {
        window.location.replace("./index.html");
        return;
    }

    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session) {
        window.location.replace("./index.html");
        return;
    }

    window.farmCurrentUser = data.session.user;

    document.documentElement.classList.remove("auth-checking");

    window.dispatchEvent(new CustomEvent("farmAuthenticated", {
        detail: data.session.user
    }));

});
