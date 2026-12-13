import { memo, useState, type MouseEvent, type ReactNode } from "react";
import { Check, RefreshCw, RotateCw } from "lucide-react";
import { clsx } from "clsx";
import { useRouteRetest } from "@/hooks/useRouteRetest";
import type { NodeRouteInfo, RouteFamily } from "@/types/komari";
import {
  CARRIER_FULL_LABEL,
  CARRIER_SHORT_LABEL,
  formatRouteBadgeText,
  getAvailableRouteFamilies,
  getRouteEntry,
  resolveRouteTagTone,
  ROUTE_CARRIERS,
} from "@/utils/routeProbe";

type RouteBarDensity = "large" | "compact" | "mini" | "list";

export const NodeRouteBar = memo(function NodeRouteBar({
  uuid,
  route,
  leading,
  density = "large",
  interactive = true,
  className,
}: {
  uuid: string;
  route: NodeRouteInfo | null | undefined;
  leading?: ReactNode;
  density?: RouteBarDensity;
  interactive?: boolean;
  className?: string;
}) {
  const families = getAvailableRouteFamilies(route);
  const [selectedFamily, setSelectedFamily] = useState<RouteFamily>(() =>
    families[0] ?? "v4",
  );
  const { canRetest, isPending, justCompleted, feedback, triggerRetest } =
    useRouteRetest(uuid, route);

  const hasRouteContent = Boolean(
    route && (families.length > 0 || isPending || canRetest || justCompleted || feedback),
  );
  const hasLeading = leading != null && leading !== false;

  if (!hasRouteContent && !hasLeading) return null;

  const activeFamily: RouteFamily = families.includes(selectedFamily)
    ? selectedFamily
    : (families[0] ?? "v4");
  const hasBothFamilies = families.includes("v4") && families.includes("v6");

  const stopEvent = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleFamilyPick = (event: MouseEvent, family: RouteFamily) => {
    stopEvent(event);
    setSelectedFamily(family);
  };

  const handleRetestClick = (event: MouseEvent) => {
    stopEvent(event);
    void triggerRetest();
  };

  const showStatusAction = hasRouteContent && (isPending || justCompleted || canRetest);

  return (
    <div
      className={clsx("route-capsule-bar-wrap", `is-${density}`, className)}
      data-pending={isPending ? "true" : "false"}
    >
      <div
        className="route-capsule-bar"
        role="group"
        aria-label={hasRouteContent ? "三网回程线路" : "节点标签与协议栈"}
      >
        <div className="route-bar-items">
          {hasLeading && leading}

          {hasRouteContent && hasBothFamilies && (
            <div
              className="route-family-switch is-dual"
              role={interactive ? "tablist" : undefined}
              aria-label="IP 协议族"
            >
              {interactive
                ? (["v4", "v6"] as const).map((fam) => {
                    const active = activeFamily === fam;
                    return (
                      <button
                        key={fam}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-active={active ? "true" : "false"}
                        className="route-family-btn"
                        onClick={(event) => handleFamilyPick(event, fam)}
                      >
                        {fam.toUpperCase()}
                      </button>
                    );
                  })
                : (["v4", "v6"] as const).map((fam) => {
                    const active = activeFamily === fam;
                    return (
                      <span
                        key={fam}
                        data-active={active ? "true" : "false"}
                        className="route-family-static"
                      >
                        {fam.toUpperCase()}
                      </span>
                    );
                  })}
            </div>
          )}

          {hasRouteContent &&
            ROUTE_CARRIERS.map((carrier) => {
              const entry = getRouteEntry(route, carrier, activeFamily);
              const badgeText = formatRouteBadgeText(entry);
              const tone = resolveRouteTagTone(entry?.route);
              const displayText = badgeText ?? "—";
              const tooltip = badgeText
                ? `${CARRIER_FULL_LABEL[carrier]} ${activeFamily.toUpperCase()} 回程：${badgeText}${entry?.inferred ? "（依据骨干特征推断）" : ""}`
                : `${CARRIER_FULL_LABEL[carrier]} ${activeFamily.toUpperCase()} 暂无回程结果`;
              return (
                <span
                  key={carrier}
                  className={clsx(
                    "route-capsule-pill",
                    !badgeText && "is-empty",
                  )}
                  data-tag={tone}
                  title={tooltip}
                >
                  <span className="route-capsule-carrier">
                    {CARRIER_SHORT_LABEL[carrier]}
                  </span>
                  <span className="route-capsule-label">{displayText}</span>
                </span>
              );
            })}
        </div>

        {showStatusAction && (
          <div className="route-bar-status">
            {isPending ? (
              <span
                className="route-bar-icon-btn is-pending"
                role="status"
                aria-label="回程检测进行中"
                title="回程检测进行中…"
              >
                <RefreshCw
                  size={density === "mini" || density === "list" ? 11 : 12.5}
                  strokeWidth={2.2}
                  className="route-bar-spin"
                />
              </span>
            ) : justCompleted ? (
              <span
                className="route-bar-icon-btn is-done"
                role="status"
                aria-label="回程检测已完成"
                title="回程检测刚完成"
              >
                <Check
                  size={density === "mini" || density === "list" ? 12 : 13.5}
                  strokeWidth={2.4}
                />
              </span>
            ) : interactive && canRetest ? (
              <button
                type="button"
                className="route-bar-icon-btn is-action"
                onClick={handleRetestClick}
                aria-label="重新检测回程线路"
                title="重新检测回程线路"
              >
                <RotateCw
                  size={density === "mini" || density === "list" ? 11 : 12.5}
                  strokeWidth={2.1}
                />
              </button>
            ) : null}
          </div>
        )}
      </div>

      {hasRouteContent && feedback && (
        <div
          className={clsx("route-retest-feedback", `is-${feedback.tone}`)}
          role="alert"
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
});
