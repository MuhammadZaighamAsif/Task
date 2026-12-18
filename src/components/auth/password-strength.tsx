import { passwordStrength } from "@/lib/auth/schemas";
import { cn } from "@/lib/utils";

/** Four-segment strength hint. Purely advisory; the server enforces the real rules. */
export function PasswordStrengthHint({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              i <= score ? (score <= 1 ? "bg-destructive" : "bg-foreground/70") : "bg-border",
            )}
          />
        ))}
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {label ? `Password strength: ${label}. ` : ""}Use at least 8 characters.
      </p>
    </div>
  );
}
