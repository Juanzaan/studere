"use client";

import { matchesQuery } from "@/lib/search";
import { StudereMark, StudereWordmark } from "@/components/brand/studere-logo";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FolderOpen, Menu, Plus, Search, X } from "lucide-react";
import {
  IconHome,
  IconIntegrations,
  IconLibrary,
  IconStarred,
  IconStats,
  IconUpcoming,
} from "@/components/brand/icons";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { useMaterias } from "@/src/shared/hooks/useMaterias";
import { isCurrentSemester } from "@/lib/materias";
import { materiaHref, NewMateriaDialog } from "@/components/materias/new-materia-dialog";
import { useTutorialContext } from "@/lib/tutorial-context";
import { TutorialTrigger } from "@/components/tutorial-trigger";

/**
 * Main navigation sidebar — responsive with collapsible desktop mode and
 * drawer overlay on mobile.
 *
 * Desktop: sticky full-height sidebar with nav items, recent sessions list
 * with search, collapsible (toggle with chevron button, saved to localStorage).
 *
 * Mobile: hamburger button opens a slide-in drawer with backdrop.
 *
 * Nav items: Inicio, Biblioteca, Próximos, Destacadas, Estadísticas.
 * Materias: this semester's materias, "Ver todas" and "Nueva materia"
 * (one "Materias" icon in the collapsed rail).
 * Footer: TutorialTrigger and Integrations link.
 */

const NAV_ITEMS = [
  { href: "/dashboard", label: "Inicio", icon: IconHome },
  { href: "/library", label: "Biblioteca", icon: IconLibrary },
  { href: "/upcoming", label: "Próximos", icon: IconUpcoming },
  { href: "/starred", label: "Destacadas", icon: IconStarred },
  { href: "/analytics", label: "Estadísticas", icon: IconStats },
] as const;

/** At most this many materias in the sidebar; "Ver todas" lists the rest. */
const SIDEBAR_MATERIAS = 6;

/** localStorage key for sidebar collapsed state. */
const SIDEBAR_STORAGE_KEY = "studere.sidebar.collapsed";

function safeDecode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Extract the first 2 uppercase characters from a session title for avatar initials. */
function getInitials(title: string): string {
  return title.trim().slice(0, 2).toUpperCase();
}

/**
 * Main navigation sidebar — responsive collapsible drawer.
 *
 * Desktop: sticky full-height sidebar. Mobile: hamburger-triggered overlay.
 * Features nav items, recent sessions with search, collapsible toggle,
 * tutorial trigger, and integrations link.
 *
 * Syncs reactively with session storage events.
 */
