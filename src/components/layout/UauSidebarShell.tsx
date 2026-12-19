import { PropsWithChildren, useEffect, useMemo, useState } from "react";
import { normalizeAvatarUrl } from "@/lib/avatar-url";
import {
  CalendarDays, ChevronDown, CircleHelp, FileSpreadsheet, Receipt, Target, TrendingUp, Trophy,
  Users, PanelLeftClose, ArrowRightLeft, House, ListChecks, Sun, ChartPie, Wallet, Handshake, Instagram, SlidersHorizontal, Images, Rocket } from
  "lucide-react";
import { toast } from "sonner";
import { useAppSettings } from "@/features/data/queries";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRealtimeSyncAll } from "@/hooks/use-realtime-sync";
import { useNotificationSound } from "@/hooks/use-notification-sound";
import { useOnlinePresence } from "@/hooks/use-online-presence";
import { useTeamActivity } from "@/hooks/use-team-activity";
import { useTaskViewersPresence } from "@/hooks/use-task-viewers";
import { TopBar } from "@/components/layout/TopBar";
import { OfflineBanner } from "@/components/layout/OfflineBanner";
import { TopAnnouncementBanner } from "@/components/layout/TopAnnouncementBanner";
import { SandboxBanner } from "./SandboxBanner";
import { GlobalUploadTray } from "@/components/layout/GlobalUploadTray";
import { ElementHighlightWatcher } from "@/components/layout/ElementHighlightWatcher";
import { EditProfileDialog } from "@/features/meu-painel/components/EditProfileDialog";
import { usePmTasks } from "@/features/gestao/hooks/use-pm-data";
import type { PmTask } from "@/features/gestao/pm-types";
import { PmTaskDetailDialog } from "@/features/gestao/components/PmTaskDetailDialog";
import { openTaskInCalendario } from "@/features/calendario/open-in-calendario";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger } from
"@/components/ui/sidebar";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger } from
"@/components/ui/collapsible";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

export type MainTab =
"meu_painel" |
"visao_geral_projetos" |
"tarefas" |
"agenda_gestao" |
"pauta_pessoas" |
"calendario_publicacao" |
"cronograma" |
"gestao_por_cliente" |
"gestao_montagem_pauta" |
"fluxos" |
"visao_do_dia" |
"magic2" |
"desempenho" |
"recompensas" |
"financeiro" |
"metas" |
"fin_clientes" |
"fin_receitas_despesas" |
"fin_despesas_detalhadas" |
"fin_lancamentos" |
"conversas" |
"comercial" |
"instagram_automacoes" |
"fotos" |
"resultados" |
"clientes" |
"onboarding" |
"ajuda" |
"configuracoes";

type NavGroup = {
  key: string;
  label: string;
  icon: React.ComponentType<any>;
  children: {key: MainTab;label: string;icon: React.ComponentType<any>;adminOnly?: boolean;}[];
  adminOnly?: boolean;
  landingTab?: MainTab;
};

type NavSingle = {
  key: MainTab;
  label: string;
  icon: React.ComponentType<any>;
  adminOnly?: boolean;
};

type NavEntry = NavGroup | NavSingle;
function isGroup(e: NavEntry): e is NavGroup {return "children" in e;}

// Sidebar icons: thin strokes, and each one has its own small motion on hover / press (see .nav-icon in index.css)
const NAV_ANIM: Record<string, string> = {
  meu_painel: "pop", agenda_gestao: "wiggle", pauta_pessoas: "tick", clientes: "pop", visao_do_dia: "blink",
  magic2: "pulse", desempenho: "bounce", visao_geral_projetos: "spin", financeiro_group: "flip", comercial: "shake",
  ajuda: "sway", configuracoes: "spin",
};
function NavIcon({ icon: Icon, name, className }: { icon: React.ComponentType<any>; name?: string; className?: string }) {
  return <Icon strokeWidth={1.5} className={cn("nav-icon h-5 w-5 shrink-0", className)} data-anim={(name && NAV_ANIM[name]) || "pop"} />;
}

