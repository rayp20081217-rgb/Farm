
/* ==========================================================================
   RAYP FARM MANAGEMENT SYSTEM
   STAFF & USERS MANAGEMENT
   EDGE FUNCTION INVITATION VERSION
   PART 1 OF 2
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const db = window.farmSupabase;

    if (!db) {
        alert("Database connection unavailable. Please refresh the page.");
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
       HELPERS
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

    function normalizeEmail(value) {
        return String(value || "").trim().toLowerCase();
    }

    function capitalize(value) {
        return String(value || "")
            .replace(/[_-]/g, " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());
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

    function getErrorMessage(error) {
        return error?.message ||
            error?.details ||
            "An unexpected error occurred.";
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
        if (status === "active") return "active";
        if (status === "inactive") return "inactive";
        return "pending";
    }

    function setSaving(state) {
        saving = state;

        if (el.save) {
            el.save.disabled = state;
            el.save.innerHTML = state
                ? '<i class="fas fa-spinner fa-spin"></i> Processing...'
                : '<i class="fas fa-paper-plane"></i> Add / Invite Member';
        }
    }

    /* ==========================================================
       MOBILE NAVIGATION
       ========================================================== */

    function closeSidebar() {
        el.sidebar?.classList.remove("open");
        el.sidebarOverlay?.classList.remove("show");
        el.menuToggle?.setAttribute("aria-expanded", "false");
    }

    function openSidebar() {
        el.sidebar?.classList.add("open");
        el.sidebarOverlay?.classList.add("show");
        el.menuToggle?.setAttribute("aria-expanded", "true");
    }

    el.menuToggle?.addEventListener("click", () => {
        const isOpen = el.sidebar?.classList.contains("open");

        if (isOpen) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    el.sidebarOverlay?.addEventListener("click", closeSidebar);

    el.sidebar?.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeSidebar();
    });

    /* ==========================================================
       FORM CONTROLS
       ========================================================== */

    function showForm() {
        if (!el.formSection) return;

        el.formSection.hidden = false;

        el.formSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function resetForm() {
        if (!el.form) return;

        el.form.reset();

        if (el.recordId) el.recordId.value = "";

        if (el.formTitle) {
            el.formTitle.innerHTML =
                '<i class="fas fa-user-plus"></i> Add Staff Member';
        }

        if (el.name) el.name.readOnly = false;
        if (el.email) el.email.readOnly = false;
        if (el.phone) el.phone.readOnly = false;

        if (el.role) el.role.value = "worker";
        if (el.status) el.status.value = "active";

        if (el.save) {
            el.save.disabled = false;
            el.save.innerHTML =
                '<i class="fas fa-paper-plane"></i> Add / Invite Member';
        }
    }

    function hideForm() {
        if (el.formSection) el.formSection.hidden = true;
        resetForm();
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
            notify("Could not load your farm membership.", "error");
            return;
        }

        if (!membership) {
            notify("No active farm membership was found.", "error");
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

        const name =
            data?.full_name ||
            currentUser.user_metadata?.full_name ||
            currentUser.email ||
            "Farm User";

        if (el.userName) el.userName.textContent = name;

        if (el.userAvatar) {
            el.userAvatar.textContent =
                name.trim().charAt(0).toUpperCase();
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
            el.currentDate.textContent =
                new Date().toLocaleDateString("en-UG", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                });
        }
    }

    /* ==========================================================
       LOAD FARM MEMBERS
       ========================================================== */

    async function loadStaff() {
        if (!currentFarmId || !el.table) return;

        el.table.innerHTML = `
            <tr>
                <td colspan="7">Loading staff records...</td>
            </tr>
        `;

        const { data: memberships, error } = await db
            .from("farm_members")
            .select("id, farm_id, user_id, role, status, joined_at")
            .eq("farm_id", currentFarmId)
            .order("joined_at", { ascending: false });

        if (error) {
            console.error("Membership loading error:", error);
            notify("Unable to load farm members.", "error");
            return;
        }

        const members = memberships || [];
        const userIds = [...new Set(
            members.map(member => member.user_id)
        )];

        let profiles = [];

        if (userIds.length) {
            const { data, error: profileError } = await db
                .from("profiles")
                .select("id, full_name, email, phone")
                .in("id", userIds);

            if (profileError) {
                console.error("Profile loading error:", profileError);
                notify(
                    "Memberships loaded, but profile details are unavailable.",
                    "error"
                );
            } else {
                profiles = data || [];
            }
        }

        const profileMap = new Map(
            profiles.map(profile => [profile.id, profile])
        );

        staffRecords = members.map(member => ({
            ...member,
            profile: profileMap.get(member.user_id) || null
        }));

        updateStatistics();
        renderStaff();
    }

    /* ==========================================================
       STAFF STATISTICS
       ========================================================== */

    function updateStatistics() {
        const total = staffRecords.length;

        const active = staffRecords.filter(
            member => member.status === "active"
        ).length;

        const notActive = staffRecords.filter(
            member => member.status !== "active"
        ).length;

        if (el.total) el.total.textContent = total;
        if (el.active) el.active.textContent = active;
        if (el.inactive) el.inactive.textContent = notActive;
    }

    /* ==========================================================
       DISPLAY STAFF TABLE
       ========================================================== */

    function renderStaff() {
        if (!el.table) return;

        const searchTerm = String(el.search?.value || "")
            .trim()
            .toLowerCase();

        const selectedStatus = el.statusFilter?.value || "";

        const filtered = staffRecords.filter(record => {
            const matchesSearch = [
                getStaffName(record),
                getStaffEmail(record),
                getStaffPhone(record),
                record.role
            ].some(value =>
                String(value || "").toLowerCase().includes(searchTerm)
            );

            const matchesStatus =
                !selectedStatus ||
                record.status === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        if (el.results) {
            el.results.textContent =
                `Showing ${filtered.length} of ${staffRecords.length} staff members`;
        }

        if (!filtered.length) {
            el.table.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        No staff members found.
                    </td>
                </tr>
            `;
            return;
        }

        el.table.innerHTML = filtered.map(record => {
            const name = getStaffName(record);

            const isCurrentUser =
                record.user_id === currentUser.id;

            const isOwnerRecord =
                record.role === "owner";

            const canEdit =
                isOwner &&
                !isCurrentUser &&
                !isOwnerRecord;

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

                    <td>${escapeHTML(getStaffEmail(record))}</td>
                    <td>${escapeHTML(getStaffPhone(record))}</td>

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

                    <td>${escapeHTML(formatDate(record.joined_at))}</td>

                    <td>
                        ${canEdit ? `
                            <button
                                type="button"
                                class="btn-secondary btn-sm"
                                data-action="edit"
                                data-id="${escapeHTML(record.id)}">
                                <i class="fas fa-pen"></i> Edit
                            </button>
                        ` : `
                            <span class="text-muted">
                                ${isOwnerRecord ? "Owner" : "—"}
                            </span>
                        `}
                    </td>
                </tr>
            `;
        }).join("");
    }

    /* ==========================================================
       ADD / INVITE STAFF MEMBER
       ========================================================== */

    async function addStaff(payload) {
        const { data, error } = await db.functions.invoke(
            "manage-farm-staff",
            {
                body: {
                    farm_id: currentFarmId,
                    full_name: payload.fullName,
                    email: payload.email,
                    phone: payload.phone || null,
                    role: payload.role
                }
            }
        );

        if (error) {
            console.error("Invitation function error:", error);

            throw new Error(
                data?.error ||
                error.message ||
                "Unable to send staff invitation."
            );
        }

        if (!data?.success) {
            throw new Error(
                data?.error || "Staff invitation could not be completed."
            );
        }

        return data;
    }

    /* ==========================================================
       UPDATE STAFF MEMBER
       ========================================================== */

    async function updateStaff(recordId, payload) {
        const record = staffRecords.find(
            member => member.id === recordId
        );

        if (!record) {
            throw new Error("Staff membership was not found.");
        }

        if (
            record.role === "owner" ||
            record.user_id === currentUser.id
        ) {
            throw new Error(
                "You cannot edit the owner's or your own membership."
            );
        }

        const { data, error } = await db
            .from("farm_members")
            .update({
                role: payload.role,
                status: payload.status
            })
            .eq("id", recordId)
            .eq("farm_id", currentFarmId)
            .select("id")
            .maybeSingle();

        if (error) {
            throw new Error(
                "Could not update staff member: " +
                getErrorMessage(error)
            );
        }

        if (!data) {
            throw new Error(
                "No membership was updated. Check your database permissions."
            );
        }

        return true;
    }

    /* ==========================================================
       EDIT STAFF MEMBER
       ========================================================== */

    function editStaff(recordId) {
        const record = staffRecords.find(
            member => member.id === recordId
        );

        if (!record || !isOwner) return;

        if (record.role === "owner" ||
            record.user_id === currentUser.id) {
            notify("This membership cannot be edited.", "error");
            return;
        }

        if (el.recordId) el.recordId.value = record.id;

        if (el.name) {
            el.name.value = getStaffName(record);
            el.name.readOnly = true;
        }

        if (el.email) {
            el.email.value = getStaffEmail(record) === "—"
                ? ""
                : getStaffEmail(record);
            el.email.readOnly = true;
        }

        if (el.phone) {
            el.phone.value = getStaffPhone(record) === "—"
                ? ""
                : getStaffPhone(record);
            el.phone.readOnly = true;
        }

        if (el.role) el.role.value = record.role;
        if (el.status) el.status.value = record.status;

        if (el.formTitle) {
            el.formTitle.innerHTML =
                '<i class="fas fa-user-pen"></i> Edit Staff Member';
        }

        if (el.save) {
            el.save.innerHTML =
                '<i class="fas fa-floppy-disk"></i> Update Staff';
        }

        showForm();
    }

    /* ==========================================================
       FORM SUBMISSION
       ========================================================== */

    async function handleFormSubmit(event) {
        event.preventDefault();

        if (saving) return;

        if (!isOwner) {
            notify("Only the farm owner can manage staff.", "error");
            return;
        }

        const recordId = el.recordId?.value.trim() || "";

        const fullName = el.name?.value.trim() || "";
        const email = normalizeEmail(el.email?.value);
        const phone = el.phone?.value.trim() || "";
        const role = el.role?.value || "";
        const status = el.status?.value || "";

        if (!recordId && !fullName) {
            notify("Enter the staff member's full name.", "error");
            el.name?.focus();
            return;
        }

        if (!recordId && !email) {
            notify("Enter the staff member's email.", "error");
            el.email?.focus();
            return;
        }

        if (
            !recordId &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            notify("Enter a valid email address.", "error");
            el.email?.focus();
            return;
        }

        if (!allowedRoles.includes(role)) {
            notify("Select a valid staff role.", "error");
            return;
        }

        if (!allowedStatuses.includes(status)) {
            notify("Select a valid membership status.", "error");
            return;
        }

        /*
         * IMPORTANT:
         * The currently deployed Edge Function accepts only
         * manager, accountant, worker and viewer.
         * It currently creates new memberships as active.
         * We validate these restrictions rather than silently
         * ignoring the form selections.
         */

        if (!recordId && role === "admin") {
            notify(
                "The deployed invitation function must be updated before the Admin role can be invited.",
                "error"
            );
            return;
        }

        if (!recordId && status !== "active") {
            notify(
                "The deployed invitation function currently creates active memberships only. Select Active for now.",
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

                notify("Staff membership updated successfully.");
            } else {
                const result = await addStaff({
                    fullName,
                    email,
                    phone,
                    role
                });

                notify(
                    result.message ||
                    "Staff invitation processed successfully."
                );
            }

            hideForm();
            await loadStaff();

        } catch (error) {
            console.error("Staff save error:", error);
            notify(getErrorMessage(error), "error");

        } finally {
            setSaving(false);

            if (el.save && !el.recordId?.value) {
                el.save.innerHTML =
                    '<i class="fas fa-paper-plane"></i> Add / Invite Member';
            }
        }
    }

    /* ==========================================================
       EXPORT STAFF TO CSV
       ========================================================== */

    function exportStaffCSV() {
        if (!staffRecords.length) {
            notify("There are no staff records to export.", "error");
            return;
        }

        const headers = [
            "Full Name",
            "Email",
            "Phone",
            "Role",
            "Status",
            "Date Added"
        ];

        const rows = staffRecords.map(record => [
            getStaffName(record),
            getStaffEmail(record),
            getStaffPhone(record),
            capitalize(record.role),
            capitalize(record.status),
            formatDate(record.joined_at)
        ]);

        const escapeCSV = value =>
            `"${String(value ?? "").replace(/"/g, '""')}"`;

        const csv = [
            headers.map(escapeCSV).join(","),
            ...rows.map(row => row.map(escapeCSV).join(","))
        ].join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            `RAYP-Farm-Staff-${new Date().toISOString().slice(0, 10)}.csv`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        notify("Staff CSV exported successfully.");
    }

    /* ==========================================================
       EVENT LISTENERS
       ========================================================== */

    el.openForm?.addEventListener("click", () => {
        if (!isOwner) {
            notify("Only the farm owner can add staff.", "error");
            return;
        }

        resetForm();
        showForm();
    });

    el.closeForm?.addEventListener("click", hideForm);

    el.resetForm?.addEventListener("click", () => {
        if (el.recordId?.value) {
            editStaff(el.recordId.value);
            return;
        }

        resetForm();
    });

    el.form?.addEventListener("submit", handleFormSubmit);

    el.search?.addEventListener("input", renderStaff);

    el.statusFilter?.addEventListener("change", renderStaff);

    el.table?.addEventListener("click", event => {
        const button = event.target.closest(
            'button[data-action="edit"]'
        );

        if (!button) return;

        const recordId = button.dataset.id;

        if (recordId) {
            editStaff(recordId);
        }
    });

    el.exportButton?.addEventListener(
        "click",
        exportStaffCSV
    );

    /* ==========================================================
       START APPLICATION
       ========================================================== */

    try {
        await initialize();
    } catch (error) {
        console.error("Staff module initialization error:", error);
        notify(
            "Unable to initialize Staff Management: " +
            getErrorMessage(error),
            "error"
        );
    }

});