export function Sidebar() {
  const pathname = usePathname();
  const [stored] = useStoredSessions();
  const sessions = useMemo(() => stored ?? [], [stored]);
  const router = useRouter();
  const materias = useMaterias();
  const currentMaterias = useMemo(() => {
    const now = new Date();
    return (materias ?? []).filter((m) => isCurrentSemester(m.semester, now)).slice(0, SIDEBAR_MATERIAS);
  }, [materias]);
  const [creatingMateria, setCreatingMateria] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  // Below lg the sidebar is a drawer: when closed it must not take focus.
  const [isDrawer, setIsDrawer] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023.98px)");
    const sync = () => setIsDrawer(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [collapsedPref, setCollapsed] = useState(false);
  // The drawer on phones is always full width; collapsing is a desktop choice.
  const collapsed = collapsedPref && !isDrawer;

  const { restartTutorial } = useTutorialContext();


  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true") setCollapsed(true);
    } catch {}
  }, []);

  function toggleCollapsed() {
    const next = !collapsedPref;
    setCollapsed(next);
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next)); } catch {}
  }

  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape" && open) setOpen(false);
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [open]);

  const recentSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? sessions.filter((s) => matchesQuery([s.title, s.course], q))
      : sessions;
    return list.slice(0, 6);
  }, [query, sessions]);

  return (
    <>
      {/* Mobile hamburger */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={`fixed top-[4px] z-50 flex h-11 w-11 items-center justify-center rounded-input border border-c-border bg-c-surface text-c-muted transition-colors hover:bg-c-surface-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-blue lg:hidden ${open ? "left-[292px]" : "left-3"}`}
        aria-label={open ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
        aria-expanded={open}
      >
        {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
      </button>

      {/* Mobile backdrop */}
      <div
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-30 bg-black/20 backdrop-blur-[1px] transition-opacity lg:hidden ${open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden={!open}
      />

      {/* Sidebar */}
      <aside
        aria-label="Navegación principal"
        inert={isDrawer && !open}
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-c-border bg-c-surface transition-[width] duration-200 ease-out-strong lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? "w-[52px]" : "w-[280px] lg:w-[224px]"
        } ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >

        {/* ── HEADER ── */}
        <div className={`flex h-[52px] shrink-0 items-center border-b border-c-border ${collapsed ? "justify-center px-[9px]" : "gap-[9px] px-[10px]"}`}>
          <Link
            href="/dashboard"
            aria-label="Studere, inicio"
            className={`flex shrink-0 items-center rounded-btn text-[19px] text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${collapsed ? "" : "min-w-0 flex-1"}`}
          >
            {collapsed ? <StudereMark size={26} /> : <StudereWordmark />}
          </Link>

          {!collapsed && (
            <button
              onClick={toggleCollapsed}
              aria-label="Colapsar menú"
              title="Colapsar menú"
              className="hidden h-[24px] w-[24px] shrink-0 items-center justify-center rounded-btn border border-c-border text-c-muted transition-colors hover:bg-c-surface-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring lg:flex"
            >
              <ChevronLeft className="h-[14px] w-[14px]" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="shrink-0 px-[8px] pt-[8px]">
            <button
              onClick={toggleCollapsed}
              aria-label="Expandir menú"
              title="Expandir menú"
              className="mx-auto flex h-[30px] w-[30px] items-center justify-center rounded-input border border-c-border text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
            >
              <ChevronRight className="h-[14px] w-[14px]" />
            </button>
          </div>
        )}

        {/* ── In the phone drawer search, nav, Materias and Recientes scroll
             together, so the footer stays on screen on short phones and with
             many materias. On desktop the Recientes list shrinks and scrolls
             first; this wrapper scrolls only when nav and Materias alone do
             not fit (short windows), so nothing spills over the footer. ── */}
        <div data-sidebar-scroll className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">

        {/* ── SEARCH ── */}
        <div className="shrink-0 p-[8px] pb-0">
          {collapsed ? (
            <Link
              href="/library"
              title="Buscar en biblioteca"
              className="mx-auto flex h-[30px] w-[30px] items-center justify-center rounded-input bg-c-surface-2 text-c-muted transition-colors hover:text-c-text"
            >
              <Search className="h-[14px] w-[14px]" />
            </Link>
          ) : (
            <div className="relative">
              <label htmlFor="sidebar-search" className="sr-only">Buscar clases</label>
              <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-c-muted" />
              <input
                id="sidebar-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar recientes"
                className="h-10 w-full rounded-input bg-c-surface-2 pl-[28px] lg:h-[30px] pr-[10px] text-[12px] text-c-text outline-hidden placeholder:text-c-muted focus-visible:ring-2 focus-visible:ring-c-ring"
              />
            </div>
          )}
        </div>

        {/* ── NAV ITEMS ── */}
        <nav id="navigation" className="flex shrink-0 flex-col gap-px p-[6px_8px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`sidebar-nav-item flex items-center rounded-input transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${
                  collapsed
                    ? "mx-auto h-[34px] w-[34px] justify-center"
                    : "min-h-11 gap-[9px] px-[10px] py-[10px] lg:min-h-0 lg:py-[7px]"
                } ${isActive ? "bg-c-blue-soft text-c-blue" : "text-c-muted hover:bg-c-surface-2"}`}
              >
                <Icon className={`h-[18px] w-[18px] lg:h-[16px] lg:w-[16px] shrink-0 ${isActive ? "text-c-blue" : "text-c-muted"}`} />
                {!collapsed && (
                  <span className="truncate text-[13px] lg:text-[12px] font-medium">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* ── MATERIAS ── */}
        {collapsed ? (
          <div className="flex shrink-0 flex-col p-[0_8px_6px]">
            <Link
              href="/materias"
              title="Materias"
              aria-label="Materias"
              className={`sidebar-nav-item mx-auto flex h-[34px] w-[34px] items-center justify-center rounded-input transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${
                pathname.startsWith("/materias") ? "bg-c-blue-soft text-c-blue" : "text-c-muted hover:bg-c-surface-2"
              }`}
            >
              <FolderOpen className="h-[16px] w-[16px]" />
            </Link>
          </div>
        ) : (
          <nav aria-label="Materias" className="flex shrink-0 flex-col p-[0_8px_4px]">
            <div className="flex items-center justify-between px-[2px] pb-[3px] pl-[2px]">
              <p className="pt-[4px] text-[9px] font-semibold uppercase tracking-widest text-c-muted">Materias</p>
              <button
                type="button"
                onClick={() => setCreatingMateria(true)}
                aria-label="Nueva materia"
                title="Nueva materia"
                className="tap flex h-[22px] w-[22px] items-center justify-center rounded-btn text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
              >
                <Plus className="h-[13px] w-[13px]" />
              </button>
            </div>
            <ul className="flex flex-col gap-px">
              {currentMaterias.map((materia) => {
                const href = materiaHref(materia.id);
                const isActive = pathname === href || safeDecode(pathname) === `/materias/${materia.id}`;
                return (
                  <li key={materia.id}>
                    <Link
                      href={href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-[8px] rounded-input px-[10px] py-[8px] transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring lg:min-h-0 lg:py-[5px] ${
                        isActive ? "bg-c-blue-soft text-c-blue" : "text-c-text hover:bg-c-surface-2"
                      }`}
                    >
                      <span aria-hidden="true" className={`h-[6px] w-[6px] shrink-0 rounded-full ${isActive ? "bg-c-blue" : "bg-c-border"}`} />
                      <span className="truncate text-[13px] font-medium lg:text-[12px]">{materia.name}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href="/materias"
                  onClick={() => setOpen(false)}
                  aria-current={pathname === "/materias" ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-input px-[10px] py-[8px] text-[12px] transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring lg:min-h-0 lg:py-[5px] lg:text-[11px] ${
                    pathname === "/materias" ? "bg-c-blue-soft text-c-blue" : "text-c-muted hover:bg-c-surface-2 hover:text-c-text"
                  }`}
                >
                  Ver todas
                </Link>
              </li>
            </ul>
          </nav>
        )}

        {/* ── RECIENTES label ── */}
        {!collapsed && (
          <p className="shrink-0 px-[10px] pb-[3px] pt-[8px] text-[9px] font-semibold uppercase tracking-widest text-c-muted">
            Recientes
          </p>
        )}

        {/* ── RECIENTES list ── */}
        <div data-sidebar-recent className="flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
          <div className={`flex flex-col gap-px ${collapsed ? "p-[4px]" : "p-[2px_8px_8px]"}`}>
            {collapsed ? (
              recentSessions.slice(0, 4).map((session) => {
                const isActive = pathname === `/sessions/${session.id}`;
                return (
                  <Link
                    key={session.id}
                    href={`/sessions/${session.id}`}
                    onClick={() => setOpen(false)}
                    title={session.title}
                    className={`sidebar-recent-item mx-auto flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${
                      isActive
                        ? "border-c-blue-border bg-c-blue-soft text-c-blue"
                        : "border-c-border bg-c-surface-2 text-c-muted hover:bg-c-surface-2"
                    }`}
                  >
                    {getInitials(session.title)}
                  </Link>
                );
              })
            ) : stored !== null && recentSessions.length === 0 ? (
              <div className="sidebar-recent-item rounded-input border border-dashed border-c-border px-3 py-5 text-center text-[11px] text-c-muted">
                Sin clases todavía
              </div>
            ) : (
              recentSessions.map((session) => {
                const isActive = pathname === `/sessions/${session.id}`;
                return (
                  <Link
                    key={session.id}
                    href={`/sessions/${session.id}`}
                    onClick={() => setOpen(false)}
                    className={`sidebar-recent-item flex items-center gap-[8px] rounded-input px-[10px] py-[8px] lg:py-[5px] transition-colors duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${
                      isActive ? "bg-c-blue-soft" : "hover:bg-c-surface-2"
                    }`}
                  >
                    <span
                      className={`flex h-[24px] w-[24px] lg:h-[22px] lg:w-[22px] shrink-0 items-center justify-center rounded-btn border text-[10px] lg:text-[9px] font-semibold ${
                        isActive
                          ? "border-c-blue-border bg-c-blue-soft text-c-blue"
                          : "border-c-border bg-c-surface-2 text-c-muted"
                      }`}
                    >
                      {getInitials(session.title)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] lg:text-[11px] font-medium text-c-text">{session.title}</p>
                      <p className="truncate text-[10px] text-c-muted">
                        {new Date(session.createdAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>

        </div>

        {/* ── FOOTER ── */}
        <div className={`shrink-0 border-t border-c-border p-[6px_8px] ${collapsed ? "flex flex-col items-center gap-[4px]" : "flex flex-col gap-px"}`}>
          <TutorialTrigger onRestart={restartTutorial} compact={collapsed} />
          <Link
            href="/integrations"
            onClick={() => setOpen(false)}
            title={collapsed ? "Integraciones" : undefined}
            className={`flex items-center rounded-input text-c-muted transition-colors hover:bg-c-surface-2 ${
              collapsed
                ? "mx-auto h-[34px] w-[34px] justify-center"
                : "min-h-11 gap-[9px] px-[10px] py-[8px] lg:min-h-0 lg:py-[6px]"
            }`}
          >
            <IconIntegrations className="h-[16px] w-[16px] lg:h-[14px] lg:w-[14px] shrink-0" />
            {!collapsed && <span className="text-[13px] lg:text-[12px]">Integraciones</span>}
          </Link>
          {!collapsed && (
            <p className="px-[10px] pb-[4px] pt-[6px] text-[11px] text-c-muted">
              <Link href="/billing" className="tap inline-flex items-center underline-offset-2 hover:text-c-text hover:underline">Tu plan</Link>
              <span aria-hidden="true"> · </span>
              <Link href="/privacy" className="tap inline-flex items-center underline-offset-2 hover:text-c-text hover:underline">Privacidad</Link>
              <span aria-hidden="true"> · </span>
              <Link href="/terms" className="tap inline-flex items-center underline-offset-2 hover:text-c-text hover:underline">Términos</Link>
            </p>
          )}
        </div>
      </aside>
      {creatingMateria && (
        <NewMateriaDialog
          onClose={() => setCreatingMateria(false)}
          onCreated={(id) => {
            setCreatingMateria(false);
            setOpen(false);
            router.push(materiaHref(id));
          }}
        />
      )}
    </>
  );
}
