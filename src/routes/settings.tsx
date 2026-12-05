import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  User2,
  Bell,
  CreditCard,
  Palette,
  Shield,
  Trash2,
  Users,
  CheckCircle,
  Key,
  Copy,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { TeamSettings } from "@/components/settings/TeamSettings";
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
import { type SubscriptionStatus, type ApiKey } from "@/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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

function PlanCard({
  plan,
  priceId,
  isCurrent,
  onSelect,
}: {
  plan: "Free" | "Pro" | "Studio";
  priceId: string;
  isCurrent: boolean;
  onSelect: () => void;
}) {
  const planFeatures: Record<typeof plan, { limit: number; features: string[] }> = {
    Free: {
      limit: 0,
      features: ["basic_generation", "playtest"],
    },
    Pro: {
      limit: 5,
      features: ["basic_generation", "playtest", "repair", "knowledge", "studio_sync", "multi_agent", "domain_intelligence", "priority_queue"],
    },
    Studio: {
      limit: -1,
      features: ["all"],
    },
  };

  const features = planFeatures[plan];

  return (
    <div
      className={cn(
        "border rounded-lg p-4 transition-all",
        isCurrent
          ? "border-primary bg-primary/5"
          : "border-border/60 hover:shadow-md",
      )}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <h3 className="font-semibold flex items-center gap-2">
            {plan} {isCurrent && <CheckCircle className="h-4 w-4 text-primary" />}
          </h3>
          {isCurrent ? (
            <p className="text-sm text-muted-foreground">
              Your current plan
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {features.limit === -1 ? "Unlimited" : `Up to ${features.limit}`} custom agents
            </p>
          )}
        </div>
        {!isCurrent && (
          <Button
            size="sm"
            onClick={onSelect}
            variant={isCurrent ? "default" : "outline"}
          >
            Upgrade
          </Button>
        )}
      </div>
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
  const [deleting, setDeleting] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  // API Keys state
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loadingApiKeys, setLoadingApiKeys] = useState(false);
  const [generatingKey, setGeneratingKey] = useState(false);
  const [newKeyInfo, setNewKeyInfo] = useState<{ id: string; key: string } | null>(null);
  const [showNewKeyDialog, setShowNewKeyDialog] = useState(false);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);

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

  useEffect(() => {
    // Load subscription status
    setBillingLoading(true);
    backendApi.billing
      .getSubscriptionStatus()
      .then((status) => {
        setSubscriptionStatus(status);
        setBillingError(null);
      })
      .catch((error) => {
        // No subscription or billing not configured
        setSubscriptionStatus(null);
        setBillingError(null);
      })
      .finally(() => setBillingLoading(false));
  }, []);

  // Load API keys
  useEffect(() => {
    if (!user) return;
    setLoadingApiKeys(true);
    backendApi.apiKeys
      .list()
      .then(setApiKeys)
      .catch((error) => {
        console.warn("[settings] api keys load failed", error);
        setApiKeys([]);
      })
      .finally(() => setLoadingApiKeys(false));
  }, [user]);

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

  const handleUpgrade = async (planId: "pro" | "studio") => {
    try {
      const session = await backendApi.billing.createCheckoutSession(planId);
      window.location.href = session.url;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to start upgrade"
      );
    }
  };

  const handleManageBilling = async () => {
    try {
      const session = await backendApi.billing.createPortalSession();
      window.location.href = session.url;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to open billing portal"
      );
    }
  };

  const handleGenerateKey = async () => {
    if (!user) return;
    setGeneratingKey(true);
    setNewKeyInfo(null);
    try {
      const keyInfo = await backendApi.apiKeys.create({});
      setNewKeyInfo(keyInfo);
      toast.success("API key generated successfully", {
        description: "Store this key securely - it won't be shown again.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to generate API key"
      );
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    toast.success("Key copied to clipboard");
  };

  const handleDeleteKey = async (id: string, label?: string) => {
    if (!user) return;
    setDeletingKeyId(id);
    try {
      await backendApi.apiKeys.delete(id);
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
      toast.success(
        `API key${label ? ` "${label}"` : ""} revoked successfully`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to revoke API key"
      );
    } finally {
      setDeletingKeyId(null);
    }
  };

  const currentPlan: "Free" | "Pro" | "Studio" = user?.plan ?? "Free";

  return (
    <AppLayout>
      <PageHeader
        title="Settings"
        description="Manage your account, preferences and billing."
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
                  {currentPlan} plan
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

          {/* Team */}
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-semibold">Team collaboration</h3>
                <p className="text-sm text-muted-foreground">
                  Invite teammates, manage roles and share projects (Studio
                  plan).
                </p>
              </div>
            </div>
            <TeamSettings />
          </Card>

          {/* API Keys */}
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">API Keys</h3>
              </div>
              <Dialog open={showNewKeyDialog} onOpenChange={setShowNewKeyDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" disabled={generatingKey}>
                    {generatingKey ? (
                      <>
                        <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      "Generate new key"
                    )}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Generate API Key</DialogTitle>
                    <DialogDescription>
                      Create a new API key for programmatic access. Store this key
                      securely - you won't be able to see it again.
                    </DialogDescription>
                  </DialogHeader>
                  {newKeyInfo ? (
                    <div className="space-y-4">
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <Label htmlFor="new-key" className="text-xs text-muted-foreground mb-1">
                          API Key
                        </Label>
                        <div className="flex items-center gap-2">
                          <Input
                            id="new-key"
                            value={newKeyInfo.key}
                            readOnly
                            className="font-mono text-xs"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyKey(newKeyInfo.key)}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          <strong>Key ID:</strong> {newKeyInfo.id}
                        </p>
                      </div>
                      <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 p-3 rounded">
                        <AlertCircle className="inline h-4 w-4 mr-1" />
                        Save this key now - it won't be shown again.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-sm">
                        API keys provide programmatic access to Roblox AI Studio.
                        Use them to authenticate API requests instead of sessions.
                      </p>
                      <Button
                        onClick={handleGenerateKey}
                        className="w-full"
                      >
                        Generate API Key
                      </Button>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
            </div>

            <Separator className="bg-border/60" />

            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-3">
                Your API Keys
              </h4>

              {loadingApiKeys ? (
                <div className="flex items-center justify-center py-4">
                  <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading...</span>
                </div>
              ) : apiKeys.length === 0 ? (
                <div className="text-center py-6">
                  <Key className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    No API keys created yet
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Generate a key to start using the API
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {apiKeys.map((key) => (
                    <div
                      key={key.id}
                      className="p-3 rounded-md border border-border/60 bg-muted/20"
                    >
                      <div className="flex items-center justify-between">
                        <div className="space-y-1">
                          <p className="text-sm font-medium">
                            {key.label || "Unnamed key"}
                            {key.revokedAt && (
                              <span className="text-red-500 text-xs"> (Revoked)</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground font-mono">
                            {key.id}
                          </p>
                        </div>
                        {key.revokedAt ? null : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteKey(key.id, key.label)}
                            disabled={deletingKeyId === key.id}
                          >
                            {deletingKeyId === key.id ? (
                              <RefreshCw className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </section>

        {/* Right Column: Billing */}
        <section className="space-y-6">
          {/* Current Plan */}
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              <h3 className="font-semibold">Billing</h3>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">
                  Current plan: {currentPlan}
                </h4>
                <Badge
                  variant="outline"
                  className="border-primary/40 text-primary"
                >
                  {currentPlan}
                </Badge>
              </div>

              {subscriptionStatus && subscriptionStatus.status === "active" && (
                <>
                  <Separator className="bg-border/60" />
                  <div className="text-sm text-muted-foreground">
                    <p>Status: <CheckCircle className="inline h-4 w-4 text-green-500 mr-1" /> Active</p>
                    <p>
                      Renews on{' '}
                      {new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString()}
                    </p>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={handleManageBilling}
                      className="p-0"
                    >
                      Manage billing →
                    </Button>
                  </div>
                </>
              )}

              {currentPlan === "Free" && (
                <>
                  <Separator className="bg-border/60" />
                  <div>
                    <h4 className="text-sm font-medium mb-3">
                      Available upgrades
                    </h4>
                    <div className="space-y-3">
                      <PlanCard
                        plan="Pro"
                        priceId="price_pro"
                        isCurrent={false}
                        onSelect={() => handleUpgrade("pro")}
                      />
                      <PlanCard
                        plan="Studio"
                        priceId="price_studio"
                        isCurrent={false}
                        onSelect={() => handleUpgrade("studio")}
                      />
                    </div>
                  </div>
                </>
              )}

              {currentPlan !== "Free" && (
                <>
                  <Separator className="bg-border/60" />
                  <Button
                    variant="outline"
                    onClick={handleManageBilling}
                    disabled={billingLoading}
                  >
                    {billingLoading ? "Loading..." : "Manage subscription"}
                  </Button>
                </>
              )}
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
              This action is irreversible. All your projects, data, and API keys
              will be permanently deleted. To confirm, type "DELETE-MY-ACCOUNT"
              below.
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
                  await backendApi.users.delete(user.id, deleteConfirmCode);
                  toast.success("Account deleted successfully");
                  // Logout and redirect
                  window.location.href = "/login";
                } catch (error) {
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : "Account deletion failed"
                  );
                } finally {
                  setDeleting(false);
                  setConfirmDelete(false);
                  setDeleteConfirmCode("");
                }
              }}
              disabled={deleting || deleteConfirmCode !== "DELETE-MY-ACCOUNT"}
            >
              {deleting ? "Deleting..." : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}