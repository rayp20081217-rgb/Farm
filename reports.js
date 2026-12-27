
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const db = window.farmSupabase;
    const $ = id => document.getElementById(id);

    if (!db) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    let currentUser = window.farmCurrentUser || null;
    let farmId = null;

    let transactions = [];
    let crops = [];
    let livestock = [];
    let inventory = [];
    let workers = [];

    const categoryNames = new Map();

    const money = value =>
        "UGX " + Number(value || 0).toLocaleString("en-UG", {
            maximumFractionDigits: 2
        });

    function notify(message) {
        alert(message);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function todayString() {
        const date = new Date();
        const offset = date.getTimezoneOffset();

        return new Date(date.getTime() - offset * 60000)
            .toISOString().slice(0, 10);
    }

    function setDefaultDates() {
        const today = todayString();
        const monthStart = today.slice(0, 8) + "01";

        if ($("reportStartDate")) {
            $("reportStartDate").value = monthStart;
        }

        if ($("reportEndDate")) {
            $("reportEndDate").value = today;
        }
    }

    // GET LOGGED-IN USER AND ACTIVE FARM
    async function getFarm() {
        if (!currentUser) {
            const { data, error } = await db.auth.getUser();

            if (error) throw error;

            currentUser = data.user;
        }

        if (!currentUser) {
            throw new Error("Please log in again.");
        }

        const { data, error } = await db
            .from("farm_members")
            .select("farm_id")
            .eq("user_id", currentUser.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error("No active farm membership found.");
        }

        farmId = data.farm_id;
    }

    // LOAD A TABLE WITHOUT STOPPING OTHER REPORTS
    async function fetchTable(table) {
        const { data, error } = await db
            .from(table)
            .select("*")
            .eq("farm_id", farmId);

        if (error) {
            console.error("Error loading " + table + ":", error);
            return [];
        }

        return data || [];
    }

    // LOAD CATEGORY NAMES
    async function loadCategories() {
        categoryNames.clear();

        const tables = [
            "income_categories",
            "expense_categories"
        ];

        for (const table of tables) {
            const { data, error } = await db
                .from(table)
                .select("id, category_name")
                .eq("farm_id", farmId);

            if (error) {
                console.error("Category loading error:", table, error);
                continue;
            }

            (data || []).forEach(category => {
                if (category.id && category.category_name) {
                    categoryNames.set(
                        String(category.id),
                        category.category_name
                    );
                }
            });
        }
    }

    function getCategoryName(id) {
        if (!id) return "Uncategorised";

        return categoryNames.get(String(id)) || "Uncategorised";
    }

    // LOAD ALL FARM RECORDS
    async function loadAllRecords() {
        const results = await Promise.all([
            fetchTable("transactions"),
            fetchTable("farm_crops"),
            fetchTable("farm_livestock"),
            fetchTable("farm_inventory"),
            fetchTable("farm_workers")
        ]);

        transactions = results[0];
        crops = results[1];
        livestock = results[2];
        inventory = results[3];
        workers = results[4];

        await loadCategories();

        console.log("Reports data loaded:", {
            transactions: transactions.length,
            crops: crops.length,
            livestock: livestock.length,
            inventory: inventory.length,
            workers: workers.length
        });
    }

    // DATE RANGE
    function getDateRange() {
        const start = $("reportStartDate")?.value || "";
        const end = $("reportEndDate")?.value || "";

        if (start && end && start > end) {
            throw new Error("Start date cannot be after end date.");
        }

        return { start, end };
    }

    // FILTER TRANSACTIONS
    function filterTransactions() {
        const { start, end } = getDateRange();
        const type = $("reportType")?.value || "all";

        return transactions.filter(transaction => {
            const date = transaction.transaction_date || "";

            const matchesDate =
                (!start || date >= start) &&
                (!end || date <= end);

            let matchesType = true;

            if (type === "income") {
                matchesType =
                    transaction.transaction_type === "income";
            } else if (type === "expenses") {
                matchesType =
                    transaction.transaction_type === "expense";
            } else if (type === "financial") {
                matchesType = [
                    "income",
                    "expense"
                ].includes(transaction.transaction_type);
            }

            return matchesDate && matchesType;
        });
    }

    // FINANCIAL TOTALS
    function calculateFinancials(filtered) {
        const income = filtered
            .filter(t => t.transaction_type === "income")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const expenses = filtered
            .filter(t => t.transaction_type === "expense")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        return {
            income,
            expenses,
            profit: income - expenses,
            count: filtered.length
        };
    }

    // FINANCIAL SUMMARY CARDS
    function updateFinancialCards(data) {
        if ($("reportIncome")) {
            $("reportIncome").textContent = money(data.income);
        }

        if ($("reportExpenses")) {
            $("reportExpenses").textContent = money(data.expenses);
        }

        if ($("reportProfit")) {
            $("reportProfit").textContent = money(data.profit);
            $("reportProfit").style.color =
                data.profit >= 0 ? "#146c43" : "#dc3545";
        }

        if ($("reportTransactions")) {
            $("reportTransactions").textContent = data.count;
        }
    }

    // OPERATIONAL SUMMARY CARDS
    function updateOperationalCards() {
        const { start, end } = getDateRange();

        const inRange = date => {
            if (!date) return true;

            return (!start || date >= start) &&
                (!end || date <= end);
        };

        const filteredCrops = crops.filter(
            item => inRange(item.planting_date)
        );

        const filteredLivestock = livestock.filter(
            item => inRange(item.acquisition_date)
        );

        const filteredInventory = inventory.filter(
            item => inRange(item.purchase_date)
        );

        const filteredWorkers = workers.filter(
            item => inRange(item.employment_date)
        );

        if ($("reportCrops")) {
            $("reportCrops").textContent = filteredCrops.length;
        }

        if ($("reportLivestock")) {
            $("reportLivestock").textContent =
                filteredLivestock.reduce(
                    (sum, item) => sum + Number(item.quantity || 0),
                    0
                );
        }

        if ($("reportInventory")) {
            $("reportInventory").textContent =
                filteredInventory.length;
        }

        if ($("reportWorkers")) {
            $("reportWorkers").textContent =
                filteredWorkers.length;
        }
    }

    // FINANCIAL BREAKDOWN TABLE
    function renderFinancialTable(filtered) {
        const body = $("financialReportTable");
        if (!body) return;

        const income = filtered.filter(
            t => t.transaction_type === "income"
        );

        const expenses = filtered.filter(
            t => t.transaction_type === "expense"
        );

        const incomeTotal = income.reduce(
            (sum, t) => sum + Number(t.amount || 0), 0
        );

        const expenseTotal = expenses.reduce(
            (sum, t) => sum + Number(t.amount || 0), 0
        );

        body.innerHTML = `
            <tr>
                <td>Income</td>
                <td>${income.length}</td>
                <td>${money(incomeTotal)}</td>
            </tr>
            <tr>
                <td>Expenses</td>
                <td>${expenses.length}</td>
                <td>${money(expenseTotal)}</td>
            </tr>
            <tr>
                <td><strong>Net Profit / Loss</strong></td>
                <td>—</td>
                <td><strong>${money(incomeTotal - expenseTotal)}</strong></td>
            </tr>
        `;
    }

    // CATEGORY BREAKDOWN TABLE
    function renderCategoryTable(filtered) {
        const body = $("categoryReportTable");
        if (!body) return;

        const groups = {};

        filtered.forEach(transaction => {
            const category = getCategoryName(transaction.category_id);
            const type = transaction.transaction_type;
            const key = category + "_" + type;

            if (!groups[key]) {
                groups[key] = {
                    category,
                    type,
                    count: 0,
                    amount: 0
                };
            }

            groups[key].count++;
            groups[key].amount += Number(transaction.amount || 0);
        });

        const grouped = Object.values(groups);

        if (!grouped.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="4">No category records found.</td>
                </tr>
            `;
            return;
        }

        body.innerHTML = grouped.map(group => `
            <tr>
                <td><strong>${escapeHTML(group.category)}</strong></td>
                <td>
                    <span class="report-type-label">
                        ${escapeHTML(group.type)}
                    </span>
                </td>
                <td>${group.count}</td>
                <td><strong>${money(group.amount)}</strong></td>
            </tr>
        `).join("");
    }

    // GENERATE REPORT
    async function generateReport() {
        try {
            const filtered = filterTransactions();
            const totals = calculateFinancials(filtered);

            updateFinancialCards(totals);
            updateOperationalCards();

            renderFinancialTable(filtered);
            renderCategoryTable(filtered);

        } catch (error) {
            console.error("Report generation error:", error);
            notify(error.message || "Unable to generate report.");
        }
    }

    // QUICK PERIOD FILTERS
    function applyQuickPeriod() {
        const period = $("reportQuickPeriod")?.value;
        if (!period) return;

        const today = new Date();
        const end = todayString();
        let start = "";

        if (period === "today") {
            start = end;
        }

        if (period === "week") {
            const day = today.getDay();
            const difference = day === 0 ? 6 : day - 1;

            today.setDate(today.getDate() - difference);

            const offset = today.getTimezoneOffset();

            start = new Date(today.getTime() - offset * 60000)
                .toISOString().slice(0, 10);
        }

        if (period === "month") {
            start = end.slice(0, 8) + "01";
        }

        if (period === "year") {
            start = end.slice(0, 4) + "-01-01";
        }

        if (period === "all") {
            start = "";
        }

        if ($("reportStartDate")) {
            $("reportStartDate").value = start;
        }

        if ($("reportEndDate")) {
            $("reportEndDate").value =
                period === "all" ? "" : end;
        }

        generateReport();
    }

    // EXPORT CSV
    function exportReport() {
        try {
            const filtered = filterTransactions();

            if (!filtered.length) {
                notify("There are no transactions to export.");
                return;
            }

            const headers = [
                "Date",
                "Transaction Type",
                "Category",
                "Reference",
                "Description",
                "Payment Method",
                "Amount"
            ];

            const rows = filtered.map(t => [
                t.transaction_date,
                t.transaction_type,
                getCategoryName(t.category_id),
                t.reference_number,
                t.description,
                t.payment_method,
                t.amount
            ]);

            const csv = [headers, ...rows]
                .map(row => row.map(value =>
                    '"' + String(value ?? "").replace(/"/g, '""') + '"'
                ).join(","))
                .join("\n");

            const blob = new Blob([csv], {
                type: "text/csv;charset=utf-8;"
            });

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = "farm-financial-report.csv";

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(url);

        } catch (error) {
            console.error("Report export error:", error);
            notify(error.message || "Unable to export report.");
        }
    }

    // EVENT LISTENERS
    $("generateReport")?.addEventListener("click", generateReport);
    $("exportReport")?.addEventListener("click", exportReport);

    $("reportQuickPeriod")?.addEventListener(
        "change",
        applyQuickPeriod
    );

    $("reportStartDate")?.addEventListener(
        "change",
        generateReport
    );

    $("reportEndDate")?.addEventListener(
        "change",
        generateReport
    );

    $("reportType")?.addEventListener(
        "change",
        generateReport
    );

    // INITIALIZE
    try {
        setDefaultDates();

        await getFarm();
        await loadAllRecords();
        await generateReport();

        console.log("Farm Reports initialized successfully.");

    } catch (error) {
        console.error("Reports initialization error:", error);

        notify(
            "Reports could not load: " +
            (error.message || "Unknown error")
        );
    }
});
