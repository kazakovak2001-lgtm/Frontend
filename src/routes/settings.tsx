import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  User2,
  Bell,
  CreditCard,
  Palette,
  Lock,
  Shield,
  Trash2,
} from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { initials } from "@/utils/format";
import { toast } from "sonner";
import { backendApi } from "@/services/backendApi";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — Roblox AI Studio" }] }),
  component: SettingsPage,
});

function SettingRow({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{desc}</p>
      </div>
      {children}
    </div>
  );
}

function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [notif, setNotif] = useState({
    product: true,
    generation: true,
    marketing: false,
  });
  const [darkMode, setDarkMode] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmCode, setDeleteConfirmCode] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    backendApi.users
      .preferences(user.id)
      .then((preferences) => {
        setNotif(preferences.notifications);
        setDarkMode(preferences.appearance === "dark");
      })
      .catch((error) =>
        console.warn("[settings] preference load failed", error),
      );
  }, [user]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const next = await backendApi.users.update(user.id, { name, email });
      updateUser(next);
      toast.success("Profile saved.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Profile save failed",
      );
    } finally {
      setSaving(false);
    }
  };

  const savePreferences = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await backendApi.users.savePreferences(user.id, {
        appearance: darkMode ? "dark" : "system",
        notifications: notif,
      });
      toast.success("Preferences saved.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Preference save failed",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Settings"
        description="Manage your account, preferences and integrations."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* Left Column: Profile + Preferences */}
        <section className="space-y-6">
          {/* Profile */}
          <Card className="space-y-6 border-border/60 bg-card/50 p-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="bg-gradient-primary text-lg text-primary-foreground">
                  {initials(name || "User")}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-semibold">{name || "Your name"}</p>
                <Badge
                  variant="outline"
                  className="mt-1 border-primary/40 text-primary"
                >
                  {user?.plan ?? "Free"} plan
                </Badge>
              </div>
            </div>
            <Separator className="bg-border/60" />
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <Button
              disabled={saving || !name.trim() || !email.trim()}
              className="bg-gradient-primary text-primary-foreground shadow-glow"
              onClick={() => void saveProfile()}
            >
              Save changes
            </Button>
          </Card>

          {/* Preferences */}
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <h3 className="font-semibold">Preferences</h3>
            </div>
            <SettingRow
              title="Dark mode"
              desc="Roblox AI Studio is optimized for dark mode."
            >
              <Switch checked={darkMode} onCheckedChange={setDarkMode} />
            </SettingRow>
            <Separator className="bg-border/60" />
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Bell className="h-4 w-4" /> Notifications
            </div>
            {[
              {
                key: "product",
                label: "Product updates",
                desc: "News about new features and releases.",
              },
              {
                key: "generation",
                label: "Generation alerts",
                desc: "Get notified when a project finishes generating.",
              },
              {
                key: "marketing",
                label: "Marketing emails",
                desc: "Tips, offers and community highlights.",
              },
            ].map((row, i, arr) => (
              <div key={row.key}>
                <SettingRow title={row.label} desc={row.desc}>
                  <Switch
                    checked={notif[row.key as keyof typeof notif]}
                    onCheckedChange={(v) =>
                      setNotif((p) => ({ ...p, [row.key]: v }))
                    }
                  />
                </SettingRow>
                {i < arr.length - 1 && (
                  <Separator className="mt-5 bg-border/60" />
                )}
              </div>
            ))}
            <Button disabled={saving} onClick={() => void savePreferences()}>
              Save preferences
            </Button>
          </Card>
        </section>

        {/* Right Column: Integrations & Billing */}
        <section className="space-y-6">
          {/* Integrations & Billing */}
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              <h3 className="font-semibold">Integrations &amp; Billing</h3>
            </div>
            <SettingRow
              title="API keys"
              desc="Public API is in development; key generation is not enabled."
            >
              <Badge
                variant="outline"
                className="border-warning/40 text-warning"
              >
                Not configured
              </Badge>
            </SettingRow>
            <Separator className="bg-border/60" />
            <SettingRow
              title="Current plan"
              desc={`You are on the ${user?.plan ?? "Free"} plan.`}
            >
              <Badge
                variant="outline"
                className="border-primary/40 text-primary"
              >
                {user?.plan ?? "Free"}
              </Badge>
            </SettingRow>
            <Separator className="bg-border/60" />
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
              <Lock className="h-4 w-4" /> Billing provider is not configured in
              the backend.
            </div>
          </Card>

          {/* Danger Zone */}
          <Card className="space-y-4 border-destructive/30 bg-destructive/5 p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-destructive" />
              <h3 className="font-semibold text-destructive">Danger Zone</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Irreversible actions. Proceed with caution.
            </p>
            <Button
              variant="destructive"
              className="border-destructive/40 hover:bg-destructive/10"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete account
            </Button>
          </Card>
        </section>
      </div>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This action is irreversible. Your account, sign-in credentials,
              sessions, and API keys will be permanently deleted. Projects you
              created are not deleted by this action. To confirm, type
              "DELETE-MY-ACCOUNT" below.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="delete-confirm" className="text-sm">
                Confirmation code
              </Label>
              <Input
                id="delete-confirm"
                type="text"
                value={deleteConfirmCode}
                onChange={(e) => setDeleteConfirmCode(e.target.value)}
                placeholder="Type DELETE-MY-ACCOUNT"
                disabled={deleting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="delete-password" className="text-sm">
                Current password
              </Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                disabled={deleting}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!user) return;
                if (deleteConfirmCode !== "DELETE-MY-ACCOUNT") {
                  toast.error("Please type DELETE-MY-ACCOUNT to confirm");
                  return;
                }
                setDeleting(true);
                try {
                  await backendApi.users.delete(
                    user.id,
                    deleteConfirmCode,
                    deletePassword,
                  );
                  toast.success("Account deleted successfully");
                  // Logout and redirect
                  window.location.href = "/login";
                } catch (error) {
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : "Account deletion failed",
                  );
                } finally {
                  setDeleting(false);
                  setConfirmDelete(false);
                  setDeleteConfirmCode("");
                  setDeletePassword("");
                }
              }}
              disabled={
                deleting ||
                deleteConfirmCode !== "DELETE-MY-ACCOUNT" ||
                deletePassword === ""
              }
            >
              {deleting ? "Deleting..." : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
