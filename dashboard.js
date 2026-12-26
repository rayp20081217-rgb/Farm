
document.addEventListener("DOMContentLoaded", async () => {

    const supabase = window.farmSupabase;

    if (!supabase) {
        window.location.replace("./index.html");
        return;
    }

    const $ = id => document.getElementById(id);

    const message = $("dashboardMessage");

    const formatMoney = amount => {
        return "UGX " + new Intl.NumberFormat("en-UG", {
            maximumFractionDigits: 0
        }).format(Number(amount) || 0);
    };

    const escapeHTML = value => {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    };

    function showError(text) {
        message.hidden = false;
        message.textContent = text;
    }

    // ====================================
    // CURRENT SESSION
    // ====================================

    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
        window.location.replace("./index.html");
        return;
    }

    const user = sessionData.session.user;

    // ====================================
    // USER PROFILE
    // ====================================

    const { data: profile } = await supabase
        .from("profiles")
        .select("full_name,email")
        .eq("id", user.id)
        .maybeSingle();

    const fullName = profile?.full_name ||
        user.user_metadata?.full_name ||
        user.email ||
        "Farm User";

    $("userName").textContent = fullName;

    $("userAvatar").textContent = fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0])
        .join("")
        .toUpperCase();

    // ====================================
    // FARM MEMBERSHIP
    // ====================================

    const { data: membership, error: memberError } =
        await supabase
            .from("farm_members")
            .select("farm_id,role")
            .eq("user_id", user.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

    if (memberError) {
        showError("Unable to load farm membership: " + memberError.message);
        return;
    }

    if (!membership) {
        window.location.replace("./farm-setup.html");
        return;
    }

    $("userRole").textContent =
        membership.role.charAt(0).toUpperCase() +
        membership.role.slice(1);

    const farmId = membership.farm_id;

    // ====================================
    // FARM INFORMATION
    // ====================================

    const { data: farm, error: farmError } = await supabase
        .from("farms")
        .select("farm_name,location,district,currency")
        .eq("id", farmId)
        .single();

    if (farmError || !farm) {
        showError("Unable to load farm information.");
        return;
    }

    $("farmName").textContent = farm.farm_name;

    $("farmLocation").textContent = [
        farm.location,
        farm.district,
        farm.country || "Uganda"
    ].filter(Boolean).join(", ");

    // ====================================
    // FINANCIAL SUMMARY
    // ====================================

    const { data: summaryData, error: summaryError } =
        await supabase.rpc("get_farm_dashboard_summary", {
            p_farm_id: farmId
        });

    if (summaryError) {
        showError("Unable to load financial summary: " +
            summaryError.message);
        return;
    }

    const summary = Array.isArray(summaryData)
        ? summaryData[0]
        : summaryData;

    if (!summary) {
        showError("No dashboard summary is available.");
        return;
    }

    const income = Number(summary.total_income) || 0;
    const expenses = Number(summary.total_expenses) || 0;
    const balance = income - expenses;

    $("totalIncome").textContent = formatMoney(income);
    $("totalExpenses").textContent = formatMoney(expenses);
    $("netBalance").textContent = formatMoney(balance);
    $("totalTransactions").textContent =
        Number(summary.transaction_count) || 0;

    $("netBalance").classList.toggle(
        "expense-text",
        balance < 0
    );

    // ====================================
    // RECENT TRANSACTIONS
    // ====================================

    const transactions = summary.recent_transactions || [];
    const tbody = $("recentTransactions");

    if (!transactions.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="empty-state">
                    No transactions recorded yet.
                </td>
            </tr>
        `;

    } else {

        tbody.innerHTML = transactions.map(transaction => {

            const isIncome =
                transaction.transaction_type === "income";

            const type = isIncome ? "Income" : "Expense";

            const date = new Date(
                transaction.transaction_date + "T00:00:00"
            );

            return `
                <tr>
                    <td>${escapeHTML(
                        date.toLocaleDateString("en-UG")
                    )}</td>

                    <td>${escapeHTML(
                        transaction.description || "No description"
                    )}</td>

                    <td>${type}</td>

                    <td class="${isIncome ? "income-text" : "expense-text"}">
                        ${isIncome ? "+" : "-"}${escapeHTML(
                            formatMoney(transaction.amount)
                        )}
                    </td>
                </tr>
            `;

        }).join("");

    }

    // ====================================
    // DATE
    // ====================================

    $("currentDate").textContent =
        new Date().toLocaleDateString("en-UG", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });

    // ====================================
    // MOBILE NAVIGATION
    // ====================================

    const menuToggle = $("menuToggle");
    const sidebar = $("sidebar");
    const overlay = $("sidebarOverlay");

    function closeSidebar() {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
    }

    menuToggle.addEventListener("click", () => {
        sidebar.classList.toggle("open");
        overlay.classList.toggle("show");
    });

    overlay.addEventListener("click", closeSidebar);

    sidebar.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    console.log("Farm dashboard loaded successfully.");

});
