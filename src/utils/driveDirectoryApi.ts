import api from "@/lib/axios";

export function mapMisApiUrl(url: string): string {
  if (url.startsWith("/api/")) {
    return `/drive-directory/${url.slice(5)}`;
  }
  return url;
}

export interface FetchLikeResponse {
  ok: boolean;
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: () => Promise<any>;
  blob: () => Promise<Blob>;
}

/**
 * Authenticated Axios wrapper mimicking `fetch()` for Drive Directory & Customer MIS Suite views.
 */
export async function dirFetch(
  input: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<FetchLikeResponse> {
  const mappedUrl = mapMisApiUrl(input);
  const method = (init.method || "GET").toUpperCase();
  const isBlobExport =
    (mappedUrl.includes("/export") ||
      mappedUrl.includes("/doc-report") ||
      mappedUrl.includes("/doc-zip/download") ||
      mappedUrl.includes("/proxy-document")) &&
    (method === "POST" || method === "GET");

  let parsedBody: unknown = undefined;
  if (init.body !== undefined && init.body !== null) {
    if (typeof init.body === "string") {
      try {
        parsedBody = JSON.parse(init.body);
      } catch {
        parsedBody = init.body;
      }
    } else {
      parsedBody = init.body;
    }
  }

  try {
    const res = await api.request({
      url: mappedUrl,
      method,
      data: parsedBody,
      responseType: isBlobExport ? "blob" : "json",
      timeout: init.timeoutMs ?? 600000,
    });
    return {
      ok: true,
      status: res.status,
      json: async () => res.data,
      blob: async () =>
        res.data instanceof Blob
          ? res.data
          : new Blob([
              typeof res.data === "string"
                ? res.data
                : JSON.stringify(res.data),
            ]),
    };
  } catch (err: unknown) {
    const axiosErr = err as {
      response?: { status?: number; data?: unknown };
      message?: string;
    };
    const status = axiosErr?.response?.status || 500;
    let errData: unknown = axiosErr?.response?.data;
    if (errData instanceof Blob) {
      try {
        errData = JSON.parse(await errData.text());
      } catch {
        errData = { error: `Request failed (HTTP ${status})` };
      }
    }
    const errObj =
      errData && typeof errData === "object"
        ? (errData as Record<string, unknown>)
        : null;
    const msg = errObj
      ? Array.isArray(errObj.message)
        ? errObj.message.join(", ")
        : typeof errObj.message === "string" && errObj.message
          ? errObj.message
          : typeof errObj.error === "string" && errObj.error
            ? errObj.error
            : `HTTP ${status}`
      : axiosErr?.message || `HTTP ${status}`;
    return {
      ok: false,
      status,
      json: async () => (errObj ? { ...errObj, error: msg } : { error: msg }),
      blob: async () => new Blob(),
    };
  }
}

export async function apiFetch<T = unknown>(
  input: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const res = await dirFetch(input, init);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      (data && (data.error || data.message)) || `Request failed (${res.status})`
    );
  }
  return data as T;
}

export async function downloadFromPost(
  url: string,
  body: unknown,
  filename: string
): Promise<void> {
  const mappedUrl = mapMisApiUrl(url);
  const res = await api.post(mappedUrl, body, {
    responseType: "blob",
    timeout: 120000,
  });
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
  const href = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(href);
}

export async function downloadFromGet(
  url: string,
  filename: string
): Promise<void> {
  const mappedUrl = mapMisApiUrl(url);
  const res = await api.get(mappedUrl, {
    responseType: "blob",
    timeout: 120000,
  });
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
  const href = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(href);
}

export async function fetchBlobObjectUrl(url: string): Promise<string> {
  const mappedUrl = mapMisApiUrl(url);
  const res = await api.get(mappedUrl, {
    responseType: "blob",
    timeout: 90000,
  });
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
  return window.URL.createObjectURL(blob);
}
