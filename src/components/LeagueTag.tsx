import type { LeagueKind } from "@/lib/types";

export function LeagueTag({ kind }: { kind: LeagueKind }) {
  return (
    <span className={`tag ${kind}`}>
      {kind === "local" ? (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 7 8 2l6 5v7H2z" fill="currentColor" />
          <rect x="6.5" y="9" width="3" height="5" fill="#ffd23f" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1.5" y="3" width="13" height="8.5" rx="1.5" fill="currentColor" />
          <rect x="5" y="12.5" width="6" height="1.5" fill="currentColor" />
          <circle cx="8" cy="7.2" r="2" fill="#4fb3e8" />
        </svg>
      )}
      {kind === "local" ? "Local" : "Live"}
    </span>
  );
}
