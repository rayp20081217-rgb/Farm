
/* ==========================================================================
   RAYP FARM MANAGEMENT SYSTEM
   STAFF & USERS MANAGEMENT
   DIRECT SUPABASE QUERY VERSION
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
            "An unexpected database error occurred.";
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

            el.save.textContent = state
                ? "Saving..."
                : (el.recordId?.value ? "Update Staff" : "Save Staff");
        }
    }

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
            el.formTitle.textContent = "Add New Staff Member";
        }

        if (el.name) el.name.readOnly = false;
        if (el.email) el.email.readOnly = false;
        if (el.phone) el.phone.readOnly = false;

        if (el.role) el.role.value = "worker";
        if (el.status) el.status.value = "pending";

        if (el.save) {
            el.save.textContent = "Save Staff";
        }
    }

    function hideForm() {
        if (el.formSection) {
            el.formSection.hidden = true;
        }

        resetForm();
    }

    /* ==========================================================
       AUTHENTICATION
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
            console.error(membershipError);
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

        if (el.userName) {
            el.userName.textContent = name;
        }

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
                <td colspan="6">Loading staff records...</td>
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
                    "Memberships loaded, but profile details are unavailable. Check profiles SELECT access.",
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

        const inactive = staffRecords.filter(
            member => member.status === "inactive"
        ).length;

        if (el.total) el.total.textContent = total;
        if (el.active) el.active.textContent = active;
        if (el.inactive) el.inactive.textContent = inactive;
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
                    <td colspan="6" class="empty-state">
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
                                ${escapeHTML(
                                    name.charAt(0).toUpperCase()
                                )}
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

                    <td>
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
                                ${isOwnerRecord ? "Owner" : "—"}
                            </span>
                        `}
                    </td>
                </tr>
            `;
        }).join("");
    }

    /* ==========================================================
       ADD EXISTING REGISTERED USER
       DIRECT DATABASE QUERY
       ========================================================== */

    async function addStaff(payload) {
        // Find the registered user by email.
        const { data: profiles, error: profileError } = await db
            .from("profiles")
            .select("id, full_name, email, phone")
            .ilike("email", payload.email)
            .limit(2);

        if (profileError) {
            throw new Error(
                "Could not search registered users: " +
                getErrorMessage(profileError)
            );
        }

        const matches = (profiles || []).filter(profile =>
            normalizeEmail(profile.email) === payload.email
        );

        if (matches.length === 0) {
            throw new Error(
                "This email is not registered yet. Ask the person to create an account first."
            );
        }

        if (matches.length > 1) {
            throw new Error(
                "More than one profile uses this email. Please resolve the duplicate profiles first."
            );
        }

        const profile = matches[0];

        // Prevent adding the same user twice.
        const { data: existing, error: existingError } = await db
            .from("farm_members")
            .select("id")
            .eq("farm_id", currentFarmId)
            .eq("user_id", profile.id)
            .limit(1)
            .maybeSingle();

        if (existingError) {
            throw new Error(getErrorMessage(existingError));
        }

        if (existing) {
            throw new Error(
                "This user is already a member of your farm."
            );
        }

        // Add the registered user to the current farm.
        const { error: insertError } = await db
            .from("farm_members")
            .insert({
                farm_id: currentFarmId,
                user_id: profile.id,
                role: payload.role,
                status: payload.status
            });

        if (insertError) {
            throw new Error(
                "Could not add staff member: " +
                getErrorMessage(insertError)
            );
        }

        return true;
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
       SAVE STAFF FORM
       ========================================================== */

    async function handleFormSubmit(event) {
        event.preventDefault();

        if (saving) return;

        if (!isOwner) {
            notify(
                "Only the farm owner can manage staff.",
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
                    "Registered user added to your farm successfully."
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
            member => member.id === recordId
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
                "You cannot edit the owner's or your own membership.",
                "error"
            );
            return;
        }

        if (el.recordId) {
            el.recordId.value = record.id;
        }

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

        if (el.role) {
            el.role.value = record.role;
        }

        if (el.status) {
            el.status.value = record.status;
        }

        if (el.formTitle) {
            el.formTitle.textContent = "Edit Staff Member";
        }

        if (el.save) {
            el.save.textContent = "Update Staff";
        }

        showForm();
    }

    /* ==========================================================
       EXPORT STAFF TO CSV
       ========================================================== */

    function exportStaff() {
        if (!staffRecords.length) {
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

        el.menuToggle?.setAttribute(
            "aria-expanded",
            "false"
        );
    }

    function toggleSidebar() {
        if (!el.sidebar) return;

        const isOpen = el.sidebar.classList.toggle("open");

        el.sidebarOverlay?.classList.toggle("show", isOpen);

        el.menuToggle?.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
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

    el.form?.addEventListener(
        "submit",
        handleFormSubmit
    );

    el.search?.addEventListener(
        "input",
        renderStaff
    );

    el.statusFilter?.addEventListener(
        "change",
        renderStaff
    );

    el.exportButton?.addEventListener(
        "click",
        exportStaff
    );

    el.table?.addEventListener("click", event => {
        const button = event.target.closest(
            "[data-action='edit']"
        );

        if (!button) return;

        editStaff(button.dataset.id);
    });

    el.menuToggle?.addEventListener(
        "click",
        toggleSidebar
    );

    el.sidebarOverlay?.addEventListener(
        "click",
        closeSidebar
    );

    el.sidebar?.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    /* ==========================================================
       START STAFF MODULE
       ========================================================== */

    try {
        await initialize();
    } catch (error) {
        console.error("Staff initialization error:", error);

        notify(
            "Unable to initialize the staff management page.",
            "error"
        );
    }

});
