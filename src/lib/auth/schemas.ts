import { z } from "zod";

export const PASSWORD_MIN = 8;
/** bcrypt (used by Supabase Auth) ignores everything past 72 bytes. */
export const PASSWORD_MAX = 72;
export const DISPLAY_NAME_MAX = 60;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .pipe(z.email("Enter a valid email address."));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`);

export const displayNameSchema = z
  .string()
  .trim()
  .max(DISPLAY_NAME_MAX, `Use ${DISPLAY_NAME_MAX} characters or fewer.`);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const signupSchema = z.object({
  fullName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

/** New password + confirmation, used by reset-password and the settings page. */
export const changePasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

export const deleteAccountSchema = z.object({ confirmEmail: z.string().trim().min(1) });

/** First error message per top-level field, for inline form errors. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export type PasswordStrength = {
  /** 0 (empty) to 4 (strong). */
  score: 0 | 1 | 2 | 3 | 4;
  label: "" | "Too short" | "Too common" | "Fair" | "Good" | "Strong";
};

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyui",
  "qwerty123",
  "iloveyou",
  "11111111",
  "abc12345",
  "letmein123",
  "welcome123",
]);

/** A deliberately simple, dependency-free strength hint. Not a security control. */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return { score: 0, label: "" };
  if (password.length < PASSWORD_MIN) return { score: 1, label: "Too short" };
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return { score: 1, label: "Too common" };

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let score = 2;
  if (password.length >= 12) score += 1;
  if (classes >= 3) score += 1;
  if (new Set(password).size <= 3) score = 2;

  const capped = Math.min(score, 4) as 2 | 3 | 4;
  return { score: capped, label: capped === 2 ? "Fair" : capped === 3 ? "Good" : "Strong" };
}
