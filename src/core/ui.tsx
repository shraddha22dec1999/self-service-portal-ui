import { useCallback, useEffect, useState, type ReactNode } from "react";
import { getErrorMessage } from "./format";

const ICONS: Record<string, ReactNode> = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9.5V21h14V9.5M9 21v-7h6v7" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h8" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .6 3.2 2.4 3.5 5.2" /></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  chart: <path d="M4 20V4M4 20h16M8 16v-4M13 16V8M18 16v-6" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>,
  chev: <path d="m9 6 6 6-6 6" />,
  back: <path d="M19 12H5M12 19l-7-7 7-7" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
  );
}

/** Departments and their logo colours. A real deployment keeps one logo per department in storage. */
const DEPT: Record<string, { c: string; g: string }> = {
  Technology: { c: "#111111", g: "TE" },
  Infrastructure: { c: "#3D3D3D", g: "IN" },
  Finance: { c: "#D71920", g: "FI" },
  Security: { c: "#7A0C10", g: "SE" },
  People: { c: "#5A5A5A", g: "PE" },
  Legal: { c: "#222222", g: "LE" },
};
export const departments = Object.keys(DEPT);

export function DeptLogo({ dept, size = 22 }: { dept: string; size?: number }) {
  const d = DEPT[dept] ?? { c: "#5A5A5A", g: dept.slice(0, 2).toUpperCase() };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`${dept} logo`}>
      <rect width="24" height="24" rx="12" fill={d.c} />
      <text x="12" y="15.5" textAnchor="middle" fontFamily="Manrope,system-ui,sans-serif" fontWeight="700" fontSize="9" fill="#fff">{d.g}</text>
    </svg>
  );
}

export function Mark({ size }: { size: number }) {
  return <div className="mk" style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}>M</div>;
}

export function Brand({ size = 46, small = false }: { size?: number; small?: boolean }) {
  return (
    <div className="brand">
      <Mark size={size} />
      <div className="wm" style={small ? { fontSize: 16 } : undefined}>Mishcon<i /><span>Self Service</span></div>
    </div>
  );
}

export function RiskBadge({ risk }: { risk: string | null | undefined }) {
  const r = risk || "Medium";
  return <span className={`badge ${r === "Low" ? "ok" : r === "Medium" ? "warn" : "high"}`}>{r} risk</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children}</div>;
}

export function Loading({ message = "Loading…" }: { message?: string }) {
  return <div className="loading"><span className="spin" />{message}</div>;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert" role="alert">
      <span>{message}</span>
      {onRetry && <button onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Modal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg" role="dialog" aria-modal="true">
        <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
        {children}
      </div>
    </div>
  );
}

export function FieldError({ text }: { text?: string }) {
  return text ? <div className="err">{text}</div> : null;
}

/** Load data for a screen. Re-runs when deps change or reload() is called. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let active = true;
    setError("");
    load()
      .then((d) => active && setData(d))
      .catch((e: unknown) => active && setError(getErrorMessage(e)));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload, loading: data === null && !error };
}
