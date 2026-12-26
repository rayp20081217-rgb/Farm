
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const supabase = window.farmSupabase;

    // =====================================
    // ELEMENTS
    // =====================================

    const el = {
        form: document.getElementById("workerForm"),
        section: document.getElementById("workerFormSection"),
        recordId: document.getElementById("workerRecordId"),

        name: document.getElementById("workerName"),
        phone: document.getElementById("workerPhone"),
        gender: document.getElementById("workerGender"),
        role: document.getElementById("workerRole"),
        employmentDate: document.getElementById("workerEmploymentDate"),
        salary: document.getElementById("workerSalary"),
        paymentType: document.getElementById("workerPaymentType"),
        status: document.getElementById("workerStatus"),
        address: document.getElementById("workerAddress"),
        notes: document.getElementById("workerNotes"),

        save: document.getElementById("saveWorker"),
        reset: document.getElementById("resetWorkerForm"),
        close: document.getElementById("closeWorkerForm"),
        open: document.getElementById("openWorkerForm"),

        search: document.getElementById("workerSearch"),
        statusFilter: document.getElementById("workerStatusFilter"),
        table: document.getElementById("workerTableBody"),
        results: document.getElementById("workerResults"),

        total: document.getElementById("totalWorkers"),
        active: document.getElementById("activeWorkers"),
        inactive: document.getElementById("inactiveWorkers")
    };

    let currentUser = null;
    let currentFarm = null;
    let workers = [];
    let editingId = null;

    // =====================================
    // HELPERS
    // =====================================

    function notify(message, type = "success") {
        let box = document.getElementById("workerNotification");

        if (!box) {
            box = document.createElement("div");
            box.id = "workerNotification";
            document.body.appendChild(box);
        }

        box.textContent = message;
        box.className = `notification show ${type}`;

        clearTimeout(box.timer);

        box.timer = setTimeout(() => {
            box.classList.remove("show");
        }, 3500);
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

    function money(value) {
        return new Intl.NumberFormat("en-UG", {
            style: "currency",
            currency: currentFarm?.currency || "UGX",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);
    }

    function localDate() {
        const now = new Date();
        const local = new Date(
            now.getTime() - now.getTimezoneOffset() * 60000
        );

        return local.toISOString().slice(0, 10);
    }

    function setSaving(saving) {
        if (!el.save) return;

        el.save.disabled = saving;
        el.save.textContent = saving
            ? "Saving..."
            : editingId ? "Update Worker" : "Save Worker";
    }

    // =====================================
    // INITIALIZATION
    // =====================================

    async function initialize() {
        if (!supabase) {
            notify("Database connection unavailable.", "error");
            return;
        }

        const { data, error } = await supabase.auth.getSession();

        if (error || !data.session) {
            window.location.href = "index.html";
            return;
        }

        currentUser = data.session.user;

        await loadFarm();

        if (!currentFarm) return;

        await loadWorkers();

        if (el.employmentDate && !el.employmentDate.value) {
            el.employmentDate.value = localDate();
        }
    }

    // =====================================
    // LOAD ACTIVE FARM
    // =====================================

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
            notify("Could not load farm details.", "error");
            return;
        }

        currentFarm = farm;
    }

    // =====================================
    // LOAD WORKERS
    // =====================================

    async function loadWorkers() {
        const { data, error } = await supabase
            .from("farm_workers")
            .select("*")
            .eq("farm_id", currentFarm.id)
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Worker loading error:", error);
            notify("Could not load workers: " + error.message, "error");
            return;
        }

        workers = data || [];

        renderWorkers();
        updateSummary();
    }

    // =====================================
    // SUMMARY CARDS
    // =====================================

    function updateSummary() {
        const active = workers.filter(
            worker => worker.status === "active"
        ).length;

        const inactive = workers.filter(
            worker => worker.status === "inactive"
        ).length;

        if (el.total) el.total.textContent = workers.length;
        if (el.active) el.active.textContent = active;
        if (el.inactive) el.inactive.textContent = inactive;
    }

    // =====================================
    // SEARCH AND FILTER
    // =====================================

    function getFilteredWorkers() {
        const search = el.search?.value.trim().toLowerCase() || "";
        const status = el.statusFilter?.value.toLowerCase() || "";

        return workers.filter(worker => {
            const matchesSearch = [
                worker.full_name,
                worker.phone,
                worker.job_role,
                worker.address
            ].some(value =>
                String(value || "").toLowerCase().includes(search)
            );

            const matchesStatus =
                !status || worker.status === status;

            return matchesSearch && matchesStatus;
        });
    }

    // =====================================
    // RENDER WORKERS
    // =====================================

    function renderWorkers() {
        if (!el.table) return;

        const filtered = getFilteredWorkers();

        if (!filtered.length) {
            el.table.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        No worker records found.
                    </td>
                </tr>
            `;
        } else {
            el.table.innerHTML = filtered.map((worker, index) => `
                <tr>
                    <td>${index + 1}</td>

                    <td>
                        <strong>${escapeHTML(worker.full_name)}</strong>
                    </td>

                    <td>${escapeHTML(worker.phone || "-")}</td>

                    <td>${escapeHTML(worker.job_role || "-")}</td>

                    <td>${money(worker.salary)}</td>

                    <td>${escapeHTML(worker.payment_type || "-")}</td>

                    <td>
                        <span class="worker-status ${worker.status}">
                            ${escapeHTML(worker.status)}
                        </span>
                    </td>

                    <td>
                        <button type="button"
                                class="edit-worker"
                                data-id="${escapeHTML(worker.id)}">
                            Edit
                        </button>

                        <button type="button"
                                class="delete-worker"
                                data-id="${escapeHTML(worker.id)}">
                            Delete
                        </button>
                    </td>
                </tr>
            `).join("");
        }

        if (el.results) {
            el.results.textContent =
                `Showing ${filtered.length} of ${workers.length} workers`;
        }
    }

    // =====================================
    // RESET FORM
    // =====================================

    function resetForm() {
        el.form?.reset();

        if (el.recordId) el.recordId.value = "";

        editingId = null;

        if (el.employmentDate) {
            el.employmentDate.value = localDate();
        }

        if (el.status) {
            el.status.value = "Active";
        }

        if (el.paymentType) {
            el.paymentType.value = "Monthly";
        }

        setSaving(false);
    }

    // =====================================
    // SAVE WORKER
    // =====================================

    async function saveWorker(event) {
        event.preventDefault();

        if (!currentFarm) {
            notify("Farm information is unavailable.", "error");
            return;
        }

        const fullName = el.name.value.trim();
        const salary = el.salary.value.trim();

        if (!fullName) {
            notify("Enter the worker's full name.", "error");
            return;
        }

        if (
            salary !== "" &&
            (!Number.isFinite(Number(salary)) || Number(salary) < 0)
        ) {
            notify("Enter a valid salary.", "error");
            return;
        }

        const record = {
            farm_id: currentFarm.id,
            full_name: fullName,
            phone: el.phone.value.trim() || null,
            gender: el.gender.value || null,
            job_role: el.role.value,
            employment_date: el.employmentDate.value,
            salary: salary === "" ? 0 : Number(salary),
            payment_type: el.paymentType.value,
            status: el.status.value.toLowerCase(),
            address: el.address.value.trim() || null,
            notes: el.notes.value.trim() || null
        };

        setSaving(true);

        try {
            let result;

            if (editingId) {
                result = await supabase
                    .from("farm_workers")
                    .update(record)
                    .eq("id", editingId)
                    .eq("farm_id", currentFarm.id);
            } else {
                result = await supabase
                    .from("farm_workers")
                    .insert(record);
            }

            if (result.error) throw result.error;

            notify(
                editingId
                    ? "Worker updated successfully."
                    : "Worker registered successfully."
            );

            resetForm();
            await loadWorkers();

        } catch (error) {
            console.error("Worker save error:", error);
            notify("Could not save worker: " + error.message, "error");
        } finally {
            setSaving(false);
        }
    }

    // =====================================
    // EDIT WORKER
    // =====================================

    function editWorker(id) {
        const worker = workers.find(item => item.id === id);

        if (!worker) return;

        editingId = id;

        el.recordId.value = worker.id;
        el.name.value = worker.full_name || "";
        el.phone.value = worker.phone || "";
        el.gender.value = worker.gender || "";
        el.role.value = worker.job_role || "";
        el.employmentDate.value = worker.employment_date || "";
        el.salary.value = worker.salary ?? "";
        el.paymentType.value = worker.payment_type || "Monthly";
        el.status.value = worker.status === "inactive"
            ? "Inactive"
            : "Active";
        el.address.value = worker.address || "";
        el.notes.value = worker.notes || "";

        setSaving(false);

        el.save.innerHTML = "Update Worker";

        el.form?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // =====================================
    // DELETE WORKER
    // =====================================

    async function deleteWorker(id) {
        const worker = workers.find(item => item.id === id);

        if (!worker) return;

        const confirmed = window.confirm(
            `Delete worker "${worker.full_name}"? This cannot be undone.`
        );

        if (!confirmed) return;

        const { error } = await supabase
            .from("farm_workers")
            .delete()
            .eq("id", id)
            .eq("farm_id", currentFarm.id);

        if (error) {
            notify("Could not delete worker: " + error.message, "error");
            return;
        }

        notify("Worker deleted successfully.");
        await loadWorkers();
    }

    // =====================================
    // EXPORT CSV
    // =====================================

    function exportWorkers() {
        const data = getFilteredWorkers();

        if (!data.length) {
            notify("There are no workers to export.", "error");
            return;
        }

        const rows = [
            [
                "Full Name",
                "Phone",
                "Gender",
                "Job Role",
                "Employment Date",
                "Salary",
                "Payment Schedule",
                "Status",
                "Address"
            ],
            ...data.map(worker => [
                worker.full_name,
                worker.phone,
                worker.gender,
                worker.job_role,
                worker.employment_date,
                worker.salary,
                worker.payment_type,
                worker.status,
                worker.address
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
        link.download = "rayp-farm-workers.csv";
        link.click();

        URL.revokeObjectURL(url);

        notify("Worker records exported successfully.");
    }

    // =====================================
    // EVENT LISTENERS
    // =====================================

    el.form?.addEventListener("submit", saveWorker);

    el.reset?.addEventListener("click", resetForm);

    el.close?.addEventListener("click", () => {
        resetForm();
        el.section?.scrollIntoView({ behavior: "smooth" });
    });

    el.open?.addEventListener("click", () => {
        el.form?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        el.name?.focus();
    });

    el.search?.addEventListener("input", renderWorkers);

    el.statusFilter?.addEventListener("change", renderWorkers);

    el.table?.addEventListener("click", event => {
        const editButton = event.target.closest(".edit-worker");
        const deleteButton = event.target.closest(".delete-worker");

        if (editButton) {
            editWorker(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteWorker(deleteButton.dataset.id);
        }
    });

    document.getElementById("exportWorkers")
        ?.addEventListener("click", exportWorkers);

    // =====================================
    // START APPLICATION
    // =====================================

    await initialize();
});
