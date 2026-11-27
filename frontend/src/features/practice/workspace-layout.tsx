"use client";

import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

export type PracticePaneId = "problem" | "editor" | "tables" | "details";
type Dock = "left" | "center" | "right" | "bottom";
type TopDock = Exclude<Dock, "bottom">;
type PanePlacements = Record<PracticePaneId, Dock>;
type ZoneWeights = Record<TopDock, number>;
type StackWeights = Record<PracticePaneId, number>;

const STORAGE_KEY = "querio:practice-layout:v1";
const DEFAULT_PLACEMENTS: PanePlacements = { problem: "left", editor: "center", tables: "right", details: "right" };
const DEFAULT_WEIGHTS: ZoneWeights = { left: 28, center: 46, right: 26 };
const DEFAULT_STACK_WEIGHTS: StackWeights = { problem: 50, editor: 50, tables: 50, details: 50 };
const PANE_LABELS: Record<PracticePaneId, string> = { problem: "Problem", editor: "SQL editor", tables: "Tables", details: "Table details" };
const ZONES: Dock[] = ["left", "center", "right", "bottom"];
const ALL_PANES = Object.keys(PANE_LABELS) as PracticePaneId[];

interface SavedLayout { placements: PanePlacements; weights: ZoneWeights; bottomHeight: number; stackWeights: StackWeights; workspaceHeight: number | null }
interface WorkspaceLayoutProps { panes: Record<PracticePaneId, ReactNode>; visiblePanes?: PracticePaneId[] }

function readLayout(): SavedLayout {
  const fallback: SavedLayout = { placements: DEFAULT_PLACEMENTS, weights: DEFAULT_WEIGHTS, bottomHeight: 34, stackWeights: DEFAULT_STACK_WEIGHTS, workspaceHeight: null };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<SavedLayout> | null;
    if (!saved?.placements) return fallback;
    const placements = { ...DEFAULT_PLACEMENTS };
    for (const pane of Object.keys(placements) as PracticePaneId[]) {
      const dock = saved.placements[pane];
      if (ZONES.includes(dock)) placements[pane] = dock;
    }
    return {
      placements,
      weights: { ...DEFAULT_WEIGHTS, ...saved.weights },
      bottomHeight: Math.max(20, Math.min(55, saved.bottomHeight ?? 34)),
      stackWeights: { ...DEFAULT_STACK_WEIGHTS, ...saved.stackWeights },
      workspaceHeight: saved.workspaceHeight ? Math.max(560, Math.min(1000, saved.workspaceHeight)) : null,
    };
  } catch {
    return fallback;
  }
}

function updatePair<T extends string>(keys: T[], weights: Record<T, number>, first: T, second: T, delta: number) {
  const pairTotal = weights[first] + weights[second];
  const nextFirst = Math.max(18, Math.min(pairTotal - 18, weights[first] + delta));
  const updated = { ...weights, [first]: nextFirst, [second]: pairTotal - nextFirst };
  const sum = keys.reduce((total, key) => total + updated[key], 0);
  return Object.fromEntries(keys.map((key) => [key, updated[key] * 100 / sum])) as Record<T, number>;
}

function ResizeHandle({ orientation, onResize, className = "" }: { orientation: "horizontal" | "vertical"; onResize: (delta: number) => void; className?: string }) {
  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const negative = orientation === "horizontal" ? event.key === "ArrowLeft" : event.key === "ArrowUp";
    const positive = orientation === "horizontal" ? event.key === "ArrowRight" : event.key === "ArrowDown";
    if (negative || positive) {
      event.preventDefault();
      onResize(negative ? -2 : 2);
    }
  }
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const coordinate = orientation === "horizontal" ? event.clientX : event.clientY;
    const target = event.currentTarget;
    const parent = orientation === "horizontal"
      ? target.closest(".practice-pane-main-row") ?? target.closest(".practice-pane-zone")
      : target.closest(".practice-pane-zone") ?? target.closest(".practice-pane-layout");
    const size = orientation === "horizontal" ? parent?.getBoundingClientRect().width : parent?.getBoundingClientRect().height;
    if (!size) return;
    let previous = coordinate;
    const move = (moveEvent: PointerEvent) => {
      const current = orientation === "horizontal" ? moveEvent.clientX : moveEvent.clientY;
      onResize((current - previous) / size * 100);
      previous = current;
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      document.body.classList.remove("workspace-resizing");
    };
    document.body.classList.add("workspace-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end, { once: true });
    window.addEventListener("pointercancel", end, { once: true });
  }
  return <div className={`practice-resize-handle ${orientation} ${className}`} role="separator" tabIndex={0} aria-label={className === "workspace-height-handle" ? "Resize all workspace columns" : `Resize ${orientation === "horizontal" ? "columns" : "panels"}`} aria-orientation={orientation === "horizontal" ? "vertical" : "horizontal"} onPointerDown={startDrag} onKeyDown={onKeyDown} />;
}

function PaneDockSelect({ pane, value, onChange }: { pane: PracticePaneId; value: Dock; onChange: (dock: Dock) => void }) {
  return <label className="pane-dock-control"><span>Position</span><select aria-label={`Position of ${PANE_LABELS[pane]}`} value={value} onChange={(event) => onChange(event.target.value as Dock)}>
    <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="bottom">Bottom</option>
  </select></label>;
}

