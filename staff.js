
/* ==========================================================
   RAYP FARM MANAGEMENT SYSTEM
   STAFF & USERS MODULE
   PART 1 OF 2
   ========================================================== */

document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const db = window.farmSupabase;

    const $ = id => document.getElementById(id);

    const elements = {
        menuToggle: $("menuToggle"),
        sidebar: $("sidebar"),
        sidebarOverlay: $("sidebarOverlay"),

        farmName: $("farmName"),
        currentDate: $("currentDate"),

        userAvatar: $("userAvatar"),
        userName: $("userName"),
        userRole: $("userRole"),

        openStaffForm: $("openStaffForm"),
        closeStaffForm: $("closeStaffForm"),
        resetStaffForm: $("resetStaffForm"),

        staffFormSection: $("staffFormSection"),
        staffForm: $("staffForm"),
        staffFormTitle: $("staffFormTitle"),
        staffRecordId: $("staffRecordId"),

        staffName: $("staffName"),
        staffEmail: $("staffEmail"),
        staffPhone: $("staffPhone"),
        staffRole: $("staffRole"),
        staffStatus: $("staffStatus"),
        saveStaff: $("saveStaff"),

        totalStaff: $("totalStaff"),
        activeStaff: $("activeStaff"),
        inactiveStaff: $("inactiveStaff"),

        staffSearch: $("staffSearch"),
        staffStatusFilter: $("staffStatusFilter"),
        staffTableBody: $("staffTableBody"),
        staffResults: $("staffResults"),

        exportStaff: $("exportStaff"),
        dashboardMessage: $("dashboardMessage")
    };

    if (!db) {
        console.error("Farm Supabase client unavailable.");
        return;
    }

    let currentUser = null;
    let currentFarmId = null;
    let currentMembership = null;
    let currentRole = null;

    let staffRecords = [];
    let profileRecords = [];
    let isLoading = false;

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

    const canManageStaff = () =>
        ["owner", "admin"].includes(currentRole);

    // ------------------------------------------------------
    // HELPERS
    // ------------------------------------------------------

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

    function formatRole(role) {
        return String(role || "")
            .replace(/_/g, " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());
    }

    function showMessage(message, type = "success") {
        const target = elements.dashboardMessage;

        if (!target) {
            console.log(message);
            return;
        }

        target.textContent = message;
        target.className = `dashboard-message ${type}`;
        target.hidden = false;

        clearTimeout(showMessage.timer);

        showMessage.timer = setTimeout(() => {
            target.hidden = true;
        }, 5000);
    }

    function setSaving(saving) {
        if (!elements.saveStaff) return;

        elements.saveStaff.disabled = saving;

        elements.saveStaff.textContent = saving
            ? "Saving..."
            : elements.staffRecordId?.value
                ? "Update Staff"
                : "Add / Invite Member";
    }

    function setText(element, value) {
        if (element) element.textContent = value;
    }

    // ------------------------------------------------------
    // DATE
    // ------------------------------------------------------

    if (elements.currentDate) {
        elements.currentDate.textContent =
            new Date().toLocaleDateString("en-UG", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    // ------------------------------------------------------
    // MOBILE NAVIGATION
    // ------------------------------------------------------

    function openSidebar() {
        elements.sidebar?.classList.add("open");
        elements.sidebarOverlay?.classList.add("show");
    }

    function closeSidebar() {
        elements.sidebar?.classList.remove("open");
        elements.sidebarOverlay?.classList.remove("show");
    }

    elements.menuToggle?.addEventListener("click", () => {
        if (elements.sidebar?.classList.contains("open")) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    elements.sidebarOverlay?.addEventListener(
        "click",
        closeSidebar
    );

    elements.sidebar?.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    // ------------------------------------------------------
    // FORM DISPLAY
    // ------------------------------------------------------

    function openForm() {
        if (!canManageStaff()) {
            showMessage(
                "You do not have permission to manage staff.",
                "error"
            );
            return;
        }

        if (elements.staffFormSection) {
            elements.staffFormSection.hidden = false;
            elements.staffFormSection.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    }

    function closeForm() {
        if (elements.staffFormSection) {
            elements.staffFormSection.hidden = true;
        }

        resetForm();
    }

    function resetForm() {
        elements.staffForm?.reset();

        if (elements.staffRecordId) {
            elements.staffRecordId.value = "";
        }

        if (elements.staffFormTitle) {
            elements.staffFormTitle.textContent =
                "Add New Staff Member";
        }

        [
            elements.staffName,
            elements.staffEmail,
            elements.staffPhone,
            elements.staffRole,
            elements.staffStatus
        ].forEach(element => {
            if (element) element.disabled = false;
        });

        setSaving(false);
    }

    elements.openStaffForm?.addEventListener("click", openForm);
    elements.closeStaffForm?.addEventListener("click", closeForm);
    elements.resetStaffForm?.addEventListener("click", resetForm);

    // ------------------------------------------------------
    // AUTHENTICATION
    // ------------------------------------------------------

    async function loadAuthenticatedUser() {
        const {
            data: { user },
            error
        } = await db.auth.getUser();

        if (error || !user) {
            showMessage(
                "Your session has expired. Please log in again.",
                "error"
            );

            setTimeout(() => {
                window.location.href = "index.html";
            }, 1500);

            return false;
        }

        currentUser = user;
        return true;
    }

    // ------------------------------------------------------
    // FARM MEMBERSHIP
    // ------------------------------------------------------

    async function loadFarmMembership() {
        const { data, error } = await db
            .from("farm_members")
            .select("id, farm_id, user_id, role, status, joined_at")
            .eq("user_id", currentUser.id)
            .eq("status", "active")
            .order("joined_at", { ascending: true })
            .limit(1)
            .maybeSingle();

        if (error) {
            console.error(error);
            throw new Error("Could not load your farm membership.");
        }

        if (!data) {
            throw new Error(
                "You do not have an active farm membership."
            );
        }

        currentMembership = data;
        currentFarmId = data.farm_id;
        currentRole = data.role;

        if (!canManageStaff()) {
            elements.openStaffForm?.classList.add("hidden");
        }
    }

    // ------------------------------------------------------
    // FARM DETAILS
    // ------------------------------------------------------

    async function loadFarmDetails() {
        const { data, error } = await db
            .from("farms")
            .select("name")
            .eq("id", currentFarmId)
            .maybeSingle();

        if (error) {
            console.error("Farm details error:", error);
            return;
        }

        setText(elements.farmName, data?.name || "My Farm");
    }

    // ------------------------------------------------------
    // CURRENT USER PROFILE
    // ------------------------------------------------------

    async function loadCurrentProfile() {
        const { data, error } = await db
            .from("profiles")
            .select("id, full_name, email, phone")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) console.error(error);

        const name =
            data?.full_name ||
            currentUser.user_metadata?.full_name ||
            currentUser.email?.split("@")[0] ||
            "Farm User";

        setText(elements.userName, name);
        setText(elements.userRole, formatRole(currentRole));

        if (elements.userAvatar) {
            elements.userAvatar.textContent =
                name.charAt(0).toUpperCase();
        }
    }

    // ------------------------------------------------------
    // LOAD STAFF
    // ------------------------------------------------------

    async function loadStaff() {
        if (isLoading) return;

        isLoading = true;

        if (elements.staffTableBody) {
            elements.staffTableBody.innerHTML = `
                <tr>
                    <td colspan="7">Loading staff records...</td>
                </tr>
            `;
        }

        try {
            const { data: members, error } = await db
                .from("farm_members")
                .select(
                    "id, farm_id, user_id, role, status, joined_at"
                )
                .eq("farm_id", currentFarmId)
                .order("joined_at", { ascending: false });

            if (error) throw error;

            staffRecords = members || [];

            const userIds = [
                ...new Set(staffRecords.map(member => member.user_id))
            ];

            if (userIds.length) {
                const { data: profiles, error: profileError } =
                    await db
                        .from("profiles")
                        .select("id, full_name, email, phone")
                        .in("id", userIds);

                if (profileError) throw profileError;

                profileRecords = profiles || [];
            } else {
                profileRecords = [];
            }

            renderStaff();
            updateStatistics();

        } catch (error) {
            console.error("Staff loading error:", error);

            showMessage(
                error.message || "Could not load staff records.",
                "error"
            );

            if (elements.staffTableBody) {
                elements.staffTableBody.innerHTML = `
                    <tr>
                        <td colspan="7">
                            Unable to load staff records.
                        </td>
                    </tr>
                `;
            }

        } finally {
            isLoading = false;
        }
    }

    // ------------------------------------------------------
    // PROFILE LOOKUP
    // ------------------------------------------------------

    function getProfile(userId) {
        return profileRecords.find(
            profile => profile.id === userId
        ) || {};
    }

    // ------------------------------------------------------
    // STATISTICS
    // ------------------------------------------------------

    function updateStatistics() {
        const total = staffRecords.length;

        const active = staffRecords.filter(
            member => member.status === "active"
        ).length;

        const inactive = staffRecords.filter(
            member => member.status === "inactive"
        ).length;

        setText(elements.totalStaff, total);
        setText(elements.activeStaff, active);
        setText(elements.inactiveStaff, inactive);
    }

    // ------------------------------------------------------
    // FILTER STAFF
    // ------------------------------------------------------

    function getFilteredStaff() {
        const search = (
            elements.staffSearch?.value || ""
        ).trim().toLowerCase();

        const status = elements.staffStatusFilter?.value || "";

        return staffRecords.filter(member => {
            const profile = getProfile(member.user_id);

            const name = profile.full_name || "Farm User";
            const email = profile.email || "";
            const phone = profile.phone || "";

            const matchesSearch =
                name.toLowerCase().includes(search) ||
                email.toLowerCase().includes(search) ||
                phone.toLowerCase().includes(search) ||
                member.role.toLowerCase().includes(search);

            const matchesStatus =
                !status || member.status === status;

            return matchesSearch && matchesStatus;
        });
    }

    // ------------------------------------------------------
    // RENDER STAFF TABLE
    // ------------------------------------------------------

    function renderStaff() {
        if (!elements.staffTableBody) return;

        const filtered = getFilteredStaff();

        if (elements.staffResults) {
            elements.staffResults.textContent =
                `${filtered.length} staff member(s)`;
        }

        if (!filtered.length) {
            elements.staffTableBody.innerHTML = `
                <tr>
                    <td colspan="7">
                        No staff records found.
                    </td>
                </tr>
            `;
            return;
        }

        elements.staffTableBody.innerHTML = filtered.map(member => {
            const profile = getProfile(member.user_id);

            const name = profile.full_name || "Farm User";
            const email = profile.email || "—";
            const phone = profile.phone || "—";

            const status = String(member.status || "pending")
                .toLowerCase();

            const canEdit =
                canManageStaff() &&
                member.role !== "owner" &&
                member.user_id !== currentUser.id;

            return `
                <tr>
                    <td>
                        <div class="staff-member">
                            <div class="staff-avatar">
                                ${escapeHTML(name.charAt(0).toUpperCase())}
                            </div>
                            <div>
                                <strong>${escapeHTML(name)}</strong>
                            </div>
                        </div>
                    </td>

                    <td>${escapeHTML(email)}</td>
                    <td>${escapeHTML(phone)}</td>
                    <td>${escapeHTML(formatRole(member.role))}</td>

                    <td>
                        <span class="status-badge ${escapeHTML(status)}">
                            ${escapeHTML(formatRole(status))}
                        </span>
                    </td>

                    <td>${formatDate(member.joined_at)}</td>

                    <td>
                        ${
                            canEdit
                                ? `
                                    <button
                                        type="button"
                                        class="edit-staff-btn"
                                        data-edit="${escapeHTML(member.id)}"
                                    >
                                        Edit
                                    </button>
                                `
                                : "—"
                        }
                    </td>
                </tr>
            `;
        }).join("");
    }

    // PART 2 CONTINUES BELOW

    // ------------------------------------------------------
    // ADD / INVITE STAFF USING EDGE FUNCTION
    // ------------------------------------------------------

    async function addStaff(payload) {
        const { data, error } = await db.functions.invoke(
            "manage-farm-staff",
            {
                body: {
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
            console.error("Staff invitation error:", error);

            let message = error.message ||
                "Could not add or invite this staff member.";

            if (error.context?.json) {
                try {
                    const details = await error.context.json();

                    if (details.error) {
                        message = details.error;
                    }
                } catch (_) {
                    // Keep original error.
                }
            }

            throw new Error(message);
        }

        if (!data || data.success !== true) {
            throw new Error(
                data?.error || "The staff operation was unsuccessful."
            );
        }

        return data;
    }

    // ------------------------------------------------------
    // UPDATE EXISTING STAFF
    // ------------------------------------------------------

    async function updateStaff(recordId, payload) {
        const member = staffRecords.find(
            item => item.id === recordId
        );

        if (!member) {
            throw new Error("Staff record not found.");
        }

        if (
            member.role === "owner" ||
            member.user_id === currentUser.id
        ) {
            throw new Error(
                "You cannot modify this staff membership."
            );
        }

        if (
            currentRole === "admin" &&
            payload.role === "admin"
        ) {
            throw new Error(
                "Only the farm owner can assign the admin role."
            );
        }

        const { error } = await db
            .from("farm_members")
            .update({
                role: payload.role,
                status: payload.status
            })
            .eq("id", recordId)
            .eq("farm_id", currentFarmId);

        if (error) throw error;
    }

    // ------------------------------------------------------
    // EDIT STAFF
    // ------------------------------------------------------

    function editStaff(recordId) {
        const member = staffRecords.find(
            item => item.id === recordId
        );

        if (!member) {
            showMessage("Staff member not found.", "error");
            return;
        }

        if (
            member.role === "owner" ||
            member.user_id === currentUser.id
        ) {
            showMessage(
                "This staff membership cannot be edited here.",
                "error"
            );
            return;
        }

        if (!canManageStaff()) {
            showMessage("Permission denied.", "error");
            return;
        }

        const profile = getProfile(member.user_id);

        elements.staffRecordId.value = member.id;

        elements.staffName.value = profile.full_name || "";
        elements.staffEmail.value = profile.email || "";
        elements.staffPhone.value = profile.phone || "";

        elements.staffRole.value = member.role;
        elements.staffStatus.value = member.status;

        elements.staffName.disabled = true;
        elements.staffEmail.disabled = true;
        elements.staffPhone.disabled = true;

        const adminOption =
            elements.staffRole?.querySelector(
                'option[value="admin"]'
            );

        if (adminOption) {
            adminOption.disabled = currentRole !== "owner";
        }

        elements.staffFormTitle.textContent =
            "Update Staff Member";

        openForm();
    }

    // ------------------------------------------------------
    // EDIT BUTTON
    // ------------------------------------------------------

    elements.staffTableBody?.addEventListener("click", event => {
        const button = event.target.closest("[data-edit]");

        if (!button) return;

        editStaff(button.dataset.edit);
    });

    // ------------------------------------------------------
    // VALIDATE FORM
    // ------------------------------------------------------

    function validatePayload(payload, isEditing) {
        if (!payload.full_name) {
            throw new Error("Enter the staff member's full name.");
        }

        if (!payload.email) {
            throw new Error("Enter the staff member's email address.");
        }

        const emailPattern =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(payload.email)) {
            throw new Error("Enter a valid email address.");
        }

        if (!allowedRoles.includes(payload.role)) {
            throw new Error("Select a valid staff role.");
        }

        if (!allowedStatuses.includes(payload.status)) {
            throw new Error("Select a valid staff status.");
        }

        if (
            currentRole === "admin" &&
            payload.role === "admin"
        ) {
            throw new Error(
                "Only the farm owner can assign the admin role."
            );
        }

        if (!isEditing && !canManageStaff()) {
            throw new Error(
                "You do not have permission to add staff."
            );
        }
    }

    // ------------------------------------------------------
    // FORM SUBMISSION
    // ------------------------------------------------------

    elements.staffForm?.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            if (!canManageStaff()) {
                showMessage("Permission denied.", "error");
                return;
            }

            const recordId =
                elements.staffRecordId?.value.trim() || "";

            const payload = {
                full_name: elements.staffName.value.trim(),
                email: elements.staffEmail.value.trim().toLowerCase(),
                phone: elements.staffPhone.value.trim(),
                role: elements.staffRole.value,
                status: elements.staffStatus.value
            };

            try {
                validatePayload(payload, Boolean(recordId));

                setSaving(true);

                if (recordId) {
                    await updateStaff(recordId, payload);

                    showMessage(
                        "Staff member updated successfully."
                    );

                } else {
                    const result = await addStaff(payload);

                    showMessage(
                        result.message ||
                        "Staff member added successfully."
                    );
                }

                closeForm();

                await loadStaff();

            } catch (error) {
                console.error("Staff form error:", error);

                showMessage(
                    error.message || "Could not save staff record.",
                    "error"
                );

            } finally {
                setSaving(false);
            }
        }
    );

    // ------------------------------------------------------
    // SEARCH AND STATUS FILTER
    // ------------------------------------------------------

    elements.staffSearch?.addEventListener(
        "input",
        renderStaff
    );

    elements.staffStatusFilter?.addEventListener(
        "change",
        renderStaff
    );

    // ------------------------------------------------------
    // CSV EXPORT
    // ------------------------------------------------------

    function exportCSV() {
        const records = getFilteredStaff();

        if (!records.length) {
            showMessage(
                "There are no staff records to export.",
                "error"
            );
            return;
        }

        const rows = [
            [
                "Full Name",
                "Email",
                "Phone",
                "Role",
                "Status",
                "Date Added"
            ]
        ];

        records.forEach(member => {
            const profile = getProfile(member.user_id);

            rows.push([
                profile.full_name || "Farm User",
                profile.email || "",
                profile.phone || "",
                formatRole(member.role),
                formatRole(member.status),
                formatDate(member.joined_at)
            ]);
        });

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

        showMessage("Staff records exported successfully.");
    }

    elements.exportStaff?.addEventListener(
        "click",
        exportCSV
    );

    // ------------------------------------------------------
    // INITIALIZE MODULE
    // ------------------------------------------------------

    async function initialize() {
        try {
            const {
                data: { user },
                error
            } = await db.auth.getUser();

            if (error || !user) {
                showMessage(
                    "Your session has expired. Please log in again.",
                    "error"
                );

                setTimeout(() => {
                    window.location.href = "index.html";
                }, 1500);

                return;
            }

            currentUser = user;

            await loadFarmMembership();

            await Promise.all([
                loadFarmDetails(),
                loadCurrentProfile()
            ]);

            await loadStaff();

            console.log(
                "Staff & Users module initialized successfully."
            );

        } catch (error) {
            console.error(
                "Staff module initialization:",
                error
            );

            showMessage(
                error.message || "Could not initialize staff module.",
                "error"
            );
        }
    }

    await initialize();

});
