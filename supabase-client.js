
 // ==========================================
 // FARM MANAGEMENT SYSTEM
 // SUPABASE CLIENT
 // ==========================================

 const SUPABASE_URL = "https://iadiwurpjhgystliycvu.supabase.co";

 const SUPABASE_ANON_KEY = "sb_publishable_cTqqy1yMEDDpED8-TngjxA_48HwtAzc";

 if (!window.supabase) {
     console.error("Supabase library not loaded.");
 } else {
     window.farmSupabase = window.supabase.createClient(
         SUPABASE_URL,
         SUPABASE_ANON_KEY
     );

     console.log("Farm Management System connected successfully.");
 }
