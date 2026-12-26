
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    // =========================================
    // 1. SUPABASE CONNECTION
    // =========================================

    const supabase = window.farmSupabase;

    if (!supabase) {
        console.error("Farm Supabase client unavailable.");
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    // =========================================
    // 2. HTML ELEMENTS
    // =========================================

    const elements = {
        form: document.getElementById("incomeForm"),
        source: document.getElementById("source"),
        amount: document.getElementById("amount"),
        date: document.getElementById("date"),
        table: document.getElementById("incomeTable"),
        search: document.getElementById("searchIncome"),
        total: document.getElementById("incomeTotal"),
        monthly: document.getElementById("monthlyIncome"),
        count: document.getElementById("incomeCount")
    };

    if (
        !elements.form ||
        !elements.source ||
        !elements.amount ||
        !elements.date ||
        !elements.table ||
        !elements.total ||
        !elements.monthly ||
        !elements.count
    ) {
        console.error("Required Income HTML elements are missing.");
        alert("Income page setup error. Check your HTML element IDs.");
        return;
    }

    // =========================================
    // 3. APPLICATION STATE
    // =========================================

    let currentUser = null;
    let currentFarm = null;
    let currentAccount = null;
    let incomeRecords = [];
    let categoryMap = new Map();
    let editingRecordId = null;

    // =========================================
    // 4. HELPER FUNCTIONS
    // =========================================

    function formatMoney(value) {
        return new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency: "UGX",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);
    }

    function getLocalDate() {
        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;

        return new Date(now.getTime() - offset)
            .toISOString()
            .slice(0, 10);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function showMessage(message, type = "success") {
        let notification =
            document.getElementById("incomeNotification");

        if (!notification) {
            notification = document.createElement("div");
            notification.id = "incomeNotification";

            Object.assign(notification.style, {
                position: "fixed",
                top: "20px",
                right: "20px",
                zIndex: "99999",
                padding: "14px 20px",
                borderRadius: "8px",
                color: "#fff",
                fontSize: "14px",
                fontWeight: "600",
                maxWidth: "90%",
                boxShadow: "0 5px 20px rgba(0,0,0,.15)"
            });

            document.body.appendChild(notification);
        }

        notification.textContent = message;
        notification.style.background =
            type === "error" ? "#c0392b" : "#146c43";

        notification.style.display = "block";

        clearTimeout(notification.hideTimer);

        notification.hideTimer = setTimeout(() => {
            notification.style.display = "none";
        }, 5000);
    }

    function setSaving(loading) {
        const button = elements.form.querySelector(
            'button[type="submit"]'
        );

        if (!button) return;

        button.disabled = loading;

        button.innerHTML = loading
            ? '<i class="fas fa-spinner fa-spin"></i> Saving...'
            : editingRecordId
                ? '<i class="fas fa-save"></i> Update Income'
                : '<i class="fas fa-save"></i> Save Income';
    }

    // =========================================
    // 5. INITIALIZE APPLICATION
    // =========================================

    async function initialize() {
        try {
            const { data, error } =
                await supabase.auth.getSession();

            if (error) throw error;

            currentUser = data.session?.user;

            if (!currentUser) {
                window.location.replace("./index.html");
                return;
            }

            await loadFarm();
            await loadAccount();
            await loadCategories();
            await loadIncome();

            console.log("Income Management initialized.");

        } catch (error) {
            console.error("Initialization error:", error);

            showMessage(
                error.message || "Could not initialize Income Management.",
                "error"
            );
        }
    }

    // =========================================
    // 6. LOAD ACTIVE FARM
    // =========================================

    async function loadFarm() {
        const { data: membership, error } = await supabase
            .from("farm_members")
            .select("farm_id, role, status")
            .eq("user_id", currentUser.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

        if (error) throw error;

        if (!membership) {
            throw new Error("No active farm membership found.");
        }

        currentFarm = {
            id: membership.farm_id,
            role: membership.role
        };

        const { data: farm, error: farmError } = await supabase
            .from("farms")
            .select("id, farm_name, currency")
            .eq("id", currentFarm.id)
            .single();

        if (farmError) throw farmError;

        currentFarm.name = farm.farm_name;
        currentFarm.currency = farm.currency || "UGX";

        console.log("Active farm:", currentFarm.name);
    }

    // =========================================
    // 7. LOAD OR CREATE FARM ACCOUNT
    // =========================================

    async function loadAccount() {
        const { data: accounts, error } = await supabase
            .from("farm_accounts")
            .select("id, account_name, account_type")
            .eq("farm_id", currentFarm.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true });

        if (error) throw error;

        if (accounts && accounts.length > 0) {
            currentAccount = accounts[0];

            console.log("Farm account loaded:", currentAccount);
            return;
        }

        // No active account exists. Create the first one.

        const { data: newAccount, error: createError } =
            await supabase
                .from("farm_accounts")
                .insert({
                    farm_id: currentFarm.id,
                    account_name: "Main Cash Account",
                    account_type: "cash",
                    opening_balance: 0,
                    currency: "UGX",
                    is_active: true
                })
                .select("id, account_name, account_type")
                .single();

        if (createError) throw createError;

        currentAccount = newAccount;

        console.log("Main Cash Account created:", currentAccount);

        showMessage("Main Cash Account created successfully.");
    }

    // =========================================
    // 8. LOAD INCOME CATEGORIES
    // =========================================

    async function loadCategories() {
        const { data, error } = await supabase
            .from("income_categories")
            .select("id, category_name")
            .eq("farm_id", currentFarm.id);

        if (error) throw error;

        categoryMap = new Map();

        (data || []).forEach(category => {
            categoryMap.set(
                String(category.id),
                category.category_name
            );
        });
    }

    // =========================================
    // 9. FIND OR CREATE INCOME CATEGORY
    // =========================================

    async function getIncomeCategory(source) {
        const existing = [...categoryMap.entries()].find(
            ([, name]) =>
                name.toLowerCase() === source.toLowerCase()
        );

        if (existing) {
            return existing[0];
        }

        const { data, error } = await supabase
            .from("income_categories")
            .insert({
                farm_id: currentFarm.id,
                category_name: source,
                description: "Created from Income Management"
            })
            .select("id, category_name")
            .single();

        if (error) throw error;

        categoryMap.set(
            String(data.id),
            data.category_name
        );

        return data.id;
    }

    // =========================================
    // 10. LOAD INCOME RECORDS
    // =========================================

    async function loadIncome() {
        const { data, error } = await supabase
            .from("transactions")
            .select("*")
            .eq("farm_id", currentFarm.id)
            .eq("transaction_type", "income")
            .order("transaction_date", { ascending: false });

        if (error) throw error;

        // No automatic Supabase relationship joins.

        incomeRecords = (data || []).map(record => ({
            ...record,
            category_name:
                categoryMap.get(String(record.category_id)) || "Income"
        }));

        renderIncome();
        updateSummary();
    }

    // =========================================
    // 11. UPDATE SUMMARY CARDS
    // =========================================

    function updateSummary() {
        const total = incomeRecords.reduce(
            (sum, record) =>
                sum + Number(record.amount || 0),
            0
        );

        const currentMonth = getLocalDate().slice(0, 7);

        const monthly = incomeRecords
            .filter(record =>
                String(record.transaction_date).slice(0, 7)
                === currentMonth
            )
            .reduce(
                (sum, record) =>
                    sum + Number(record.amount || 0),
                0
            );

        elements.total.textContent = formatMoney(total);
        elements.monthly.textContent = formatMoney(monthly);
        elements.count.textContent = incomeRecords.length;
    }

    // =========================================
    // 12. RENDER INCOME TABLE
    // =========================================

    function renderIncome() {
        const searchTerm = elements.search?.value
            .trim()
            .toLowerCase() || "";

        const filtered = incomeRecords.filter(record => {
            const source = record.category_name || "Income";
            const description = record.description || "";

            return (
                source.toLowerCase().includes(searchTerm) ||
                description.toLowerCase().includes(searchTerm) ||
                String(record.amount).includes(searchTerm)
            );
        });

        if (filtered.length === 0) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="4"
                        style="text-align:center;padding:25px;">
                        No income records found.
                    </td>
                </tr>
            `;
            return;
        }

        elements.table.innerHTML = filtered.map(record => `
            <tr>
                <td>
                    <strong>${escapeHTML(record.category_name)}</strong>
                    ${
                        record.description
                            ? `<br><small>${escapeHTML(record.description)}</small>`
                            : ""
                    }
                </td>

                <td>${formatMoney(record.amount)}</td>

                <td>${escapeHTML(record.transaction_date)}</td>

                <td>
                    <button
                        type="button"
                        class="income-edit-btn"
                        data-id="${escapeHTML(record.id)}"
                        title="Edit income">
                        <i class="fas fa-edit"></i>
                    </button>

                    <button
                        type="button"
                        class="income-delete-btn"
                        data-id="${escapeHTML(record.id)}"
                        title="Delete income">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join("");
    }

    // =========================================
    // 13. RESET FORM
    // =========================================

    function resetForm() {
        elements.form.reset();

        editingRecordId = null;

        elements.date.value = getLocalDate();

        setSaving(false);
    }

    // =========================================
    // 14. SAVE INCOME
    // =========================================

    async function saveIncome(event) {
        event.preventDefault();

        if (!currentUser || !currentFarm) {
            showMessage("Farm session unavailable.", "error");
            return;
        }

        if (!currentAccount) {
            showMessage("No active farm account available.", "error");
            return;
        }

        const source = elements.source.value.trim();
        const amount = Number(elements.amount.value);
        const date = elements.date.value;

        if (!source) {
            showMessage("Enter the income source.", "error");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            showMessage("Enter a valid amount greater than zero.", "error");
            return;
        }

        if (!date) {
            showMessage("Select an income date.", "error");
            return;
        }

        setSaving(true);

        try {
            const categoryId = await getIncomeCategory(source);

            const record = {
                farm_id: currentFarm.id,
                account_id: currentAccount.id,
                transaction_type: "income",
                category_id: categoryId,
                amount: amount,
                transaction_date: date,
                payment_method: "cash",
                reference_number: null,
                description: source,
                recorded_by: currentUser.id
            };

            let result;

            if (editingRecordId) {
                result = await supabase
                    .from("transactions")
                    .update(record)
                    .eq("id", editingRecordId)
                    .eq("farm_id", currentFarm.id)
                    .eq("transaction_type", "income");
            } else {
                result = await supabase
                    .from("transactions")
                    .insert(record);
            }

            if (result.error) throw result.error;

            showMessage(
                editingRecordId
                    ? "Income updated successfully."
                    : "Income saved successfully."
            );

            resetForm();

            await loadIncome();

        } catch (error) {
            console.error("Income save error:", error);

            showMessage(
                error.message || "Could not save income record.",
                "error"
            );

        } finally {
            setSaving(false);
        }
    }

    // =========================================
    // 15. EDIT INCOME
    // =========================================

    function editIncome(id) {
        const record = incomeRecords.find(
            item => String(item.id) === String(id)
        );

        if (!record) {
            showMessage("Income record not found.", "error");
            return;
        }

        editingRecordId = record.id;

        elements.source.value = record.category_name || "";
        elements.amount.value = record.amount;
        elements.date.value = record.transaction_date;

        setSaving(false);

        elements.form.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // =========================================
    // 16. DELETE INCOME
    // =========================================

    async function deleteIncome(id) {
        const confirmed = window.confirm(
            "Are you sure you want to delete this income record?"
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase
                .from("transactions")
                .delete()
                .eq("id", id)
                .eq("farm_id", currentFarm.id)
                .eq("transaction_type", "income");

            if (error) throw error;

            showMessage("Income deleted successfully.");

            await loadIncome();

        } catch (error) {
            console.error("Income delete error:", error);

            showMessage(
                error.message || "Could not delete income record.",
                "error"
            );
        }
    }

    // =========================================
    // 17. EVENT LISTENERS
    // =========================================

    elements.form.addEventListener("submit", saveIncome);

    elements.search?.addEventListener("input", renderIncome);

    elements.table.addEventListener("click", event => {
        const editButton = event.target.closest(".income-edit-btn");
        const deleteButton = event.target.closest(".income-delete-btn");

        if (editButton) {
            editIncome(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteIncome(deleteButton.dataset.id);
        }
    });

    // =========================================
    // 18. START
    // =========================================

    elements.date.value = getLocalDate();

    await initialize();

});
