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

const adminHeaders = createClientOnlyFn(async (): Promise<Headers> => {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error("Could not verify the administrator session");
  const token = data.session?.access_token;
  if (!token) throw new Error("Administrator sign-in is required");
  return new Headers({ Authorization: `Bearer ${token}` });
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
