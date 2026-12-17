import { ApiError, api, authHeaders } from "./api.js";
import {
  clear,
  complaintCard,
  element,
  emptyState,
  registerServiceWorker,
  setStatus,
} from "./ui.js";

const TOKEN_KEY = "mrsm_staff_session";
const login = document.querySelector("#staff-login");
const workspace = document.querySelector("#staff-workspace");
const loginForm = document.querySelector("#staff-login-form");
const codeInput = document.querySelector("#staff-code");
const loginStatus = document.querySelector("#staff-login-status");
const workStatus = document.querySelector("#staff-work-status");
const signout = document.querySelector("#staff-signout");
const institutionSelect = document.querySelector("#staff-institution");
const statusFilter = document.querySelector("#staff-status-filter");
const complaintList = document.querySelector("#staff-complaints");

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

async function validateSession() {
  if (!token()) {
    showLogin();
    return;
  }
  try {
    const session = await api("session", { headers: authHeaders(token()) });
    if (!["staff", "admin"].includes(session.role)) {
      throw new ApiError("This session cannot access staff operations.", 403);
    }
    showWorkspace();
    await loadInstitutions();
  } catch (error) {
    if (error.status === 401) {
      signOut("Your staff session expired. Sign in again.");
      return;
    }
    showLogin(error.message);
  }
}

async function loadInstitutions() {
  const result = await api("institutions");
  clear(institutionSelect);
  institutionSelect.append(new Option("Choose MRSM", ""));
  for (const institution of result.institutions || []) {
    institutionSelect.append(
      new Option(
        `${institution.name}${institution.status === "active" ? "" : " (suspended)"}`,
        institution.slug,
      ),
    );
  }
}

function actionPanel(complaint) {
  const panel = element("section", "staff-action-panel");
  if (complaint.status === "resolved") {
    panel.append(element("p", "muted small", "Resolved records are permanent."));
    return panel;
  }

  if (complaint.status === "new") {
    const start = element("button", "button secondary", "Mark in progress");
    start.type = "button";
    start.addEventListener("click", async () => {
      start.disabled = true;
      try {
        const body = new FormData();
        body.set("status", "in_progress");
        body.set("note", "Work has started.");
        await api(`staff/complaints/${complaint.reference}/status`, {
          method: "PATCH",
          headers: authHeaders(token()),
          body,
        });
        await loadComplaints();
      } catch (error) {
        setStatus(workStatus, error.message, "error");
        start.disabled = false;
      }
    });
    panel.append(start);
  }

  const form = element("form", "resolution-form");
  const heading = element("h3", "", "Confirm resolution");
  const noteLabel = element("label", "", "Resolution note");
  const note = element("textarea");
  note.name = "note";
  note.rows = 3;
  note.minLength = 3;
  note.maxLength = 2000;
  note.required = true;
  note.placeholder = "Describe the completed work.";
  noteLabel.append(note);
  const fileLabel = element("label", "file-field", "Proof photograph is required");
  const file = element("input");
  file.type = "file";
  file.name = "evidenceImage";
  file.accept = "image/jpeg,image/png,image/webp";
  file.required = true;
  fileLabel.append(file);
  const submit = element("button", "button primary", "Mark resolved");
  submit.type = "submit";
  form.append(heading, noteLabel, fileLabel, submit);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    submit.disabled = true;
    const body = new FormData(form);
    body.set("status", "resolved");
    try {
      await api(`staff/complaints/${complaint.reference}/status`, {
        method: "PATCH",
        headers: authHeaders(token()),
        body,
      });
      setStatus(
        workStatus,
        `${complaint.reference} is resolved and its proof is public.`,
        "success",
      );
      await loadComplaints();
    } catch (error) {
      if (error.status === 401) signOut("Your staff session expired.");
      else setStatus(workStatus, error.message, "error");
      submit.disabled = false;
    }
  });
  panel.append(form);
  return panel;
}

async function loadComplaints() {
  const institution = institutionSelect.value;
  if (!institution) {
    clear(complaintList);
    complaintList.append(
      emptyState("Choose an MRSM", "Staff operations remain scoped to one institution."),
    );
    return;
  }
  setStatus(workStatus, "Loading complaints…");
  const params = new URLSearchParams({
    institution,
    limit: "50",
  });
  if (statusFilter.value) params.set("status", statusFilter.value);
  try {
    const result = await api(`complaints?${params}`);
    clear(complaintList);
    if (!result.complaints?.length) {
      complaintList.append(
        emptyState("No complaints in this view", "Try another status or institution."),
      );
    } else {
      complaintList.append(
        ...result.complaints.map((complaint) =>
          complaintCard(complaint, {
            staff: true,
            actions: actionPanel,
          }),
        ),
      );
    }
    setStatus(workStatus);
  } catch (error) {
    if (error.status === 401) signOut("Your staff session expired.");
    else setStatus(workStatus, error.message, "error");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = codeInput.value.trim();
  codeInput.value = "";
  setStatus(loginStatus, "Verifying access…");
  try {
    const result = await api("auth/staff", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    sessionStorage.setItem(TOKEN_KEY, result.token);
    showWorkspace();
    await loadInstitutions();
  } catch (error) {
    setStatus(loginStatus, error.message, "error");
  }
});

signout.addEventListener("click", () => signOut("You are signed out."));
institutionSelect.addEventListener("change", loadComplaints);
statusFilter.addEventListener("change", loadComplaints);
document.querySelector("#staff-refresh").addEventListener("click", loadComplaints);
registerServiceWorker();
validateSession();
