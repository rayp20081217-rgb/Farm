
document.addEventListener("DOMContentLoaded", async () => {
    const supabase = window.farmSupabase;

    if (!supabase) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    // =========================================
    // ELEMENTS
    // =========================================

    const inventoryForm = document.getElementById("inventoryForm");
    const formSection = document.getElementById("inventoryFormSection");
    const tableBody = document.getElementById("inventoryTableBody");

    const openFormBtn = document.getElementById("openInventoryForm");
    const closeFormBtn = document.getElementById("closeInventoryForm");
    const resetFormBtn = document.getElementById("resetInventoryForm");

    const searchInput = document.getElementById("inventorySearch");
    const categoryFilter = document.getElementById("inventoryCategoryFilter");
    const statusFilter = document.getElementById("inventoryStatusFilter");
    const exportBtn = document.getElementById("exportInventory");

    const fields = {
        id: document.getElementById("inventoryRecordId"),
        name: document.getElementById("itemName"),
        category: document.getElementById("itemCategory"),
        quantity: document.getElementById("itemQuantity"),
        unit: document.getElementById("itemUnit"),
        reorder: document.getElementById("itemReorderLevel"),
        cost: document.getElementById("itemUnitCost"),
        supplier: document.getElementById("itemSupplier"),
        date: document.getElementById("itemPurchaseDate"),
        status: document.getElementById("itemStatus"),
        notes: document.getElementById("itemNotes")
    };

    let currentUser = null;
    let currentFarmId = null;
    let inventoryItems = [];

    // =========================================
    // NOTIFICATIONS
    // =========================================

    function notify(message, type = "success") {
        let notice = document.getElementById("inventoryNotice");

        if (!notice) {
            notice = document.createElement("div");
            notice.id = "inventoryNotice";

            notice.style.cssText = `
                position:fixed;
                top:20px;
                right:20px;
                z-index:99999;
                max-width:90%;
                padding:14px 20px;
                border-radius:10px;
                color:white;
                font-weight:600;
                box-shadow:0 5px 20px rgba(0,0,0,.15);
            `;

            document.body.appendChild(notice);
        }

        notice.style.background =
            type === "error" ? "#c0392b" : "#146c43";

        notice.textContent = message;
        notice.hidden = false;

        clearTimeout(notice.timer);

        notice.timer = setTimeout(() => {
            notice.remove();
        }, 4500);
    }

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

    function money(value) {
        return new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency: "UGX",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);
    }

    function getStockStatus(item) {
        const quantity = Number(item.quantity);
        const reorder = Number(item.reorder_level);

        if (quantity <= 0) return "out";
        if (quantity <= reorder) return "low";

        return "available";
    }

    function getStatusLabel(status) {
        if (status === "out") return "Out of Stock";
        if (status === "low") return "Low Stock";

        return "Available";
    }

    // =========================================
    // AUTHENTICATION AND FARM MEMBERSHIP
    // =========================================

    async function initialize() {
        const { data: authData, error: authError } =
            await supabase.auth.getUser();

        if (authError || !authData.user) {
            console.error("Authentication error:", authError);
            window.location.href = "index.html";
            return;
        }

        currentUser = authData.user;

        const { data: membership, error: membershipError } =
            await supabase
                .from("farm_members")
                .select("farm_id")
                .eq("user_id", currentUser.id)
                .eq("status", "active")
                .limit(1)
                .maybeSingle();

        if (membershipError) {
            console.error(
                "Farm membership error:",
                membershipError
            );

            notify(
                "Could not load farm membership: " +
                membershipError.message,
                "error"
            );

            return;
        }

        if (!membership) {
            notify(
                "No active farm membership found for this account.",
                "error"
            );
            return;
        }

        currentFarmId = membership.farm_id;

        console.log("Inventory connected to farm:", currentFarmId);

        await loadInventory();
    }

    // =========================================
    // LOAD INVENTORY
    // =========================================

    async function loadInventory() {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Loading inventory records...</td>
            </tr>
        `;

        const { data, error } = await supabase
            .from("farm_inventory")
            .select("*")
            .eq("farm_id", currentFarmId)
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Inventory loading error:", error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">
                        Could not load inventory records.
                    </td>
                </tr>
            `;

            notify(
                "Inventory loading failed: " + error.message,
                "error"
            );

            return;
        }

        inventoryItems = data || [];

        updateSummary();
        renderInventory();
    }

    // =========================================
    // SUMMARY CARDS
    // =========================================

    function updateSummary() {
        const totalItems = inventoryItems.length;

        const stockValue = inventoryItems.reduce(
            (total, item) =>
                total +
                Number(item.quantity) * Number(item.unit_cost),
            0
        );

        const lowStock = inventoryItems.filter(
            item => getStockStatus(item) === "low"
        ).length;

        const outOfStock = inventoryItems.filter(
            item => getStockStatus(item) === "out"
        ).length;

        document.getElementById("totalItems").textContent =
            totalItems;

        document.getElementById("stockValue").textContent =
            money(stockValue);

        document.getElementById("lowStockItems").textContent =
            lowStock;

        document.getElementById("outOfStockItems").textContent =
            outOfStock;
    }

    // =========================================
    // DISPLAY INVENTORY
    // =========================================

    function renderInventory() {
        const search = searchInput.value.trim().toLowerCase();
        const category = categoryFilter.value;
        const status = statusFilter.value;

        const filtered = inventoryItems.filter(item => {
            const itemStatus = getStockStatus(item);

            const matchesSearch =
                (item.item_name || "").toLowerCase().includes(search) ||
                (item.category || "").toLowerCase().includes(search) ||
                (item.supplier || "").toLowerCase().includes(search);

            const matchesCategory =
                !category || item.category === category;

            const matchesStatus =
                !status || itemStatus === status;

            return matchesSearch &&
                matchesCategory &&
                matchesStatus;
        });

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        No inventory records found.
                    </td>
                </tr>
            `;
        } else {
            tableBody.innerHTML = filtered.map(item => {
                const stockStatus = getStockStatus(item);

                const totalValue =
                    Number(item.quantity) *
                    Number(item.unit_cost);

                return `
                    <tr>
                        <td>
                            <strong>${escapeHTML(item.item_name)}</strong>
                            <small>${escapeHTML(item.supplier || "")}</small>
                        </td>

                        <td>${escapeHTML(item.category)}</td>

                        <td>
                            ${Number(item.quantity).toLocaleString()}
                            ${escapeHTML(item.unit)}
                        </td>

                        <td>${money(item.unit_cost)}</td>

                        <td>${money(totalValue)}</td>

                        <td>
                            <span class="status-badge ${stockStatus}">
                                ${getStatusLabel(stockStatus)}
                            </span>
                        </td>

                        <td class="table-actions">

                            <button type="button"
                                class="edit-inventory"
                                data-id="${escapeHTML(item.id)}"
                                title="Edit item">
                                <i class="fas fa-pen"></i>
                            </button>

                            <button type="button"
                                class="delete-inventory"
                                data-id="${escapeHTML(item.id)}"
                                title="Delete item">
                                <i class="fas fa-trash"></i>
                            </button>

                        </td>
                    </tr>
                `;
            }).join("");
        }

        document.getElementById("inventoryResults").textContent =
            `${filtered.length} inventory item(s)`;
    }

    // =========================================
    // OPEN FORM
    // =========================================

    function openForm() {
        formSection.hidden = false;

        formSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // =========================================
    // RESET FORM
    // =========================================

    function resetForm() {
        inventoryForm.reset();

        fields.id.value = "";

        document.getElementById("inventoryFormTitle").textContent =
            "Add Inventory Item";

        document.getElementById("saveInventoryItem").innerHTML =
            '<i class="fas fa-save"></i> Save Item';
    }

    // =========================================
    // CLOSE FORM
    // =========================================

    function closeForm() {
        formSection.hidden = true;
        resetForm();
    }

    openFormBtn.addEventListener("click", () => {
        resetForm();
        openForm();
    });

    closeFormBtn.addEventListener("click", closeForm);

    resetFormBtn.addEventListener("click", resetForm);

    // =========================================
    // SAVE INVENTORY ITEM
    // =========================================

    inventoryForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!currentFarmId || !currentUser) {
            notify("Farm information is unavailable.", "error");
            return;
        }

        const name = fields.name.value.trim();
        const quantity = Number(fields.quantity.value);
        const reorder = Number(fields.reorder.value);
        const cost = Number(fields.cost.value);

        if (
            !name ||
            !fields.category.value ||
            !fields.unit.value
        ) {
            notify("Complete all required fields.", "error");
            return;
        }

        if (
            !Number.isFinite(quantity) ||
            quantity < 0 ||
            !Number.isFinite(reorder) ||
            reorder < 0 ||
            !Number.isFinite(cost) ||
            cost < 0
        ) {
            notify(
                "Quantity, reorder level and cost must be valid non-negative numbers.",
                "error"
            );
            return;
        }

        const saveButton =
            document.getElementById("saveInventoryItem");

        const editing = Boolean(fields.id.value);

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        const record = {
            farm_id: currentFarmId,
            item_name: name,
            category: fields.category.value,
            quantity: quantity,
            unit: fields.unit.value,
            reorder_level: reorder,
            unit_cost: cost,
            supplier: fields.supplier.value.trim() || null,
            purchase_date: fields.date.value || null,
            status: fields.status.value,
            notes: fields.notes.value.trim() || null
        };

        let result;

        if (editing) {
            result = await supabase
                .from("farm_inventory")
                .update(record)
                .eq("id", fields.id.value)
                .eq("farm_id", currentFarmId);
        } else {
            record.recorded_by = currentUser.id;

            result = await supabase
                .from("farm_inventory")
                .insert([record]);
        }

        saveButton.disabled = false;
        saveButton.innerHTML =
            '<i class="fas fa-save"></i> Save Item';

        if (result.error) {
            console.error("Inventory save error:", result.error);

            notify(
                "Could not save item: " + result.error.message,
                "error"
            );

            return;
        }

        notify(
            editing
                ? "Inventory item updated successfully."
                : "Inventory item added successfully."
        );

        closeForm();

        await loadInventory();
    });

    // =========================================
    // EDIT AND DELETE
    // =========================================

    tableBody.addEventListener("click", async event => {
        const editButton =
            event.target.closest(".edit-inventory");

        const deleteButton =
            event.target.closest(".delete-inventory");

        // EDIT ITEM
        if (editButton) {
            const item = inventoryItems.find(
                record => record.id === editButton.dataset.id
            );

            if (!item) return;

            fields.id.value = item.id;
            fields.name.value = item.item_name;
            fields.category.value = item.category;
            fields.quantity.value = item.quantity;
            fields.unit.value = item.unit;
            fields.reorder.value = item.reorder_level;
            fields.cost.value = item.unit_cost;
            fields.supplier.value = item.supplier || "";
            fields.date.value = item.purchase_date || "";
            fields.status.value = item.status || "active";
            fields.notes.value = item.notes || "";

            document.getElementById("inventoryFormTitle").textContent =
                "Edit Inventory Item";

            document.getElementById("saveInventoryItem").innerHTML =
                '<i class="fas fa-save"></i> Update Item';

            openForm();
        }

        // DELETE ITEM
        if (deleteButton) {
            const id = deleteButton.dataset.id;

            const confirmed = confirm(
                "Are you sure you want to delete this inventory item?"
            );

            if (!confirmed) return;

            const { error } = await supabase
                .from("farm_inventory")
                .delete()
                .eq("id", id)
                .eq("farm_id", currentFarmId);

            if (error) {
                console.error("Delete error:", error);

                notify(
                    "Could not delete item: " + error.message,
                    "error"
                );

                return;
            }

            notify("Inventory item deleted successfully.");

            await loadInventory();
        }
    });

    // =========================================
    // SEARCH AND FILTERS
    // =========================================

    searchInput.addEventListener("input", renderInventory);

    categoryFilter.addEventListener("change", renderInventory);

    statusFilter.addEventListener("change", renderInventory);

    // =========================================
    // EXPORT INVENTORY
    // =========================================

    exportBtn.addEventListener("click", () => {
        if (inventoryItems.length === 0) {
            notify("No inventory records available to export.", "error");
            return;
        }

        const headers = [
            "Item Name",
            "Category",
            "Quantity",
            "Unit",
            "Reorder Level",
            "Unit Cost",
            "Total Value",
            "Supplier",
            "Purchase Date",
            "Status"
        ];

        const rows = inventoryItems.map(item => [
            item.item_name,
            item.category,
            item.quantity,
            item.unit,
            item.reorder_level,
            item.unit_cost,
            Number(item.quantity) * Number(item.unit_cost),
            item.supplier || "",
            item.purchase_date || "",
            getStatusLabel(getStockStatus(item))
        ]);

        const csv = [headers, ...rows]
            .map(row =>
                row.map(value =>
                    `"${String(value ?? "").replace(/"/g, '""')}"`
                ).join(",")
            )
            .join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "RAYP-Farm-Inventory.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        notify("Inventory exported successfully.");
    });

    // =========================================
    // START APPLICATION
    // =========================================

    await initialize();

});
