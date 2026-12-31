
/* =====================================================
   RAYP FARM MANAGEMENT SYSTEM
   SUPABASE CLIENT CONFIGURATION
===================================================== */

(function () {
    "use strict";

    const SUPABASE_URL =
        "https://iadiwurpjhgystliycvu.supabase.co";

    // Public publishable key only.
    // Never place an sb_secret_ key in frontend JavaScript.
    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_cTqqy1yMEDDpED8-TngjxA_48HwtAzc";

    /* =================================================
       CHECK SUPABASE LIBRARY
    ================================================= */

    if (!window.supabase) {
        console.error(
            "Farm Supabase: Supabase library was not loaded."
        );
        return;
    }

    /* =================================================
       PREVENT DUPLICATE INITIALIZATION
    ================================================= */

    if (window.farmSupabase) {
        console.info(
            "Farm Supabase client is already initialized."
        );
        return;
    }

    /* =================================================
       INITIALIZE CLIENT
    ================================================= */

    try {
        window.farmSupabase =
            window.supabase.createClient(
                SUPABASE_URL,
                SUPABASE_PUBLISHABLE_KEY,
                {
                    auth: {
                        autoRefreshToken: true,
                        persistSession: true,
                        detectSessionInUrl: true,
                        storageKey: "rayp-farm-auth"
                    },

                    global: {
                        headers: {
                            "X-Client-Info":
                                "rayp-farm-management-system"
                        }
                    }
                }
            );

        console.info(
            "Farm Supabase client initialized successfully."
        );

    } catch (error) {
        console.error(
            "Farm Supabase initialization failed:",
            error
        );

        window.farmSupabase = null;
    }

})();