function Pane({ id, dock, children, onDockChange, weight }: { id: PracticePaneId; dock: Dock; children: ReactNode; onDockChange: (dock: Dock) => void; weight: number }) {
  return <section className={`adjustable-practice-pane pane-${id}`} style={{ flex: `${weight} 1 0%` } as CSSProperties}>
    <header className="adjustable-pane-heading"><strong>{PANE_LABELS[id]}</strong><PaneDockSelect pane={id} value={dock} onChange={onDockChange} /></header>
    <div className="adjustable-pane-content">{children}</div>
  </section>;
}

export function PracticeWorkspaceLayout({ panes, visiblePanes = ALL_PANES }: WorkspaceLayoutProps) {
  const [layout, setLayout] = useState<SavedLayout>({ placements: DEFAULT_PLACEMENTS, weights: DEFAULT_WEIGHTS, bottomHeight: 34, stackWeights: DEFAULT_STACK_WEIGHTS, workspaceHeight: null });
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  useEffect(() => { setLayout(readLayout()); setPreferencesLoaded(true); }, []);
  useEffect(() => {
    if (!preferencesLoaded) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layout)); } catch { /* Preferences stay optional if browser storage is unavailable. */ }
  }, [layout, preferencesLoaded]);

  const panesByZone = useMemo(() => Object.fromEntries(ZONES.map((zone) => [zone, visiblePanes.filter((pane) => layout.placements[pane] === zone)])) as Record<Dock, PracticePaneId[]>, [layout.placements, visiblePanes]);
  const topZones = ZONES.slice(0, 3).filter((zone) => panesByZone[zone].length > 0) as TopDock[];
  const setDock = (pane: PracticePaneId, dock: Dock) => setLayout((current) => ({ ...current, placements: { ...current.placements, [pane]: dock } }));
  const setZoneWeights = (index: number, delta: number) => {
    const first = topZones[index];
    const second = topZones[index + 1];
    if (!first || !second) return;
    setLayout((current) => ({ ...current, weights: updatePair(topZones, current.weights, first, second, delta) }));
  };
  const renderZone = (zone: Dock) => {
    const zonePanes = panesByZone[zone];
    if (!zonePanes.length) return null;
    return <div className={`practice-pane-zone zone-${zone}`} key={zone} style={zone === "bottom" ? { flex: `0 0 ${layout.bottomHeight}%` } : undefined}>
      {zonePanes.map((id, index) => <div className="practice-pane-slot" key={id} style={{ flex: `${layout.stackWeights[id]} 1 0%` }}>
        {index > 0 && <ResizeHandle orientation={zone === "bottom" ? "horizontal" : "vertical"} onResize={(delta) => setLayout((current) => ({ ...current, stackWeights: { ...current.stackWeights, [zonePanes[index - 1]]: Math.max(20, current.stackWeights[zonePanes[index - 1]] + delta), [id]: Math.max(20, current.stackWeights[id] - delta) } }))} />}
        <Pane id={id} dock={zone} onDockChange={(dock) => setDock(id, dock)} weight={layout.stackWeights[id]}>{panes[id]}</Pane>
      </div>)}
    </div>;
  };

  return <div className={`practice-pane-layout${panesByZone.bottom.length ? " has-bottom" : ""}${!topZones.length ? " bottom-only" : ""}`} style={layout.workspaceHeight ? { height: `${layout.workspaceHeight}px` } : undefined}>
    <div className="practice-layout-toolbar"><span>Workspace layout</span><small>Drag dividers to resize · Drag the bottom edge to resize all panes · Choose a position to move a pane</small><button type="button" onClick={() => setLayout({ placements: DEFAULT_PLACEMENTS, weights: DEFAULT_WEIGHTS, bottomHeight: 34, stackWeights: DEFAULT_STACK_WEIGHTS, workspaceHeight: null })}>Reset layout</button></div>
    <div className="practice-pane-main-row">
      {topZones.map((zone, index) => <div className="practice-zone-slot" key={zone} style={{ flex: `${layout.weights[zone]} 1 0%` }}>
        {index > 0 && <ResizeHandle orientation="horizontal" onResize={(delta) => setZoneWeights(index - 1, delta)} />}
        {renderZone(zone)}
      </div>)}
    </div>
    {panesByZone.bottom.length > 0 && <>
      <ResizeHandle orientation="vertical" onResize={(delta) => setLayout((current) => ({ ...current, bottomHeight: Math.max(20, Math.min(55, current.bottomHeight - delta)) }))} />
      {renderZone("bottom")}
    </>}
    <ResizeHandle orientation="vertical" className="workspace-height-handle" onResize={(delta) => setLayout((current) => {
      const currentHeight = current.workspaceHeight ?? Math.max(560, Math.min(840, window.innerHeight * 0.88));
      return { ...current, workspaceHeight: Math.max(560, Math.min(1000, currentHeight + delta * currentHeight / 100)) };
    })} />
  </div>;
}
