
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    // =========================================
    // 1. SUPABASE AND PAGE ELEMENTS
    // =========================================

    const supabase = window.farmSupabase;

    if (!supabase) {
        alert("Database connection unavailable. Check supabase-client.js.");
        console.error("Farm Supabase client not found.");
        return;
    }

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
        !elements.table
    ) {
        console.error("Income page elements are missing.");
        alert("Income page setup error. Check the HTML element IDs.");
        return;
    }

    // =========================================
    // 2. APPLICATION STATE
    // =========================================

    let currentUser = null;
    let currentFarm = null;
    let currentAccount = null;
    let incomeRecords = [];
    let editingRecordId = null;

    const currencyFormatter = new Intl.NumberFormat("en-UG", {
        style: "currency",
        currency: "UGX",
        maximumFractionDigits: 0
    });

    // =========================================
    // 3. HELPER FUNCTIONS
    // =========================================

    function showMessage(message, type = "success") {
        let notification = document.getElementById("incomeNotification");

        if (!notification) {
            notification = document.createElement("div");
            notification.id = "incomeNotification";

            Object.assign(notification.style, {
                position: "fixed",
                top: "20px",
                right: "20px",
                zIndex: "9999",
                padding: "14px 20px",
                borderRadius: "8px",
                color: "#ffffff",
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
        }, 4500);
    }

    function formatMoney(value) {
        return currencyFormatter.format(Number(value) || 0);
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

    function setButtonLoading(loading) {
        const button = elements.form.querySelector(
            'button[type="submit"]'
        );

        if (!button) return;

        button.disabled = loading;
        button.innerHTML = loading
            ? '<i class="fas fa-spinner fa-spin"></i> Saving...'
            : '<i class="fas fa-save"></i> Save Income';
    }

    // =========================================
    // 4. AUTHENTICATION AND FARM
    // =========================================

    async function initialize() {
        try {
            const { data: sessionData, error: sessionError } =
                await supabase.auth.getSession();

            if (sessionError) throw sessionError;

            currentUser = sessionData.session?.user;

            if (!currentUser) {
                window.location.href = "index.html";
                return;
            }

            const { data: membership, error: memberError } =
                await supabase
                    .from("farm_members")
                    .select("farm_id, role, status")
                    .eq("user_id", currentUser.id)
                    .eq("status", "active")
                    .limit(1)
                    .maybeSingle();

            if (memberError) throw memberError;

            if (!membership) {
                showMessage("No active farm membership found.", "error");
                return;
            }

            const { data: farm, error: farmError } =
                await supabase
                    .from("farms")
                    .select("*")
                    .eq("id", membership.farm_id)
                    .single();

            if (farmError) throw farmError;

            currentFarm = farm;

            await loadAccount();
            await loadIncome();

        } catch (error) {
            console.error("Income initialization error:", error);
            showMessage(
                error.message || "Could not initialize income management.",
                "error"
            );
        }
    }

    // =========================================
    // 5. LOAD FARM ACCOUNT
    // =========================================

    async function loadAccount() {
        const { data, error } = await supabase
            .from("farm_accounts")
            .select("id, account_name, account_type")
            .eq("farm_id", currentFarm.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true });

        if (error) throw error;

        if (!data || data.length === 0) {
            currentAccount = null;

            showMessage(
                "No active farm account found. Create an account in Financial Management.",
                "error"
            );

            return;
        }

        currentAccount = data[0];
    }

    // =========================================
    // 6. FIND OR CREATE INCOME CATEGORY
    // =========================================

    async function getIncomeCategory(source) {
        const { data: categories, error } = await supabase
            .from("income_categories")
            .select("id, category_name")
            .eq("farm_id", currentFarm.id)
            .ilike("category_name", source)
            .limit(1);

        if (error) throw error;

        if (categories && categories.length > 0) {
            return categories[0].id;
        }

        const { data: newCategory, error: createError } =
            await supabase
                .from("income_categories")
                .insert({
                    farm_id: currentFarm.id,
                    category_name: source,
                    description: "Created from Income Management"
                })
                .select("id")
                .single();

        if (createError) throw createError;

        return newCategory.id;
    }

    // =========================================
    // 7. LOAD INCOME RECORDS
    // =========================================

    async function loadIncome() {
        const { data, error } = await supabase
            .from("transactions")
            .select(`
                id,
                farm_id,
                account_id,
                category_id,
                amount,
                transaction_date,
                description,
                payment_method,
                reference_number,
                income_categories (
                    category_name
                ),
                farm_accounts (
                    account_name
                )
            `)
            .eq("farm_id", currentFarm.id)
            .eq("transaction_type", "income")
            .order("transaction_date", { ascending: false });

        if (error) throw error;

        incomeRecords = data || [];

        renderIncome();
        updateSummary();
    }

    // =========================================
    // 8. UPDATE SUMMARY CARDS
    // =========================================

    function updateSummary() {
        const total = incomeRecords.reduce(
            (sum, record) => sum + Number(record.amount || 0),
            0
        );

        const currentMonth = getLocalDate().slice(0, 7);

        const monthly = incomeRecords
            .filter(record =>
                String(record.transaction_date).slice(0, 7) === currentMonth
            )
            .reduce(
                (sum, record) => sum + Number(record.amount || 0),
                0
            );

        elements.total.textContent = formatMoney(total);
        elements.monthly.textContent = formatMoney(monthly);
        elements.count.textContent = incomeRecords.length;
    }

    // =========================================
    // 9. DISPLAY INCOME TABLE
    // =========================================

    function renderIncome() {
        const searchTerm = elements.search?.value
            .trim()
            .toLowerCase() || "";

        const filtered = incomeRecords.filter(record => {
            const source =
                record.income_categories?.category_name || "";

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
                    <td colspan="4" style="text-align:center;padding:25px;">
                        No income records found.
                    </td>
                </tr>
            `;
            return;
        }

        elements.table.innerHTML = filtered.map(record => {
            const source =
                record.income_categories?.category_name || "Income";

            return `
                <tr>
                    <td>
                        <strong>${escapeHTML(source)}</strong>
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
                            title="Edit income"
                        >
                            <i class="fas fa-edit"></i>
                        </button>

                        <button
                            type="button"
                            class="income-delete-btn"
                            data-id="${escapeHTML(record.id)}"
                            title="Delete income"
                        >
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // =========================================
    // 10. RESET FORM
    // =========================================

    function resetForm() {
        elements.form.reset();
        editingRecordId = null;
        elements.date.value = getLocalDate();

        const button = elements.form.querySelector(
            'button[type="submit"]'
        );

        if (button) {
            button.innerHTML =
                '<i class="fas fa-save"></i> Save Income';
        }
    }

    // =========================================
    // 11. SAVE INCOME
    // =========================================

    async function saveIncome(event) {
        event.preventDefault();

        if (!currentUser || !currentFarm) {
            showMessage("Your session or farm is unavailable.", "error");
            return;
        }

        if (!currentAccount) {
            showMessage(
                "Create an active farm account before recording income.",
                "error"
            );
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
            showMessage("Enter a valid income amount.", "error");
            return;
        }

        if (!date) {
            showMessage("Select the income date.", "error");
            return;
        }

        setButtonLoading(true);

        try {
            const categoryId = await getIncomeCategory(source);

            const record = {
                farm_id: currentFarm.id,
                account_id: currentAccount.id,
                transaction_type: "income",
                category_id: categoryId,
                amount: amount,
                transaction_date: date,
                description: source,
                payment_method: "cash",
                reference_number: null,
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
                    ? "Income record updated successfully."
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
            setButtonLoading(false);
        }
    }

    // =========================================
    // 12. EDIT INCOME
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

        elements.source.value =
            record.income_categories?.category_name || "";

        elements.amount.value = record.amount;
        elements.date.value = record.transaction_date;

        const button = elements.form.querySelector(
            'button[type="submit"]'
        );

        if (button) {
            button.innerHTML =
                '<i class="fas fa-save"></i> Update Income';
        }

        elements.form.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // =========================================
    // 13. DELETE INCOME
    // =========================================

    async function deleteIncome(id) {
        const record = incomeRecords.find(
            item => String(item.id) === String(id)
        );

        if (!record) return;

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

            showMessage("Income record deleted successfully.");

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
    // 14. EVENT LISTENERS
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
    // 15. INITIAL PAGE LOAD
    // =========================================

    elements.date.value = getLocalDate();

    await initialize();

});