const NAV: NavEntry[] = [
{ key: "meu_painel", label: "Meu Painel", icon: House },

{ key: "agenda_gestao", label: "Agenda", icon: CalendarDays },
{ key: "pauta_pessoas", label: "Pauta", icon: ListChecks },
{ key: "clientes", label: "Clientes", icon: Users },
{ key: "onboarding", label: "Onboarding", icon: Rocket },
{ key: "visao_do_dia", label: "Visão do Dia", icon: Sun },
{ key: "magic2", label: "Magic Number", icon: Target },
{ key: "desempenho", label: "The Best", icon: Trophy },
{ key: "visao_geral_projetos", label: "Painel de Squads", icon: ChartPie },
{
  key: "financeiro_group",
  label: "Financeiro",
  icon: Wallet,
  adminOnly: true,
  landingTab: "financeiro",
  children: [
  { key: "fin_receitas_despesas", label: "Receitas & Despesas", icon: Receipt },
  { key: "fin_despesas_detalhadas", label: "Despesas Detalhadas", icon: FileSpreadsheet },
  { key: "fin_lancamentos", label: "Lançamentos", icon: ArrowRightLeft },
  { key: "metas", label: "Metas", icon: TrendingUp }]
},
  { key: "fotos", label: "Fotos", icon: Images },
  { key: "comercial", label: "Comercial", icon: Handshake, adminOnly: true },
  { key: "instagram_automacoes", label: "UauChat", icon: Instagram, adminOnly: true },
  { key: "ajuda", label: "Ajuda", icon: CircleHelp }];



