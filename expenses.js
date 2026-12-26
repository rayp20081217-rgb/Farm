
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const supabase = window.farmSupabase;

    // ==============================
    // ELEMENTS
    // ==============================

    const elements = {
        form: document.getElementById("expenseForm"),
        source: document.getElementById("expenseSource"),
        amount: document.getElementById("expenseAmount"),
        date: document.getElementById("expenseDate"),
        saveButton: document.getElementById("saveExpense"),

        total: document.getElementById("expenseTotal"),
        monthly: document.getElementById("monthlyExpenses"),
        count: document.getElementById("expenseCount"),

        search: document.getElementById("searchExpenses"),
        table: document.getElementById("expenseTable")
    };

    let currentUser = null;
    let currentFarm = null;
    let currentAccount = null;
    let expenses = [];
    let categories = [];
    let editingId = null;

    // ==============================
    // HELPERS
    // ==============================

    const money = value =>
        new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency: "UGX",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function notify(message, type = "success") {
        let notification = document.getElementById("expenseNotification");

        if (!notification) {
            notification = document.createElement("div");
            notification.id = "expenseNotification";
            notification.className = "notification";
            document.body.appendChild(notification);
        }

        notification.textContent = message;
        notification.className = `notification ${type} show`;

        clearTimeout(notification.timer);
        notification.timer = setTimeout(() => {
            notification.classList.remove("show");
        }, 3500);
    }

    function setSaving(saving) {
        if (!elements.saveButton) return;

        elements.saveButton.disabled = saving;
        elements.saveButton.textContent = saving
            ? "Saving..."
            : "Save Expense";
    }

    function getToday() {
        const now = new Date();
        const local = new Date(
            now.getTime() - now.getTimezoneOffset() * 60000
        );

        return local.toISOString().slice(0, 10);
    }

    // ==============================
    // AUTHENTICATION
    // ==============================

    async function initialize() {
        if (!supabase) {
            notify("Database connection unavailable.", "error");
            return;
        }

        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError || !sessionData.session) {
            window.location.href = "index.html";
            return;
        }

        currentUser = sessionData.session.user;

        await loadFarm();
        if (!currentFarm) return;

        await loadAccount();
        if (!currentAccount) return;

        await loadCategories();
        await loadExpenses();

        if (elements.date && !elements.date.value) {
            elements.date.value = getToday();
        }
    }

    // ==============================
    // LOAD ACTIVE FARM
    // ==============================

    async function loadFarm() {
        const { data: membership, error } = await supabase
            .from("farm_members")
            .select("farm_id, role, status")
            .eq("user_id", currentUser.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

        if (error || !membership) {
            notify("No active farm membership found.", "error");
            return;
        }

        const { data: farm, error: farmError } = await supabase
            .from("farms")
            .select("*")
            .eq("id", membership.farm_id)
            .maybeSingle();

        if (farmError || !farm) {
            notify("Could not load your farm details.", "error");
            return;
        }

        currentFarm = farm;
    }

    // ==============================
    // LOAD OR CREATE FARM ACCOUNT
    // ==============================

    async function loadAccount() {
        const { data, error } = await supabase
            .from("farm_accounts")
            .select("*")
            .eq("farm_id", currentFarm.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();

        if (error) {
            notify("Could not load farm accounts: " + error.message, "error");
            return;
        }

        if (data) {
            currentAccount = data;
            return;
        }

        const { data: newAccount, error: createError } = await supabase
            .from("farm_accounts")
            .insert({
                farm_id: currentFarm.id,
                account_name: "Main Cash Account",
                account_type: "cash",
                opening_balance: 0,
                currency: currentFarm.currency || "UGX",
                is_active: true
            })
            .select()
            .single();

        if (createError) {
            notify(
                "No active farm account. " + createError.message,
                "error"
            );
            return;
        }

        currentAccount = newAccount;
    }

    // ==============================
    // LOAD EXPENSE CATEGORIES
    // ==============================

    async function loadCategories() {
        const { data, error } = await supabase
            .from("expense_categories")
            .select("id, category_name")
            .eq("farm_id", currentFarm.id)
            .order("category_name");

        if (error) {
            notify("Could not load expense categories: " + error.message, "error");
            return;
        }

        categories = data || [];
    }

    async function getExpenseCategory(source) {
        const name = source.trim();

        const existing = categories.find(category =>
            category.category_name.toLowerCase() === name.toLowerCase()
        );

        if (existing) return existing.id;

        const { data, error } = await supabase
            .from("expense_categories")
            .insert({
                farm_id: currentFarm.id,
                category_name: name
            })
            .select("id, category_name")
            .single();

        if (error) {
            throw new Error("Could not create expense category: " + error.message);
        }

        categories.push(data);
        return data.id;
    }

    // ==============================
    // LOAD EXPENSE RECORDS
    // ==============================

    async function loadExpenses() {
        const { data, error } = await supabase
            .from("transactions")
            .select("*")
            .eq("farm_id", currentFarm.id)
            .eq("transaction_type", "expense")
            .order("transaction_date", { ascending: false })
            .order("created_at", { ascending: false });

        if (error) {
            notify("Could not load expenses: " + error.message, "error");
            return;
        }

        expenses = data || [];
        renderExpenses();
        updateSummary();
    }

    // ==============================
    // SUMMARY CARDS
    // ==============================

    function updateSummary() {
        const total = expenses.reduce(
            (sum, item) => sum + Number(item.amount || 0),
            0
        );

        const currentMonth = new Date().toISOString().slice(0, 7);

        const monthlyTotal = expenses
            .filter(item => String(item.transaction_date).slice(0, 7) === currentMonth)
            .reduce((sum, item) => sum + Number(item.amount || 0), 0);

        if (elements.total) {
            elements.total.textContent = money(total);
        }

        if (elements.monthly) {
            elements.monthly.textContent = money(monthlyTotal);
        }

        if (elements.count) {
            elements.count.textContent = expenses.length;
        }
    }

    // ==============================
    // CATEGORY NAME
    // ==============================

    function categoryName(id) {
        const category = categories.find(item => item.id === id);
        return category ? category.category_name : "Uncategorised";
    }

    // ==============================
    // RENDER EXPENSES
    // ==============================

    function renderExpenses() {
        if (!elements.table) return;

        const searchTerm = elements.search
            ? elements.search.value.trim().toLowerCase()
            : "";

        const filtered = expenses.filter(item => {
            const category = categoryName(item.category_id).toLowerCase();
            const description = String(item.description || "").toLowerCase();
            const reference = String(item.reference_number || "").toLowerCase();

            return (
                category.includes(searchTerm) ||
                description.includes(searchTerm) ||
                reference.includes(searchTerm)
            );
        });

        if (!filtered.length) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        No expense records found.
                    </td>
                </tr>
            `;
            return;
        }

        elements.table.innerHTML = filtered.map(item => `
            <tr>
                <td>${escapeHTML(item.transaction_date)}</td>
                <td>${escapeHTML(categoryName(item.category_id))}</td>
                <td>${escapeHTML(item.description || "-")}</td>
                <td>${money(item.amount)}</td>
                <td>${escapeHTML(item.payment_method || "cash")}</td>
                <td>
                    <button type="button"
                        class="edit-expense"
                        data-id="${escapeHTML(item.id)}">
                        Edit
                    </button>

                    <button type="button"
                        class="delete-expense"
                        data-id="${escapeHTML(item.id)}">
                        Delete
                    </button>
                </td>
            </tr>
        `).join("");
    }

    // ==============================
    // RESET FORM
    // ==============================

    function resetForm() {
        if (elements.form) elements.form.reset();

        editingId = null;

        if (elements.date) {
            elements.date.value = getToday();
        }

        if (elements.saveButton) {
            elements.saveButton.textContent = "Save Expense";
        }
    }

    // ==============================
    // SAVE EXPENSE
    // ==============================

    async function saveExpense(event) {
        event.preventDefault();

        if (!currentFarm || !currentAccount) {
            notify("Farm account is unavailable.", "error");
            return;
        }

        const source = elements.source?.value.trim() || "";
        const amount = Number(elements.amount?.value);
        const date = elements.date?.value || "";

        if (!source) {
            notify("Enter an expense category or source.", "error");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            notify("Enter a valid amount greater than zero.", "error");
            return;
        }

        if (!date) {
            notify("Select the expense date.", "error");
            return;
        }

        setSaving(true);

        try {
            const categoryId = await getExpenseCategory(source);

            const record = {
                farm_id: currentFarm.id,
                account_id: currentAccount.id,
                transaction_type: "expense",
                category_id: categoryId,
                amount: amount,
                transaction_date: date,
                payment_method: "cash",
                description: source,
                recorded_by: currentUser.id
            };

            let result;

            if (editingId) {
                result = await supabase
                    .from("transactions")
                    .update(record)
                    .eq("id", editingId)
                    .eq("farm_id", currentFarm.id);
            } else {
                result = await supabase
                    .from("transactions")
                    .insert(record);
            }

            if (result.error) throw result.error;

            notify(editingId
                ? "Expense updated successfully."
                : "Expense saved successfully."
            );

            resetForm();
            await loadExpenses();

        } catch (error) {
            console.error("Expense save error:", error);
            notify("Could not save expense: " + error.message, "error");
        } finally {
            setSaving(false);
        }
    }

    // ==============================
    // EDIT EXPENSE
    // ==============================

    function editExpense(id) {
        const item = expenses.find(expense => expense.id === id);
        if (!item) return;

        if (elements.source) {
            elements.source.value = categoryName(item.category_id);
        }

        if (elements.amount) {
            elements.amount.value = item.amount;
        }

        if (elements.date) {
            elements.date.value = item.transaction_date;
        }

        editingId = id;

        if (elements.saveButton) {
            elements.saveButton.textContent = "Update Expense";
        }

        elements.form?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // ==============================
    // DELETE EXPENSE
    // ==============================

    async function deleteExpense(id) {
        const confirmed = window.confirm(
            "Are you sure you want to delete this expense record?"
        );

        if (!confirmed) return;

        const { error } = await supabase
            .from("transactions")
            .delete()
            .eq("id", id)
            .eq("farm_id", currentFarm.id);

        if (error) {
            notify("Could not delete expense: " + error.message, "error");
            return;
        }

        notify("Expense deleted successfully.");
        await loadExpenses();
    }

    // ==============================
    // EXPORT CSV
    // ==============================

    function exportExpenses() {
        if (!expenses.length) {
            notify("There are no expenses to export.", "error");
            return;
        }

        const rows = [
            ["Date", "Category", "Description", "Amount", "Payment Method"],
            ...expenses.map(item => [
                item.transaction_date,
                categoryName(item.category_id),
                item.description || "",
                item.amount,
                item.payment_method || "cash"
            ])
        ];

        const csv = rows.map(row =>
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
        link.download = "farm-expenses.csv";
        link.click();

        URL.revokeObjectURL(url);
        notify("Expenses exported successfully.");
    }

    // ==============================
    // EVENT LISTENERS
    // ==============================

    elements.form?.addEventListener("submit", saveExpense);

    elements.search?.addEventListener("input", renderExpenses);

    elements.table?.addEventListener("click", event => {
        const editButton = event.target.closest(".edit-expense");
        const deleteButton = event.target.closest(".delete-expense");

        if (editButton) {
            editExpense(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteExpense(deleteButton.dataset.id);
        }
    });

    document.getElementById("exportExpenses")
        ?.addEventListener("click", exportExpenses);

    document.getElementById("resetExpense")
        ?.addEventListener("click", resetForm);

    // ==============================
    // START
    // ==============================

    await initialize();
});
