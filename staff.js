
/* ==========================================================================
   RAYP FARM MANAGEMENT SYSTEM
   STAFF & USERS MANAGEMENT
   PART 1 OF 2
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const db = window.farmSupabase;

    if (!db) {
        console.error("Farm Supabase client unavailable.");
        alert("Database connection unavailable. Please refresh.");
        return;
    }

    const $ = id => document.getElementById(id);

    const el = {
        menuToggle: $("menuToggle"),
        sidebar: $("sidebar"),
        sidebarOverlay: $("sidebarOverlay"),

        farmName: $("farmName"),
        currentDate: $("currentDate"),

        userAvatar: $("userAvatar"),
        userName: $("userName"),
        userRole: $("userRole"),

        openForm: $("openStaffForm"),
        closeForm: $("closeStaffForm"),
        resetForm: $("resetStaffForm"),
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

        total: $("totalStaff"),
        active: $("activeStaff"),
        inactive: $("inactiveStaff"),

        search: $("staffSearch"),
        statusFilter: $("staffStatusFilter"),
        table: $("staffTableBody"),
        results: $("staffResults"),
        exportButton: $("exportStaff"),

        message: $("dashboardMessage")
    };

    let currentUser = null;
    let currentFarmId = null;
    let currentMembership = null;
    let staffRecords = [];
    let isOwner = false;
    let saving = false;

    const allowedRoles = [
        "admin",
        "manager",
        "accountant",
        "worker",
        "viewer"
    ];

    const allowedStatuses = [
        "active",
        "inactive",
        "pending"
    ];

    /* ==========================================================
       GENERAL HELPERS
       ========================================================== */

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

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "—";

        return date.toLocaleDateString("en-UG", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function capitalize(value) {
        return String(value || "")
            .replace(/[_-]/g, " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());
    }

    function notify(message, type = "success") {
        if (!el.message) {
            alert(message);
            return;
        }

        el.message.textContent = message;
        el.message.className = `dashboard-message ${type}`;
        el.message.hidden = false;

        clearTimeout(notify.timer);

        notify.timer = setTimeout(() => {
            el.message.hidden = true;
        }, 5000);
    }

    function setSaving(state) {
        saving = state;

        if (el.save) {
            el.save.disabled = state;
            el.save.textContent = state
                ? "Saving..."
                : (el.recordId?.value ? "Update Staff" : "Save Staff");
        }
    }

    function showForm() {
        if (!el.formSection) return;

        el.formSection.hidden = false;

        el.formSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function hideForm() {
        if (el.formSection) {
            el.formSection.hidden = true;
        }

        resetForm();
    }

    function resetForm() {
        if (!el.form) return;

        el.form.reset();

        if (el.recordId) el.recordId.value = "";
        if (el.formTitle) {
            el.formTitle.textContent = "Add New Staff Member";
        }

        if (el.save) el.save.textContent = "Save Staff";

        if (el.status) el.status.value = "pending";
        if (el.role) el.role.value = "worker";

        if (el.name) el.name.readOnly = false;
        if (el.email) el.email.readOnly = false;
        if (el.phone) el.phone.readOnly = false;
    }

    function normalizeEmail(email) {
        return String(email || "").trim().toLowerCase();
    }

    function getStaffName(record) {
        return record.profile?.full_name || "Unnamed User";
    }

    function getStaffEmail(record) {
        return record.profile?.email || "—";
    }

    function getStaffPhone(record) {
        return record.profile?.phone || "—";
    }

    function getStatusClass(status) {
        const value = String(status || "").toLowerCase();

        if (value === "active") return "active";
        if (value === "inactive") return "inactive";

        return "pending";
    }

    function getErrorMessage(error) {
        if (!error) return "An unexpected error occurred.";

        if (typeof error === "string") return error;

        return error.message ||
            error.error_description ||
            error.details ||
            "An unexpected error occurred.";
    }

    /* ==========================================================
       AUTHENTICATION AND FARM INITIALIZATION
       ========================================================== */

    async function initialize() {
        const {
            data: { user },
            error
        } = await db.auth.getUser();

        if (error || !user) {
            notify("Please sign in to continue.", "error");
            return;
        }

        currentUser = user;

        const { data: membership, error: membershipError } = await db
            .from("farm_members")
            .select("id, farm_id, user_id, role, status, joined_at")
            .eq("user_id", user.id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();

        if (membershipError) {
            console.error("Membership error:", membershipError);
            notify("Unable to load your farm membership.", "error");
            return;
        }

        if (!membership) {
            notify("You do not have an active farm membership.", "error");
            return;
        }

        currentMembership = membership;
        currentFarmId = membership.farm_id;

        isOwner = membership.role === "owner";

        await loadCurrentProfile();
        await loadFarmDetails();

        if (el.userRole) {
            el.userRole.textContent = capitalize(membership.role);
        }

        if (el.openForm) {
            el.openForm.hidden = !isOwner;
        }

        if (el.formSection && !isOwner) {
            el.formSection.hidden = true;
        }

        await loadStaff();
    }

    async function loadCurrentProfile() {
        const { data, error } = await db
            .from("profiles")
            .select("full_name, email, phone")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) {
            console.error("Profile error:", error);
        }

        const name = data?.full_name ||
            currentUser.user_metadata?.full_name ||
            currentUser.email ||
            "Farm User";

        if (el.userName) {
            el.userName.textContent = name;
        }

        if (el.userAvatar) {
            el.userAvatar.textContent = name
                .trim()
                .charAt(0)
                .toUpperCase();
        }
    }

    async function loadFarmDetails() {
        const { data, error } = await db
            .from("farms")
            .select("name")
            .eq("id", currentFarmId)
            .maybeSingle();

        if (error) {
            console.error("Farm details error:", error);
        }

        if (el.farmName && data?.name) {
            el.farmName.textContent = data.name;
        }

        if (el.currentDate) {
            el.currentDate.textContent = new Date().toLocaleDateString(
                "en-UG",
                {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );
        }
    }

    /* ==========================================================
       LOAD STAFF MEMBERS
       ========================================================== */

    async function loadStaff() {
        if (!currentFarmId) return;

        if (el.table) {
            el.table.innerHTML = `
                <tr>
                    <td colspan="6">Loading staff records...</td>
                </tr>
            `;
        }

        const { data: memberships, error } = await db
            .from("farm_members")
            .select("id, farm_id, user_id, role, status, joined_at")
            .eq("farm_id", currentFarmId)
            .order("joined_at", { ascending: false });

        if (error) {
            console.error("Staff loading error:", error);
            notify("Unable to load staff records.", "error");
            return;
        }

        const memberList = memberships || [];
        const userIds = [...new Set(
            memberList.map(item => item.user_id)
        )];

        let profiles = [];

        if (userIds.length > 0) {
            const { data, error: profileError } = await db
                .from("profiles")
                .select("id, full_name, email, phone")
                .in("id", userIds);

            if (profileError) {
                console.error("Profile loading error:", profileError);
                notify(
                    "Some staff profile details could not be retrieved.",
                    "error"
                );
            } else {
                profiles = data || [];
            }
        }

        const profileMap = new Map(
            profiles.map(profile => [profile.id, profile])
        );

        staffRecords = memberList.map(member => ({
            ...member,
            profile: profileMap.get(member.user_id) || null
        }));

        updateStatistics();
        renderStaff();
    }

    /* ==========================================================
       STATISTICS
       ========================================================== */

    function updateStatistics() {
        const total = staffRecords.length;

        const active = staffRecords.filter(
            item => item.status === "active"
        ).length;

        const inactive = staffRecords.filter(
            item => item.status === "inactive"
        ).length;

        if (el.total) el.total.textContent = total;
        if (el.active) el.active.textContent = active;
        if (el.inactive) el.inactive.textContent = inactive;
    }

    /* ==========================================================
       RENDER STAFF TABLE
       ========================================================== */

    function renderStaff() {
        if (!el.table) return;

        const searchTerm = String(el.search?.value || "")
            .trim()
            .toLowerCase();

        const selectedStatus = el.statusFilter?.value || "";

        const filtered = staffRecords.filter(record => {
            const name = getStaffName(record).toLowerCase();
            const email = getStaffEmail(record).toLowerCase();
            const role = String(record.role || "").toLowerCase();
            const phone = getStaffPhone(record).toLowerCase();

            const matchesSearch =
                !searchTerm ||
                name.includes(searchTerm) ||
                email.includes(searchTerm) ||
                role.includes(searchTerm) ||
                phone.includes(searchTerm);

            const matchesStatus =
                !selectedStatus ||
                record.status === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        if (el.results) {
            el.results.textContent =
                `Showing ${filtered.length} of ${staffRecords.length} staff members`;
        }

        if (filtered.length === 0) {
            el.table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        No staff members found.
                    </td>
                </tr>
            `;
            return;
        }

        el.table.innerHTML = filtered.map(record => {
            const name = getStaffName(record);
            const email = getStaffEmail(record);
            const phone = getStaffPhone(record);

            const isCurrentUser = record.user_id === currentUser.id;
            const isTargetOwner = record.role === "owner";

            const canEdit =
                isOwner &&
                !isCurrentUser &&
                !isTargetOwner;

            return `
                <tr>
                    <td>
                        <div class="staff-person">
                            <div class="staff-avatar">
                                ${escapeHTML(name.charAt(0).toUpperCase())}
                            </div>

                            <div>
                                <strong>${escapeHTML(name)}</strong>
                                ${isCurrentUser ? "<small>You</small>" : ""}
                            </div>
                        </div>
                    </td>

                    <td>${escapeHTML(email)}</td>
                    <td>${escapeHTML(phone)}</td>

                    <td>
                        <span class="role-badge">
                            ${escapeHTML(capitalize(record.role))}
                        </span>
                    </td>

                    <td>
                        <span class="status-badge ${getStatusClass(record.status)}">
                            ${escapeHTML(capitalize(record.status))}
                        </span>
                    </td>

                    <td>
                        <div class="table-actions">
                            ${canEdit ? `
                                <button
                                    type="button"
                                    class="btn-secondary btn-sm"
                                    data-action="edit"
                                    data-id="${escapeHTML(record.id)}">
                                    Edit
                                </button>
                            ` : `
                                <span class="text-muted">
                                    ${isTargetOwner ? "Owner" : "—"}
                                </span>
                            `}
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    /* ==========================================================
       ADD STAFF / INVITE USER
       ========================================================== */

    async function addStaff(payload) {
        const { data, error } = await db.functions.invoke(
            "manage-farm-staff",
            {
                body: {
                    action: "add_or_invite",
                    farm_id: currentFarmId,
                    full_name: payload.full_name,
                    email: payload.email,
                    phone: payload.phone,
                    role: payload.role,
                    status: payload.status
                }
            }
        );

        if (error) {
            let message = getErrorMessage(error);

            if (error.context &&
                typeof error.context.json === "function") {
                try {
                    const details = await error.context.json();

                    message =
                        details.message ||
                        details.error ||
                        message;
                } catch {
                    // Keep original message.
                }
            }

            throw new Error(message);
        }

        if (data?.error) {
            throw new Error(data.error);
        }

        return data;
    }

    /* ==========================================================
       UPDATE STAFF ROLE / STATUS
       ========================================================== */

    async function updateStaff(recordId, payload) {
        const { data, error } = await db.functions.invoke(
            "manage-farm-staff",
            {
                body: {
                    action: "update",
                    farm_id: currentFarmId,
                    membership_id: recordId,
                    role: payload.role,
                    status: payload.status
                }
            }
        );

        if (error) {
            let message = getErrorMessage(error);

            if (error.context &&
                typeof error.context.json === "function") {
                try {
                    const details = await error.context.json();

                    message =
                        details.message ||
                        details.error ||
                        message;
                } catch {
                    // Keep original message.
                }
            }

            throw new Error(message);
        }

        if (data?.error) {
            throw new Error(data.error);
        }

        return data;
    }

    /* ==========================================================
       FORM SUBMISSION
       ========================================================== */

    async function handleFormSubmit(event) {
        event.preventDefault();

        if (saving) return;

        if (!isOwner) {
            notify(
                "Only the farm owner can manage staff members.",
                "error"
            );
            return;
        }

        const recordId = el.recordId?.value.trim() || "";

        const fullName = el.name?.value.trim() || "";
        const email = normalizeEmail(el.email?.value);
        const phone = el.phone?.value.trim() || "";
        const role = el.role?.value || "";
        const status = el.status?.value || "";

        if (!recordId && !fullName) {
            notify("Please enter the staff member's full name.", "error");
            el.name?.focus();
            return;
        }

        if (!recordId && !email) {
            notify("Please enter an email address.", "error");
            el.email?.focus();
            return;
        }

        if (!recordId &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            notify("Please enter a valid email address.", "error");
            el.email?.focus();
            return;
        }

        if (!allowedRoles.includes(role)) {
            notify("Please select a valid staff role.", "error");
            return;
        }

        if (!allowedStatuses.includes(status)) {
            notify("Please select a valid staff status.", "error");
            return;
        }

        const duplicate = staffRecords.some(record =>
            !recordId &&
            normalizeEmail(record.profile?.email) === email
        );

        if (duplicate) {
            notify(
                "This email address already belongs to a member of this farm.",
                "error"
            );
            return;
        }

        setSaving(true);

        try {
            if (recordId) {
                await updateStaff(recordId, {
                    role,
                    status
                });

                notify("Staff member updated successfully.");
            } else {
                await addStaff({
                    full_name: fullName,
                    email,
                    phone,
                    role,
                    status
                });

                notify(
                    "Staff invitation processed. New invitations remain pending until accepted."
                );
            }

            hideForm();
            await loadStaff();

        } catch (error) {
            console.error("Staff save error:", error);

            notify(getErrorMessage(error), "error");

        } finally {
            setSaving(false);
        }
    }

    /* ==========================================================
       EDIT STAFF
       ========================================================== */

    function editStaff(recordId) {
        if (!isOwner) return;

        const record = staffRecords.find(
            item => item.id === recordId
        );

        if (!record) {
            notify("Staff record not found.", "error");
            return;
        }

        if (
            record.role === "owner" ||
            record.user_id === currentUser.id
        ) {
            notify(
                "You cannot edit the farm owner's or your own membership.",
                "error"
            );
            return;
        }

        if (el.recordId) el.recordId.value = record.id;

        if (el.name) {
            el.name.value = record.profile?.full_name || "";
            el.name.readOnly = true;
        }

        if (el.email) {
            el.email.value = record.profile?.email || "";
            el.email.readOnly = true;
        }

        if (el.phone) {
            el.phone.value = record.profile?.phone || "";
            el.phone.readOnly = true;
        }

        if (el.role) el.role.value = record.role;
        if (el.status) el.status.value = record.status;

        if (el.formTitle) {
            el.formTitle.textContent = "Edit Staff Member";
        }

        if (el.save) {
            el.save.textContent = "Update Staff";
        }

        showForm();
    }

    /* ==========================================================
       CSV EXPORT
       ========================================================== */

    function exportStaff() {
        if (staffRecords.length === 0) {
            notify("There are no staff records to export.", "error");
            return;
        }

        const rows = [
            [
                "Full Name",
                "Email",
                "Phone",
                "Role",
                "Status",
                "Joined"
            ],
            ...staffRecords.map(record => [
                getStaffName(record),
                record.profile?.email || "",
                record.profile?.phone || "",
                record.role,
                record.status,
                formatDate(record.joined_at)
            ])
        ];

        const csv = rows.map(row =>
            row.map(value =>
                `"${String(value ?? "").replace(/"/g, '""')}"`
            ).join(",")
        ).join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "farm-staff-records.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        notify("Staff records exported successfully.");
    }

    /* ==========================================================
       MOBILE SIDEBAR
       ========================================================== */

    function closeSidebar() {
        el.sidebar?.classList.remove("open");
        el.sidebarOverlay?.classList.remove("show");

        if (el.menuToggle) {
            el.menuToggle.setAttribute("aria-expanded", "false");
        }
    }

    function toggleSidebar() {
        if (!el.sidebar) return;

        const isOpen = el.sidebar.classList.toggle("open");

        el.sidebarOverlay?.classList.toggle("show", isOpen);

        if (el.menuToggle) {
            el.menuToggle.setAttribute(
                "aria-expanded",
                String(isOpen)
            );
        }
    }

    /* ==========================================================
       EVENT LISTENERS
       ========================================================== */

    el.openForm?.addEventListener("click", () => {
        if (!isOwner) return;

        resetForm();
        showForm();
    });

    el.closeForm?.addEventListener("click", hideForm);

    el.resetForm?.addEventListener("click", resetForm);

    el.form?.addEventListener("submit", handleFormSubmit);

    el.search?.addEventListener("input", renderStaff);

    el.statusFilter?.addEventListener("change", renderStaff);

    el.exportButton?.addEventListener("click", exportStaff);

    el.table?.addEventListener("click", event => {
        const button = event.target.closest("[data-action='edit']");

        if (!button) return;

        editStaff(button.dataset.id);
    });

    el.menuToggle?.addEventListener("click", toggleSidebar);

    el.sidebarOverlay?.addEventListener("click", closeSidebar);

    el.sidebar?.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    /* ==========================================================
       START APPLICATION
       ========================================================== */

    try {
        await initialize();
    } catch (error) {
        console.error("Staff module initialization error:", error);

        notify(
            "The staff management page could not be initialized.",
            "error"
        );
    }

});

