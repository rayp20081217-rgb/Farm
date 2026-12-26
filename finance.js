
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    // =========================================
    // FARM MANAGEMENT SYSTEM
    // FINANCIAL MANAGEMENT
    // =========================================

    const supabase = window.farmSupabase;

    if (!supabase) {
        console.error("Farm Supabase client unavailable.");
        showNotification("Database connection unavailable.", "error");
        return;
    }

    const $ = id => document.getElementById(id);

    let currentUser = null;
    let currentFarm = null;
    let farmId = null;
    let currency = "UGX";

    let transactions = [];
    let accounts = [];
    let incomeCategories = [];
    let expenseCategories = [];

    // =========================================
    // ELEMENTS
    // =========================================

    const transactionForm = $("transactionForm");
    const transactionFormSection = $("transactionFormSection");
    const accountForm = $("accountForm");
    const accountFormSection = $("accountFormSection");
    const categoryForm = $("categoryForm");
    const categoryFormSection = $("categoryFormSection");

    const transactionTableBody = $("transactionTableBody");
    const accountTableBody = $("accountTableBody");

    const transactionType = $("transactionType");
    const transactionCategory = $("transactionCategory");
    const transactionAccount = $("transactionAccount");

    // =========================================
    // HELPERS
    // =========================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatMoney(amount) {
        return new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency,
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function formatDate(date) {
        if (!date) return "—";

        const parsed = new Date(date + "T00:00:00");

        return Number.isNaN(parsed.getTime())
            ? "—"
            : parsed.toLocaleDateString("en-UG", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
    }

    function showNotification(message, type = "success") {
        const notification = $("financeNotification");

        if (!notification) {
            console.log(message);
            return;
        }

        notification.textContent = message;
        notification.style.background =
            type === "error" ? "#a93232" : "#173d2b";

        notification.classList.add("show");

        clearTimeout(showNotification.timer);

        showNotification.timer = setTimeout(() => {
            notification.classList.remove("show");
        }, 3500);
    }

    function setLoading(button, loading, text = "Saving...") {
        if (!button) return;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.disabled = true;
            button.textContent = text;
        } else {
            button.disabled = false;
            button.textContent =
                button.dataset.originalText || button.textContent;
        }
    }

    function getToday() {
        const now = new Date();
        const local = new Date(
            now.getTime() - now.getTimezoneOffset() * 60000
        );

        return local.toISOString().split("T")[0];
    }

    function showSection(section) {
        [
            transactionFormSection,
            accountFormSection,
            categoryFormSection
        ].forEach(item => {
            if (item) item.hidden = item !== section;
        });

        section?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function getErrorMessage(error) {
        return error?.message || "Something went wrong. Please try again.";
    }

    // =========================================
    // AUTHENTICATION AND FARM
    // =========================================

    async function initializeFinance() {
        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError || !sessionData.session) {
            window.location.replace("index.html");
            return false;
        }

        currentUser = sessionData.session.user;

        const { data: membership, error: membershipError } =
            await supabase
                .from("farm_members")
                .select("farm_id, role")
                .eq("user_id", currentUser.id)
                .eq("status", "active")
                .order("created_at", { ascending: true })
                .limit(1)
                .maybeSingle();

        if (membershipError) {
            throw membershipError;
        }

        if (!membership) {
            window.location.replace("farm-setup.html");
            return false;
        }

        farmId = membership.farm_id;

        const { data: farm, error: farmError } =
            await supabase
                .from("farms")
                .select("id, farm_name, location, district, currency")
                .eq("id", farmId)
                .single();

        if (farmError) {
            throw farmError;
        }

        currentFarm = farm;
        currency = farm.currency || "UGX";

        $("farmName").textContent = farm.farm_name || "My Farm";

        $("farmLocation").textContent = [
            farm.location,
            farm.district,
            "Financial Management"
        ].filter(Boolean).join(" • ");

        $("transactionDate").value = getToday();

        return true;
    }

    // =========================================
    // LOAD ACCOUNTS
    // =========================================

    async function loadAccounts() {
        const { data, error } = await supabase
            .from("farm_accounts")
            .select("*")
            .eq("farm_id", farmId)
            .order("account_name");

        if (error) throw error;

        accounts = data || [];

        renderAccountOptions();
        renderAccounts();
    }

    function renderAccountOptions() {
        transactionAccount.innerHTML =
            '<option value="">Select account (optional)</option>';

        accounts
            .filter(account => account.is_active !== false)
            .forEach(account => {
                const option = document.createElement("option");

                option.value = account.id;
                option.textContent = account.account_name;

                transactionAccount.appendChild(option);
            });
    }

    function renderAccounts() {
        if (!accounts.length) {
            accountTableBody.innerHTML = `
                <tr>
                    <td colspan="4" class="empty-state">
                        No farm accounts have been added yet.
                    </td>
                </tr>
            `;
            return;
        }

        accountTableBody.innerHTML = accounts.map(account => `
            <tr>
                <td><strong>${escapeHTML(account.account_name)}</strong></td>
                <td>${escapeHTML(account.account_type.replace("_", " "))}</td>
                <td>${formatMoney(account.opening_balance)}</td>
                <td>
                    <span class="transaction-badge ${
                        account.is_active === false ? "expense" : "income"
                    }">
                        ${account.is_active === false ? "Inactive" : "Active"}
                    </span>
                </td>
            </tr>
        `).join("");
    }

    // =========================================
    // ADD ACCOUNT
    // =========================================

    $("openAccountForm").addEventListener("click", () => {
        accountForm.reset();
        $("openingBalance").value = "0";
        showSection(accountFormSection);
    });

    $("closeAccountForm").addEventListener("click", () => {
        accountFormSection.hidden = true;
    });

    $("cancelAccountForm").addEventListener("click", () => {
        accountFormSection.hidden = true;
    });

    accountForm.addEventListener("submit", async event => {
        event.preventDefault();

        const button = accountForm.querySelector('[type="submit"]');

        const accountName = $("accountName").value.trim();
        const accountType = $("accountType").value;
        const openingBalance = Number($("openingBalance").value);

        if (!accountName || !Number.isFinite(openingBalance) ||
            openingBalance < 0) {
            showNotification("Enter valid account details.", "error");
            return;
        }

        setLoading(button, true);

        try {
            const { error } = await supabase
                .from("farm_accounts")
                .insert({
                    farm_id: farmId,
                    account_name: accountName,
                    account_type: accountType,
                    opening_balance: openingBalance,
                    currency,
                    is_active: true
                });

            if (error) throw error;

            accountForm.reset();
            $("openingBalance").value = "0";
            accountFormSection.hidden = true;

            await loadAccounts();

            showNotification("Farm account added successfully.");

        } catch (error) {
            console.error("Account error:", error);
            showNotification(getErrorMessage(error), "error");
        } finally {
            setLoading(button, false);
        }
    });

    // =========================================
    // LOAD CATEGORIES
    // =========================================

    async function loadCategories() {
        const [incomeResult, expenseResult] = await Promise.all([
            supabase
                .from("income_categories")
                .select("*")
                .eq("farm_id", farmId)
                .order("category_name"),

            supabase
                .from("expense_categories")
                .select("*")
                .eq("farm_id", farmId)
                .order("category_name")
        ]);

        if (incomeResult.error) throw incomeResult.error;
        if (expenseResult.error) throw expenseResult.error;

        incomeCategories = incomeResult.data || [];
        expenseCategories = expenseResult.data || [];

        renderCategoryOptions();
    }

    function renderCategoryOptions() {
        const type = transactionType.value;

        const categories = type === "income"
            ? incomeCategories
            : expenseCategories;

        transactionCategory.innerHTML =
            '<option value="">Select category</option>';

        categories.forEach(category => {
            const option = document.createElement("option");

            option.value = category.id;
            option.textContent = category.category_name;

            transactionCategory.appendChild(option);
        });
    }

    transactionType.addEventListener("change", () => {
        renderCategoryOptions();
    });

    // =========================================
    // ADD CATEGORY
    // =========================================

    $("openCategoryForm").addEventListener("click", () => {
        categoryForm.reset();
        showSection(categoryFormSection);
    });

    $("closeCategoryForm").addEventListener("click", () => {
        categoryFormSection.hidden = true;
    });

    $("cancelCategoryForm").addEventListener("click", () => {
        categoryFormSection.hidden = true;
    });

    categoryForm.addEventListener("submit", async event => {
        event.preventDefault();

        const button = categoryForm.querySelector('[type="submit"]');

        const type = $("categoryType").value;
        const name = $("categoryName").value.trim();
        const description = $("categoryDescription").value.trim();

        if (!name) {
            showNotification("Enter a category name.", "error");
            return;
        }

        setLoading(button, true);

        try {
            const table = type === "income"
                ? "income_categories"
                : "expense_categories";

            const { error } = await supabase
                .from(table)
                .insert({
                    farm_id: farmId,
                    category_name: name,
                    description: description || null
                });

            if (error) throw error;

            categoryForm.reset();
            categoryFormSection.hidden = true;

            await loadCategories();

            showNotification("Financial category added successfully.");

        } catch (error) {
            console.error("Category error:", error);
            showNotification(getErrorMessage(error), "error");
        } finally {
            setLoading(button, false);
        }
    });

    // =========================================
    // LOAD TRANSACTIONS
    // =========================================

    async function loadTransactions() {
        transactionTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">
                    Loading transactions...
                </td>
            </tr>
        `;

        const { data, error } = await supabase
            .from("transactions")
            .select("*")
            .eq("farm_id", farmId)
            .order("transaction_date", { ascending: false })
            .order("created_at", { ascending: false });

        if (error) throw error;

        transactions = data || [];

        renderTransactions();
        updateSummary();
    }

    // =========================================
    // SUMMARY CARDS
    // =========================================

    function updateSummary() {
        const totalIncome = transactions
            .filter(item => item.transaction_type === "income")
            .reduce((sum, item) => sum + Number(item.amount), 0);

        const totalExpenses = transactions
            .filter(item => item.transaction_type === "expense")
            .reduce((sum, item) => sum + Number(item.amount), 0);

        $("totalIncome").textContent = formatMoney(totalIncome);
        $("totalExpenses").textContent = formatMoney(totalExpenses);

        $("netBalance").textContent =
            formatMoney(totalIncome - totalExpenses);

        $("netBalance").classList.toggle(
            "expense-text",
            totalIncome - totalExpenses < 0
        );

        $("transactionCount").textContent =
            transactions.length.toLocaleString("en-UG");
    }

    // =========================================
    // CATEGORY AND ACCOUNT NAMES
    // =========================================

    function getCategoryName(id, type) {
        const list = type === "income"
            ? incomeCategories
            : expenseCategories;

        return list.find(item => item.id === id)?.category_name || "Uncategorised";
    }

    // =========================================
    // RENDER TRANSACTIONS
    // =========================================

    function renderTransactions() {
        const search = $("transactionSearch").value
            .trim()
            .toLowerCase();

        const filter = $("transactionFilter").value;
        const selectedDate = $("dateFilter").value;

        let filtered = transactions.filter(item => {
            const category = getCategoryName(
                item.category_id,
                item.transaction_type
            );

            const searchable = [
                item.description,
                item.reference_number,
                category,
                item.payment_method
            ].join(" ").toLowerCase();

            const matchesSearch = searchable.includes(search);

            const matchesType =
                filter === "all" || item.transaction_type === filter;

            const matchesDate =
                !selectedDate || item.transaction_date === selectedDate;

            return matchesSearch && matchesType && matchesDate;
        });

        if (!filtered.length) {
            transactionTableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        No transactions found.
                    </td>
                </tr>
            `;
        } else {
            transactionTableBody.innerHTML = filtered.map(item => {
                const income = item.transaction_type === "income";

                return `
                    <tr>
                        <td>${formatDate(item.transaction_date)}</td>

                        <td>
                            <strong>${escapeHTML(item.description)}</strong>
                            ${
                                item.reference_number
                                    ? `<br><small>${escapeHTML(item.reference_number)}</small>`
                                    : ""
                            }
                        </td>

                        <td>
                            ${escapeHTML(
                                getCategoryName(
                                    item.category_id,
                                    item.transaction_type
                                )
                            )}
                        </td>

                        <td>
                            <span class="transaction-badge ${
                                income ? "income" : "expense"
                            }">
                                ${income ? "Income" : "Expense"}
                            </span>
                        </td>

                        <td class="${income ? "income-text" : "expense-text"}">
                            ${income ? "+" : "−"}${formatMoney(item.amount)}
                        </td>

                        <td>${escapeHTML(
                            String(item.payment_method || "other").replace("_", " ")
                        )}</td>

                        <td>
                            <button type="button"
                                    class="table-action"
                                    data-edit="${escapeHTML(item.id)}">
                                Edit
                            </button>

                            <button type="button"
                                    class="table-action"
                                    data-delete="${escapeHTML(item.id)}">
                                Delete
                            </button>
                        </td>
                    </tr>
                `;
            }).join("");
        }

        $("transactionResults").textContent =
            `Showing ${filtered.length} of ${transactions.length} transactions`;
    }

    // =========================================
    // OPEN TRANSACTION FORM
    // =========================================

    $("openTransactionForm").addEventListener("click", () => {
        resetTransactionForm();
        showSection(transactionFormSection);
    });

    $("closeTransactionForm").addEventListener("click", () => {
        transactionFormSection.hidden = true;
    });

    $("resetTransactionForm").addEventListener("click", () => {
        resetTransactionForm();
    });

    function resetTransactionForm() {
        transactionForm.reset();

        $("transactionRecordId").value = "";
        $("transactionFormTitle").textContent = "Record Transaction";
        $("saveTransaction").textContent = "Save Transaction";
        $("transactionDate").value = getToday();

        transactionType.value = "income";
        renderCategoryOptions();
    }

    // =========================================
    // SAVE OR UPDATE TRANSACTION
    // ===============================
