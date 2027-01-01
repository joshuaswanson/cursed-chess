import { useGameStore } from "../../stores/gameStore";
import type { TrenchView } from "../../plugins/trenches";
import { sfx } from "../../audio/sfx";
import { t } from "../../i18n";
import "./Trenches.css";

/**
 * A button beside each of your trench lines that holds men, sending them
 * forward for the next trench ahead, and over a man you have picked out,
 * one that sends him forward alone
 */
export function LineOrders({
  view,
  flipped,
}: {
  view: TrenchView;
  flipped: boolean;
}) {
  const trenchAdvance = useGameStore((s) => s.trenchAdvance);
  const trenchAdvanceMan = useGameStore((s) => s.trenchAdvanceMan);
  const picked = useGameStore((s) => s.trenchPicked);
  const rowOf = (rank: number) => (flipped ? rank : 7 - rank);
  const colOf = (file: number) => (flipped ? 7 - file : file);
  return (
    <div className="line-orders">
      {view.lines.map((line) => (
        <button
          key={line.rank}
          type="button"
          className="line-order advance"
          aria-label={t("Advance")}
          style={{ top: `${(rowOf(line.rank) + 0.5) * 12.5}%` }}
          onClick={() => {
            if (trenchAdvance(line.rank)) sfx.whistle(true);
          }}
        >
          <span className="line-order-word">{t("Advance")}</span>
          <svg className="line-order-arrow" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 12 L12 5 L19 12 M5 20 L12 13 L19 20" />
          </svg>
        </button>
      ))}
      {picked !== null && view.movable.includes(picked) && (
        <button
          type="button"
          className="line-order man-order advance"
          style={{
            left: `${(colOf(picked & 7) + 0.5) * 12.5}%`,
            top: `${rowOf(picked >> 4) * 12.5}%`,
          }}
          onClick={() => {
            if (trenchAdvanceMan(picked)) sfx.whistle(true);
          }}
        >
          {t("Advance")}
        </button>
      )}
    </div>
  );
}
