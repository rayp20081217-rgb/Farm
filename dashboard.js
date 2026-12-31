
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    // ==========================================
    // 1. INITIALIZATION
    // ==========================================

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

    // ==========================================
    // 2. AUTHENTICATION
    // ==========================================

    const {
        data: sessionData,
        error: sessionError
    } = await supabase.auth.getSession();

    if (sessionError || !sessionData?.session) {
        window.location.replace("./index.html");
        return;
    }

    const user = sessionData.session.user;

    window.farmCurrentUser = user;

    // ==========================================
    // 3. USER PROFILE
    // ==========================================

    const {
        data: profile,
        error: profileError
    } = await supabase
        .from("profiles")
        .select("full_name,email")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) {
        console.error(
            "Profile loading error:",
            profileError.message
        );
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

    if ($("userName")) {
        $("userName").textContent = fullName;
    }

    if ($("userAvatar")) {
        $("userAvatar").textContent = initials;
    }

    if ($("userPhoto")) {
        $("userPhoto").alt = fullName;
        $("userPhoto").title = fullName;
    }

    // ==========================================
    // 4. FARM MEMBERSHIP AND FARM SELECTION
    // ==========================================

    const selectedFarmId =
        localStorage.getItem("activeFarmId");

    const {
        data: memberships,
        error: memberError
    } = await supabase
        .from("farm_members")
        .select("farm_id,role,status")
        .eq("user_id", user.id)
        .eq("status", "active");

    if (memberError) {
        showError(
            "Unable to load farm membership: " +
            memberError.message
        );
        return;
    }

    if (!memberships || memberships.length === 0) {
        localStorage.removeItem("activeFarmId");
        window.location.replace("./register.html");
        return;
    }

    let membership = null;

    if (selectedFarmId) {
        membership = memberships.find(
            item => item.farm_id === selectedFarmId
        );

        // Previously selected farm is no longer accessible.
        if (!membership) {
            localStorage.removeItem("activeFarmId");
        }
    }

    if (!membership) {

        if (memberships.length === 1) {
            membership = memberships[0];

        } else {
            // Multiple farms: require an explicit selection.
            window.location.replace("./register.html");
            return;
        }
    }

    const farmId = membership.farm_id;

    localStorage.setItem("activeFarmId", farmId);

    const role = membership.role
        ? membership.role.charAt(0).toUpperCase() +
          membership.role.slice(1)
        : "Farm User";

    if ($("userRole")) {
        $("userRole").textContent = role;
    }

    window.farmCurrentMembership = membership;

    // ==========================================
    // 5. FARM INFORMATION
    // ==========================================

    const {
        data: farm,
        error: farmError
    } = await supabase
        .from("farms")
        .select(
            "farm_name,location,district,country,currency"
        )
        .eq("id", farmId)
        .single();

    if (farmError || !farm) {
        showError(
            "Unable to load farm information: " +
            (farmError?.message || "Farm not found.")
        );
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

    // ==========================================
    // 6. DASHBOARD FINANCIAL SUMMARY
    // ==========================================

    const isDashboard =
        $("totalIncome") &&
        $("totalExpenses") &&
        $("netBalance") &&
        $("totalTransactions");

    if (isDashboard) {

        const {
            data: summaryData,
            error: summaryError
        } = await supabase.rpc(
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
            showError(
                "No dashboard summary is available."
            );
            return;
        }

        const income =
            Number(summary.total_income) || 0;

        const expenses =
            Number(summary.total_expenses) || 0;

        const balance = income - expenses;

        $("totalIncome").textContent =
            formatMoney(income);

        $("totalExpenses").textContent =
            formatMoney(expenses);

        $("netBalance").textContent =
            formatMoney(balance);

        $("totalTransactions").textContent =
            Number(summary.transaction_count) || 0;

        $("netBalance").classList.toggle(
            "expense-text",
            balance < 0
        );

        // ======================================
        // RECENT TRANSACTIONS
        // ======================================

        const transactions =
            summary.recent_transactions || [];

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

                tbody.innerHTML = transactions
                    .map(transaction => {

                        const isIncome =
                            transaction.transaction_type === "income";

                        const date = new Date(
                            transaction.transaction_date +
                            "T00:00:00"
                        );

                        return `
                            <tr>
                                <td>
                                    ${escapeHTML(
                                        date.toLocaleDateString("en-UG")
                                    )}
                                </td>

                                <td>
                                    ${escapeHTML(
                                        transaction.description ||
                                        "No description"
                                    )}
                                </td>

                                <td>
                                    ${isIncome ? "Income" : "Expense"}
                                </td>

                                <td class="${
                                    isIncome
                                        ? "income-text"
                                        : "expense-text"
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

        // ======================================
        // CURRENT DATE
        // ======================================

        if ($("currentDate")) {
            $("currentDate").textContent =
                new Date().toLocaleDateString("en-UG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                });
        }
    }

    // ==========================================
    // 7. MOBILE SIDEBAR NAVIGATION
    // ==========================================

    const menuToggle = $("menuToggle");
    const sidebar = $("sidebar");
    const overlay = $("sidebarOverlay");

    if (menuToggle && sidebar) {

        function openSidebar() {

            sidebar.classList.add("open");

            if (overlay) {
                overlay.classList.add("show");
            }

            menuToggle.setAttribute(
                "aria-expanded",
                "true"
            );

            document.body.classList.add(
                "sidebar-open"
            );
        }

        function closeSidebar() {

            sidebar.classList.remove("open");

            if (overlay) {
                overlay.classList.remove("show");
            }

            menuToggle.setAttribute(
                "aria-expanded",
                "false"
            );

            document.body.classList.remove(
                "sidebar-open"
            );
        }

        function toggleSidebar() {

            if (sidebar.classList.contains("open")) {
                closeSidebar();
            } else {
                openSidebar();
            }
        }

        menuToggle.addEventListener(
            "click",
            toggleSidebar
        );

        if (overlay) {
            overlay.addEventListener(
                "click",
                closeSidebar
            );
        }

        sidebar.querySelectorAll("a").forEach(link => {

            link.addEventListener("click", () => {

                if (window.innerWidth <= 768) {
                    closeSidebar();
                }

            });

        });

        document.addEventListener("keydown", event => {

            if (
                event.key === "Escape" &&
                sidebar.classList.contains("open")
            ) {
                closeSidebar();
            }

        });

        window.addEventListener("resize", () => {

            if (window.innerWidth > 768) {
                closeSidebar();
            }

        });
    }

    // ==========================================
    // 8. GLOBAL FARM CONTEXT
    // ==========================================

    window.farmCurrentId = farmId;

    console.log(
        "Farm dashboard initialized successfully.",
        {
            farmId,
            farmName: farm.farm_name,
            role: membership.role
        }
    );

});
