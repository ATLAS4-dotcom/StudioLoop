// Which CUNY address a student signed in with, and what that address proves.
// Pure: used by the onboarding view (src/lib/view.ts) and mirrored in SQL by the profiles trigger
// (supabase/migrations/20261205210000_email_signin.sql); test/sql.test.ts keeps the two in sync.

import { LOGIN_RE } from '../mock';

/** The BMCC student domains. A verified address on one of them proves the student is at BMCC. */
export const BMCC_STUDENT_DOMAINS: readonly string[] = ['stu-mail.bmcc.cuny.edu', 'stu.bmcc.cuny.edu'];

/**
 * The domain of a CUNY email address.
 * @param email What the student typed (surrounding spaces are ignored, case does not matter).
 * @returns The lower-case domain, or null when the address is not one of the four accepted CUNY forms.
 */
export function cunyDomain(email: string): string | null {
  const e = (email || '').trim().toLowerCase();
  if (!LOGIN_RE.test(e)) return null;
  return e.slice(e.lastIndexOf('@') + 1);
}

/**
 * The college a verified address proves, if any.
 * Why only BMCC: @login.cuny.edu and @cuny.edu are shared by every CUNY college, so for them the college
 * stays self-selected and the app shows "CUNY verified" rather than a verified college.
 * @param email The address the student verified with a code.
 * @returns 'BMCC' for a BMCC student domain, else null.
 */
export function collegeProvedBy(email: string): 'BMCC' | null {
  const domain = cunyDomain(email);
  return domain !== null && BMCC_STUDENT_DOMAINS.includes(domain) ? 'BMCC' : null;
}
