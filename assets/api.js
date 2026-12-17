const configuredBase = String(
  window.MRSM_COMPLAINT_API_BASE || window.location.origin,
);

export const API_BASE = `${configuredBase.replace(/\/+$/, "")}/`;

export class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");
  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  let response;
  try {
    response = await fetch(new URL(path.replace(/^\/+/, ""), API_BASE), {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    throw new ApiError(
      "The server could not be reached. Check your connection and try again.",
      0,
      null,
      { cause: error },
    );
  }
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : {};
  if (!response.ok) {
    throw new ApiError(
      payload.error || `Request failed with status ${response.status}.`,
      response.status,
      payload,
    );
  }
  return payload;
}

export function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function pathInstitution() {
  const query = new URLSearchParams(window.location.search);
  if (query.get("institution")) {
    return query.get("institution").trim().toLowerCase();
  }
  const [first] = window.location.pathname.split("/").filter(Boolean);
  const reserved = new Set(["staff", "admin", "portal", "complaints", "report"]);
  return first && !reserved.has(first) ? first.toLowerCase() : "";
}
