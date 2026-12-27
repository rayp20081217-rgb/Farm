
document.addEventListener("DOMContentLoaded", async () => {
    const db = window.farmSupabase;

    if (!db) {
        alert("Database connection unavailable. Check supabase-client.js.");
        return;
    }

    const $ = id => document.getElementById(id);

    const elements = {
        total: $("totalStaff"),
        active: $("activeStaff"),
        inactive: $("inactiveStaff"),

        formSection: $("staffFormSection"),
        form: $("staffForm"),
        formTitle: $("staffFormTitle"),
        recordId: $("staffRecordId"),

        name: $("staffName"),
        email: $("staffEmail"),
        phone: $("staffPhone"),
        role: $("staffRole"),
        status: $("staffStatus"),

        save: $("saveStaff"),
        reset: $("resetStaffForm"),
        close: $("closeStaffForm"),
        open: $("openStaffForm"),

        search: $("staffSearch"),
        filter: $("staffStatusFilter"),
        export: $("exportStaff"),

        table: $("staffTableBody"),
        results: $("staffResults")
    };

    let currentUser = window.farmCurrentUser || null;
    let currentFarmId = null;
    let currentFarmRole = null;
    let staffRecords = [];

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    const notify = message => alert(message);

    function openForm() {
        if (!elements.formSection) return;

        elements.formSection.hidden = false;
        elements.formSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function closeForm() {
        if (elements.formSection) {
            elements.formSection.hidden = true;
        }

        resetForm();
    }

    function resetForm() {
        elements.form?.reset();

        if (elements.recordId) {
            elements.recordId.value = "";
        }

        if (elements.formTitle) {
            elements.formTitle.textContent = "Add Existing Staff";
        }

        if (elements.save) {
            elements.save.textContent = "Add Staff";
            elements.save.disabled = false;
        }

        if (elements.name) {
            elements.name.readOnly = true;
            elements.name.value = "";
        }

        if (elements.phone) {
            elements.phone.readOnly = true;
            elements.phone.value = "";
        }

        if (elements.email) {
            elements.email.readOnly = false;
            elements.email.value = "";
        }

        if (elements.status) {
            elements.status.value = "active";
        }
    }

    async function initialize() {
        if (!currentUser) {
            const { data, error } = await db.auth.getUser();

            if (error || !data.user) {
                notify("Please log in again.");
                window.location.href = "index.html";
                return false;
            }

            currentUser = data.user;
        }

        const { data: membership, error } = await db
            .from("farm_members")
            .select("farm_id, role, status")
            .eq("user_id", currentUser.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

        if (error || !membership) {
            console.error("Farm membership error:", error);
            notify("Could not find your active farm membership.");
            return false;
        }

        currentFarmId = membership.farm_id;
        currentFarmRole = membership.role;

        if (!["owner", "admin", "manager"].includes(currentFarmRole)) {
            if (elements.open) elements.open.hidden = true;
            notify("You have view-only access to staff records.");
        }

        return true;
    }

    function updateStatistics() {
        const total = staffRecords.length;
        const active = staffRecords.filter(
            member => member.status === "active"
        ).length;

        const inactive = staffRecords.filter(
            member => member.status === "inactive"
        ).length;

        if (elements.total) elements.total.textContent = total;
        if (elements.active) elements.active.textContent = active;
        if (elements.inactive) elements.inactive.textContent = inactive;
    }

    async function loadStaff() {
        if (!currentFarmId) return;

        if (elements.table) {
            elements.table.innerHTML =
                `<tr><td colspan="7">Loading staff records...</td></tr>`;
        }

        const { data: memberships, error } = await db
            .from("farm_members")
            .select("id, farm_id, user_id, role, status, joined_at")
            .eq("farm_id", currentFarmId)
            .order("joined_at", { ascending: false });

        if (error) {
            console.error("Staff membership loading error:", error);

            if (elements.table) {
                elements.table.innerHTML =
                    `<tr><td colspan="7">Could not load staff records.</td></tr>`;
            }

            return;
        }

        if (!memberships || memberships.length === 0) {
            staffRecords = [];
            updateStatistics();
            renderStaff();
            return;
        }

        const userIds = memberships.map(member => member.user_id);

        const { data: profiles, error: profileError } = await db
            .from("profiles")
            .select("id, full_name, email, phone")
            .in("id", userIds);

        if (profileError) {
            console.error("Staff profiles loading error:", profileError);
            notify("Could not load staff profile information.");
            return;
        }

        const profileMap = new Map(
            (profiles || []).map(profile => [profile.id, profile])
        );

        staffRecords = memberships.map(member => {
            const profile = profileMap.get(member.user_id) || {};

            return {
                ...member,
                full_name: profile.full_name || "Unknown User",
                email: profile.email || "",
                phone: profile.phone || ""
            };
        });

        updateStatistics();
        renderStaff();
    }

    function renderStaff() {
        if (!elements.table) return;

        const search = (elements.search?.value || "").toLowerCase().trim();
        const statusFilter = elements.filter?.value || "";

        const filtered = staffRecords.filter(member => {
            const matchesSearch = [
                member.full_name,
                member.email,
                member.phone,
                member.role
            ].some(value =>
                String(value || "").toLowerCase().includes(search)
            );

            const matchesStatus =
                !statusFilter || member.status === statusFilter;

            return matchesSearch && matchesStatus;
        });

        if (elements.results) {
            elements.results.textContent =
                `${filtered.length} staff member(s)`;
        }

        if (filtered.length === 0) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="7">No staff members found.</td>
                </tr>
            `;
            return;
        }

        elements.table.innerHTML = filtered.map(member => {
            const actions = ["owner", "admin", "manager"].includes(currentFarmRole)
                ? `
                    <button
                        type="button"
                        class="btn btn-sm"
                        data-action="edit"
                        data-id="${escapeHTML(member.id)}">
                        Edit
                    </button>
                `
                : "";

            return `
                <tr>
                    <td>${escapeHTML(member.full_name)}</td>
                    <td>${escapeHTML(member.email)}</td>
                    <td>${escapeHTML(member.phone || "—")}</td>
                    <td>${escapeHTML(member.role)}</td>
                    <td>
                        <span class="status-badge">
                            ${escapeHTML(member.status)}
                        </span>
                    </td>
                    <td>
                        ${member.joined_at
                            ? escapeHTML(new Date(member.joined_at).toLocaleDateString())
                            : "—"}
                    </td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    }

    async function findProfileByEmail(email) {
        const normalizedEmail = email.trim().toLowerCase();

        const { data, error } = await db
            .from("profiles")
            .select("id, full_name, email, phone")
            .ilike("email", normalizedEmail)
            .limit(1)
            .maybeSingle();

        if (error) {
            console.error("Profile lookup error:", error);
            throw new Error("Could not check the user's profile.");
        }

        return data;
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (!["owner", "admin", "manager"].includes(currentFarmRole)) {
            notify("You are not authorized to manage staff.");
            return;
        }

        const recordId = elements.recordId?.value;
        const role = elements.role?.value;
        const status = elements.status?.value;

        if (!role) {
            notify("Please select a staff role.");
            return;
        }

        if (!elements.save) return;

        const originalText = elements.save.textContent;
        elements.save.disabled = true;
        elements.save.textContent = "Saving...";

        try {
            if (recordId) {
                // Update an existing farm membership.
                const member = staffRecords.find(
                    item => item.id === recordId
                );

                if (!member) {
                    throw new Error("Staff record not found.");
                }

                const { error } = await db
                    .from("farm_members")
                    .update({
                        role,
                        status
                    })
                    .eq("id", recordId)
                    .eq("farm_id", currentFarmId);

                if (error) throw error;

                notify("Staff details updated successfully.");

            } else {
                // Add an existing registered user.
                const email = elements.email?.value.trim();

                if (!email) {
                    throw new Error("Enter the registered user's email.");
                }

                const profile = await findProfileByEmail(email);

                if (!profile) {
                    throw new Error(
                        "No visible registered profile was found for that email."
                    );
                }

                const { error } = await db.rpc(
                    "add_existing_farm_member",
                    {
                        p_farm_id: currentFarmId,
                        p_email: email,
                        p_role: role
                    }
                );

                if (error) throw error;

                notify("Existing user added to your farm successfully.");
            }

            closeForm();
            await loadStaff();

        } catch (error) {
            console.error("Staff save error:", error);
            notify(error.message || "Could not save staff details.");

        } finally {
            elements.save.disabled = false;
            elements.save.textContent = originalText;
        }
    }

    function editStaff(memberId) {
        const member = staffRecords.find(
            item => item.id === memberId
        );

        if (!member) return;

        if (member.role === "owner") {
            notify("Owner membership cannot be edited here.");
            return;
        }

        if (elements.recordId) {
            elements.recordId.value = member.id;
        }

        if (elements.formTitle) {
            elements.formTitle.textContent = "Edit Staff Member";
        }

        if (elements.name) {
            elements.name.value = member.full_name;
            elements.name.readOnly = true;
        }

        if (elements.email) {
            elements.email.value = member.email;
            elements.email.readOnly = true;
        }

        if (elements.phone) {
            elements.phone.value = member.phone;
            elements.phone.readOnly = true;
        }

        if (elements.role) {
            elements.role.value = member.role;
        }

        if (elements.status) {
            elements.status.value = member.status;
        }

        if (elements.save) {
            elements.save.textContent = "Update Staff";
        }

        openForm();
    }

    function exportStaff() {
        if (staffRecords.length === 0) {
            notify("There are no staff records to export.");
            return;
        }

        const headers = [
            "Full Name",
            "Email",
            "Phone",
            "Role",
            "Status",
            "Joined"
        ];

        const rows = staffRecords.map(member => [
            member.full_name,
            member.email,
            member.phone,
            member.role,
            member.status,
            member.joined_at
                ? new Date(member.joined_at).toLocaleDateString()
                : ""
        ]);

        const csv = [headers, ...rows]
            .map(row =>
                row.map(value =>
                    `"${String(value ?? "").replace(/"/g, '""')}"`
                ).join(",")
            )
            .join("\n");

        const blob = new Blob([csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "farm-staff.csv";
        link.click();

        URL.revokeObjectURL(url);
    }

    // Event listeners
    elements.form?.addEventListener("submit", handleSubmit);

    elements.open?.addEventListener("click", () => {
        resetForm();

        if (elements.formTitle) {
            elements.formTitle.textContent = "Add Existing Staff";
        }

        openForm();
    });

    elements.close?.addEventListener("click", closeForm);
    elements.reset?.addEventListener("click", resetForm);

    elements.search?.addEventListener("input", renderStaff);
    elements.filter?.addEventListener("change", renderStaff);
    elements.export?.addEventListener("click", exportStaff);

    elements.table?.addEventListener("click", event => {
        const button = event.target.closest("[data-action='edit']");

        if (!button) return;

        editStaff(button.dataset.id);
    });

    // Start module
    const ready = await initialize();

    if (ready) {
        await loadStaff();
        console.log("Farm Staff Management loaded successfully.");
    }
});
