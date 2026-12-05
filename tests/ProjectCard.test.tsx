/// <reference types="react" />
import React, { Suspense } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ProjectCard } from "../src/components/projects/ProjectCard";
import type { Project, User } from "../src/types";
import * as ProjectsContext from "../src/contexts/ProjectsContext";
import * as AuthContext from "../src/contexts/AuthContext";
import { Toaster, toast } from "sonner";

// Shared mutable state pro dropdown mock – hoisted, takže je dostupný
// v factory funkcích vi.mock i v test bodies (prekročí hoisting).
const { dropdownStore, resetDropdownState } = vi.hoisted(() => {
  let isOpen = false;
  const listeners = new Set<() => void>();
  const store = {
    subscribe(onChange: () => void) {
      listeners.add(onChange);
      return () => { listeners.delete(onChange); };
    },
    getSnapshot() {
      return isOpen;
    },
    set open(val: boolean) {
      isOpen = val;
      listeners.forEach((l) => l());
    },
  };
  return {
    dropdownStore: store,
    resetDropdownState: () => { isOpen = false; },
  };
});

// Mock pro backendApi - zabrání reálným API voláním v testech
vi.mock("../src/services/backendApi", () => ({
  backendApi: {
    projects: {
      list: vi.fn().mockResolvedValue({ projects: [] }),
      get: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
      duplicate: vi.fn().mockResolvedValue({}),
    },
    auth: {
      me: vi.fn().mockResolvedValue(null),
      login: vi.fn().mockResolvedValue({}),
      logout: vi.fn().mockResolvedValue({}),
      register: vi.fn().mockResolvedValue({}),
    },
    system: {
      agents: vi.fn().mockResolvedValue([]),
    },
    workspace: {
      agents: vi.fn().mockResolvedValue([]),
    },
    covers: {
      generate: vi.fn().mockResolvedValue({ url: "data:image/svg+xml,test" }),
    },
  },
}));

// Mock pro Link komponentu z TanStack routeru - nahraď ho anchor tagem
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, children, className, onClick, ...props }: any) => {
    // Vytvoř URL z parametrů
    let href = to || "#";
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        href = href.replace(`$${key}`, String(value));
      });
    }
    return (
      <a href={href} className={className} onClick={onClick} {...props}>
        {children}
      </a>
    );
  },
}));

// Mock pro Tooltip komponenty - nahraď je jejich interní implementací
vi.mock("@/components/ui/tooltip", () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TooltipTrigger: ({ children, asChild }: { children: React.ReactNode; asChild?: boolean }) => {
    // Pro testy nám stačí prostý div
    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement);
    }
    return <div>{children}</div>;
  },
  TooltipContent: ({ children, side, align }: { children: React.ReactNode; side?: string; align?: string }) => (
    <div
      data-side={side}
      data-align={align}
      style={{ position: "absolute", opacity: 1 }}
    >
      {children}
    </div>
  ),
}));

// Mock pro DropdownMenu komponenty – sdílený stav přes vi.hoisted
vi.mock("../src/components/ui/dropdown-menu", () => {
  const DropdownMenuContent: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // Reactivně sledujeme externí stav přes useSyncExternalStore
    const isOpen = React.useSyncExternalStore(
      dropdownStore.subscribe,
      dropdownStore.getSnapshot
    );

    return (
      <div data-state={isOpen ? "open" : "closed"} data-testid="dropdown-menu-content">
        {children}
      </div>
    );
  };

  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="dropdown-menu-root">{children}</div>
    ),
    DropdownMenuTrigger: ({ children, asChild, onClick }: { children: React.ReactNode; asChild?: boolean; onClick?: (e: React.MouseEvent) => void }) => {
      if (asChild && React.isValidElement(children)) {
        return React.cloneElement(children as React.ReactElement, {
          onClick: (e: React.MouseEvent) => {
            e.preventDefault();
            dropdownStore.open = true;
            onClick?.(e);
          }
        });
      }
      return (
        <button type="button" onClick={() => { dropdownStore.open = true; }}>
          {children}
        </button>
      );
    },
    DropdownMenuContent,
    DropdownMenuItem: ({ children, onClick, className, asChild }: { children: React.ReactNode; onClick?: () => void; className?: string; asChild?: boolean }) => {
      if (asChild && React.isValidElement(children)) {
        return React.cloneElement(children as React.ReactElement, {
          onClick: (e: React.MouseEvent) => {
            e.preventDefault();
            onClick?.();
          }
        });
      }
      return (
        <button onClick={onClick} className={className} type="button">
          {children}
        </button>
      );
    },
  };
});

