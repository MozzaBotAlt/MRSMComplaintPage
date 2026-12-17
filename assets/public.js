import { ApiError, api, pathInstitution } from "./api.js";
import {
  categoryLabel,
  clear,
  complaintCard,
  element,
  emptyState,
  formatDate,
  isNewComplaint,
  registerServiceWorker,
  setStatus,
} from "./ui.js";

let institutionsPromise;

function fetchInstitutions() {
  if (!institutionsPromise) {
    institutionsPromise = api("institutions").then(
      (result) => result.institutions || [],
    );
  }
  return institutionsPromise;
}

function institutionBySlug(institutions, slug) {
  return institutions.find((institution) => institution.slug === slug);
}

function currentInstitutionOrFail(institutions, slug, container) {
  const institution = institutionBySlug(institutions, slug);
  if (institution && institution.status === "active") return institution;
  clear(container);
  container.append(
    emptyState(
      "MRSM institution not found",
      "Choose an available institution from the MRSM Online portal.",
    ),
    (() => {
      const link = element("a", "button primary", "Choose an MRSM");
      link.href = "/";
      return link;
    })(),
  );
  return null;
}

function institutionCard(institution) {
  const card = element("a", "institution-card");
  card.href = `/${encodeURIComponent(institution.slug)}/`;
  const name = element("h2", "", institution.name);
  const shortName = element("p", "muted", institution.shortName);
  name.dataset.noTranslate = "";
  shortName.dataset.noTranslate = "";
  card.append(
    element("p", "eyebrow", institution.region || "MRSM institution"),
    name,
    shortName,
    element("span", "text-link", "Open portal →"),
  );
  if (institution.status !== "active") {
    card.classList.add("is-disabled");
    card.removeAttribute("href");
    card.append(element("span", "status-badge", "Temporarily suspended"));
  }
  return card;
}

