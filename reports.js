```javascript
document.addEventListener("DOMContentLoaded", () => {
    const db = window.farmSupabase;

    if (!db) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    const $ = id => document.getElementById(id);

    let currentUser = window.farmCurrentUser || null;
    let farmId = null;

    let transactions = [];
    let crops = [];
    let livestock = [];
    let inventory = [];
    let workers = [];

    // Stores readable category names against their database IDs.
    const categoryNames = new Map();

    let reportData = {
        income: 0,
        expenses: 0,
        profit: 0,
        count: 0,
        categories: [],
        financial: []
    };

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
        const start = new Date();
        start.setDate(1);

        const offset = start.getTimezoneOffset();

        const monthStart = new Date(
            start.getTime() - offset * 60000
        ).toISOString().slice(0, 10);

        if ($("reportStartDate")) {
            $("reportStartDate").value = monthStart;
        }

        if ($("reportEndDate")) {
            $("reportEndDate").value = today;
        }
    }

    async function getFarm() {
        if (!currentUser) {
            const {
                data: { user },
                error
            } = await db.auth.getUser();

            if (error) throw error;
            currentUser = user;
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

    async function fetchTable(table, columns = "*") {
        const { data, error } = await db
            .from(table)
            .select(columns)
            .eq("farm_id", farmId);

        if (error) throw error;

        return data || [];
    }

    // Supports common category naming conventions.
    function getCategoryLabel(category) {
        return (
            category.category_name ||
            category.name ||
            category.title ||
            category.label ||
            category.description ||
            null
        );
    }

    async function loadCategories() {
        const results = await Promise.allSettled([
            fetchTable("income_categories"),
            fetchTable("expense_categories")
        ]);

        results.forEach(result => {
            if (result.status !== "fulfilled") {
                console.warn(
                    "Could not load a category table:",
                    result.reason
                );
                return;
            }

            result.value.forEach(category => {
                const label = getCategoryLabel(category);

                if (category.id && label) {
                    categoryNames.set(
                        String(category.id),
                        String(label)
                    );
                }
            });
        });
    }

    function getCategoryName(categoryId) {
        if (!categoryId) return "Uncategorised";

        return categoryNames.get(String(categoryId)) ||
            "Uncategorised";
    }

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
    }

    function getDateRange() {
        const start = $("reportStartDate")?.value || "";
        const end = $("reportEndDate")?.value || "";

        if (start && end && start > end) {
            throw new Error(
                "Start date cannot be after end date."
            );
        }

        return { start, end };
    }

    function filterTransactions() {
        const { start, end } = getDateRange();
        const type = $("reportType")?.value || "all";

        return transactions.filter(transaction => {
            const date = transaction.transaction_date;

            const matchesStart = !start || date >= start;
            const matchesEnd = !end || date <= end;

            let matchesType = true;

            if (type === "income") {
                matchesType =
                    transaction.transaction_type === "income";
            }

            if (type === "expenses") {
                matchesType =
                    transaction.transaction_type === "expense";
            }

            if (type === "financial") {
                matchesType = [
                    "income",
                    "expense"
                ].includes(transaction.transaction_type);
            }

            return matchesStart && matchesEnd && matchesType;
        });
    }

    function calculateFinancials(filtered) {
        const income = filtered
            .filter(t => t.transaction_type === "income")
            .reduce(
                (sum, t) => sum + Number(t.amount || 0),
                0
            );

        const expenses = filtered
            .filter(t => t.transaction_type === "expense")
            .reduce(
                (sum, t) => sum + Number(t.amount || 0),
                0
            );

        reportData = {
            income,
            expenses,
            profit: income - expenses,
            count: filtered.length,
            categories: [],
            financial: []
        };

        return reportData;
    }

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

    function updateOperationalCards() {
        const { start, end } = getDateRange();

        const inRange = date => {
            if (!date) return true;

            return (!start || date >= start) &&
                (!end || date <= end);
        };

        const filteredCrops = crops.filter(
            c => inRange(c.planting_date)
        );

        const filteredLivestock = livestock.filter(
            a => inRange(a.acquisition_date)
        );

        const filteredInventory = inventory.filter(
            i => inRange(i.purchase_date)
        );

        const filteredWorkers = workers.filter(
            w => inRange(w.employment_date)
        );

        if ($("reportCrops")) {
            $("reportCrops").textContent =
                filteredCrops.length;
        }

        if ($("reportLivestock")) {
            $("reportLivestock").textContent =
                filteredLivestock.reduce(
                    (sum, a) => sum + Number(a.quantity || 0),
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
            (sum, t) => sum + Number(t.amount || 0),
            0
        );

        const expenseTotal = expenses.reduce(
            (sum, t) => sum + Number(t.amount || 0),
            0
        );

        reportData.financial = [
            {
                type: "Income",
                count: income.length,
                amount: incomeTotal
            },
            {
                type: "Expenses",
                count: expenses.length,
                amount: expenseTotal
            }
        ];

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
                <td>
                    <strong>
                        ${money(incomeTotal - expenseTotal)}
                    </strong>
                </td>
            </tr>
        `;
    }

    // Category names are now loaded from Supabase.
    function renderCategoryTable(filtered) {
        const body = $("categoryReportTable");
        if (!body) return;

        const groups = {};

        filtered.forEach(transaction => {
            const category = getCategoryName(
                transaction.category_id
            );

            const type = transaction.transaction_type;

            const key = `${category}_${type}`;

            if (!groups[key]) {
                groups[key] = {
                    category,
                    type,
                    count: 0,
                    amount: 0
                };
            }

            groups[key].count++;

            groups[key].amount += Number(
                transaction.amount || 0
            );
        });

        const grouped = Object.values(groups);

        reportData.categories = grouped;

        if (!grouped.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="4">
                        No category records found.
                    </td>
                </tr>
            `;
            return;
        }

        body.innerHTML = grouped.map(group => `
            <tr>
                <td>
                    <strong>
                        ${escapeHTML(group.category)}
                    </strong>
                </td>

                <td>
                    <span class="report-type-label">
                        ${escapeHTML(group.type)}
                    </span>
                </td>

                <td>${group.count}</td>

                <td>
                    <strong>${money(group.amount)}</strong>
                </td>
            </tr>
        `).join("");
    }

    async function generateReport() {
        try {
            const filtered = filterTransactions();

            const financial = calculateFinancials(filtered);

            updateFinancialCards(financial);
            updateOperationalCards();
            renderFinancialTable(filtered);
            renderCategoryTable(filtered);

        } catch (error) {
            notify(
                error.message || "Unable to generate report."
            );
        }
    }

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

            start = new Date(
                today.getTime() - offset * 60000
            ).toISOString().slice(0, 10);
        }

        if (period === "month") {
            start = `${end.slice(0, 7)}-01`;
        }

        if (period === "year") {
            start = `${end.slice(0, 4)}-01-01`;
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

            const csv = [
                headers,
                ...rows
            ].map(row =>
                row.map(value =>
                    `"${String(value ?? "").replace(/"/g, '""')}"`
                ).join(",")
            ).join("\n");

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
            notify(
                error.message || "Unable to export report."
            );
        }
    }

    $("generateReport")?.addEventListener(
        "click",
        generateReport
    );

    $("exportReport")?.addEventListener(
        "click",
        exportReport
    );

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

    async function init() {
        try {
            setDefaultDates();

            await getFarm();
            await loadAllRecords();
            await generateReport();

        } catch (error) {
            console.error(
                "Reports module error:",
                error
            );

            notify(
                error.message ||
                "Unable to load farm reports."
            );
        }
    }

    init();
});
```
