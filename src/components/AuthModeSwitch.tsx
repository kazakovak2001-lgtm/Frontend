import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function AuthModeSwitch({ active }: { active: "login" | "register" }) {
  const items = [
    { to: "/login", key: "login", label: "Log in" },
    { to: "/register", key: "register", label: "Create account" },
  ] as const;

  return (
    <nav
      aria-label="Authentication mode"
      className="mb-6 grid grid-cols-2 rounded-xl border border-border/60 bg-card/50 p-1"
    >
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          aria-current={active === item.key ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-center text-sm font-medium transition-colors",
            active === item.key
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
