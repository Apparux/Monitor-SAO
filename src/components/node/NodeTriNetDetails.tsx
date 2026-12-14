import { memo, useMemo, useState, type MouseEvent } from "react";
import { Check, RefreshCw, RotateCw } from "lucide-react";
import { clsx } from "clsx";
import { useMetricColorsVersion } from "@/hooks/useMetricColors";
import { useMinuteClock } from "@/hooks/useClock";
import { usePreferences } from "@/hooks/usePreferences";
import { useRouteRetest } from "@/hooks/useRouteRetest";
import { buildPingBuckets } from "@/hooks/usePingOverview";
import type {
  HomepagePingLine,
  NodeRouteInfo,
  PingLossColors,
  PingOverviewBucket,
} from "@/types/komari";
import {
  formatRouteBadgeText,
  formatRouteTestedAt,
  formatRouteTooltip,
  getRouteEntry,
  isUnknownRoute,
  matchTriNetPingLines,
  resolveRouteRegion,
  resolveRouteTagTone,
  resolveTriNetRowLabel,
  selectVisibleTriNetSlots,
  type TriNetSlot,
} from "@/utils/routeProbe";
import { HealthBucketTooltip } from "./HealthBucketTooltip";
import { LatencyBars } from "./LatencyBars";
import { QualityBars } from "./QualityBars";
import { formatHealthBucketTooltip } from "./pingBucketText";

const TRI_NET_BUCKET_COUNT_LARGE = 24;
const TRI_NET_BUCKET_COUNT_COMPACT = 18;

// 详情区丢包条按约定使用绿色健康段 + 红色斜纹丢包段（对应截图 3）
const TRI_NET_LOSS_COLORS: PingLossColors = {
  zero: "#2fb886",
  loss: "#ef4444",
  low: "#ef4444",
  medium: "#ef4444",
  high: "#ef4444",
};

type TriNetDensity = "large" | "compact";

interface TriNetRowProps {
  slot: TriNetSlot;
  label: string;
  line: HomepagePingLine | undefined;
  buckets: PingOverviewBucket[];
  hasPingData: boolean;
  routeText: string | null;
  routeTone: ReturnType<typeof resolveRouteTagTone>;
  routeIsUnknown: boolean;
  routeTooltip?: string;
  density: TriNetDensity;
  redrawKey: string;
}

const TriNetRow = memo(function TriNetRow({
  label,
  line,
  buckets,
  hasPingData,
  routeText,
  routeTone,
  routeIsUnknown,
  routeTooltip,
  density,
  redrawKey,
}: TriNetRowProps) {
  const [hoveredLatencyIndex, setHoveredLatencyIndex] = useState<number | null>(null);
  const [hoveredLossIndex, setHoveredLossIndex] = useState<number | null>(null);

  const latencyTooltip =
    hoveredLatencyIndex != null && buckets[hoveredLatencyIndex]
      ? formatHealthBucketTooltip(buckets[hoveredLatencyIndex], "latency")
      : null;
  const lossTooltip =
    hoveredLossIndex != null && buckets[hoveredLossIndex]
      ? formatHealthBucketTooltip(buckets[hoveredLossIndex], "loss")
      : null;

  const barHeight = density === "compact" ? 9 : 11;
  const latencyValue = line?.lastValue ?? null;
  const lossValue = line?.loss ?? null;

  return (
    <div className="tri-net-row">
      {/* 左列：线路名称 + 延迟 ms + 延迟条 */}
      <div className="tri-net-col tri-net-col-left">
        <div className="tri-net-col-head">
          <span className="tri-net-name" title={label}>
            {label}
          </span>
          <strong
            className={clsx(
              "tri-net-value tabular",
              latencyValue == null && "is-empty",
            )}
          >
            {latencyValue != null ? (
              <>
                {Math.round(latencyValue)}
                <small>ms</small>
              </>
            ) : (
              "—"
            )}
          </strong>
        </div>
        <div className="tri-net-bar-wrap">
          {hasPingData ? (
            <>
              <LatencyBars
                buckets={buckets}
                redrawKey={redrawKey}
                height={barHeight}
                onHoverIndex={(idx) => {
                  setHoveredLatencyIndex(idx);
                  if (idx != null) setHoveredLossIndex(null);
                }}
              />
              <HealthBucketTooltip
                text={latencyTooltip}
                index={hoveredLatencyIndex}
                count={buckets.length}
              />
            </>
          ) : (
            <div className="tri-net-dashed-bar" aria-hidden="true" />
          )}
        </div>
      </div>

      {/* 右列：回程线路胶囊 + 丢包 % + 丢包条（丢包段红色斜纹） */}
      <div className="tri-net-col tri-net-col-right">
        <div className="tri-net-col-head">
          {routeText ? (
            <span
              className={clsx(
                "tri-net-route-badge",
                routeIsUnknown && "is-empty",
              )}
              data-tag={routeTone}
              title={routeTooltip}
            >
              {routeText}
            </span>
          ) : (
            <span className="tri-net-route-spacer" aria-hidden="true" />
          )}
          <strong
            className={clsx(
              "tri-net-value tabular",
              lossValue == null && "is-empty",
            )}
          >
            {lossValue != null ? (
              <>
                {lossValue.toFixed(1)}
                <small>%</small>
              </>
            ) : (
              "—"
            )}
          </strong>
        </div>
        <div className="tri-net-bar-wrap">
          {hasPingData ? (
            <>
              <QualityBars
                buckets={buckets}
                redrawKey={redrawKey}
                height={barHeight}
                enablePingLossHatch={true}
                lossColors={TRI_NET_LOSS_COLORS}
                onHoverIndex={(idx) => {
                  setHoveredLossIndex(idx);
                  if (idx != null) setHoveredLatencyIndex(null);
                }}
              />
              <HealthBucketTooltip
                text={lossTooltip}
                index={hoveredLossIndex}
                count={buckets.length}
              />
            </>
          ) : (
            <div className="tri-net-dashed-bar" aria-hidden="true" />
          )}
        </div>
      </div>
    </div>
  );
});

