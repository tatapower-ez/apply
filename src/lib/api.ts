import { createClientOnlyFn } from "@tanstack/react-start";
import type { AdminApplication, ApplicationStatus } from "./api.client";

const loadApi = createClientOnlyFn(async () => import("./api.client"));

export const getApplicationFee = createClientOnlyFn(async () => {
  const api = await loadApi();
  return api.getApplicationFee();
});

export const submitApplication = createClientOnlyFn(
  async (fields: Record<string, string | boolean>) => {
    const api = await loadApi();
    return api.submitApplication(fields);
  },
);

export const startBlankApplication = createClientOnlyFn(async () => {
  const api = await loadApi();
  return api.startBlankApplication();
});

export const getApplicationStatus = createClientOnlyFn(
  async (reference: string): Promise<ApplicationStatus | null> => {
    const api = await loadApi();
    return api.getApplicationStatus(reference);
  },
);

export const startPayment = createClientOnlyFn(async (reference: string, feeId: string) => {
  const api = await loadApi();
  return api.startPayment(reference, feeId);
});

export const checkAdmin = createClientOnlyFn(async () => {
  const api = await loadApi();
  return api.checkAdmin();
});

export const listAdminApplications = createClientOnlyFn(async (): Promise<AdminApplication[]> => {
  const api = await loadApi();
  return api.listAdminApplications();
});

export const confirmAdminPayment = createClientOnlyFn(async (reference: string) => {
  const api = await loadApi();
  return api.confirmAdminPayment(reference);
});

export const getAdminSession = createClientOnlyFn(async () => {
  const api = await loadApi();
  return api.getAdminSession();
});

export const loginAdmin = createClientOnlyFn(async (username: string, password: string) => {
  const api = await loadApi();
  return api.loginAdmin(username, password);
});

export const logoutAdmin = createClientOnlyFn(async () => {
  const api = await loadApi();
  api.logoutAdmin();
});

export const uploadPaymentScreenshot = createClientOnlyFn(
  async (reference: string, fileName: string, mimeType: string, dataUrl: string) => {
    const api = await loadApi();
    return api.uploadPaymentScreenshot(reference, fileName, mimeType, dataUrl);
  },
);

export const fetchAdminScreenshotBlob = createClientOnlyFn(async (reference: string) => {
  const api = await loadApi();
  return api.fetchAdminScreenshotBlob(reference);
});

export const submitPaymentUtr = createClientOnlyFn(
  async (reference: string, utr: string, email: string, amount: number) => {
    const api = await loadApi();
    return api.submitPaymentUtr(reference, utr, email, amount);
  },
);
