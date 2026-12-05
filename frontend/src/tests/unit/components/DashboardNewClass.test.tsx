/**
 * The materia page's "Grabar clase" links to /dashboard?nueva=1&materia=<id>:
 * the dashboard opens the composer with that materia chosen.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

let params = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => params,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/src/shared/hooks/useAnimations", () => ({ usePageEntrance: vi.fn() }));
vi.mock("@/components/usage-chip", () => ({ UsageCard: () => null }));
vi.mock("@/components/session-records-table", () => ({ SessionRecordsTable: () => null }));
vi.mock("@/components/audio-recorder-widget", () => ({
  AudioRecorderWidget: (props: { initialMateriaId?: string }) => (
    <div data-testid="recorder" data-materia={props.initialMateriaId ?? ""} />
  ),
}));
vi.mock("@/components/session-composer-card", () => ({
  SessionComposerCard: (props: { initialMateriaId?: string; autoFocus?: boolean }) => (
    <div data-testid="composer" data-materia={props.initialMateriaId ?? ""} data-focus={String(!!props.autoFocus)} />
  ),
}));
const sessions = [{ id: "s1", title: "Clase", createdAt: "2026-12-01T12:00:00.000Z", starred: false }];
vi.mock("@/lib/storage", () => ({
  getSessions: () => sessions,
  patchSession: vi.fn(),
  SESSIONS_UPDATED_EVENT: "studere:sessions-updated",
}));

import { DashboardHome } from "@/components/dashboard-home";

describe("Dashboard ?nueva=1&materia=", () => {
  beforeEach(() => {
    params = new URLSearchParams();
  });

  it("keeps the composer closed for a returning student without the parameters", () => {
    render(<DashboardHome />);
    expect(screen.queryByTestId("composer")).toBeNull();
  });

  it("opens the composer, focused, with the materia preselected", async () => {
    params = new URLSearchParams("nueva=1&materia=m1");
    render(<DashboardHome />);
    const composer = await screen.findByTestId("composer");
    expect(composer).toHaveAttribute("data-materia", "m1");
    expect(composer).toHaveAttribute("data-focus", "true");
  });

  it("opens the composer without a materia when only nueva=1 is given", async () => {
    params = new URLSearchParams("nueva=1");
    render(<DashboardHome />);
    expect(await screen.findByTestId("composer")).toHaveAttribute("data-materia", "");
  });

  it("hands the materia to the recorder too when the student switches to it", async () => {
    params = new URLSearchParams("nueva=1&materia=m1");
    render(<DashboardHome />);
    await screen.findByTestId("composer");
    screen.getByRole("button", { name: /Grabar audio/ }).click();
    expect(await screen.findByTestId("recorder")).toHaveAttribute("data-materia", "m1");
  });
});
