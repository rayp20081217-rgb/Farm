
// ==========================================
// FARM MANAGEMENT SYSTEM
// SUPABASE CLIENT CONNECTION
// ==========================================

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";

const SUPABASE_ANON_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (!window.supabase) {
    console.error("Supabase library not loaded.");
} else {
    window.farmSupabase = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );

    console.log("Farm Management System connected to Supabase.");
}
