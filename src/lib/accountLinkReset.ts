/**
 * One-time reset of every member account and link kept in this browser, so account linking can be tried
 * from a clean start (asked for on 2026-12-15). Signs out and clears: accounts and their profiles, the
 * phone / email / LINE links, merged points and merges, collected coupons, Admin's customers (re-seeded),
 * orders (re-seeded) and the merge log. Runs once per browser from `entry-client.tsx`; bump RESET_KEY to
 * reset again.
 */
const RESET_KEY = "charmiss:account-link-reset:v1";

const KEYS = [
  "charmiss:auth",
  "charmiss:auth:profile",
  "charmiss:auth:profiles",
  "charmiss:auth:linked-phones",
  "charmiss:auth:coins",
  "charmiss:auth:merged-into",
  "charmiss:collected-coupons:v1",
  "charmiss:collected-coupons:v2",
  "charmiss:admin:customers",
  "charmiss:admin:customers:seed-version",
  "charmiss:admin:orders",
  "charmiss:admin:customer-merges",
];

export function runAccountLinkReset() {
  try {
    if (localStorage.getItem(RESET_KEY)) return;
    KEYS.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(RESET_KEY, "1");
  } catch {
    // storage unavailable: nothing stored to reset
  }
}
