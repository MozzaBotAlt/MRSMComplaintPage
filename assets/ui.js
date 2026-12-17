export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function setStatus(node, message = "", state = "") {
  if (!node) return;
  node.textContent = message;
  node.dataset.state = state;
}

export function clear(node) {
  node.replaceChildren();
}

export function formatDate(value, withTime = true) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

export function isNewComplaint(complaint) {
  if (complaint.status !== "new") return false;
  const age = Date.now() - new Date(complaint.createdAt).getTime();
  return age >= 0 && age < 48 * 60 * 60 * 1000;
}

export function statusLabel(status) {
  const label = {
    new: "New",
    in_progress: "In progress",
    resolved: "Resolved",
  }[status] || status;
  return window.translateMRSM ? window.translateMRSM(label) : label;
}

export function categoryLabel(category) {
  const label = category
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return window.translateMRSM ? window.translateMRSM(label) : label;
}

export function roleLabel(role) {
  return categoryLabel(role);
}

export function complaintCard(complaint, options = {}) {
  const article = element(
    "article",
    `complaint-card${complaint.status === "resolved" ? " is-resolved" : ""}`,
  );
  if (options.staff) article.dataset.reference = complaint.reference;

  const top = element("div", "complaint-card-top");
  const identity = element("div", "complaint-identity");
  const status = element(
    "span",
    `status-badge status-${complaint.status}`,
    statusLabel(complaint.status),
  );
  if (isNewComplaint(complaint)) {
    status.append(element("span", "new-dot", "New issue"));
  }
  identity.append(status);
  identity.append(element("span", "reference", complaint.reference));
  const time = element("time", "muted small", formatDate(complaint.createdAt));
  time.dateTime = complaint.createdAt;
  top.append(identity, time);

  article.append(top);
  article.append(
    element(
      "p",
      "eyebrow",
      `${categoryLabel(complaint.category)} · ${complaint.location}`,
    ),
  );
  const title = element("h3", "", complaint.title);
  title.dataset.noTranslate = "";
  const description = element("p", "complaint-description", complaint.description);
  description.dataset.noTranslate = "";
  article.append(title, description);

  const reporter = element("div", "reporter-line");
  const reporterName = element("span", "", complaint.reporter.name);
  reporterName.dataset.noTranslate = "";
  reporter.append(
    element("span", "", "Reported by "),
    reporterName,
    element("span", "muted", roleLabel(complaint.reporter.role)),
  );
  article.append(reporter);

  if (complaint.image?.url) {
    const image = element("img", "complaint-image");
    image.src = complaint.image.url;
    image.alt = complaint.image.alt || "Complaint evidence";
    image.loading = "lazy";
    image.decoding = "async";
    article.append(image);
  }

  if (complaint.resolution?.note) {
    const resolution = element("section", "resolution-panel");
    const note = element("p", "", complaint.resolution.note);
    note.dataset.noTranslate = "";
    resolution.append(
      element("p", "eyebrow", "Resolution confirmed"),
      note,
      element(
        "p",
        "muted small",
        `Resolved ${formatDate(complaint.resolution.resolvedAt)}`,
      ),
    );
    if (complaint.resolution.image?.url) {
      const image = element("img", "complaint-image");
      image.src = complaint.resolution.image.url;
      image.alt =
        complaint.resolution.image.alt ||
        "Photograph proving the complaint was resolved";
      image.loading = "lazy";
      image.decoding = "async";
      resolution.append(image);
    }
    article.append(resolution);
  }

  if (options.actions) article.append(options.actions(complaint));
  return article;
}

export function emptyState(title, message) {
  const box = element("div", "empty-state");
  box.append(element("h2", "", title), element("p", "muted", message));
  return box;
}

export function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.warn("MRSM complaint service worker was not registered.", error);
      });
    });
  }
}
