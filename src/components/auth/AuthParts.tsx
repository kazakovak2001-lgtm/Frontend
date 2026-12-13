import { useState, type ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ProjectAuthSearch } from "@/lib/projectDraftSearch";

export function AuthModeTabs({
  active,
  search,
}: {
  active: "login" | "register";
  search: ProjectAuthSearch;
}) {
  const base =
    "flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium transition-colors";
  return (
    <nav
      aria-label="Authentication"
      className="mb-6 flex gap-1 rounded-xl border border-border/60 bg-card/50 p-1"
    >
      <Link
        to="/login"
        search={search}
        aria-current={active === "login" ? "page" : undefined}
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
        search={search}
        aria-current={active === "register" ? "page" : undefined}
        className={cn(
          base,
          active === "register"
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Create account
      </Link>
    </nav>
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
