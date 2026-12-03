import { useState, type ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function AuthModeTabs({ active }: { active: "login" | "register" }) {
  const base =
    "flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium transition-colors";
  return (
    <div
      role="tablist"
      className="mb-6 flex gap-1 rounded-xl border border-border/60 bg-card/50 p-1"
    >
      <Link
        to="/login"
        role="tab"
        aria-selected={active === "login"}
        className={cn(
          base,
          active === "login"
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Log in
      </Link>
      <Link
        to="/register"
        role="tab"
        aria-selected={active === "register"}
        className={cn(
          base,
          active === "register"
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Create account
      </Link>
    </div>
  );
}

export function PasswordInput(
  props: Omit<ComponentProps<typeof Input>, "type">,
) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