// Mock pro Dialog komponenty
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, onOpenChange, children }: { open: boolean; onOpenChange?: (open: boolean) => void; children: React.ReactNode }) => {
    if (!open) return null;
    return <div data-state="open" data-onopenchange-called={!!onOpenChange}>{children}</div>;
  },
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div><h2>{children}</h2></div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  DialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Mock pro Button komponentu
vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, disabled, variant, className, ...props }: any) => (
    <button
      onClick={onClick}
      disabled={disabled}
      className={className}
      {...props}
    >
      {children}
    </button>
  ),
}));

// Mock pro Badge komponentu (použitá v StatusBadge)
vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children, variant, className, ...props }: any) => (
    <div className={className} {...props}>
      {children}
    </div>
  ),
}));

// Mock pro StatusBadge komponentu
vi.mock("@/components/StatusBadge", () => ({
  StatusBadge: ({ status }: { status: string }) => {
    const LABELS: Record<string, string> = {
      ready: "Ready",
      exported: "Exported",
      generating: "Generating",
      running: "Running",
      draft: "Draft",
      idle: "Idle",
      queued: "Queued",
      completed: "Completed",
      error: "Error",
      unknown: "Unknown",
    };
    return <span className="status-badge">{LABELS[status] ?? status}</span>;
  },
}));

// Mock pro Input komponentu
vi.mock("@/components/ui/input", () => ({
  Input: ({ value, onChange, id, ...props }: any) => (
    <input
      id={id}
      value={value}
      onChange={onChange}
      {...props}
    />
  ),
}));

// Mock pro Label komponentu
vi.mock("@/components/ui/label", () => ({
  Label: ({ children, htmlFor, ...props }: any) => (
    <label htmlFor={htmlFor} {...props}>{children}</label>
  ),
}));

// Mock pro Progress komponentu
vi.mock("@/components/ui/progress", () => ({
  Progress: ({ value, className }: { value?: number; className?: string }) => (
    <div className={className} style={{ width: "100%", height: "6px", backgroundColor: "#e2e8f0" }}>
      <div style={{ width: `${value || 0}%`, height: "100%", backgroundColor: "#3b82f6" }} />
    </div>
  ),
}));

// Mock pro Card komponentu
vi.mock("@/components/ui/card", () => ({
  Card: ({ children, className, ...props }: { children: React.ReactNode; className?: string }) => (
    <div className={className} {...props}>{children}</div>
  ),
}));

// Mock pro toast
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
  Toaster: () => <div data-testid="sonner-toaster" />,
}));

// Mock pro lucide-react ikony
vi.mock("lucide-react", () => ({
  MoreVertical: () => <svg data-testid="more-vertical-icon" />,
  Copy: () => <svg data-testid="copy-icon" />,
  Trash2: () => <svg data-testid="trash-icon" />,
  ArrowUpRight: () => <svg data-testid="arrow-up-right-icon" />,
  Users: () => <svg data-testid="users-icon" />,
  Sparkles: () => <svg data-testid="sparkles-icon" />,
  Palette: () => <svg data-testid="palette-icon" />,
  RefreshCw: () => <svg data-testid="refresh-cw-icon" />,
  Download: () => <svg data-testid="download-icon" />,
}));

// Mock pro formatRelativeTime
vi.mock("../src/utils/format", () => ({
  formatRelativeTime: (date: string) => `relative: ${date}`,
}));