export function UauSidebarShell({
  children,
  tab,
  onTabChange,
  isAdmin,
  canSeeFinanceiro,
  canSeeComercial,




}: PropsWithChildren<{
  tab: MainTab;
  onTabChange: (t: MainTab) => void;
  isAdmin?: boolean;
  // Financeiro/Comercial são as duas únicas entradas de nav hoje ligadas à tela de
  // Permissões (Configurações → Permissões) em vez de fixas em isAdmin — quando omitidas,
  // caem de volta pro comportamento antigo (admin-only).
  canSeeFinanceiro?: boolean;
  canSeeComercial?: boolean;
}>) {
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [notifTaskId, setNotifTaskId] = useState<string | null>(null);
  const appSettingsQ = useAppSettings();
  const workspaceName = appSettingsQ.data?.workspace_name?.trim() || "Uau Digital";
  const slogan = appSettingsQ.data?.slogan?.trim() || "";
  const magicLabel = appSettingsQ.data?.magic_number_label ?? "Magic Number";

  useRealtimeSyncAll();
  useNotificationSound();
  useOnlinePresence();
  useTeamActivity();
  useTaskViewersPresence();

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { taskId?: string } | undefined;
      if (detail?.taskId) setNotifTaskId(detail.taskId);
    };
    window.addEventListener("uau:open-task", handler);
    return () => window.removeEventListener("uau:open-task", handler);
  }, []);

  // Which groups are open
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    // Open the group that contains the current tab by default
    const initial: Record<string, boolean> = {};
    NAV.forEach((e) => {
      if (isGroup(e)) {
        initial[e.key] = e.children.some((c) => c.key === tab);
      }
    });
    return initial;
  });

  const toggleGroup = (key: string) =>
  setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const filteredNav = useMemo(
    () =>
      NAV.filter((e) => {
        if (e.key === "financeiro_group") return canSeeFinanceiro ?? isAdmin;
        if (e.key === "comercial") return canSeeComercial ?? isAdmin;
        return !e.adminOnly || isAdmin;
      }).map((e) => (e.key === "magic2" ? { ...e, label: magicLabel } : e)),
    [isAdmin, canSeeFinanceiro, canSeeComercial, magicLabel]
  );

  const currentTabLabel = useMemo(() => {
    for (const e of filteredNav) {
      if (!isGroup(e) && e.key === tab) return e.label;
      if (isGroup(e)) {
        if (e.landingTab === tab) return e.label;
        const child = e.children.find((c) => c.key === tab);
        if (child) return child.label;
      }
    }
    return "Painel";
  }, [tab, filteredNav]);

  const isActive = (key: MainTab) => tab === key;

  return (
    <SidebarProvider defaultOpen>
      <div className="min-h-svh w-full bg-background text-foreground" style={{ willChange: "background" }}>
        <TopBar onEditProfile={() => setEditProfileOpen(true)} onOpenTask={(id) => setNotifTaskId(id)} />
        <OfflineBanner />

        {/* Desktop sidebar — hidden on mobile */}
        {!isMobile && (
          <Sidebar
            collapsible="none"
            className={cn(
              "fixed left-4 top-[4.5rem] z-40 h-[calc(100svh-5.5rem)] rounded-[28px] bg-sidebar shadow-xl shadow-black/25 overflow-hidden",
              collapsed ? "w-16" : "w-56 xl:w-64"
            )}>
            
            {/* Header: logo + collapse toggle */}
            <div className={cn("px-3 pb-2 pt-4", collapsed && "px-2")}>
              <div className={cn("flex items-center", collapsed ? "flex-col gap-2" : "gap-2")}>
                {collapsed ? (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-foreground/10 text-sm font-bold text-sidebar-foreground">
                    {workspaceName.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                ) : (
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-sidebar-foreground">{workspaceName}</span>
                    {slogan && <span className="block truncate text-[11px] italic text-sidebar-foreground/70">{slogan}</span>}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed((v) => !v)}
                  className={cn(
                    "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/70 transition hover:bg-sidebar-accent hover:text-sidebar-foreground",
                    !collapsed && "ml-auto",
                    collapsed && "mt-1"
                  )}
                  aria-label={collapsed ? "Expandir" : "Recolher"}>
                  <PanelLeftClose className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
                </button>
              </div>
            </div>

            <div className="mx-3 mt-2 mb-3 h-px bg-sidebar-foreground/15" />

            <SidebarContent className="px-2">
              <SidebarMenu>
                {filteredNav.map((entry) => {
                  if (!isGroup(entry)) {
                    const active = isActive(entry.key);
                    return (
                      <SidebarMenuItem key={entry.key}>
                        <SidebarMenuButton
                          tooltip={entry.label}
                          isActive={active}
                          onClick={() => onTabChange(entry.key)}
                          className={cn(
                            "nav-btn h-10 gap-3 rounded-xl text-sidebar-foreground/80 transition-colors",
                            active
                              ? "!bg-sidebar-active !text-white !font-semibold shadow-glow hover:brightness-90"
                              : "hover:bg-sidebar-accent hover:text-sidebar-foreground",
                            collapsed && "justify-center"
                          )}>
                          <NavIcon icon={entry.icon} name={entry.key} />
                          {!collapsed && (
                            <span className="text-sm">{entry.label}</span>
                          )}
                        </SidebarMenuButton>
                      </SidebarMenuItem>);
                  }

                  const groupOpen = !!openGroups[entry.key];
                  const hasActiveChild = entry.children.some((c) => isActive(c.key)) || (entry.landingTab && isActive(entry.landingTab));

                  return (
                    <Collapsible key={entry.key} open={groupOpen} onOpenChange={() => toggleGroup(entry.key)}>
                      <SidebarMenuItem>
                        <div className="flex items-center">
                          <SidebarMenuButton
                            tooltip={entry.label}
                            onClick={() => {
                              if (entry.landingTab) {
                                onTabChange(entry.landingTab);
                                if (!groupOpen) toggleGroup(entry.key);
                              } else {
                                toggleGroup(entry.key);
                              }
                            }}
                            className={cn(
                              "nav-btn h-10 gap-3 rounded-xl text-sidebar-foreground/80 transition-colors flex-1",
                              hasActiveChild
                                ? "!bg-sidebar-active !text-white !font-semibold shadow-glow hover:brightness-90"
                                : "hover:bg-sidebar-accent hover:text-sidebar-foreground",
                              collapsed && "justify-center"
                            )}>
                            <NavIcon icon={entry.icon} name={entry.key} />
                            {!collapsed &&
                            <>
                                <span className="flex-1 text-sm">{entry.label}</span>
                              </>
                            }
                          </SidebarMenuButton>
                          {!collapsed &&
                          <CollapsibleTrigger asChild>
                              <button
                              type="button"
                              className="inline-flex h-10 w-8 items-center justify-center text-sidebar-foreground/60 hover:text-sidebar-foreground transition-colors">
                                <ChevronDown className={cn("h-4 w-4 transition-transform", groupOpen && "rotate-180")} />
                              </button>
                            </CollapsibleTrigger>
                          }
                        </div>

                        {!collapsed &&
                        <CollapsibleContent>
                            <div className="ml-5 mt-1 space-y-0.5 border-l border-sidebar-foreground/15 pl-3">
                              {entry.children.filter(child => !child.adminOnly || isAdmin).map((child) => {
                              const active = isActive(child.key);
                              return (
                                <button
                                  key={child.key}
                                  onClick={() => onTabChange(child.key)}
                                  className={cn("nav-btn flex w-full items-center justify-start gap-2.5 px-2.5 py-2 text-left text-sm text-sidebar-foreground/70 transition-colors rounded-xl",
                                  active
                                    ? "!bg-sidebar-active !text-white !font-medium shadow-glow hover:brightness-90"
                                    : "hover:bg-sidebar-accent hover:text-sidebar-foreground"
                                  )}>
                                    <NavIcon icon={child.icon} name={child.key} className="h-[18px] w-[18px]" />
                                    <span>{child.label}</span>
                                  </button>);
                            })}
                            </div>
                          </CollapsibleContent>
                        }
                      </SidebarMenuItem>
                    </Collapsible>);
                })}
              </SidebarMenu>
            </SidebarContent>

            <SidebarFooter className="px-2 pb-3">
              {isAdmin && (
                <div className={cn("flex", collapsed ? "justify-center" : "justify-start")}>
                  <button
                    type="button"
                    onClick={() => onTabChange("configuracoes")}
                    className={cn(
                      "nav-btn inline-flex h-10 items-center gap-3 rounded-xl px-3 text-sidebar-foreground/70 transition",
                      tab === "configuracoes"
                        ? "!bg-sidebar-active !text-white !font-semibold shadow-glow hover:brightness-90"
                        : "hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    )}
                    aria-label="Configurações"
                  >
                    <NavIcon icon={SlidersHorizontal} name="configuracoes" />
                  </button>
                </div>
              )}
            </SidebarFooter>
          </Sidebar>
        )}

        <SidebarInset>
          <div
            className={cn(
              "w-full transition-[padding] duration-300",
              isMobile
                ? "px-3 pt-16 pb-24"
                : collapsed
                  ? "pl-[6rem] pr-6 pt-[4.5rem] pb-10"
                  : "pl-[16rem] pr-6 pt-[4.5rem] pb-10 xl:pl-[18rem] xl:pr-8"
            )}>
            <div className="mx-auto w-full">
              <div className="animate-fade-in overflow-x-auto p-2 sm:p-4 lg:p-6 2xl:p-8">
                <TopAnnouncementBanner />
                <SandboxBanner />
                {children}
              </div>
            </div>
          </div>
        </SidebarInset>

        {/* Mobile bottom navigation */}
        {isMobile && (
          <MobileBottomNav tab={tab} onTabChange={onTabChange} isAdmin={isAdmin} canSeeFinanceiro={canSeeFinanceiro} canSeeComercial={canSeeComercial} />
        )}

        <EditProfileDialog open={editProfileOpen} onOpenChange={setEditProfileOpen} />
        <NotifTaskDialogWrapper taskId={notifTaskId} onClose={() => setNotifTaskId(null)} isAdmin={isAdmin ?? false} />
        <GlobalUploadTray />
        <ElementHighlightWatcher />
      </div>
    </SidebarProvider>);

}

function NotifTaskDialogWrapper({ taskId, onClose, isAdmin }: {taskId: string | null;onClose: () => void;isAdmin: boolean;}) {
  const pmTasksQ = usePmTasks();
  // usePmTasks only holds root tasks: a subtask (e.g. the one behind a Cronograma publication) has to be fetched by id
  const inRootList = !!taskId && (pmTasksQ.data ?? []).some((t) => t.id === taskId);
  const fallbackTaskQ = useQuery({
    queryKey: ["pm_task_by_id", taskId],
    enabled: !!taskId && !inRootList && !pmTasksQ.isLoading,
    queryFn: async () => {
      const { data, error } = await supabase.from("pm_tasks").select("*").eq("id", taskId!).single();
      if (error) throw error;
      return data as unknown as PmTask;
    },
  });
  const task = useMemo(() => {
    if (!taskId) return null;
    return (pmTasksQ.data ?? []).find((t) => t.id === taskId) ?? fallbackTaskQ.data ?? null;
  }, [taskId, pmTasksQ.data, fallbackTaskQ.data]);

  const clientsQ = useQuery({
    queryKey: ["clients_all"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, name").eq("is_active", true).order("name");
      return data ?? [];
    }
  });
  const clientsMap = useMemo(() => {
    const m: Record<string, string> = {};
    (clientsQ.data ?? []).forEach((c) => {m[c.id] = c.name;});
    return m;
  }, [clientsQ.data]);

  const membersQ = useQuery({
    queryKey: ["team_members"],
    queryFn: async () => {
      const { data } = await supabase.from("team_members").select("user_id, display_name, avatar_url").eq("is_active", true);
      return (data ?? []).map(tm => ({ ...tm, avatar_url: normalizeAvatarUrl(tm.avatar_url) ?? null }));
    }
  });
  const membersMap = useMemo(() => {
    const m: Record<string, {name: string;avatar?: string;}> = {};
    (membersQ.data ?? []).forEach((tm) => {m[tm.user_id] = { name: tm.display_name, avatar: tm.avatar_url ?? undefined };});
    return m;
  }, [membersQ.data]);
  const membersList = useMemo(() => (membersQ.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name })), [membersQ.data]);

  return (
    <PmTaskDetailDialog
      task={task}
      open={!!taskId}
      onClose={onClose}
      clientsMap={clientsMap}
      membersMap={membersMap}
      members={membersList}
      isAdmin={isAdmin}
      onOpenInCalendario={(taskId) => { onClose(); openTaskInCalendario(taskId); }} />);


}