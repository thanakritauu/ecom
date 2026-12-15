import { mockLineName } from "./crm";
import type { User } from "./types";
import { splitThaiPhone } from "./validators";

/**
 * The name the top nav shows: the account the member signed in with this time.
 * LINE: the LINE display name. Phone: the number as Thais write it (0918419916). Google / email: the address.
 */
export function signInLabel(user: User): string {
  switch (user.signInMethod) {
    case "line":
      return (user.lineUserId && mockLineName(user.lineUserId)) || user.name;
    case "google":
      return user.googleEmail || user.email || user.name;
    case "email":
      return user.email || user.name;
    default: {
      const digits = splitThaiPhone(user.phone ?? "").digits;
      return digits ? `0${digits}` : user.name;
    }
  }
}
