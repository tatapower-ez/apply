import { useQuery } from "@tanstack/react-query";
import { getApplicationFee } from "@/lib/api";

export type PublicFee = { feeId: string; amount: number; currency: string; payee: string; purpose: string; refundPolicy: string; taxNote: string };

export function useFee() {
  return useQuery({
    queryKey: ["application-fee"],
    queryFn: getApplicationFee,
    retry: 1,
  });
}

export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount);
