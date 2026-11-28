import Dexie from "dexie";

const configuredApiOrigin = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_ORIGIN = (configuredApiOrigin || (import.meta.env.DEV ? "http://localhost:5000" : ""))
  .replace(/\/+$/, "");

if (!configuredApiOrigin && !import.meta.env.DEV) {
  console.error("VITE_API_BASE_URL is not configured; API requests will use the current site origin.");
}

export const apiUrl = (path) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_ORIGIN}${normalizedPath}`;
};

const offlineDb = new Dexie("RetailInventoryOffline");
offlineDb.version(1).stores({
  apiCache: "&key, scope, updatedAt",
  mutationQueue: "&clientRequestId, [scope+status], scope, status, createdAt",
});

const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const QUEUED_PATHS = new Set(["/api/sales", "/api/inventory/movement"]);
let syncInProgress = false;

const getUserScope = (token = localStorage.getItem("token")) => {
  if (!token) return null;
  try {
    const encodedPayload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = encodedPayload.padEnd(Math.ceil(encodedPayload.length / 4) * 4, "=");
    const payload = JSON.parse(atob(paddedPayload));
    if (!payload.id || !payload.role) return null;
    return `${payload.role}:${payload.id}`;
  } catch {
    return null;
  }
};

const isApiRequest = (url) => new URL(url, window.location.origin).pathname.startsWith("/api/");

const cacheKey = (scope, url) => `${scope}:${url}`;

const notifyQueueChange = () => {
  window.dispatchEvent(new Event("offline-queue-change"));
};

export const notifyOfflineAuthChanged = () => {
  window.dispatchEvent(new Event("offline-auth-change"));
  void syncOfflineQueue();
};

const cacheResponse = async (scope, url, response) => {
  if (!scope || !response.ok) return;
  if (response.headers.get("cache-control")?.includes("no-store")) return;

  try {
    const contentType = response.headers.get("content-type") || "";
    const isImage = contentType.startsWith("image/");
    if (!isImage && !contentType.includes("application/json")) return;
    const body = isImage ? await response.clone().blob() : await response.clone().json();
    await offlineDb.apiCache.put({
      key: cacheKey(scope, url),
      scope,
      url,
      body,
      contentType,
      isImage,
      updatedAt: Date.now(),
    });
    await offlineDb.apiCache.where("updatedAt").below(Date.now() - CACHE_MAX_AGE).delete();
  } catch (error) {
    console.error("Could not cache API response for offline use:", error);
  }
};

const getCachedResponse = async (scope, url) => {
  if (!scope) return null;
  const key = cacheKey(scope, url);
  const cached = await offlineDb.apiCache.get(key);
  if (!cached) return null;
  if (Date.now() - cached.updatedAt > CACHE_MAX_AGE) {
    await offlineDb.apiCache.delete(key);
    return null;
  }
  return new Response(cached.isImage ? cached.body : JSON.stringify(cached.body), {
    status: 200,
    headers: {
      "Content-Type": cached.contentType || "application/json",
      "X-Offline-Cache": "true",
    },
  });
};

const createRequestId = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const responseForQueuedMutation = (body) => {
  if (body && typeof body === "object" && Array.isArray(body.items)) {
    const total = body.items.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    const amountPaid = Number(body.amountPaid || total);
    return {
      queuedOffline: true,
      clientRequestId: body.clientRequestId,
      saleId: `OFFLINE-${body.clientRequestId.slice(0, 8)}`,
      total,
      change: body.paymentMethod === "Cash" ? Math.max(0, amountPaid - total) : 0,
    };
  }
  return {
    queuedOffline: true,
    clientRequestId: body.clientRequestId,
    message: "This change is saved on this device and will sync when internet returns.",
  };
};

const saveOfflineMutation = async ({ scope, path, body, headers }) => {
  if (!scope) {
    throw new Error("Sign in again before saving changes for offline sync.");
  }

  const clientRequestId = body.clientRequestId || createRequestId();
  const queuedBody = { ...body, clientRequestId };
  const safeHeaders = {};
  new Headers(headers).forEach((value, key) => {
    if (key.toLowerCase() !== "authorization") safeHeaders[key] = value;
  });

  await offlineDb.mutationQueue.put({
    clientRequestId,
    scope,
    path,
    method: "POST",
    headers: safeHeaders,
    body: queuedBody,
    status: "pending",
    createdAt: Date.now(),
    error: "",
  });
  notifyQueueChange();

  return new Response(JSON.stringify(responseForQueuedMutation(queuedBody)), {
    status: 202,
    headers: { "Content-Type": "application/json" },
  });
};

const prepareIdempotentMutation = (url, init) => {
  const parsedUrl = new URL(url, window.location.origin);
  const path = parsedUrl.pathname;
  if (!QUEUED_PATHS.has(path) || (init.method || "GET").toUpperCase() !== "POST") return null;
  if (typeof init.body !== "string") return null;

  const body = JSON.parse(init.body);
  const idempotentBody = { ...body, clientRequestId: body.clientRequestId || createRequestId() };
  return {
    path,
    body: idempotentBody,
    init: { ...init, body: JSON.stringify(idempotentBody) },
  };
};

export const apiFetch = async (input, options = {}) => {
  const requestUrl = typeof input === "string" ? input : input.url;
  const url = new URL(requestUrl, window.location.origin).href;
  const init = { ...options };
  const method = (init.method || (typeof input === "string" ? "GET" : input.method)).toUpperCase();
  init.method = method;
  const scope = getUserScope();
  const idempotentMutation = prepareIdempotentMutation(url, init);

  if (idempotentMutation) Object.assign(init, idempotentMutation.init);

  try {
    const response = await fetch(input, init);
    if (method === "GET" && isApiRequest(url)) {
      await cacheResponse(scope, url, response);
      if (response.ok) window.dispatchEvent(new Event("api-online-response"));
    }
    return response;
  } catch (error) {
    if (method === "GET" && isApiRequest(url)) {
      const cachedResponse = await getCachedResponse(scope, url);
      if (cachedResponse) {
        window.dispatchEvent(new Event("offline-cache-used"));
        return cachedResponse;
      }
    }

    if (idempotentMutation && (navigator.onLine === false || error instanceof TypeError)) {
      return saveOfflineMutation({
        scope,
        path: idempotentMutation.path,
        body: idempotentMutation.body,
        headers: init.headers,
      });
    }

    throw error;
  }
};

export const syncOfflineQueue = async () => {
  if (!navigator.onLine || syncInProgress) return;
  const token = localStorage.getItem("token");
  const scope = getUserScope(token);
  if (!scope) return;

  syncInProgress = true;
  try {
    const pending = await offlineDb.mutationQueue
      .where("[scope+status]")
      .equals([scope, "pending"])
      .sortBy("createdAt");

    for (const mutation of pending) {
      try {
        const headers = new Headers(mutation.headers);
        headers.set("Authorization", `Bearer ${token}`);
        const response = await fetch(apiUrl(mutation.path), {
          method: mutation.method,
          headers,
          body: JSON.stringify(mutation.body),
        });
        if (response.ok) {
          await offlineDb.mutationQueue.delete(mutation.clientRequestId);
          notifyQueueChange();
          continue;
        }

        const result = await response.json().catch(() => ({}));
        if (
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408 &&
          response.status !== 429
        ) {
          await offlineDb.mutationQueue.update(mutation.clientRequestId, {
            status: "failed",
            error: result.message || `Sync rejected (${response.status}).`,
          });
          notifyQueueChange();
          continue;
        }
        break;
      } catch (error) {
        console.error("Offline change sync failed; it will be retried:", error);
        break;
      }
    }
  } finally {
    syncInProgress = false;
    notifyQueueChange();
  }
};

export const getOfflineQueueCounts = async () => {
  const scope = getUserScope();
  if (!scope) return { pending: 0, failed: 0, failureMessage: "" };
  const [pending, failed] = await Promise.all([
    offlineDb.mutationQueue.where("[scope+status]").equals([scope, "pending"]).count(),
    offlineDb.mutationQueue.where("[scope+status]").equals([scope, "failed"]).count(),
  ]);
  const firstFailure = await offlineDb.mutationQueue
    .where("[scope+status]")
    .equals([scope, "failed"])
    .first();
  return { pending, failed, failureMessage: firstFailure?.error || "" };
};

export const discardFailedOfflineChanges = async () => {
  const scope = getUserScope();
  if (!scope) return;
  const failedMutations = await offlineDb.mutationQueue
    .where("[scope+status]")
    .equals([scope, "failed"])
    .toArray();
  await offlineDb.mutationQueue.bulkDelete(failedMutations.map((mutation) => mutation.clientRequestId));
  notifyQueueChange();
};

export const clearOfflineCache = async () => {
  await offlineDb.transaction("rw", offlineDb.apiCache, async () => {
    await offlineDb.apiCache.clear();
  });
  if ("caches" in window) await window.caches.delete("offline-images");
  notifyQueueChange();
};
