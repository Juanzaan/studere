/**
 * "Cargar clases de ejemplo" replaces the account's data, so the dashboard
 * offers it only when the account has no classes at all, never because a
 * filter ("Destacadas", "Hoy") happens to show nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/src/shared/hooks/useAnimations", () => ({ usePageEntrance: vi.fn() }));
vi.mock("@/components/usage-chip", () => ({ UsageCard: () => null }));
vi.mock("@/components/audio-recorder-widget", () => ({ AudioRecorderWidget: () => null }));
vi.mock("@/components/session-composer-card", () => ({ SessionComposerCard: () => null }));
vi.mock("@/components/session-records-table", () => ({
  SessionRecordsTable: (props: { sessions: unknown[]; emptyAction?: { label: string } }) => (
    <div data-testid="table" data-count={props.sessions.length} data-action={props.emptyAction?.label ?? ""} />
  ),
}));
const seedMockData = vi.fn();
vi.mock("@/lib/seed-data", () => ({ seedMockData: () => seedMockData() }));
let sessions: { id: string; title: string; createdAt: string; starred: boolean }[] = [];
vi.mock("@/lib/storage", () => ({
  getSessions: () => sessions,
  patchSession: vi.fn(),
  SESSIONS_UPDATED_EVENT: "studere:sessions-updated",
}));

import { DashboardHome } from "@/components/dashboard-home";

describe("Dashboard example classes", () => {
  beforeEach(() => {
    seedMockData.mockClear();
  });

  it("does not offer the examples when a filter is empty but the account has classes", async () => {
    sessions = [{ id: "s1", title: "Clase", createdAt: "2020-01-01T12:00:00.000Z", starred: false }];
    render(<DashboardHome />);
    fireEvent.click(screen.getByRole("button", { name: "Destacadas" }));
    const table = await screen.findByTestId("table");
    expect(table).toHaveAttribute("data-count", "0");
    expect(table).toHaveAttribute("data-action", "");
    fireEvent.click(screen.getByRole("button", { name: "Hoy" }));
    expect(screen.getByTestId("table")).toHaveAttribute("data-action", "");
  });

  it("offers the examples when the account has no classes", async () => {
    sessions = [];
    render(<DashboardHome />);
    expect(await screen.findByTestId("table")).toHaveAttribute("data-action", "Cargar clases de ejemplo");
  });
});
