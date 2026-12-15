/**
 * Cordy: the customer / loyalty platform behind Charmiss Club points. Every account merge (the member's own
 * "ยืนยันรวมบัญชี", or Admin "รวมบัญชี") sends it a Request Merge Customer, so the points and member records
 * become one there too. Prototype: no Cordy connection; the request is logged to the console and its id is kept
 * on Admin's "ประวัติการรวมบัญชี" entry. Dev wires the real call (and Cordy's accept / reject) here.
 */
export type CordyMergeRequest = {
  keep: { customerCode?: string; crmMemberId?: string; phone: string };
  merge: { customerCode?: string; crmMemberId?: string; phone: string; email?: string };
  points: { kept: number; merged: number; total: number };
  by: "customer" | "admin";
  verifiedBy: string;
};

export function requestCordyMerge(request: CordyMergeRequest): string {
  const id = `CORDY-MRG-${Date.now().toString().slice(-8)}`;
  console.info("[Cordy] Request Merge Customer", { requestId: id, ...request });
  return id;
}
