import { createClientOnlyFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";

export type ApplicationStatus = {
  reference: string;
  status: string;
  feeId: string;
  amount: number;
  currency: string;
  receiptReference: string | null;
  paidAt: string | null;
  createdAt: string;
  applicantName: string | null;
  blankPrint: boolean;
  projectName: string | null;
  hasScreenshot?: boolean;
  screenshotUploadedAt?: string | null;
  formData?: Record<string, string | boolean>;
};

export type AdminApplication = {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  email: string | null;
  createdAt: string;
  paidAt: string | null;
  receipt: string | null;
  name: string | null;
  blankPrint: boolean;
  hasScreenshot?: boolean;
  screenshotName?: string | null;
  screenshotUploadedAt?: string | null;
};

type ApplicationFields = Record<string, string | boolean>;
type ApiOptions = Omit<RequestInit, "headers"> & { headers?: HeadersInit };

function apiUrl(path: string): string {
  const configuredBase = import.meta.env["VITE_API_BASE_URL"]?.replace(/\/+$/, "");
  if (!configuredBase && !import.meta.env.DEV) {
    throw new Error("VITE_API_BASE_URL is required for the deployed frontend");
  }
  return `${configuredBase ?? ""}${path}`;
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(apiUrl(path), {
    ...options,
    headers,
    cache: "no-store",
    credentials: "omit",
  });
  if (!response.ok) {
    const body = await response.text();
    let message = `Request failed (${response.status})`;
    try {
      const payload = JSON.parse(body) as { error?: unknown };
      if (typeof payload.error === "string") message = payload.error;
    } catch {
      if (body.trim()) message = body.slice(0, 300);
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

const ADMIN_TOKEN_KEY = "ezapply_admin_token";
const ADMIN_USER_KEY = "ezapply_admin_user";

const adminHeaders = createClientOnlyFn(async (): Promise<Headers> => {
  const token = typeof window !== "undefined" ? window.localStorage.getItem(ADMIN_TOKEN_KEY) : null;
  if (!token) throw new Error("Administrator sign-in is required");
  return new Headers({ Authorization: `Bearer ${token}` });
});

export const getAdminSession = createClientOnlyFn(
  async (): Promise<{ username: string } | null> => {
    if (typeof window === "undefined") return null;
    const token = window.localStorage.getItem(ADMIN_TOKEN_KEY);
    const username = window.localStorage.getItem(ADMIN_USER_KEY);
    if (!token || !username) return null;
    try {
      const res = await request<{ admin: boolean }>("/api/admin/check", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.admin) {
        window.localStorage.removeItem(ADMIN_TOKEN_KEY);
        window.localStorage.removeItem(ADMIN_USER_KEY);
        return null;
      }
      return { username };
    } catch {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
      window.localStorage.removeItem(ADMIN_USER_KEY);
      return null;
    }
  },
);

export const loginAdmin = createClientOnlyFn(
  async (username: string, password: string): Promise<{ username: string }> => {
    const res = await request<{ admin: boolean; username: string; token: string }>(
      "/api/admin/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
    );
    if (typeof window !== "undefined" && res.token) {
      window.localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      window.localStorage.setItem(ADMIN_USER_KEY, res.username);
    }
    return { username: res.username };
  },
);

export const logoutAdmin = createClientOnlyFn((): void => {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.localStorage.removeItem(ADMIN_USER_KEY);
  }
});

export const getApplicationFee = createClientOnlyFn(async () => {
  return request<{
    feeId: string;
    amount: number;
    currency: string;
    payee: string;
    purpose: string;
    refundPolicy: string;
    taxNote: string;
  }>("/api/application/fee");
});

export const submitApplication = createClientOnlyFn(
  async (fields: ApplicationFields): Promise<{ reference: string }> => {
    return request<{ reference: string }>("/api/applications", {
      method: "POST",
      body: JSON.stringify({ fields }),
    });
  },
);

export const startBlankApplication = createClientOnlyFn(
  async (): Promise<{ reference: string }> => {
    return request<{ reference: string }>("/api/applications/blank", {
      method: "POST",
      body: "{}",
    });
  },
);

export const getApplicationStatus = createClientOnlyFn(
  async (reference: string): Promise<ApplicationStatus | null> => {
    return request<ApplicationStatus | null>(`/api/applications/${encodeURIComponent(reference)}`);
  },
);

export const startPayment = createClientOnlyFn(async (reference: string, feeId: string) => {
  return request<
    | {
        checkoutUrl: string;
        qrSvg: string;
        amount: number;
        currency: string;
        reference: string;
      }
    | { error: string }
  >("/api/payments/order", {
    method: "POST",
    body: JSON.stringify({ reference, feeId }),
  });
});

export const checkAdmin = createClientOnlyFn(async (): Promise<{ admin: boolean }> => {
  return request<{ admin: boolean }>("/api/admin/check", { headers: await adminHeaders() });
});

export const listAdminApplications = createClientOnlyFn(async (): Promise<AdminApplication[]> => {
  return request<AdminApplication[]>("/api/admin/applications", { headers: await adminHeaders() });
});

export const confirmAdminPayment = createClientOnlyFn(
  async (reference: string): Promise<{ confirmed: boolean }> => {
    return request<{ confirmed: boolean }>("/api/admin/payments/confirm", {
      method: "POST",
      headers: await adminHeaders(),
      body: JSON.stringify({ reference }),
    });
  },
);

export const uploadPaymentScreenshot = createClientOnlyFn(
  async (
    reference: string,
    fileName: string,
    mimeType: string,
    dataUrl: string,
  ): Promise<{ ok: boolean; uploadedAt: string }> => {
    return request<{ ok: boolean; uploadedAt: string }>("/api/payments/screenshot", {
      method: "POST",
      body: JSON.stringify({ reference, fileName, mimeType, dataUrl }),
    });
  },
);

export const fetchAdminScreenshotBlob = createClientOnlyFn(
  async (reference: string): Promise<{ blob: Blob; filename: string }> => {
    const response = await fetch(
      apiUrl(`/api/admin/applications/${encodeURIComponent(reference)}/screenshot`),
      {
        headers: await adminHeaders(),
        cache: "no-store",
        credentials: "omit",
      },
    );
    if (!response.ok) {
      throw new Error(`Could not load payment screenshot (${response.status})`);
    }
    const disposition = response.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || `payment-screenshot-${reference}.png`;
    return { blob: await response.blob(), filename };
  },
);

export const submitPaymentUtr = createClientOnlyFn(
  async (
    reference: string,
    utr: string,
    email: string,
    amount: number,
  ): Promise<{ ok?: boolean; queued?: boolean }> => {
    return request<{ ok?: boolean; queued?: boolean }>("/api/payments/utr", {
      method: "POST",
      body: JSON.stringify({ reference, utr, email, amount }),
    });
  },
);
