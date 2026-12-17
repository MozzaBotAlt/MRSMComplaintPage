import { ApiError, api, authHeaders } from "./api.js";
import {
  clear,
  complaintCard,
  element,
  formatDate,
  registerServiceWorker,
  setStatus,
} from "./ui.js";

const TOKEN_KEY = "mrsm_admin_session";
const login = document.querySelector("#admin-login");
const workspace = document.querySelector("#admin-workspace");
const loginForm = document.querySelector("#admin-login-form");
const loginCode = document.querySelector("#admin-code");
const loginStatus = document.querySelector("#admin-login-status");
const status = document.querySelector("#admin-status");
const signout = document.querySelector("#admin-signout");
const institutionTable = document.querySelector("#institution-table");
const credentialDialog = document.querySelector("#credential-dialog");

function token() {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

function showLogin(message = "") {
  login.hidden = false;
  workspace.hidden = true;
  signout.hidden = true;
  setStatus(loginStatus, message);
}

function showWorkspace() {
  login.hidden = true;
  workspace.hidden = false;
  signout.hidden = false;
}

function signOut(message = "") {
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin(message);
}

async function adminRequest(path, options = {}) {
  return api(path, {
    ...options,
    headers: {
      ...authHeaders(token()),
      ...(options.headers || {}),
    },
  });
}

async function validateSession() {
  if (!token()) {
    showLogin();
    return;
  }
  try {
    const result = await api("session", { headers: authHeaders(token()) });
    if (result.role !== "admin") throw new ApiError("Admin access is required.", 403);
    showWorkspace();
    await refresh();
  } catch (error) {
    if (error.status === 401 || error.status === 403) signOut(error.message);
    else showLogin(error.message);
  }
}

function institutionRow(institution) {
  const row = element("article", "admin-list-row");
  const identity = element("div");
  identity.append(
    element("strong", "", institution.name),
    element("p", "muted small", `${institution.slug} · ${institution.region || "No region"}`),
  );
  const metrics = element("div", "admin-metrics");
  for (const [label, value] of [
    ["Total", institution.total],
    ["New", institution.new_count],
    ["Progress", institution.progress_count],
    ["Resolved", institution.resolved_count],
  ]) {
    metrics.append(element("span", "", `${label}: ${value}`));
  }
  const state = element("span", `status-badge status-${institution.status}`, institution.status);
  const toggle = element(
    "button",
    "button secondary",
    institution.status === "active" ? "Suspend intake" : "Restore intake",
  );
  toggle.type = "button";
  toggle.addEventListener("click", async () => {
    toggle.disabled = true;
    try {
      await adminRequest(`admin/institutions/${institution.slug}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: institution.status === "active" ? "suspended" : "active",
        }),
      });
      await refresh();
    } catch (error) {
      setStatus(status, error.message, "error");
      toggle.disabled = false;
    }
  });
  row.append(identity, metrics, state, toggle);
  return row;
}

async function loadInstitutions() {
  const result = await adminRequest("admin/overview");
  clear(institutionTable);
  if (!result.institutions?.length) {
    institutionTable.append(element("p", "muted", "No MRSM institutions have been configured."));
  } else {
    institutionTable.append(...result.institutions.map(institutionRow));
  }
}

async function loadAudit() {
  const result = await adminRequest("admin/audit?limit=75");
  const list = document.querySelector("#audit-list");
  clear(list);
  if (!result.entries?.length) {
    list.append(element("li", "muted", "No operations recorded yet."));
    return;
  }
  for (const entry of result.entries) {
    const item = element("li");
    const text = [
      formatDate(entry.created_at),
      entry.actor_role.toUpperCase(),
      entry.action,
      entry.reference ? entry.reference : "",
    ].filter(Boolean).join(" · ");
    item.textContent = text;
    list.append(item);
  }
}

async function refresh() {
  try {
    await Promise.all([loadInstitutions(), loadAudit()]);
    setStatus(status);
  } catch (error) {
    if (error.status === 401) signOut("Your admin session expired.");
    else setStatus(status, error.message, "error");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = loginCode.value.trim();
  loginCode.value = "";
  setStatus(loginStatus, "Verifying access…");
  try {
    const result = await api("auth/admin", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    sessionStorage.setItem(TOKEN_KEY, result.token);
    showWorkspace();
    await refresh();
  } catch (error) {
    setStatus(loginStatus, error.message, "error");
  }
});

document.querySelector("#institution-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const result = await adminRequest("admin/institutions", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    form.reset();
    setStatus(status, `${result.institution.name} was added.`, "success");
    await refresh();
  } catch (error) {
    setStatus(status, error.message, "error");
  }
});

document.querySelector("#private-lookup").addEventListener("submit", async (event) => {
  event.preventDefault();
  const resultPanel = document.querySelector("#private-result");
  const reference = new FormData(event.currentTarget).get("reference").trim();
  clear(resultPanel);
  setStatus(status, "Loading protected record…");
  try {
    const result = await adminRequest(
      `admin/complaints/${encodeURIComponent(reference)}`,
    );
    const privatePanel = element("section", "private-panel");
    privatePanel.append(
      element("p", "eyebrow", "Private reporter field"),
      element(
        "p",
        "credential-value",
        `Credential / ID: ${result.privateReporter?.credential || "Not available"}`,
      ),
    );
    resultPanel.append(complaintCard(result.complaint), privatePanel);
    setStatus(status);
  } catch (error) {
    setStatus(status, error.message, "error");
  }
});

async function rotate(role) {
  const button = document.querySelector(
    role === "staff" ? "#rotate-staff-code" : "#rotate-admin-code",
  );
  button.disabled = true;
  try {
    const result = await adminRequest(`admin/${role}-code`, { method: "PUT" });
    document.querySelector("#credential-title").textContent =
      `New ${role} code`;
    document.querySelector("#credential-value").textContent = result.accessCode;
    credentialDialog.showModal();
    if (role === "admin") {
      setStatus(
        status,
        "Your current admin session was revoked. Save the new code before signing in again.",
        "success",
      );
    } else {
      setStatus(status, "The shared staff code was rotated.", "success");
    }
  } catch (error) {
    setStatus(status, error.message, "error");
  } finally {
    button.disabled = false;
  }
}

document.querySelector("#rotate-staff-code").addEventListener("click", () => rotate("staff"));
document.querySelector("#rotate-admin-code").addEventListener("click", () => rotate("admin"));
document.querySelector("#audit-refresh").addEventListener("click", loadAudit);
signout.addEventListener("click", () => signOut("You are signed out."));
registerServiceWorker();
validateSession();