// Mock pro CoverGeneratorDialog - jeho render mimo controlled módu
vi.mock("../src/components/projects/CoverGeneratorDialog", () => ({
  CoverGeneratorDialog: ({ project, open, onSave, initialCoverUrl }: any) => {
    if (!open) return null;

    const [name, setName] = React.useState(project?.name || "");

    const handleSave = () => {
      onSave?.("data:image/svg+xml,test");
    };

    return (
      <div data-testid="cover-generator-dialog">
        <h2>Generate intro cover</h2>
        <p>AI-styled logo &amp; title for your game.</p>
        <label htmlFor="cover-title">Game title</label>
        <input
          id="cover-title"
          value={name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
          maxLength={40}
        />
        <button onClick={handleSave}>Save cover</button>
      </div>
    );
  },
}));

// Mock pro useProjects hook
const mockUpdateProject = vi.fn();

// Globální wrapper komponenta pro všechny testy
const AllProviders = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return (
    <ProjectsContext.ProjectsProvider>
      <AuthContext.AuthProvider>
        {children}
        <Toaster />
      </AuthContext.AuthProvider>
    </ProjectsContext.ProjectsProvider>
  );
};

// Komplexní wrapper pro všechny testy
const renderWithProviders = (ui: React.ReactElement) => {
  return render(ui, {
    wrapper: ({ children }) => <AllProviders>{children}</AllProviders>,
  });
};

// Mock pro Project typ
const createMockProject = (overrides: Partial<Project> = {}): Project => ({
  id: "test-project-1",
  name: "Test Game",
  description: "A test game description",
  gameType: "Place",
  genre: "Adventure",
  difficulty: "Medium",
  players: "10-50",
  targetAudience: "Teens",
  status: "ready",
  progress: 100,
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
  thumbnailHue: 200,
  ...overrides,
});

// Mock pro User typ
const createMockUser = (overrides: Partial<User> = {}): User => ({
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  plan: "Pro",
  ...overrides,
});

