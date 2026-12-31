import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Bookmark,
  CalendarCheck2,
  ChartNoAxesCombined,
  CircleHelp,
  Compass,
  FileText,
  Flag,
  Landmark,
  Layers,
  LayoutGrid,
  Menu,
  PieChart,
  Power,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { toast } from "sonner";
import { useHealth, useShutdown } from "@/ui/api/health.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { FinTrackMark } from "@/ui/components/FinTrackMark";
import { Button } from "@/ui/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { ShutdownScreen } from "@/ui/layout/ShutdownScreen";
import { cn } from "@/ui/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutGrid;
  end?: boolean;
}

const MAIN_NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/accounts", label: "Cuentas y Flujo", icon: Landmark },
  { to: "/portfolio", label: "Cartera", icon: PieChart },
  { to: "/transactions", label: "Transacciones", icon: ArrowLeftRight },
  { to: "/goals", label: "Objetivos", icon: Flag },
  { to: "/buckets", label: "Cubos", icon: Layers },
  { to: "/analysis", label: "Análisis", icon: ChartNoAxesCombined },
  { to: "/stress-test", label: "Test de estrés", icon: ShieldAlert },
  { to: "/retirement", label: "Plan de jubilación", icon: Compass },
  { to: "/watchlist", label: "Watchlist", icon: Bookmark },
  { to: "/reports", label: "Informes", icon: FileText },
];

function HealthIndicator({ enabled }: { enabled: boolean }) {
  const { data, isLoading, isError } = useHealth({ enabled });

  const isHealthy = !isLoading && !isError && data?.status === "ok";

  const dotClass = isLoading
    ? "bg-ink-muted animate-pulse"
    : isHealthy
      ? "bg-positive"
      : "bg-negative";

  const label = isLoading
    ? "Conectando..."
    : isHealthy && data !== undefined
      ? `Local · v${data.version}`
      : "API desconectada";

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 text-xs text-ink-muted"
      aria-live="polite"
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", dotClass)} />
      <span className="truncate">{label}</span>
    </div>
  );
}

interface SidebarContentProps {
  onNavigate?: () => void;
  onRequestShutdown: () => void;
  healthEnabled: boolean;
}

function SidebarContent({
  onNavigate,
  onRequestShutdown,
  healthEnabled,
}: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6 p-4">
        <Link
          to="/"
          {...(onNavigate !== undefined ? { onClick: onNavigate } : {})}
          className="flex items-center gap-2.5 px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-control"
        >
          <FinTrackMark />
          <span className="font-display text-lg font-bold tracking-tight text-ink-primary">
            FinTrack
          </span>
        </Link>

        <div>
          <Button asChild className="w-full justify-center">
            <Link
              to="/monthly-close"
              {...(onNavigate !== undefined ? { onClick: onNavigate } : {})}
            >
              <CalendarCheck2 className="h-4 w-4" />
              Cierre Mensual
            </Link>
          </Button>
        </div>

        <nav aria-label="Navegación principal" className="space-y-1">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end ?? false}
                {...(onNavigate !== undefined ? { onClick: onNavigate } : {})}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-control px-3 py-2 text-[13px] transition-colors duration-150",
                    isActive
                      ? "bg-brand-soft text-brand font-medium"
                      : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-border p-4 space-y-1.5">
        <NavLink
          to="/settings"
          {...(onNavigate !== undefined ? { onClick: onNavigate } : {})}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-control px-3 py-2 text-[13px] transition-colors duration-150",
              isActive
                ? "bg-brand-soft text-brand font-medium"
                : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
            )
          }
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Ajustes y Datos</span>
        </NavLink>
        <NavLink
          to="/help"
          {...(onNavigate !== undefined ? { onClick: onNavigate } : {})}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-control px-3 py-2 text-[13px] transition-colors duration-150",
              isActive
                ? "bg-brand-soft text-brand font-medium"
                : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
            )
          }
        >
          <CircleHelp className="h-4 w-4 shrink-0" />
          <span>Ayuda</span>
        </NavLink>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            onRequestShutdown();
          }}
          className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-[13px] text-ink-secondary transition-colors duration-150 hover:bg-negative/10 hover:text-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
        >
          <Power className="h-4 w-4 shrink-0" />
          <span>Apagar aplicación</span>
        </button>
        <HealthIndicator enabled={healthEnabled} />
      </div>
    </div>
  );
}

export interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const queryClient = useQueryClient();
  const shutdownMutation = useShutdown();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shutdownDialogOpen, setShutdownDialogOpen] = useState(false);
  const [isShutDown, setIsShutDown] = useState(false);

  async function handleConfirmShutdown() {
    try {
      await shutdownMutation.mutateAsync();
      await queryClient.cancelQueries();
      setShutdownDialogOpen(false);
      setIsShutDown(true);
    } catch {
      setShutdownDialogOpen(false);
      toast.info(
        "No se pudo conectar con el servidor local; es posible que la conexión ya esté cerrada.",
      );
    }
  }

  if (isShutDown) {
    return <ShutdownScreen />;
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink-primary">
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface lg:sticky lg:top-0 lg:h-screen">
        <SidebarContent
          onRequestShutdown={() => setShutdownDialogOpen(true)}
          healthEnabled={!isShutDown}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Abrir menú de navegación"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <FinTrackMark className="h-7 w-7" />
            <span className="font-display text-base font-bold text-ink-primary">
              FinTrack
            </span>
          </div>
          <Button asChild size="sm">
            <Link to="/monthly-close">Cierre Mensual</Link>
          </Button>
        </header>

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="w-[260px] p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Menú de navegación</SheetTitle>
            </SheetHeader>
            <SidebarContent
              onNavigate={() => setMobileMenuOpen(false)}
              onRequestShutdown={() => setShutdownDialogOpen(true)}
              healthEnabled={!isShutDown}
            />
          </SheetContent>
        </Sheet>

        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1200px] px-4 py-6 lg:p-8">
            {children}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={shutdownDialogOpen}
        onOpenChange={setShutdownDialogOpen}
        title="¿Apagar la aplicación?"
        description="El servidor local y la base de datos se cerrarán de forma segura."
        confirmLabel="Apagar"
        variant="destructive"
        isLoading={shutdownMutation.isPending}
        onConfirm={handleConfirmShutdown}
      />
    </div>
  );
}
