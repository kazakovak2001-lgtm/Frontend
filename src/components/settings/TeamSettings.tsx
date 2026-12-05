import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  UserPlus,
  Mail,
  X,
  Shield,
  Users,
  LogOut,
  Trash2,
  UserRound,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { backendApi } from "@/services/backendApi";
import { toast } from "sonner";
import { initials } from "@/utils/format";
import type { Team, TeamMember, TeamInvitation, TeamRole, User } from "@/types";

interface CurrentTeam {
  team: Team | null;
  membership: TeamMember | null;
}

export function TeamSettings() {
  const { user, updateUser } = useAuth();
  const [team, setTeam] = useState<CurrentTeam>({
    team: null,
    membership: null,
  });
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("member");
  const [inviting, setInviting] = useState(false);
  const [saving, setSaving] = useState(false);

  const isOwner = team.membership?.role === "owner";
  const isAdmin = team.membership?.role === "admin" || isOwner;
  const canManage = isOwner || isAdmin;

  const loadTeam = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const current = await backendApi.team.getCurrent();
      setTeam(current);
      if (current.team) {
        const [membersData, invitationsData] = await Promise.all([
          backendApi.team.members(current.team.id),
          backendApi.team.invitations(current.team.id),
        ]);
        setMembers(membersData);
        setInvitations(invitationsData);
      }
    } catch (error) {
      console.warn("[TeamSettings] failed to load team", error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleInvite = async () => {
    if (!team.team || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      const invitation = await backendApi.team.invite(team.team.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInvitations((prev) => [...prev, invitation]);
      setInviteEmail("");
      toast.success("Pozvánka odeslána");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nepodařilo se odeslat pozvánku",
      );
    } finally {
      setInviting(false);
    }
  };

  const handleCancelInvitation = async (invitationId: string) => {
    if (!team.team) return;
    try {
      await backendApi.team.cancelInvitation(team.team.id, invitationId);
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
      toast.success("Pozvánka zrušena");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nepodařilo se zrušit pozvánku",
      );
    }
  };

  const handleUpdateRole = async (userId: string, newRole: TeamRole) => {
    if (!team.team) return;
    try {
      const updated = await backendApi.team.updateMemberRole(
        team.team.id,
        userId,
        newRole,
      );
      setMembers((prev) =>
        prev.map((m) => (m.userId === userId ? updated : m)),
      );
      toast.success("Role aktualizována");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nepodařilo se aktualizovat roli",
      );
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!team.team) return;
    if (!confirm("Opravdu chcete odstranit tohoto člena z týmu?")) return;
    try {
      await backendApi.team.removeMember(team.team.id, userId);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
      toast.success("Člen odstraněn");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nepodařilo se odstranit člena",
      );
    }
  };

  const handleLeaveTeam = async () => {
    if (!team.team || !user) return;
    if (!confirm("Opravdu chcete opustit tento tým?")) return;
    try {
      await backendApi.team.leaveTeam(team.team.id);
      toast.success("Opustil jste tým");
      updateUser({ ...user, teamId: undefined, teamRole: undefined });
      setTeam({ team: null, membership: null });
      setMembers([]);
      setInvitations([]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Nepodařilo se opustit tým",
      );
    }
  };

  const handleDeleteTeam = async () => {
    if (!team.team || !user) return;
    if (!confirm("Tato akce je nevratná. Opravdu chcete smazat celý tým?"))
      return;
    try {
      await backendApi.team.deleteTeam(team.team.id);
      toast.success("Tým smazán");
      updateUser({ ...user, teamId: undefined, teamRole: undefined });
      setTeam({ team: null, membership: null });
      setMembers([]);
      setInvitations([]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Nepodařilo se smazat tým",
      );
    }
  };

  const handleCreateTeam = async (name: string, description?: string) => {
    if (!name.trim() || !user) return;
    setSaving(true);
    try {
      const newTeam = await backendApi.team.create({
        name: name.trim(),
        description,
      });
      await loadTeam();
      updateUser({ ...user, teamId: newTeam.id, teamRole: "owner" });
      toast.success("Tým vytvořen");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Nepodařilo se vytvořit tým",
      );
    } finally {
      setSaving(false);
    }
  };

  const roleOptions: { value: TeamRole; label: string; description: string }[] =
    [
      {
        value: "owner",
        label: "Vlastník",
        description: "Plná kontrola nad týmem, fakturací a nastavením",
      },
      {
        value: "admin",
        label: "Admin",
        description: "Spravuje členy, projekty a nastavení týmu",
      },
      {
        value: "member",
        label: "Člen",
        description: "Vytváří a upravuje projekty, vidí týmové aktivity",
      },
      {
        value: "viewer",
        label: "Pozorovatel",
        description: "Jen pro čtení - vidí projekty a aktivitu týmu",
      },
    ];

  const getRoleBadge = (role: TeamRole) => {
    const variants: Record<
      TeamRole,
      "default" | "secondary" | "outline" | "destructive"
    > = {
      owner: "default",
      admin: "secondary",
      member: "outline",
      viewer: "outline",
    };
    const label = roleOptions.find((r) => r.value === role)?.label ?? role;
    return <Badge variant={variants[role]}>{label}</Badge>;
  };

  if (!user) return null;

  if (loading) {
    return (
      <Card className="border-border/60 bg-card/50 p-6">
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </Card>
    );
  }

  if (!team.team) {
    return (
      <Card className="border-border/60 bg-card/50 p-6">
        <div className="text-center py-8">
          <Shield className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <h3 className="mt-4 text-lg font-semibold">Nemáte tým</h3>
          <p className="mt-2 text-sm text-muted-foreground max-w-md mx-auto">
            Vytvořte tým a pozvěte spolupráce, abyste mohli sdílet projekty a
            spolupracovat v reálném čase. Team collaboration je součástí Studio
            plánu ($99/měsíc).
          </p>
          <Dialog>
            <DialogTrigger asChild>
              <Button
                className="mt-6 bg-gradient-primary text-primary-foreground shadow-glow"
                disabled={saving}
              >
                <Plus className="mr-2 h-4 w-4" /> Vytvořit tým
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Vytvořit nový tým</DialogTitle>
                <DialogDescription>
                  Zadejte název a volitelný popis týmu. Budete automaticky
                  nastaven jako vlastník.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-1.5">
                  <Label htmlFor="team-name">Název týmu</Label>
                  <Input
                    id="team-name"
                    placeholder="Např. Moje Studio"
                    onKeyDown={(e) =>
                      e.key === "Enter" &&
                      handleCreateTeam((e.target as HTMLInputElement).value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="team-desc">Popis (volitelné)</Label>
                  <Input
                    id="team-desc"
                    placeholder="Popis vašeho týmu a zaměření"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => {}}>
                  Zrušit
                </Button>
                <Button
                  className="bg-gradient-primary text-primary-foreground shadow-glow"
                  onClick={() => {
                    const nameInput = document.getElementById(
                      "team-name",
                    ) as HTMLInputElement;
                    const descInput = document.getElementById(
                      "team-desc",
                    ) as HTMLInputElement;
                    void handleCreateTeam(nameInput.value, descInput.value);
                  }}
                  disabled={saving}
                >
                  {saving ? "Vytváření..." : "Vytvořit tým"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Team Header */}
      <Card className="border-border/60 bg-card/50 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-xl bg-gradient-primary flex items-center justify-center">
              <Shield className="h-8 w-8 text-primary-foreground" />
            </div>
            <div>
              <h3 className="text-xl font-semibold">{team.team.name}</h3>
              <p className="text-sm text-muted-foreground">{team.team.slug}</p>
              {team.team.description && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {team.team.description}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="border-primary/40 text-primary">
              {team.team.plan} plan
            </Badge>
            {isOwner && (
              <Button variant="outline" size="sm" onClick={handleDeleteTeam}>
                <Trash2 className="mr-2 h-4 w-4" /> Smazat tým
              </Button>
            )}
            {!isOwner && (
              <Button variant="outline" size="sm" onClick={handleLeaveTeam}>
                <LogOut className="mr-2 h-4 w-4" /> Opustit tým
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Members */}
      <Card className="border-border/60 bg-card/50 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <UserRound className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">Členové ({members.length})</h3>
          </div>
          {canManage && (
            <Dialog>
              <DialogTrigger asChild>
                <Button className="bg-gradient-primary text-primary-foreground shadow-glow">
                  <UserPlus className="mr-2 h-4 w-4" /> Pozvat člena
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Pozvat nového člena</DialogTitle>
                  <DialogDescription>
                    Zadejte e-mailovou adresu a zvolte roli. Pozvaný obdrží
                    e-mail s pozvánkou.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-email">E-mail</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="kolaborant@example.com"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-role">Role</Label>
                    <Select
                      value={inviteRole}
                      onValueChange={(v) => setInviteRole(v as TeamRole)}
                    >
                      <SelectTrigger id="invite-role">
                        <SelectValue placeholder="Vybrat roli" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleOptions.map((role) => (
                          <SelectItem key={role.value} value={role.value}>
                            <div className="flex flex-col">
                              <span className="font-medium">{role.label}</span>
                              <span className="text-xs text-muted-foreground">
                                {role.description}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setInviteEmail("")}>
                    Zrušit
                  </Button>
                  <Button
                    className="bg-gradient-primary text-primary-foreground shadow-glow"
                    onClick={handleInvite}
                    disabled={inviting || !inviteEmail.trim()}
                  >
                    {inviting ? "Odesílání..." : "Odeslat pozvánku"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {members.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-4">
            Žádní členové
          </p>
        ) : (
          <div className="space-y-3">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 rounded-lg border border-border/60 bg-background/50"
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-gradient-primary text-primary-foreground">
                      {initials(member.user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium">{member.user.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.user.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {getRoleBadge(member.role)}
                    {member.userId === user.id && (
                      <Badge
                        variant="outline"
                        className="bg-primary/10 text-primary"
                      >
                        Vy
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {canManage &&
                    member.userId !== user.id &&
                    member.role !== "owner" && (
                      <>
                        <Select
                          value={member.role}
                          onValueChange={(r: TeamRole) =>
                            void handleUpdateRole(member.userId, r)
                          }
                        >
                          <SelectTrigger
                            className="w-36"
                            aria-label={`Role uživatele ${member.user.name}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {roleOptions
                              .filter((r) => r.value !== "owner")
                              .map((role) => (
                                <SelectItem key={role.value} value={role.value}>
                                  {role.label}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => void handleRemoveMember(member.userId)}
                          aria-label={`Odstranit člena ${member.user.name}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <Card className="border-border/60 bg-card/50 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Mail className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">
              Čekající pozvánky ({invitations.length})
            </h3>
          </div>
          <div className="space-y-3">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex items-center justify-between p-3 rounded-lg border border-amber-200/40 bg-amber-50/50"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center">
                    <Mail className="h-5 w-5 text-amber-600" />
                  </div>
                  <div>
                    <p className="font-medium">{invitation.email}</p>
                    <p className="text-xs text-muted-foreground">
                      Pozváno{" "}
                      {new Date(invitation.invitedAt).toLocaleDateString(
                        "cs-CZ",
                      )}{" "}
                      · expirace{" "}
                      {new Date(invitation.expiresAt).toLocaleDateString(
                        "cs-CZ",
                      )}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="border-amber-400/40 text-amber-700"
                  >
                    {invitation.status}
                  </Badge>
                  {getRoleBadge(invitation.role)}
                </div>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => handleCancelInvitation(invitation.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Role Legend */}
      <Card className="border-border/60 bg-card/50 p-6">
        <h3 className="font-semibold mb-4">Role v týmu</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {roleOptions.map((role) => (
            <div
              key={role.value}
              className="p-4 rounded-lg border border-border/60 bg-background/50"
            >
              <div className="flex items-center gap-2 mb-2">
                <Badge
                  variant={
                    role.value === "owner"
                      ? "default"
                      : role.value === "admin"
                        ? "secondary"
                        : "outline"
                  }
                >
                  {role.label}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {role.description}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
