
document.addEventListener("DOMContentLoaded", () => {
    const db = window.farmSupabase;

    if (!db) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    const $ = id => document.getElementById(id);

    const form = $("livestockForm");
    const formSection = $("livestockFormSection");
    const tableBody = $("livestockTableBody");

    let currentUser = window.farmCurrentUser || null;
    let farmId = null;
    let livestock = [];

    const categories = [
        "Cattle", "Goat", "Sheep", "Poultry",
        "Pig", "Rabbit", "Other"
    ];

    const statuses = [
        "Active", "Sold", "Deceased", "Transferred"
    ];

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

    function showForm() {
        if (!formSection) return;

        formSection.hidden = false;
        formSection.scrollIntoView({ behavior: "smooth" });
    }

    function hideForm() {
        if (!formSection) return;

        formSection.hidden = true;
        form?.reset();

        if ($("livestockRecordId")) {
            $("livestockRecordId").value = "";
        }

        if ($("livestockFormTitle")) {
            $("livestockFormTitle").textContent = "Register Livestock";
        }

        if ($("saveLivestock")) {
            $("saveLivestock").textContent = "Save Livestock";
        }
    }

    function updateSummary() {
        const active = livestock.filter(a => a.status === "Active");
        const sold = livestock.filter(a => a.status === "Sold");

        const total = livestock.reduce(
            (sum, animal) => sum + Number(animal.quantity || 0), 0
        );

        const cattle = livestock
            .filter(a => a.category === "Cattle")
            .reduce((sum, a) => sum + Number(a.quantity || 0), 0);

        const smallStock = livestock
            .filter(a => ["Goat", "Sheep"].includes(a.category))
            .reduce((sum, a) => sum + Number(a.quantity || 0), 0);

        const poultry = livestock
            .filter(a => a.category === "Poultry")
            .reduce((sum, a) => sum + Number(a.quantity || 0), 0);

        const activeCount = active.reduce(
            (sum, a) => sum + Number(a.quantity || 0), 0
        );

        const soldCount = sold.reduce(
            (sum, a) => sum + Number(a.quantity || 0), 0
        );

        if ($("totalLivestock")) $("totalLivestock").textContent = total;
        if ($("totalCattle")) $("totalCattle").textContent = cattle;
        if ($("totalSmallStock")) $("totalSmallStock").textContent = smallStock;
        if ($("totalPoultry")) $("totalPoultry").textContent = poultry;
        if ($("activeLivestock")) $("activeLivestock").textContent = activeCount;
        if ($("soldLivestock")) $("soldLivestock").textContent = soldCount;
    }

    function renderLivestock() {
        if (!tableBody) return;

        const search = ($("livestockSearch")?.value || "")
            .toLowerCase().trim();

        const category = $("livestockCategoryFilter")?.value || "";
        const status = $("livestockStatusFilter")?.value || "";

        const filtered = livestock.filter(animal => {
            const matchesSearch = [
                animal.animal_name,
                animal.category,
                animal.breed,
                animal.tag_number,
                animal.location
            ].some(value =>
                String(value || "").toLowerCase().includes(search)
            );

            return matchesSearch &&
                (!category || animal.category === category) &&
                (!status || animal.status === status);
        });

        tableBody.innerHTML = "";

        if (!filtered.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8">No livestock records found.</td>
                </tr>`;
        } else {
            filtered.forEach(animal => {
                const row = document.createElement("tr");

                row.innerHTML = `
                    <td>
                        <strong>${escapeHTML(animal.animal_name)}</strong>
                        <small>${escapeHTML(animal.tag_number || "")}</small>
                    </td>
                    <td>${escapeHTML(animal.category)}</td>
                    <td>${escapeHTML(animal.breed || "—")}</td>
                    <td>${Number(animal.quantity || 0).toLocaleString()}</td>
                    <td>${escapeHTML(animal.gender || "—")}</td>
                    <td>${escapeHTML(animal.health_status || "—")}</td>
                    <td>${escapeHTML(animal.status)}</td>
                    <td>
                        <button type="button"
                            class="btn btn-sm btn-secondary edit-livestock"
                            data-id="${escapeHTML(animal.id)}">
                            Edit
                        </button>
                        <button type="button"
                            class="btn btn-sm btn-danger delete-livestock"
                            data-id="${escapeHTML(animal.id)}">
                            Delete
                        </button>
                    </td>
                `;

                tableBody.appendChild(row);
            });
        }

        if ($("livestockResults")) {
            $("livestockResults").textContent =
                `Showing ${filtered.length} of ${livestock.length} records`;
        }

        updateSummary();
    }

    async function getFarm() {
        if (!currentUser) {
            const { data: { user }, error } = await db.auth.getUser();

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
        if (!data) throw new Error("No active farm membership found.");

        farmId = data.farm_id;
    }

    async function loadLivestock() {
        const { data, error } = await db
            .from("farm_livestock")
            .select("*")
            .eq("farm_id", farmId)
            .order("created_at", { ascending: false });

        if (error) throw error;

        livestock = data || [];
        renderLivestock();
    }

    function getFormData() {
        const quantity = Number($("animalQuantity").value);
        const purchasePrice = Number($("animalPurchasePrice").value || 0);

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Quantity must be a whole number of at least 1.");
        }

        if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
            throw new Error("Enter a valid purchase price.");
        }

        const dateOfBirth = $("animalDateOfBirth").value || null;
        const acquisitionDate = $("animalAcquisitionDate").value;

        if (!acquisitionDate) {
            throw new Error("Please enter the acquisition date.");
        }

        if (dateOfBirth && dateOfBirth > acquisitionDate) {
            throw new Error("Date of birth cannot be after acquisition date.");
        }

        return {
            farm_id: farmId,
            animal_name: $("animalName").value.trim(),
            category: $("animalCategory").value,
            breed: $("animalBreed").value.trim() || null,
            tag_number: $("animalTag").value.trim() || null,
            quantity,
            gender: $("animalGender").value || null,
            date_of_birth: dateOfBirth,
            acquisition_date: acquisitionDate,
            source: $("animalSource").value || null,
            purpose: $("animalPurpose").value || null,
            health_status: $("animalHealth").value,
            status: $("animalStatus").value,
            purchase_price: purchasePrice,
            location: $("animalLocation").value.trim() || null,
            notes: $("animalNotes").value.trim() || null,
            recorded_by: currentUser.id
        };
    }

    async function saveLivestock(event) {
        event.preventDefault();

        const button = $("saveLivestock");

        try {
            const recordId = $("livestockRecordId").value;
            const payload = getFormData();

            if (!payload.animal_name) {
                throw new Error("Animal or group name is required.");
            }

            if (!categories.includes(payload.category)) {
                throw new Error("Please select a valid animal category.");
            }

            if (!statuses.includes(payload.status)) {
                throw new Error("Please select a valid record status.");
            }

            if (button) {
                button.disabled = true;
                button.textContent = "Saving...";
            }

            let result;

            if (recordId) {
                result = await db
                    .from("farm_livestock")
                    .update(payload)
                    .eq("id", recordId)
                    .eq("farm_id", farmId);
            } else {
                result = await db
                    .from("farm_livestock")
                    .insert(payload);
            }

            if (result.error) throw result.error;

            notify(recordId
                ? "Livestock record updated successfully."
                : "Livestock registered successfully."
            );

            hideForm();
            await loadLivestock();

        } catch (error) {
            console.error("Livestock save error:", error);
            notify(error.message || "Unable to save livestock.");
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Save Livestock";
            }
        }
    }

    function editLivestock(id) {
        const animal = livestock.find(a => a.id === id);
        if (!animal) return;

        $("livestockRecordId").value = animal.id;
        $("animalName").value = animal.animal_name || "";
        $("animalCategory").value = animal.category || "";
        $("animalBreed").value = animal.breed || "";
        $("animalTag").value = animal.tag_number || "";
        $("animalQuantity").value = animal.quantity ?? 1;
        $("animalGender").value = animal.gender || "";
        $("animalDateOfBirth").value = animal.date_of_birth || "";
        $("animalAcquisitionDate").value = animal.acquisition_date || "";
        $("animalSource").value = animal.source || "";
        $("animalPurpose").value = animal.purpose || "";
        $("animalHealth").value = animal.health_status || "Healthy";
        $("animalStatus").value = animal.status || "Active";
        $("animalPurchasePrice").value = animal.purchase_price ?? 0;
        $("animalLocation").value = animal.location || "";
        $("animalNotes").value = animal.notes || "";

        if ($("livestockFormTitle")) {
            $("livestockFormTitle").textContent = "Edit Livestock";
        }

        if ($("saveLivestock")) {
            $("saveLivestock").textContent = "Update Livestock";
        }

        showForm();
    }

    async function deleteLivestock(id) {
        const animal = livestock.find(a => a.id === id);
        if (!animal) return;

        if (!confirm(`Delete ${animal.animal_name}? This cannot be undone.`)) {
            return;
        }

        const { error } = await db
            .from("farm_livestock")
            .delete()
            .eq("id", id)
            .eq("farm_id", farmId);

        if (error) {
            console.error(error);
            notify(error.message || "Unable to delete livestock.");
            return;
        }

        notify("Livestock record deleted.");
        await loadLivestock();
    }

    function exportLivestock() {
        if (!livestock.length) {
            notify("There are no livestock records to export.");
            return;
        }

        const headers = [
            "Animal Name", "Category", "Breed", "Tag",
            "Quantity", "Gender", "Date of Birth",
            "Acquisition Date", "Source", "Purpose",
            "Health Status", "Status", "Purchase Price",
            "Location", "Notes"
        ];

        const rows = livestock.map(a => [
            a.animal_name, a.category, a.breed, a.tag_number,
            a.quantity, a.gender, a.date_of_birth,
            a.acquisition_date, a.source, a.purpose,
            a.health_status, a.status, a.purchase_price,
            a.location, a.notes
        ]);

        const csv = [headers, ...rows].map(row =>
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
        link.download = "farm-livestock.csv";
        link.click();

        URL.revokeObjectURL(url);
    }

    $("openLivestockForm")?.addEventListener("click", () => {
        hideForm();
        showForm();
    });

    $("closeLivestockForm")?.addEventListener("click", hideForm);
    $("resetLivestockForm")?.addEventListener("click", hideForm);

    form?.addEventListener("submit", saveLivestock);

    $("livestockSearch")?.addEventListener("input", renderLivestock);
    $("livestockCategoryFilter")?.addEventListener("change", renderLivestock);
    $("livestockStatusFilter")?.addEventListener("change", renderLivestock);
    $("exportLivestock")?.addEventListener("click", exportLivestock);

    tableBody?.addEventListener("click", event => {
        const editButton = event.target.closest(".edit-livestock");
        const deleteButton = event.target.closest(".delete-livestock");

        if (editButton) editLivestock(editButton.dataset.id);
        if (deleteButton) deleteLivestock(deleteButton.dataset.id);
    });

    async function init() {
        try {
            await getFarm();
            await loadLivestock();
        } catch (error) {
            console.error("Livestock module error:", error);
            notify(error.message || "Unable to load livestock records.");
        }
    }

    init();
});
