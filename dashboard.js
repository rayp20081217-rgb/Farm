
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const supabase = window.farmSupabase;

    if (!supabase) {
        console.error("Farm Supabase client unavailable.");
        return;
    }

    const $ = id => document.getElementById(id);

    const formatMoney = amount =>
        "UGX " + new Intl.NumberFormat("en-UG", {
            maximumFractionDigits: 0
        }).format(Number(amount) || 0);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    function showError(message) {
        const element = $("dashboardMessage");

        if (element) {
            element.hidden = false;
            element.textContent = message;
        }

        console.error(message);
    }

    // ====================================
    // 1. AUTHENTICATION
    // ====================================

    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
        window.location.replace("./index.html");
        return;
    }

    const user = sessionData.session.user;

    window.farmCurrentUser = user;

    // ====================================
    // 2. USER PROFILE
    // ====================================

    const { data: profile, error: profileError } =
        await supabase
            .from("profiles")
            .select("full_name,email")
            .eq("id", user.id)
            .maybeSingle();

    if (profileError) {
        console.error("Profile loading error:", profileError.message);
    }

    const fullName =
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.email ||
        "Farm User";

    const initials = fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0])
        .join("")
        .toUpperCase();

    // Dashboard profile elements
    if ($("userName")) {
        $("userName").textContent = fullName;
    }

    if ($("userAvatar")) {
        $("userAvatar").textContent = initials;
    }

    // Income and other module profile image
    if ($("userPhoto")) {
        $("userPhoto").alt = fullName;
        $("userPhoto").title = fullName;
    }

    // ====================================
    // 3. FARM MEMBERSHIP
    // ====================================

    const { data: membership, error: memberError } =
        await supabase
            .from("farm_members")
            .select("farm_id,role,status")
            .eq("user_id", user.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

    if (memberError) {
        showError(
            "Unable to load farm membership: " +
            memberError.message
        );
        return;
    }

    if (!membership) {
        window.location.replace("./farm-setup.html");
        return;
    }

    const farmId = membership.farm_id;

    const role = membership.role
        ? membership.role.charAt(0).toUpperCase() +
          membership.role.slice(1)
        : "Farm User";

    if ($("userRole")) {
        $("userRole").textContent = role;
    }

    window.farmCurrentMembership = membership;

    // ====================================
    // 4. FARM INFORMATION
    // ====================================

    const { data: farm, error: farmError } =
        await supabase
            .from("farms")
            .select("farm_name,location,district,country,currency")
            .eq("id", farmId)
            .single();

    if (farmError || !farm) {
        showError("Unable to load farm information.");
        return;
    }

    window.farmCurrentFarm = farm;

    if ($("farmName")) {
        $("farmName").textContent = farm.farm_name;
    }

    if ($("farmLocation")) {
        $("farmLocation").textContent = [
            farm.location,
            farm.district,
            farm.country || "Uganda"
        ].filter(Boolean).join(", ");
    }

    // ====================================
    // 5. DASHBOARD-ONLY CONTENT
    // ====================================

    const isDashboard =
        $("totalIncome") &&
        $("totalExpenses") &&
        $("netBalance") &&
        $("totalTransactions");

    if (isDashboard) {

        const { data: summaryData, error: summaryError } =
            await supabase.rpc(
                "get_farm_dashboard_summary",
                {
                    p_farm_id: farmId
                }
            );

        if (summaryError) {
            showError(
                "Unable to load financial summary: " +
                summaryError.message
            );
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

        // Recent transactions
        const transactions = summary.recent_transactions || [];
        const tbody = $("recentTransactions");

        if (tbody) {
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

                            <td>${isIncome ? "Income" : "Expense"}</td>

                            <td class="${
                                isIncome ? "income-text" : "expense-text"
                            }">
                                ${isIncome ? "+" : "-"}${escapeHTML(
                                    formatMoney(transaction.amount)
                                )}
                            </td>
                        </tr>
                    `;
                }).join("");
            }
        }

        if ($("currentDate")) {
            $("currentDate").textContent =
                new Date().toLocaleDateString("en-UG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                });
        }
    }

    // ====================================
    // 6. MOBILE NAVIGATION
    // ====================================

    const menuToggle = $("menuToggle");
    const sidebar = $("sidebar");
    const overlay = $("sidebarOverlay");

    if (menuToggle && sidebar && overlay) {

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
    }

    console.log(
        "Farm shared profile and page initialization completed."
    );
    /* AUTO-CLOSE MOBILE NAVIGATION AFTER LINK SELECTION */

document.addEventListener("DOMContentLoaded", function () {
    const sidebar = document.getElementById("sidebar");
    const menuToggle = document.getElementById("menuToggle");
    const sidebarOverlay = document.getElementById("sidebarOverlay");

    if (!sidebar || !menuToggle) return;

    sidebar.querySelectorAll(".sidebar-nav a").forEach(function (link) {
        link.addEventListener("click", function () {
            if (window.innerWidth <= 768) {
                // Use the existing menu toggle logic.
                menuToggle.click();
            }
        });
    });
});
});