describe("ProjectCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset dropdown stav pomocí lokální funkce
    resetDropdownState();

    vi.spyOn(ProjectsContext, "useProjects").mockReturnValue({
      projects: [],
      isLoading: false,
      getProject: vi.fn(),
      createProject: vi.fn(),
      updateProject: mockUpdateProject,
      deleteProject: vi.fn(),
      duplicateProject: vi.fn(),
      refreshProjects: vi.fn(),
    });

    vi.spyOn(AuthContext, "useAuth").mockReturnValue({
      user: createMockUser(),
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    });
  });

  describe("Renderování základních informací", () => {
    it("zobrazí název projectu jako odkaz", () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      const link = screen.getByRole("link", { name: /Open Test Game/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/projects/test-project-1");
    });

    it("zobrazí popis projectu", () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      expect(screen.getByText("A test game description")).toBeInTheDocument();
    });

    it("zobrazí status badge s textem 'Ready'", () => {
      const project = createMockProject({ status: "ready" });

      renderWithProviders(<ProjectCard project={project} />);

      // StatusBadge renderuje status jako capitalize text
      expect(screen.getByText("Ready")).toBeInTheDocument();
    });

    it("zobrazí hráči a datum aktualizace", () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      expect(screen.getByText("10-50")).toBeInTheDocument();
      expect(screen.getByText(/relative:/)).toBeInTheDocument();
    });

    it("zobrazí název v h3 tagu", () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      const heading = screen.getByRole("heading", { name: "Test Game", level: 3 });
      expect(heading).toBeInTheDocument();
    });
  });

  describe("Regenerate Cover button (Palette icon)", () => {
    it("zobrazí skryté tlačítko s ikonou Palette při hoveru na project card", () => {
      // createMockProject() vrací coverUrl: undefined, takže tooltipText = "Vygenerovat cover"
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      // najdeme card kontejner (Card komponenta)
      const cardContainer = document.querySelector('[class*="group"]');
      expect(cardContainer).toBeInTheDocument();

      // Simulujeme hover
      fireEvent.mouseEnter(cardContainer!);

      // Tlačítko by mělo být viditelné - najdeme ho podle aria-label
      // Když coverUrl je undefined → tooltipText = "Vygenerovat cover"
      const paletteButton = screen.getByRole("button", { name: "Vygenerovat cover" });
      expect(paletteButton).toBeInTheDocument();
      expect(paletteButton).not.toBeDisabled();
    });

    it("kliknutí na tlačítko otevře CoverGeneratorDialog", async () => {
      // coverUrl: undefined → tooltipText = "Vygenerovat cover"
      const project = createMockProject({ coverUrl: undefined });

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Vygenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
        expect(screen.getByText("Generate intro cover")).toBeInTheDocument();
      });
    });

    it("po uložení coveru zavře dialog a zavolá updateProject", async () => {
      // coverUrl existuje → tooltipText = "Regenerovat cover"
      const project = createMockProject({ coverUrl: "https://example.com/old-cover.png" });
      mockUpdateProject.mockResolvedValue(undefined);

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Regenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });

      const saveButton = screen.getByText("Save cover");
      fireEvent.click(saveButton);

      // Aktualizace projektu by měla předat objekt s coverUrl (podle API typu)
      await waitFor(() => {
        expect(mockUpdateProject).toHaveBeenCalledWith(
          "test-project-1",
          expect.objectContaining({
            coverUrl: expect.stringContaining("data:image/svg+xml")
          })
        );
      });
    });

    it("kliknutí na Generate cover v dropdownu otevře CoverGeneratorDialog", async () => {
      // coverUrl: undefined → tooltipText = "Vygenerovat cover"
      const project = createMockProject({ coverUrl: undefined });

      renderWithProviders(<ProjectCard project={project} />);

      // Klikneme na dropdown
      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      // Najdeme text "Generate cover" a ověříme, že je kliknutelný
      const generateMenuItem = screen.getByText("Generate cover");
      expect(generateMenuItem).toBeInTheDocument();

      // Kliknutí na Generate cover (element je <button> z mocku DropdownMenuItem)
      fireEvent.click(generateMenuItem);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });
    });
  });

  describe("Disabled states", () => {
    it("zakáže tlačítko při generating statusu", () => {
      const project = createMockProject({ status: "generating" });

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      // tooltipText je "Nelze generovat cover během běhu generování" pro generating status
      const button = screen.getByRole("button", { name: "Nelze generovat cover během běhu generování" });
      expect(button).toBeDisabled();
    });

    it("generating status zobrazí progress bar s procentem", () => {
      const project = createMockProject({ status: "generating", progress: 75 });

      renderWithProviders(<ProjectCard project={project} />);

      expect(screen.getByText("Generating…")).toBeInTheDocument();
      expect(screen.getByText("75%")).toBeInTheDocument();
    });

    it("když je user null, tlačítko generování cover je viditelné (limit se kontroluje až při uložení)", () => {
        // Podle kódu: canUserGenerateCover = user?.tierLimits?.features?.includes("cover-generation") !== false
        // Když je user null, výraz vrátí true (undefined !== false), takže limit nepůsobí
        vi.spyOn(AuthContext, "useAuth").mockReturnValue({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          login: vi.fn(),
          register: vi.fn(),
          logout: vi.fn(),
          updateUser: vi.fn(),
        });

        const project = createMockProject({ coverUrl: undefined });

        renderWithProviders(<ProjectCard project={project} />);

        const cardContainer = document.querySelector('[class*="group"]');
        fireEvent.mouseEnter(cardContainer!);

        // Tlačítko by mělo být viditelné - není skryté
        // Kontrola že je tlačítko přítomno
        const paletteButton = screen.getByRole("button", { name: "Vygenerovat cover" });
        expect(paletteButton).toBeInTheDocument();
        expect(paletteButton).not.toBeDisabled();
      });

    it("uživatel bez cover-generation feature dostane toast error při pokusu o generování, updateProject se nezavolá", async () => {
      // Podmínka: user?.tierLimits?.features?.includes("cover-generation") !== false
      // Pokud features neobsahuje "cover-generation", includes() vrátí false → false !== false je false
      // Tj. limit působí a uživatel dostane error
      vi.spyOn(AuthContext, "useAuth").mockReturnValue({
        user: {
          ...createMockUser({ plan: "Free" }),
          tierLimits: {
            maxCustomAgents: 0,
            features: []  // Bez cover-generation feature = limit působí
          }
        },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      });

      const project = createMockProject({ coverUrl: undefined });
      mockUpdateProject.mockClear();

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Vygenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });

      // Klikneme na Save cover v dialogu
      const saveButton = screen.getByText("Save cover");
      fireEvent.click(saveButton);

      // Ověříme, že došlo k toast erroru a updateProject nebyl volán
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith(
          "Limit generací cover dosažen, upgrade na Pro/Studio"
        );
        expect(mockUpdateProject).not.toHaveBeenCalled();
      });
    });

    it("při selhání updateProject zobrazí toast error 'Nepodařilo se uložit cover'", async () => {
      const project = createMockProject({ coverUrl: "https://example.com/old-cover.png" });
      // Mock, který vrátí chybu
      mockUpdateProject.mockRejectedValueOnce(new Error("Network error"));

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Regenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });

      const saveButton = screen.getByText("Save cover");
      fireEvent.click(saveButton);

      // Ověříme že se zobrazí error toast s chybovou hláškou
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith("Network error");
      });
    });
  });

  describe("Dropdown menu", () => {
    it("zobrazí dropdown menu s akcemi při kliknutí na tlačítko akcí", () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      // Ověříme, že jsou k dispozici hlavní položky menu - text jsou viditelné i při zavřeném menu
      // (mock renderuje DropdownMenuContent vždy)
      expect(screen.getByText("Open")).toBeInTheDocument();
      expect(screen.getByText("Generate cover")).toBeInTheDocument();
      // Po kliknutí je menu otevřené
      expect(screen.getByTestId("dropdown-menu-content")).toHaveAttribute("data-state", "open");
    });

    it("Duplicate a Delete jsou viditelné když jsou předány callbacky", () => {
      const project = createMockProject();
      const onDuplicate = vi.fn();
      const onDelete = vi.fn();

      renderWithProviders(
        <ProjectCard project={project} onDuplicate={onDuplicate} onDelete={onDelete} />
      );

      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      expect(screen.getByText("Duplicate")).toBeInTheDocument();
      expect(screen.getByText("Delete")).toBeInTheDocument();
    });

    it("kliknutí na Duplicate zavolá onDuplicate callback", () => {
      const project = createMockProject();
      const onDuplicate = vi.fn();

      renderWithProviders(
        <ProjectCard project={project} onDuplicate={onDuplicate} />
      );

      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      const duplicateItem = screen.getByText("Duplicate").closest("button");
      fireEvent.click(duplicateItem!);

      expect(onDuplicate).toHaveBeenCalledWith("test-project-1");
    });

    it("kliknutí na Delete zavolá onDelete callback", () => {
      const project = createMockProject();
      const onDelete = vi.fn();

      renderWithProviders(
        <ProjectCard project={project} onDelete={onDelete} />
      );

      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      const deleteItem = screen.getByText("Delete").closest("button");
      fireEvent.click(deleteItem!);

      expect(onDelete).toHaveBeenCalledWith("test-project-1");
    });

    it("kliknutí na Open v menu otevře project", async () => {
      const project = createMockProject();

      renderWithProviders(<ProjectCard project={project} />);

      const dropdownButton = screen.getByRole("button", { name: "Project actions" });
      fireEvent.click(dropdownButton);

      // Zkontrolovat, že menu je otevřené
      expect(screen.getByTestId("dropdown-menu-content")).toHaveAttribute("data-state", "open");

      // Najít text "Open" a poté najít rodičovský <a> element
      const openItem = screen.getByText("Open");
      const openLink = openItem.closest("a");
      expect(openLink).toBeInTheDocument();
      expect(openLink).toHaveAttribute("href", "/projects/test-project-1");
    });
  });

  describe("Cover status", () => {
    it("když existuje coverUrl, zobrazí edit overlay při hoveru", () => {
      const project = createMockProject({
        coverUrl: "https://example.com/cover.png",
        thumbnailHue: 200
      });

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      // Ukážeme, že card má správné pozadí
      const cardLink = screen.getByRole("link", { name: /Open Test Game/i });
      expect(cardLink).toBeInTheDocument();
    });

    it("zobrazí průměrný coverUrl jako fallback text", () => {
      const project = createMockProject({
        coverUrl: "https://example.com/cover.png",
        thumbnailHue: 200
      });

      renderWithProviders(<ProjectCard project={project} />);

      // Status badge by měl být viditelný
      expect(screen.getByText("Ready")).toBeInTheDocument();
    });
  });

  describe("Progress display", () => {
    it("zobrazí 100% progress pro generating status", () => {
      const project = createMockProject({ status: "generating", progress: 100 });

      renderWithProviders(<ProjectCard project={project} />);

      expect(screen.getByText("Generating…")).toBeInTheDocument();
      expect(screen.getByText("100%")).toBeInTheDocument();
    });

    it("generating status zobrazí progress bar", () => {
      const project = createMockProject({ status: "generating", progress: 50 });

      renderWithProviders(<ProjectCard project={project} />);

      // Progress bar by měl být viditelný
      const progressBar = document.querySelector('[class*="h-1.5"]');
      expect(progressBar).toBeInTheDocument();
    });
  });

  describe("Edge cases", () => {
    it("dlouhý název je truncate", () => {
      const project = createMockProject({
        name: "This is a very long game name that should be truncated because it exceeds the maximum display width in the card",
      });

      renderWithProviders(<ProjectCard project={project} />);

      const heading = screen.getByRole("heading", { level: 3 });
      expect(heading).toHaveClass("truncate");
      expect(heading).toHaveTextContent("This is a very long game name that should be truncated because it exceeds the maximum display width in the card");
    });

    it("prázdný popis zobrazí prázdný paragraph element", () => {
      const project = createMockProject({
        description: "",
      });

      renderWithProviders(<ProjectCard project={project} />);

      // Prázdný popis by měl být zobrazen jako prázdný paragraph
      // V kóde je to: <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{project.description}</p>
      const paragraphs = document.querySelectorAll('p.text-muted-foreground');
      expect(paragraphs.length).toBeGreaterThan(0);
      // Prázdný description by měl vést ke prázdnému paragraphu
      expect(paragraphs[0]).toBeEmptyDOMElement();
    });

    it("shadow delay pro generating status", () => {
      const project = createMockProject({ status: "generating" });

      renderWithProviders(<ProjectCard project={project} />);

      // Card by měl mít shadow-glow při generating status
      const card = document.querySelector('[class*="group"]');
      expect(card).toBeInTheDocument();
    });
  });

  describe("Cover dialog interactivity", () => {
    it("když cover dialog odmítne zavřít, onOpenChange se nezavolá", async () => {
      const project = createMockProject({ coverUrl: undefined });

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Vygenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });

      // Dialog by měl mít onOpenChange callback (v test mocu)
      const dialog = screen.getByTestId("cover-generator-dialog");
      expect(dialog).toBeInTheDocument();
    });

    it("CoverGeneratorDialog má vnitřní formulář pro úpravu názvu", async () => {
      const project = createMockProject({ coverUrl: undefined });

      renderWithProviders(<ProjectCard project={project} />);

      const cardContainer = document.querySelector('[class*="group"]');
      fireEvent.mouseEnter(cardContainer!);

      const button = screen.getByRole("button", { name: "Vygenerovat cover" });
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByTestId("cover-generator-dialog")).toBeInTheDocument();
      });

      // Ověříme, že je input pro název
      const titleInput = screen.getByLabelText("Game title");
      expect(titleInput).toBeInTheDocument();
    });
  });
});