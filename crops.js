
document.addEventListener("DOMContentLoaded", () => {
    const db = window.farmSupabase;

    if (!db) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    const $ = id => document.getElementById(id);

    const form = $("cropForm");
    const formSection = $("cropFormSection");
    const tableBody = $("cropTableBody");

    let currentUser = window.farmCurrentUser || null;
    let farmId = null;
    let crops = [];

    const stages = [
        "Planted",
        "Germinating",
        "Growing",
        "Flowering",
        "Ready for Harvest",
        "Harvested"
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

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value + "T00:00:00");
        return date.toLocaleDateString();
    }

    function formatNumber(value) {
        return Number(value || 0).toLocaleString();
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

        if ($("cropRecordId")) $("cropRecordId").value = "";
        if ($("cropFormTitle")) $("cropFormTitle").textContent = "Register Crop";
        if ($("saveCrop")) $("saveCrop").textContent = "Save Crop";
    }

    function updateSummary() {
        const growing = crops.filter(c =>
            ["Planted", "Germinating", "Growing", "Flowering"].includes(c.growth_stage)
        ).length;

        const ready = crops.filter(c =>
            c.growth_stage === "Ready for Harvest"
        ).length;

        const harvested = crops.filter(c =>
            c.growth_stage === "Harvested"
        ).length;

        if ($("totalCrops")) $("totalCrops").textContent = crops.length;
        if ($("growingCrops")) $("growingCrops").textContent = growing;
        if ($("readyCrops")) $("readyCrops").textContent = ready;
        if ($("harvestedCrops")) $("harvestedCrops").textContent = harvested;
    }

    function renderCrops() {
        if (!tableBody) return;

        const search = ($("cropSearch")?.value || "").toLowerCase().trim();
        const stageFilter = $("cropStageFilter")?.value || "";

        const filtered = crops.filter(crop => {
            const matchesSearch =
                (crop.crop_name || "").toLowerCase().includes(search) ||
                (crop.variety || "").toLowerCase().includes(search) ||
                (crop.field_name || "").toLowerCase().includes(search);

            const matchesStage =
                !stageFilter || crop.growth_stage === stageFilter;

            return matchesSearch && matchesStage;
        });

        tableBody.innerHTML = "";

        if (!filtered.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">No crop records found.</td>
                </tr>`;
        } else {
            filtered.forEach(crop => {
                const row = document.createElement("tr");

                row.innerHTML = `
                    <td>
                        <strong>${escapeHTML(crop.crop_name)}</strong>
                        <small>${escapeHTML(crop.variety || "")}</small>
                    </td>
                    <td>${escapeHTML(crop.field_name)}</td>
                    <td>${formatNumber(crop.area)} ${escapeHTML(crop.area_unit)}</td>
                    <td>${formatDate(crop.planting_date)}</td>
                    <td>${formatDate(crop.expected_harvest_date)}</td>
                    <td>${escapeHTML(crop.growth_stage)}</td>
                    <td>
                        <button type="button" class="btn btn-sm btn-secondary edit-crop"
                            data-id="${escapeHTML(crop.id)}">Edit</button>
                        <button type="button" class="btn btn-sm btn-danger delete-crop"
                            data-id="${escapeHTML(crop.id)}">Delete</button>
                    </td>
                `;

                tableBody.appendChild(row);
            });
        }

        if ($("cropResults")) {
            $("cropResults").textContent =
                `Showing ${filtered.length} of ${crops.length} crops`;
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

    async function loadCrops() {
        const { data, error } = await db
            .from("farm_crops")
            .select("*")
            .eq("farm_id", farmId)
            .order("created_at", { ascending: false });

        if (error) throw error;

        crops = data || [];
        renderCrops();
    }

    function getFormData() {
        const area = Number($("cropArea")?.value);
        const expectedYield = Number($("cropExpectedYield")?.value || 0);
        const actualYield = Number($("cropActualYield")?.value || 0);

        if (!Number.isFinite(area) || area < 0) {
            throw new Error("Enter a valid crop area.");
        }

        if (expectedYield < 0 || actualYield < 0) {
            throw new Error("Yield values cannot be negative.");
        }

        const plantingDate = $("cropPlantingDate")?.value;
        const expectedDate = $("cropExpectedHarvest")?.value || null;
        const actualDate = $("cropActualHarvest")?.value || null;

        if (!plantingDate) {
            throw new Error("Please enter the planting date.");
        }

        if (expectedDate && expectedDate < plantingDate) {
            throw new Error("Expected harvest date cannot be before planting date.");
        }

        if (actualDate && actualDate < plantingDate) {
            throw new Error("Actual harvest date cannot be before planting date.");
        }

        return {
            farm_id: farmId,
            crop_name: $("cropName").value.trim(),
            variety: $("cropVariety").value.trim() || null,
            field_name: $("cropField").value.trim(),
            area,
            area_unit: $("cropAreaUnit").value,
            planting_date: plantingDate,
            expected_harvest_date: expectedDate,
            actual_harvest_date: actualDate,
            growth_stage: $("cropGrowthStage").value,
            expected_yield: expectedYield,
            actual_yield: actualYield,
            yield_unit: $("cropYieldUnit").value.trim() || null,
            notes: $("cropNotes").value.trim() || null,
            recorded_by: currentUser.id
        };
    }

    async function saveCrop(event) {
        event.preventDefault();

        const button = $("saveCrop");

        try {
            const recordId = $("cropRecordId")?.value;
            const payload = getFormData();

            if (!payload.crop_name || !payload.field_name) {
                throw new Error("Crop name and field name are required.");
            }

            if (!stages.includes(payload.growth_stage)) {
                throw new Error("Select a valid crop growth stage.");
            }

            if (button) {
                button.disabled = true;
                button.textContent = "Saving...";
            }

            let result;

            if (recordId) {
                result = await db
                    .from("farm_crops")
                    .update(payload)
                    .eq("id", recordId)
                    .eq("farm_id", farmId);
            } else {
                result = await db
                    .from("farm_crops")
                    .insert(payload);
            }

            if (result.error) throw result.error;

            notify(recordId ? "Crop updated successfully." : "Crop registered successfully.");

            hideForm();
            await loadCrops();

        } catch (error) {
            console.error("Crop save error:", error);
            notify(error.message || "Unable to save crop.");
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Save Crop";
            }
        }
    }

    function editCrop(id) {
        const crop = crops.find(item => item.id === id);
        if (!crop) return;

        $("cropRecordId").value = crop.id;
        $("cropName").value = crop.crop_name || "";
        $("cropVariety").value = crop.variety || "";
        $("cropField").value = crop.field_name || "";
        $("cropArea").value = crop.area ?? "";
        $("cropAreaUnit").value = crop.area_unit || "Acres";
        $("cropPlantingDate").value = crop.planting_date || "";
        $("cropExpectedHarvest").value = crop.expected_harvest_date || "";
        $("cropActualHarvest").value = crop.actual_harvest_date || "";
        $("cropGrowthStage").value = crop.growth_stage || "Planted";
        $("cropExpectedYield").value = crop.expected_yield ?? 0;
        $("cropActualYield").value = crop.actual_yield ?? 0;
        $("cropYieldUnit").value = crop.yield_unit || "";
        $("cropNotes").value = crop.notes || "";

        if ($("cropFormTitle")) $("cropFormTitle").textContent = "Edit Crop";
        if ($("saveCrop")) $("saveCrop").textContent = "Update Crop";

        showForm();
    }

    async function deleteCrop(id) {
        const crop = crops.find(item => item.id === id);
        if (!crop) return;

        if (!confirm(`Delete ${crop.crop_name}? This cannot be undone.`)) return;

        const { error } = await db
            .from("farm_crops")
            .delete()
            .eq("id", id)
            .eq("farm_id", farmId);

        if (error) {
            console.error(error);
            notify(error.message || "Unable to delete crop.");
            return;
        }

        notify("Crop deleted successfully.");
        await loadCrops();
    }

    function exportCrops() {
        if (!crops.length) {
            notify("There are no crop records to export.");
            return;
        }

        const headers = [
            "Crop", "Variety", "Field", "Area", "Area Unit",
            "Planting Date", "Expected Harvest", "Actual Harvest",
            "Growth Stage", "Expected Yield", "Actual Yield", "Yield Unit"
        ];

        const rows = crops.map(c => [
            c.crop_name, c.variety, c.field_name, c.area, c.area_unit,
            c.planting_date, c.expected_harvest_date, c.actual_harvest_date,
            c.growth_stage, c.expected_yield, c.actual_yield, c.yield_unit
        ]);

        const csv = [headers, ...rows].map(row =>
            row.map(value =>
                `"${String(value ?? "").replace(/"/g, '""')}"`
            ).join(",")
        ).join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "farm-crops.csv";
        link.click();

        URL.revokeObjectURL(url);
    }

    $("openCropForm")?.addEventListener("click", () => {
        hideForm();
        showForm();
    });

    $("closeCropForm")?.addEventListener("click", hideForm);
    $("resetCropForm")?.addEventListener("click", hideForm);
    form?.addEventListener("submit", saveCrop);

    $("cropSearch")?.addEventListener("input", renderCrops);
    $("cropStageFilter")?.addEventListener("change", renderCrops);
    $("exportCrops")?.addEventListener("click", exportCrops);

    tableBody?.addEventListener("click", event => {
        const editButton = event.target.closest(".edit-crop");
        const deleteButton = event.target.closest(".delete-crop");

        if (editButton) editCrop(editButton.dataset.id);
        if (deleteButton) deleteCrop(deleteButton.dataset.id);
    });

    async function init() {
        try {
            await getFarm();
            await loadCrops();
        } catch (error) {
            console.error("Crop module error:", error);
            notify(error.message || "Unable to load crop records.");
        }
    }

    init();
});