async function renderRoot() {
  const search = document.querySelector("#institution-search");
  const list = document.querySelector("#institution-list");
  const count = document.querySelector("#institution-count");
  const status = document.querySelector("#portal-status");
  try {
    setStatus(status, "Loading MRSM institutions...");
    const institutions = await fetchInstitutions();
    const visible = institutions.filter(
      (institution) => institution.status === "active",
    );
    count.textContent = String(visible.length);
    function render(query = "") {
      clear(list);
      const matches = visible.filter((institution) =>
        `${institution.name} ${institution.shortName} ${institution.region || ""}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      );
      if (!matches.length) {
        list.append(
          emptyState(
            "No matching MRSM",
            "Try a shorter name or contact the college administrator.",
          ),
        );
        return;
      }
      list.append(...matches.map(institutionCard));
    }
    search.addEventListener("input", () => render(search.value));
    render();
    setStatus(status);
  } catch (error) {
    clear(list);
    setStatus(status, error.message, "error");
  }
}

async function renderInstitutionPortal() {
  const slug = pathInstitution();
  const container = document.querySelector("#institution-main");
  const status = document.querySelector("#institution-status");
  try {
    const institutions = await fetchInstitutions();
    const institution = currentInstitutionOrFail(institutions, slug, container);
    if (!institution) return;
    updateInstitutionMetadata(institution);
    document.title = `${institution.shortName} Complaint Portal | MRSM Online`;
    const name = document.querySelector("#institution-name");
    const lead = document.querySelector("#institution-lead");
    name.textContent = institution.name;
    lead.textContent = `Report, follow, and review public issues affecting ${institution.shortName}.`;
    document
      .querySelectorAll("[data-href-suffix]")
      .forEach((link) => {
        link.href = `/${institution.slug}/${link.dataset.hrefSuffix}`;
      });
    const result = await api(
      `complaints?institution=${encodeURIComponent(institution.slug)}&limit=50`,
    );
    const complaints = result.complaints || [];
    const counters = {
      new: complaints.filter((item) => item.status === "new").length,
      in_progress: complaints.filter((item) => item.status === "in_progress").length,
      resolved: complaints.filter((item) => item.status === "resolved").length,
    };
    document.querySelector("#count-new").textContent = String(counters.new);
    document.querySelector("#count-progress").textContent = String(
      counters.in_progress,
    );
    document.querySelector("#count-resolved").textContent = String(
      counters.resolved,
    );
    const latest = document.querySelector("#latest-complaints");
    clear(latest);
    const recent = complaints
      .sort((left, right) => {
        if (isNewComplaint(left) !== isNewComplaint(right)) {
          return isNewComplaint(left) ? -1 : 1;
        }
        return new Date(right.createdAt) - new Date(left.createdAt);
      })
      .slice(0, 6);
    if (recent.length) {
      latest.append(...recent.map((complaint) => complaintCard(complaint)));
    } else {
      latest.append(
        emptyState(
          "No public complaints yet",
          "Submitted issues will appear here after the server confirms them.",
        ),
      );
    }
    setStatus(status);
  } catch (error) {
    setStatus(status, error.message, "error");
  }
}

function queryString() {
  return new URLSearchParams(window.location.search);
}

function updateInstitutionMetadata(institution, pageName = "") {
  const canonicalPath = pageName
    ? `${institution.slug}/${pageName}/`
    : `${institution.slug}/`;
  const canonical = `https://sk-mrsm.vercel.app/${canonicalPath}`;
  const link = document.querySelector('link[rel="canonical"]');
  if (link) link.href = canonical;
  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl) ogUrl.content = canonical;
}

async function renderComplaintFeed() {
  const slug = pathInstitution();
  const shell = document.querySelector("#complaints-shell");
  const list = document.querySelector("#complaint-list");
  const status = document.querySelector("#complaint-status");
  const form = document.querySelector("#complaint-filters");
  const pagination = document.querySelector("#complaint-pagination");
  let page = 1;
  let institution;

  try {
    const institutions = await fetchInstitutions();
    institution = currentInstitutionOrFail(institutions, slug, shell);
    if (!institution) return;
    updateInstitutionMetadata(institution, "complaints");
    document.title = `${institution.shortName} Public Complaints | MRSM Online`;
    document.querySelector("#feed-title").textContent =
      `${institution.shortName} public complaints`;
    document.querySelector("#feed-report-link").href =
      `/${institution.slug}/report/`;
  } catch (error) {
    setStatus(status, error.message, "error");
    return;
  }

  async function load() {
    const formData = new FormData(form);
    const params = new URLSearchParams({
      institution: institution.slug,
      page: String(page),
      limit: "12",
    });
    for (const [key, value] of formData.entries()) {
      if (String(value).trim()) params.set(key, String(value).trim());
    }
    clear(list);
    list.append(element("p", "loading", "Loading public complaints…"));
    setStatus(status);
    try {
      const result = await api(`complaints?${params}`);
      clear(list);
      if (result.complaints?.length) {
        list.append(...result.complaints.map((complaint) => complaintCard(complaint)));
      } else {
        list.append(
          emptyState(
            "No complaints match",
            "Try another filter or check back after an issue is submitted.",
          ),
        );
      }
      clear(pagination);
      const previous = element("button", "button secondary", "Previous");
      previous.type = "button";
      previous.disabled = page <= 1;
      previous.addEventListener("click", () => {
        page -= 1;
        load();
      });
      const next = element("button", "button secondary", "Next");
      next.type = "button";
      next.disabled = page * result.limit >= result.total;
      next.addEventListener("click", () => {
        page += 1;
        load();
      });
      pagination.append(previous, element(
        "span",
        "muted small",
        `Page ${result.page} · ${result.total} result${result.total === 1 ? "" : "s"}`,
      ), next);
    } catch (error) {
      clear(list);
      setStatus(status, error.message, "error");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    page = 1;
    load();
  });
  form.addEventListener("reset", () => {
    window.setTimeout(() => {
      page = 1;
      load();
    }, 0);
  });

  const selectedReference = queryString().get("complaint");
  if (selectedReference) {
    try {
      const result = await api(
        `complaints/${encodeURIComponent(selectedReference)}`,
      );
      if (result.complaint?.institution.slug === institution.slug) {
        const featured = document.querySelector("#featured-complaint");
        featured.hidden = false;
        featured.append(
          element("p", "eyebrow", "Linked complaint"),
          complaintCard(result.complaint),
        );
      }
    } catch (error) {
      setStatus(status, error.message, "error");
    }
  }
  await load();
}

function randomKey() {
  if (crypto.randomUUID) return crypto.randomUUID().replaceAll("-", "");
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function renderReportForm() {
  const form = document.querySelector("#report-form");
  const institutionSelect = document.querySelector("#institutionSlug");
  const status = document.querySelector("#report-status");
  const preview = document.querySelector("#report-preview");
  const imageInput = document.querySelector("#issueImage");
  const imagePreview = document.querySelector("#issue-preview");
  const routeSlug = pathInstitution();
  const draftKey = `mrsm-report-draft:${routeSlug || "any"}`;
  const formFields = [...form.querySelectorAll("input, select, textarea")].filter(
    (field) => field.name && field.type !== "file",
  );
  const draftFields = formFields.filter(
    (field) => field.name !== "reporterCredential",
  );

  try {
    const institutions = await fetchInstitutions();
    clear(institutionSelect);
    institutionSelect.append(new Option("Choose an MRSM institution", ""));
    for (const institution of institutions.filter(
      (item) => item.status === "active",
    )) {
      institutionSelect.append(
        new Option(institution.name, institution.slug),
      );
    }
    if (routeSlug && institutionBySlug(institutions, routeSlug)) {
      institutionSelect.value = routeSlug;
    }
    const routeInstitution = institutionBySlug(institutions, routeSlug);
    if (routeInstitution) updateInstitutionMetadata(routeInstitution, "report");
  } catch (error) {
    clear(institutionSelect);
    institutionSelect.append(new Option("Institution list unavailable", ""));
    institutionSelect.disabled = true;
    setStatus(status, error.message, "error");
  }

  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
    if (draft) {
      for (const field of draftFields) {
        if (draft[field.name] !== undefined) field.value = draft[field.name];
      }
      if (draft.institutionSlug && !form.institutionSlug.value) {
        form.institutionSlug.value = draft.institutionSlug;
      }
      setStatus(status, "Your unsent draft was restored.", "success");
    }
  } catch {
    localStorage.removeItem(draftKey);
  }

  for (const field of formFields) {
    field.addEventListener("input", () => {
      const draft = Object.fromEntries(
        draftFields.map((current) => [current.name, current.value]),
      );
      localStorage.setItem(draftKey, JSON.stringify(draft));
    });
  }

  imageInput.addEventListener("change", () => {
    clear(imagePreview);
    const file = imageInput.files?.[0];
    if (!file) return;
    const image = element("img");
    image.src = URL.createObjectURL(file);
    image.alt = "Selected complaint image preview";
    image.addEventListener("load", () => URL.revokeObjectURL(image.src), {
      once: true,
    });
    imagePreview.append(image);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    setStatus(status, "Sending report securely…");
    clear(preview);
    const data = new FormData(form);
    const values = Object.fromEntries(data.entries());
    const pending = {
      reference: "PENDING",
      reporter: {
        name: String(values.reporterName || "Reporter"),
        role: String(values.reporterRole || "student"),
      },
      category: String(values.category || "other"),
      location: String(values.location || "Location pending"),
      title: String(values.title || "Complaint pending"),
      description: String(values.description || ""),
      status: "new",
      createdAt: new Date().toISOString(),
      image: null,
      resolution: null,
    };
    preview.hidden = false;
    preview.append(
      element("p", "eyebrow", "Awaiting server confirmation"),
      complaintCard(pending),
    );
    let idempotencyKey = sessionStorage.getItem(`mrsm-submit:${draftKey}`);
    if (!idempotencyKey) {
      idempotencyKey = randomKey();
      sessionStorage.setItem(`mrsm-submit:${draftKey}`, idempotencyKey);
    }
    try {
      const result = await api("complaints", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: data,
      });
      clear(preview);
      const complaint = result.complaint;
      preview.append(
        element("p", "eyebrow", "Report confirmed"),
        complaintCard(complaint),
      );
      const link = element(
        "a",
        "button primary",
        `Open ${complaint.reference}`,
      );
      link.href = `/${complaint.institution.slug}/complaints/?complaint=${encodeURIComponent(complaint.reference)}`;
      preview.append(link);
      setStatus(
        status,
        `Report ${complaint.reference} is saved. It is now public without the reporter credential.`,
        "success",
      );
      form.reset();
      clear(imagePreview);
      localStorage.removeItem(draftKey);
      sessionStorage.removeItem(`mrsm-submit:${draftKey}`);
      if (routeSlug) institutionSelect.value = routeSlug;
    } catch (error) {
      clear(preview);
      preview.hidden = true;
      setStatus(
        status,
        error instanceof ApiError
          ? error.message
          : "The report was not saved. Your draft is still available.",
        "error",
      );
    } finally {
      submit.disabled = false;
    }
  });
}

registerServiceWorker();

const page = document.body.dataset.page;
if (page === "root") renderRoot();
if (page === "institution") renderInstitutionPortal();
if (page === "complaints") renderComplaintFeed();
if (page === "report") renderReportForm();
