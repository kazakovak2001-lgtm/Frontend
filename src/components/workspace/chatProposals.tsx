import { useCallback, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import type { Project } from "@/types";
import {
  ChatProposal as ChatProposalType,
  parseCoPilotProposals as parseCoPilotProposalsCore,
  buildProposalPatch as buildProposalPatchCore,
} from "./chatProposalsCore";

export type ChatProposal = ChatProposalType;

function labelForField(section: ChatProposal["section"], field: string): string {
  const labels: Record<string, string> =
    section === "gameConcept"
      ? {
          vision: "Vision",
          gameplayLoop: "Gameplay loop",
          playerExperience: "Player experience",
          coreMechanics: "Core mechanics",
          designConstraints: "Design constraints",
        }
      : {
          worldTheme: "World theme",
          environmentType: "Environment type",
          mapStructure: "Map structure",
          mainLocations: "Main locations",
          atmosphere: "Atmosphere",
          constraints: "Constraints",
        };
  return labels[field] ?? field;
}

/**
 * A small hook that keeps the parsed proposals in memory and exposes the
 * approve/remove flow. The proposals survive tab switches (the strip is
 * force-mounted in `WorkspaceSidePanel`) and are cleared when the
 * conversation is cleared or a different project is opened.
 *
 * The user clicks "Suggest from chat" on a message and only then does the
 * parse happen, with a clear "these are the proposals I recognized" list
 * they can approve or dismiss. We do NOT auto-parse every assistant
 * reply: that would silently turn ordinary chat into a brief mutation.
 */
export function useCoPilotProposals(
  project: Project,
  onSave: (patch: Partial<Project>) => Promise<void>,
) {
  const [pending, setPending] = useState<ChatProposal[]>([]);
  const [busy, setBusy] = useState(false);

  const suggestFromText = useCallback(
    (text: string) => {
      setPending(parseCoPilotProposalsCore(text));
    },
    [],
  );

  const dismiss = useCallback((id: string) => {
    setPending((current) => current.filter((proposal) => proposal.id !== id));
  }, []);

  const approve = useCallback(
    async (proposal: ChatProposal) => {
      const patch = buildProposalPatchCore(project, proposal);
      if (!patch) {
        toast.error("Nothing to save: the proposal is empty.");
        return;
      }
      setBusy(true);
      try {
        await onSave(patch as Partial<Project>);
        toast.success("Proposal approved and saved to the brief.");
        setPending((current) =>
          current.filter((item) => item.id !== proposal.id),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? `Save failed: ${error.message}`
            : "Save failed",
        );
      } finally {
        setBusy(false);
      }
    },
    [project, onSave],
  );

  return { pending, suggestFromText, dismiss, approve, busy };
}

/**
 * Renders the strip above the chat input. `project` is passed so each
 * proposal is approved against the same `buildProposalPatch` boundary the
 * Define windows use (the backend remains the authority on which fields
 * exist on a section).
 */
export function ChatProposalStrip({
  proposals,
  busy,
  onApprove,
  onDismiss,
}: {
  proposals: ChatProposal[];
  busy: boolean;
  onApprove: (proposal: ChatProposal) => Promise<void>;
  onDismiss: (id: string) => void;
}) {
  if (proposals.length === 0) return null;

  return (
    <div
      data-workspace-proposals
      className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          Co-pilot proposals · {proposals.length}
        </p>
      </div>
      <ul className="space-y-2">
        {proposals.map((proposal) => (
          <li
            key={proposal.id}
            className="space-y-2 rounded-lg border border-border/60 bg-background/40 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <Badge variant="outline" className="mb-1">
                  {labelForField(proposal.section, proposal.field)}
                </Badge>
                <p className="text-xs text-muted-foreground">
                  {proposal.reason}
                </p>
                <p className="mt-1.5 break-words text-sm">
                  {Array.isArray(proposal.value)
                    ? proposal.value.length
                      ? proposal.value.join(", ")
                      : "— clear field —"
                    : proposal.value
                      ? proposal.value
                      : "— clear field —"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                aria-label="Dismiss proposal"
                disabled={busy}
                onClick={() => onDismiss(proposal.id)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void onApprove(proposal)}
              >
                {busy ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="mr-1 h-3.5 w-3.5" />
                )}
                {busy ? "Saving…" : "Approve & save"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}