
// ======================================================
// RAYP FARM MANAGEMENT SYSTEM
// FINANCIAL MANAGEMENT MODULE
// PART 1 OF 3
// ======================================================

document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const supabase = window.farmSupabase;

    if (!supabase) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    const $ = id => document.getElementById(id);

    const elements = {
        userAvatar: $("userAvatar"),
        userName: $("userName"),
        userRole: $("userRole"),
        farmName: $("farmName"),
        farmLocation: $("farmLocation"),

        totalIncome: $("totalIncome"),
        totalExpenses: $("totalExpenses"),
        netBalance: $("netBalance"),
        transactionCount: $("transactionCount"),

        openTransactionForm: $("openTransactionForm"),
        openAccountForm: $("openAccountForm"),
        openCategoryForm: $("openCategoryForm"),

        transactionFormSection: $("transactionFormSection"),
        transactionForm: $("transactionForm"),
        transactionFormTitle: $("transactionFormTitle"),
        transactionRecordId: $("transactionRecordId"),
        transactionType: $("transactionType"),
        transactionAmount: $("transactionAmount"),
        transactionCategory: $("transactionCategory"),
        transactionAccount: $("transactionAccount"),
        transactionDate: $("transactionDate"),
        paymentMethod: $("paymentMethod"),
        referenceNumber: $("referenceNumber"),
        transactionDescription: $("transactionDescription"),
        saveTransaction: $("saveTransaction"),
        resetTransactionForm: $("resetTransactionForm"),
        closeTransactionForm: $("closeTransactionForm"),

        accountFormSection: $("accountFormSection"),
        accountForm: $("accountForm"),
        accountName: $("accountName"),
        accountType: $("accountType"),
        openingBalance: $("openingBalance"),
        cancelAccountForm: $("cancelAccountForm"),

        categoryFormSection: $("categoryFormSection"),
        categoryForm: $("categoryForm"),
        categoryType: $("categoryType"),
        categoryName: $("categoryName"),
        categoryDescription: $("categoryDescription"),
        closeCategoryForm: $("closeCategoryForm"),
        cancelCategoryForm: $("cancelCategoryForm"),

        transactionSearch: $("transactionSearch"),
        transactionFilter: $("transactionFilter"),
        dateFilter: $("dateFilter"),
        transactionTableBody: $("transactionTableBody"),
        transactionResults: $("transactionResults"),
        accountTableBody: $("accountTableBody"),
        exportTransactions: $("exportTransactions"),

        financeNotification: $("financeNotification")
    };

    // --------------------------------------------------
    // APPLICATION STATE
    // --------------------------------------------------

    let currentUser = null;
    let currentFarm = null;
    let currentMembership = null;

    let transactions = [];
    let accounts = [];
    let incomeCategories = [];
    let expenseCategories = [];

    let notificationTimer = null;

    // --------------------------------------------------
    // GENERAL HELPERS
    // --------------------------------------------------

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function formatMoney(value) {
        return new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency: currentFarm?.currency || "UGX",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);
    }

    function today() {
        const date = new Date();
        const localDate = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000
        );
        return localDate.toISOString().split("T")[0];
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(`${value}T00:00:00`);

        if (Number.isNaN(date.getTime())) return "—";

        return date.toLocaleDateString("en-UG", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function showNotification(message, type = "success") {
        const notification = elements.financeNotification;

        if (!notification) {
            alert(message);
            return;
        }

        clearTimeout(notificationTimer);

        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.hidden = false;

        notificationTimer = setTimeout(() => {
            notification.hidden = true;
        }, 4000);
    }

    function showSection(section) {
        if (!section) return;

        section.hidden = false;
        section.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function hideSection(section) {
        if (section) section.hidden = true;
    }

    function setButtonLoading(button, loading, normalText = "Save") {
        if (!button) return;

        button.disabled = loading;
        button.textContent = loading ? "Saving..." : normalText;
    }

    function handleError(message, error) {
        console.error(message, error);

        showNotification(
            `${message}${error?.message ? " " + error.message : ""}`,
            "error"
        );
    }

    function setSelectOptions(select, items, placeholder) {
        if (!select) return;

        select.innerHTML =
            `<option value="">${escapeHTML(placeholder)}</option>` +
            items.map(item => `
                <option value="${escapeHTML(item.id)}">
                    ${escapeHTML(item.category_name || item.account_name)}
                </option>
            `).join("");
    }

    // --------------------------------------------------
    // AUTHENTICATION AND FARM ACCESS
    // --------------------------------------------------

    async function initialize() {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        currentUser = data.session?.user;

        if (!currentUser) {
            window.location.replace("index.html");
            return false;
        }

        const { data: membership, error: membershipError } =
            await supabase
                .from("farm_members")
                .select("farm_id, role, status")
                .eq("user_id", currentUser.id)
                .eq("status", "active")
                .limit(1)
                .maybeSingle();

        if (membershipError) throw membershipError;

        if (!membership) {
            window.location.replace("farm-setup.html");
            return false;
        }

        currentMembership = membership;

        const { data: farm, error: farmError } = await supabase
            .from("farms")
            .select("*")
            .eq("id", membership.farm_id)
            .single();

        if (farmError) throw farmError;

        currentFarm = farm;

        await loadProfile();
        displayFarmDetails();

        return true;
    }

    // --------------------------------------------------
    // USER PROFILE
    // --------------------------------------------------

    async function loadProfile() {
        const { data, error } = await supabase
            .from("profiles")
            .select("full_name, email")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) throw error;

        const name = data?.full_name || currentUser.email || "Farm User";
        const role = currentMembership?.role || "worker";

        if (elements.userName) {
            elements.userName.textContent = name;
        }

        if (elements.userRole) {
            elements.userRole.textContent =
                role.charAt(0).toUpperCase() + role.slice(1);
        }

        if (elements.userAvatar) {
            elements.userAvatar.textContent = name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map(part => part[0])
                .join("")
                .toUpperCase();
        }
    }

    function displayFarmDetails() {
        if (elements.farmName) {
            elements.farmName.textContent =
                currentFarm.farm_name || "My Farm";
        }

        if (elements.farmLocation) {
            elements.farmLocation.textContent = [
                currentFarm.location,
                currentFarm.district
            ].filter(Boolean).join(", ") || "Farm location not set";
        }
    }

    // --------------------------------------------------
    // LOAD ACCOUNTS
    // --------------------------------------------------

    async function loadAccounts() {
        const { data, error } = await supabase
            .from("farm_accounts")
            .select("*")
            .eq("farm_id", currentFarm.id)
            .eq("is_active", true)
            .order("account_name");

        if (error) throw error;

        accounts = data || [];

        renderAccounts();

        setSelectOptions(
            elements.transactionAccount,
            accounts,
            "Select account"
        );
    }

    function renderAccounts() {
        if (!elements.accountTableBody) return;

        if (!accounts.length) {
            elements.accountTableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-state">
                        No accounts have been created yet.
                    </td>
                </tr>
            `;
            return;
        }

        elements.accountTableBody.innerHTML = accounts.map(account => `
            <tr>
                <td>${escapeHTML(account.account_name)}</td>
                <td>${escapeHTML(account.account_type.replace("_", " "))}</td>
                <td>${formatMoney(account.opening_balance)}</td>
                <td>${escapeHTML(account.currency || "UGX")}</td>
                <td>
                    <button type="button"
                        class="btn-danger"
                        data-delete-account="${escapeHTML(account.id)}">
                        Deactivate
                    </button>
                </td>
            </tr>
        `).join("");
    }

    async function createAccount(event) {
        event.preventDefault();

        const name = elements.accountName?.value.trim();
        const type = elements.accountType?.value;
        const balance = Number(elements.openingBalance?.value || 0);

        if (!name || !type) {
            showNotification("Enter an account name and type.", "error");
            return;
        }

        if (!Number.isFinite(balance) || balance < 0) {
            showNotification("Enter a valid opening balance.", "error");
            return;
        }

        const button = elements.accountForm?.querySelector(
            'button[type="submit"]'
        );

        setButtonLoading(button, true);

        try {
            const { error } = await supabase
                .from("farm_accounts")
                .insert({
                    farm_id: currentFarm.id,
                    account_name: name,
                    account_type: type,
                    opening_balance: balance,
                    currency: currentFarm.currency || "UGX",
                    is_active: true
                });

            if (error) throw error;

            elements.accountForm.reset();
            hideSection(elements.accountFormSection);

            await loadAccounts();

            showNotification("Farm account created successfully.");
        } catch (error) {
            handleError("Could not create account.", error);
        } finally {
            setButtonLoading(button, false, "Save Account");
        }
    }

    async function deactivateAccount(id) {
        const hasTransactions = transactions.some(
            transaction => transaction.account_id === id
        );

        if (hasTransactions) {
            showNotification(
                "This account has transaction records and cannot be deactivated here.",
                "error"
            );
            return;
        }

        if (!confirm("Deactivate this account?")) return;

        try {
            const { error } = await supabase
                .from("farm_accounts")
                .update({ is_active: false })
                .eq("id", id)
                .eq("farm_id", currentFarm.id);

            if (error) throw error;

            await loadAccounts();
            showNotification("Account deactivated.");
        } catch (error) {
            handleError("Could not deactivate account.", error);
        }
    }

    // --------------------------------------------------
    // LOAD AND CREATE CATEGORIES
    // --------------------------------------------------

    async function loadCategories() {
        const [incomeResult, expenseResult] = await Promise.all([
            supabase
                .from("income_categories")
                .select("*")
                .eq("farm_id", currentFarm.id)
                .order("category_name"),

            supabase
                .from("expense_categories")
                .select("*")
                .eq("farm_id", currentFarm.id)
                .order("category_name")
        ]);

        if (incomeResult.error) throw incomeResult.error;
        if (expenseResult.error) throw expenseResult.error;

        incomeCategories = incomeResult.data || [];
        expenseCategories = expenseResult.data || [];

        updateCategoryOptions();
    }

    function updateCategoryOptions() {
        if (!elements.transactionCategory) return;

        const type = elements.transactionType?.value || "income";

        const categories = type === "income"
            ? incomeCategories
            : expenseCategories;

        setSelectOptions(
            elements.transactionCategory,
            categories,
            "Select category"
        );
    }

    async function createCategory(event) {
        event.preventDefault();

        const type = elements.categoryType?.value;
        const name = elements.categoryName?.value.trim();
        const description = elements.categoryDescription?.value.trim();

        if (!name || !["income", "expense"].includes(type)) {
            showNotification("Enter a valid category name and type.", "error");
            return;
        }

        const table = type === "income"
            ? "income_categories"
            : "expense_categories";

        const button = elements.categoryForm?.querySelector(
            'button[type="submit"]'
        );

        setButtonLoading(button, true);

        try {
            const { error } = await supabase
                .from(table)
                .insert({
                    farm_id: currentFarm.id,
                    category_name: name,
                    description: description || null
                });

            if (error) throw error;

            elements.categoryForm.reset();
            hideSection(elements.categoryFormSection);

            await loadCategories();

            showNotification("Category created successfully.");
        } catch (error) {
            if (error.code === "23505") {
                showNotification("This category already exists.", "error");
            } else {
                handleError("Could not create category.", error);
            }
        } finally {
            setButtonLoading(button, false, "Save Category");
        }
    }
    
// ======================================================
// PART 2 OF 3
// TRANSACTION MANAGEMENT
// ======================================================

// --------------------------------------------------
// LOAD TRANSACTIONS
// --------------------------------------------------

async function loadTransactions() {
    const { data, error } = await supabase
        .from("transactions")
        .select(`
            id,
            farm_id,
            account_id,
            transaction_type,
            category_id,
            amount,
            transaction_date,
            reference_number,
            description,
            payment_method,
            recorded_by,
            created_at
        `)
        .eq("farm_id", currentFarm.id)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false });

    if (error) throw error;

    transactions = data || [];

    renderTransactions();
    updateSummary();
}

// --------------------------------------------------
// FINANCIAL SUMMARY
// --------------------------------------------------

function updateSummary() {
    const income = transactions
        .filter(item => item.transaction_type === "income")
        .reduce((total, item) => total + Number(item.amount), 0);

    const expenses = transactions
        .filter(item => item.transaction_type === "expense")
        .reduce((total, item) => total + Number(item.amount), 0);

    const balance = income - expenses;

    if (elements.totalIncome) {
        elements.totalIncome.textContent = formatMoney(income);
    }

    if (elements.totalExpenses) {
        elements.totalExpenses.textContent = formatMoney(expenses);
    }

    if (elements.netBalance) {
        elements.netBalance.textContent = formatMoney(balance);
    }

    if (elements.transactionCount) {
        elements.transactionCount.textContent =
            transactions.length.toLocaleString("en-UG");
    }
}

// --------------------------------------------------
// CATEGORY AND ACCOUNT NAMES
// --------------------------------------------------

function getCategoryName(transaction) {
    const categories = transaction.transaction_type === "income"
        ? incomeCategories
        : expenseCategories;

    return categories.find(
        category => category.id === transaction.category_id
    )?.category_name || "Uncategorised";
}

function getAccountName(transaction) {
    return accounts.find(
        account => account.id === transaction.account_id
    )?.account_name || "Account unavailable";
}

// --------------------------------------------------
// FILTER TRANSACTIONS
// --------------------------------------------------

function getFilteredTransactions() {
    const search = elements.transactionSearch?.value
        .trim()
        .toLowerCase() || "";

    const type = elements.transactionFilter?.value || "all";
    const dateValue = elements.dateFilter?.value || "";

    return transactions.filter(item => {
        const category = getCategoryName(item).toLowerCase();
        const account = getAccountName(item).toLowerCase();

        const searchableText = [
            item.description,
            item.reference_number,
            category,
            account,
            item.payment_method
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(search);

        const matchesType =
            type === "all" || item.transaction_type === type;

        let matchesDate = true;

        if (dateValue) {
            if (dateValue === "today") {
                matchesDate = item.transaction_date === today();
            } else if (dateValue === "month") {
                matchesDate =
                    item.transaction_date?.slice(0, 7) === today().slice(0, 7);
            } else if (dateValue === "year") {
                matchesDate =
                    item.transaction_date?.slice(0, 4) === today().slice(0, 4);
            } else {
                matchesDate = item.transaction_date === dateValue;
            }
        }

        return matchesSearch && matchesType && matchesDate;
    });
}

// --------------------------------------------------
// DISPLAY TRANSACTIONS
// --------------------------------------------------

function renderTransactions() {
    if (!elements.transactionTableBody) return;

    const filtered = getFilteredTransactions();

    if (!filtered.length) {
        elements.transactionTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">
                    No transactions found.
                </td>
            </tr>
        `;
    } else {
        elements.transactionTableBody.innerHTML = filtered.map(item => {
            const isIncome = item.transaction_type === "income";

            return `
                <tr>
                    <td>${formatDate(item.transaction_date)}</td>

                    <td>
                        <span class="status ${isIncome ? "income" : "expense"}">
                            ${isIncome ? "Income" : "Expense"}
                        </span>
                    </td>

                    <td>${escapeHTML(getCategoryName(item))}</td>

                    <td>${escapeHTML(getAccountName(item))}</td>

                    <td class="${isIncome ? "income-text" : "expense-text"}">
                        ${formatMoney(item.amount)}
                    </td>

                    <td>${escapeHTML(
                        item.description || item.reference_number || "—"
                    )}</td>

                    <td>
                        <button
                            type="button"
                            class="btn-secondary"
                            data-edit-transaction="${escapeHTML(item.id)}">
                            Edit
                        </button>

                        <button
                            type="button"
                            class="btn-danger"
                            data-delete-transaction="${escapeHTML(item.id)}">
                            Delete
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    if (elements.transactionResults) {
        elements.transactionResults.textContent =
            `${filtered.length} transaction(s) found`;
    }
}

// --------------------------------------------------
// RESET TRANSACTION FORM
// --------------------------------------------------

function resetTransactionForm() {
    elements.transactionForm?.reset();

    if (elements.transactionRecordId) {
        elements.transactionRecordId.value = "";
    }

    if (elements.transactionDate) {
        elements.transactionDate.value = today();
    }

    if (elements.transactionType) {
        elements.transactionType.value = "income";
    }

    if (elements.transactionFormTitle) {
        elements.transactionFormTitle.textContent = "Add Transaction";
    }

    updateCategoryOptions();

    if (elements.saveTransaction) {
        elements.saveTransaction.textContent = "Save Transaction";
    }
}

// --------------------------------------------------
// SAVE TRANSACTION
// --------------------------------------------------

async function saveTransaction(event) {
    event.preventDefault();

    const id = elements.transactionRecordId?.value || null;
    const type = elements.transactionType?.value;
    const amount = Number(elements.transactionAmount?.value);
    const categoryId = elements.transactionCategory?.value;
    const accountId = elements.transactionAccount?.value;
    const date = elements.transactionDate?.value;
    const paymentMethod = elements.paymentMethod?.value;

    if (!["income", "expense"].includes(type)) {
        showNotification("Select a valid transaction type.", "error");
        return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        showNotification("Amount must be greater than zero.", "error");
        return;
    }

    if (!categoryId || !accountId || !date || !paymentMethod) {
        showNotification(
            "Complete all required transaction fields.",
            "error"
        );
        return;
    }

    if (date > today()) {
        showNotification(
            "Transaction date cannot be in the future.",
            "error"
        );
        return;
    }

    const selectedAccount = accounts.find(
        account => account.id === accountId
    );

    if (!selectedAccount) {
        showNotification("Select a valid active account.", "error");
        return;
    }

    const availableCategories = type === "income"
        ? incomeCategories
        : expenseCategories;

    const selectedCategory = availableCategories.find(
        category => category.id === categoryId
    );

    if (!selectedCategory) {
        showNotification(
            "Select a category matching the transaction type.",
            "error"
        );
        return;
    }

    const record = {
        farm_id: currentFarm.id,
        account_id: accountId,
        transaction_type: type,
        category_id: categoryId,
        amount,
        transaction_date: date,
        payment_method: paymentMethod,
        reference_number:
            elements.referenceNumber?.value.trim() || null,
        description:
            elements.transactionDescription?.value.trim() || null,
        recorded_by: currentUser.id
    };

    const button = elements.saveTransaction;

    setButtonLoading(button, true);

    try {
        let result;

        if (id) {
            result = await supabase
                .from("transactions")
                .update(record)
                .eq("id", id)
                .eq("farm_id", currentFarm.id);
        } else {
            result = await supabase
                .from("transactions")
                .insert(record);
        }

        if (result.error) throw result.error;

        resetTransactionForm();
        hideSection(elements.transactionFormSection);

        await loadTransactions();

        showNotification(
            id
                ? "Transaction updated successfully."
                : "Transaction recorded successfully."
        );

    } catch (error) {
        handleError("Could not save transaction.", error);
    } finally {
        setButtonLoading(button, false, "Save Transaction");
    }
}

// --------------------------------------------------
// EDIT TRANSACTION
// --------------------------------------------------

function editTransaction(id) {
    const item = transactions.find(
        transaction => transaction.id === id
    );

    if (!item) {
        showNotification("Transaction record not found.", "error");
        return;
    }

    if (!elements.transactionForm) return;

    elements.transactionRecordId.value = item.id;
    elements.transactionType.value = item.transaction_type;

    updateCategoryOptions();

    elements.transactionAmount.value = item.amount;
    elements.transactionCategory.value = item.category_id;
    elements.transactionAccount.value = item.account_id;
    elements.transactionDate.value = item.transaction_date;
    elements.paymentMethod.value = item.payment_method;
    elements.referenceNumber.value = item.reference_number || "";
    elements.transactionDescription.value = item.description || "";

    if (elements.transactionFormTitle) {
        elements.transactionFormTitle.textContent = "Edit Transaction";
    }

    if (elements.saveTransaction) {
        elements.saveTransaction.textContent = "Update Transaction";
    }

    showSection(elements.transactionFormSection);
}

// --------------------------------------------------
// DELETE TRANSACTION
// --------------------------------------------------

async function deleteTransaction(id) {
    const item = transactions.find(
        transaction => transaction.id === id
    );

    if (!item) return;

    if (!confirm("Are you sure you want to delete this transaction?")) {
        return;
    }

    try {
        const { error } = await supabase
            .from("transactions")
            .delete()
            .eq("id", id)
            .eq("farm_id", currentFarm.id);

        if (error) throw error;

        await loadTransactions();

        showNotification("Transaction deleted successfully.");

    } catch (error) {
        handleError("Could not delete transaction.", error);
    }
}

// ======================================================
// PART 3 OF 3
// EXPORT, EVENTS AND INITIALIZATION
// ======================================================

// --------------------------------------------------
// EXPORT TRANSACTIONS TO CSV
// --------------------------------------------------

function exportTransactions() {
    const filtered = getFilteredTransactions();

    if (!filtered.length) {
        showNotification(
            "There are no transactions to export.",
            "error"
        );
        return;
    }

    const headers = [
        "Date",
        "Type",
        "Category",
        "Account",
        "Amount",
        "Payment Method",
        "Reference",
        "Description"
    ];

    const rows = filtered.map(item => [
        item.transaction_date,
        item.transaction_type,
        getCategoryName(item),
        getAccountName(item),
        item.amount,
        item.payment_method,
        item.reference_number || "",
        item.description || ""
    ]);

    function csvCell(value) {
        return `"${String(value ?? "").replace(/"/g, '""')}"`;
    }

    const csv = [
        headers,
        ...rows
    ].map(row => row.map(csvCell).join(",")).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `RAYP-Farm-Finance-${today()}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    showNotification("Transaction report exported.");
}

// --------------------------------------------------
// EVENT LISTENERS
// --------------------------------------------------

// Open transaction form
elements.openTransactionForm?.addEventListener("click", () => {
    resetTransactionForm();
    showSection(elements.transactionFormSection);
});

// Close transaction form
elements.closeTransactionForm?.addEventListener("click", () => {
    hideSection(elements.transactionFormSection);
});

// Reset transaction form
elements.resetTransactionForm?.addEventListener(
    "click",
    resetTransactionForm
);

// Open account form
elements.openAccountForm?.addEventListener("click", () => {
    showSection(elements.accountFormSection);
});

// Close account form
elements.cancelAccountForm?.addEventListener("click", () => {
    hideSection(elements.accountFormSection);
});

// Open category form
elements.openCategoryForm?.addEventListener("click", () => {
    showSection(elements.categoryFormSection);
});

// Close category form
elements.closeCategoryForm?.addEventListener("click", () => {
    hideSection(elements.categoryFormSection);
});

elements.cancelCategoryForm?.addEventListener("click", () => {
    hideSection(elements.categoryFormSection);
});

// Form submissions
elements.transactionForm?.addEventListener(
    "submit",
    saveTransaction
);

elements.accountForm?.addEventListener(
    "submit",
    createAccount
);

elements.categoryForm?.addEventListener(
    "submit",
    createCategory
);

// Update categories when transaction type changes
elements.transactionType?.addEventListener("change", () => {
    updateCategoryOptions();
});

// Transaction search and filters
elements.transactionSearch?.addEventListener(
    "input",
    renderTransactions
);

elements.transactionFilter?.addEventListener(
    "change",
    renderTransactions
);

elements.dateFilter?.addEventListener(
    "change",
    renderTransactions
);

// Export button
elements.exportTransactions?.addEventListener(
    "click",
    exportTransactions
);

// --------------------------------------------------
// TABLE ACTIONS
// --------------------------------------------------

document.addEventListener("click", event => {
    const editButton = event.target.closest(
        "[data-edit-transaction]"
    );

    const deleteButton = event.target.closest(
        "[data-delete-transaction]"
    );

    const accountButton = event.target.closest(
        "[data-delete-account]"
    );

    if (editButton) {
        editTransaction(
            editButton.dataset.editTransaction
        );
    }

    if (deleteButton) {
        deleteTransaction(
            deleteButton.dataset.deleteTransaction
        );
    }

    if (accountButton) {
        deactivateAccount(
            accountButton.dataset.deleteAccount
        );
    }
});

// --------------------------------------------------
// INITIALIZE FINANCE MODULE
// --------------------------------------------------

try {
    const ready = await initialize();

    if (!ready) return;

    await Promise.all([
        loadAccounts(),
        loadCategories()
    ]);

    await loadTransactions();

    resetTransactionForm();

    console.log(
        "RAYP Farm Finance module loaded successfully."
    );

} catch (error) {
    console.error(
        "Finance module initialization failed:",
        error
    );

    showNotification(
        "Finance module could not load. Check your database connection and access permissions.",
        "error"
    );
}

}); // END DOMContentLoaded