export const NodeTriNetDetails = memo(function NodeTriNetDetails({
  uuid,
  route,
  pingLines,
  hasIpv4,
  hasIpv6,
  density = "large",
  className,
}: {
  uuid: string;
  route: NodeRouteInfo | null | undefined;
  pingLines: readonly HomepagePingLine[];
  hasIpv4?: boolean | null;
  hasIpv6?: boolean | null;
  density?: TriNetDensity;
  className?: string;
}) {
  const { resolvedAppearance } = usePreferences();
  const colorsVersion = useMetricColorsVersion();
  const bucketNow = useMinuteClock(true);
  const redrawKey = `${resolvedAppearance}:${colorsVersion}`;
  const bucketCount =
    density === "compact"
      ? TRI_NET_BUCKET_COUNT_COMPACT
      : TRI_NET_BUCKET_COUNT_LARGE;

  const { canRetest, isPending, justCompleted, feedback, triggerRetest } =
    useRouteRetest(uuid, route);

  const region = resolveRouteRegion(route);
  const matchedBySlot = useMemo(
    () => matchTriNetPingLines(pingLines),
    [pingLines],
  );
  const visibleSlots = useMemo(
    () =>
      selectVisibleTriNetSlots({
        hasIpv4,
        hasIpv6,
        route,
        matchedPingLines: matchedBySlot,
      }),
    [hasIpv4, hasIpv6, matchedBySlot, route],
  );

  const rows = useMemo(
    () =>
      visibleSlots.map((slot) => {
        const line = matchedBySlot.get(slot.key);
        const label = resolveTriNetRowLabel(slot, line, region);
        const buckets = line
          ? buildPingBuckets(line, bucketCount, bucketNow)
          : [];
        const hasPingData =
          Boolean(line) &&
          (buckets.some((b) => b.total > 0) ||
            line?.lastValue != null ||
            line?.loss != null);
        const routeEntry = getRouteEntry(route, slot.carrier, slot.family);
        const routeText = formatRouteBadgeText(routeEntry);
        const routeTone = resolveRouteTagTone(routeEntry?.route);
        const routeIsUnknown = isUnknownRoute(routeEntry?.route);
        const routeTooltip = routeText
          ? formatRouteTooltip(routeEntry, slot.carrier, slot.family)
          : undefined;
        return {
          slot,
          label,
          line,
          buckets,
          hasPingData,
          routeText,
          routeTone,
          routeIsUnknown,
          routeTooltip,
        };
      }),
    [bucketCount, bucketNow, matchedBySlot, region, route, visibleSlots],
  );

  const testedAtText = formatRouteTestedAt(route?.tested_at);

  const handleRetest = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    void triggerRetest();
  };

  return (
    <div
      className={clsx("tri-net-details", `is-${density}`, className)}
      role="group"
      aria-label="三网延迟与回程详情"
    >
      <div className="tri-net-rows">
        {rows.map((row) => (
          <TriNetRow
            key={row.slot.key}
            slot={row.slot}
            label={row.label}
            line={row.line}
            buckets={row.buckets}
            hasPingData={row.hasPingData}
            routeText={row.routeText}
            routeTone={row.routeTone}
            routeIsUnknown={row.routeIsUnknown}
            routeTooltip={row.routeTooltip}
            density={density}
            redrawKey={redrawKey}
          />
        ))}
      </div>

      <div className="tri-net-footer">
        <span className="tri-net-tested-at tabular">
          回程 · {testedAtText}
        </span>
        <button
          type="button"
          className={clsx(
            "tri-net-retest-btn",
            isPending && "is-pending",
            justCompleted && "is-done",
          )}
          disabled={!canRetest || isPending}
          onClick={handleRetest}
          title={
            isPending
              ? "回程检测进行中…"
              : !canRetest
                ? "当前不可重测"
                : "立即重新检测三网回程线路"
          }
        >
          {isPending ? (
            <>
              <RefreshCw size={12} strokeWidth={2.2} className="route-bar-spin" />
              <span>检测中</span>
            </>
          ) : justCompleted ? (
            <>
              <Check size={12} strokeWidth={2.4} />
              <span>已更新</span>
            </>
          ) : (
            <>
              <RotateCw size={12} strokeWidth={2.1} />
              <span>重测</span>
            </>
          )}
        </button>
      </div>

      {feedback && (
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
