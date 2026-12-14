import type {
  HomepagePingLine,
  NodeRouteEntry,
  NodeRouteFamilyMap,
  NodeRouteInfo,
  RouteCarrier,
  RouteFamily,
} from "@/types/komari";

export const DEFAULT_ROUTE_REGION = "福建";

export const ROUTE_CARRIERS: readonly RouteCarrier[] = ["ct", "cu", "cm"] as const;
export const ROUTE_FAMILIES: readonly RouteFamily[] = ["v4", "v6"] as const;

export const CARRIER_SHORT_LABEL: Record<RouteCarrier, string> = {
  ct: "电",
  cu: "联",
  cm: "移",
};

export const CARRIER_FULL_LABEL: Record<RouteCarrier, string> = {
  ct: "电信",
  cu: "联通",
  cm: "移动",
};

export interface TriNetSlot {
  key: `${RouteCarrier}:${RouteFamily}`;
  carrier: RouteCarrier;
  family: RouteFamily;
}

export const TRI_NET_SLOTS: readonly TriNetSlot[] = [
  { key: "ct:v4", carrier: "ct", family: "v4" },
  { key: "cu:v4", carrier: "cu", family: "v4" },
  { key: "cm:v4", carrier: "cm", family: "v4" },
  { key: "ct:v6", carrier: "ct", family: "v6" },
  { key: "cu:v6", carrier: "cu", family: "v6" },
  { key: "cm:v6", carrier: "cm", family: "v6" },
] as const;

export type RouteTagTone = "orange" | "purple" | "cyan" | "blue" | "red" | "gray";

/**
 * 按约定文档配色：
 * CN2 GIA / CN2 GT -> 橙 (orange)
 * 9929 -> 紫 (purple)
 * CMIN2 / CMI -> 青 (cyan)
 * CTG / 163 -> 蓝 (blue)
 * 4837 -> 红 (red)
 * unknown / 其他 -> 灰 (gray)
 */
export function resolveRouteTagTone(route: string | null | undefined): RouteTagTone {
  const normalized = (route ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!normalized || normalized === "UNKNOWN") return "gray";
  if (normalized.includes("CN2")) return "orange";
  if (normalized.includes("9929") || normalized === "CUII") return "purple";
  if (normalized.includes("CMIN2") || normalized.includes("CMI")) return "cyan";
  if (normalized.includes("CTG") || normalized.includes("163")) return "blue";
  if (normalized.includes("4837")) return "red";
  return "gray";
}

export const UNKNOWN_ROUTE_BADGE_TEXT = "—";

export function isUnknownRoute(route: string | null | undefined): boolean {
  return (route ?? "").trim().toUpperCase() === "UNKNOWN";
}

export function formatRouteBadgeText(entry: NodeRouteEntry | null | undefined): string | null {
  const name = entry?.route?.trim();
  if (!name) return null;
  if (isUnknownRoute(name)) return UNKNOWN_ROUTE_BADGE_TEXT;
  return name;
}

export function formatRouteTooltip(
  entry: NodeRouteEntry | null | undefined,
  carrier?: RouteCarrier | null,
  family?: RouteFamily | null,
): string {
  const prefix =
    carrier && family
      ? `${CARRIER_FULL_LABEL[carrier]} ${family.toUpperCase()} `
      : "";
  const name = entry?.route?.trim();
  if (!name) {
    return `${prefix}暂无回程结果`;
  }
  if (isUnknownRoute(name)) {
    return `${prefix}回程：已到达目标，未识别骨干线路`;
  }
  return `${prefix}回程：${name}${entry?.inferred ? "（依据骨干特征推断）" : ""}`;
}

export function resolveRouteRegion(route: NodeRouteInfo | null | undefined): string {
  const region = route?.region?.trim();
  return region || DEFAULT_ROUTE_REGION;
}

export function isRouteCarrier(value: unknown): value is RouteCarrier {
  return value === "ct" || value === "cu" || value === "cm";
}

export function isRouteFamily(value: unknown): value is RouteFamily {
  return value === "v4" || value === "v6";
}

function sanitizeRouteEntry(raw: unknown): NodeRouteEntry | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const route =
    typeof obj.route === "string" && obj.route.trim().length > 0
      ? obj.route.trim()
      : null;
  return {
    route,
    inferred: obj.inferred === true,
  };
}

function sanitizeRouteFamilyMap(raw: unknown): NodeRouteFamilyMap | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const ct = sanitizeRouteEntry(obj.ct);
  const cu = sanitizeRouteEntry(obj.cu);
  const cm = sanitizeRouteEntry(obj.cm);
  if (!ct && !cu && !cm) return null;
  return {
    ...(ct ? { ct } : {}),
    ...(cu ? { cu } : {}),
    ...(cm ? { cm } : {}),
  };
}

export function sanitizeNodeRoute(raw: unknown): NodeRouteInfo | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const testedAt =
    typeof obj.tested_at === "number" && Number.isFinite(obj.tested_at) && obj.tested_at > 0
      ? obj.tested_at
      : 0;
  const region =
    typeof obj.region === "string" && obj.region.trim().length > 0
      ? obj.region.trim()
      : undefined;
  return {
    tested_at: testedAt,
    ...(region ? { region } : {}),
    pending: obj.pending === true,
    pending_request_id: typeof obj.pending_request_id === "string" ? obj.pending_request_id : null,
    completed_request_id: typeof obj.completed_request_id === "string" ? obj.completed_request_id : null,
    can_retest: obj.can_retest === true,
    v4: sanitizeRouteFamilyMap(obj.v4),
    v6: sanitizeRouteFamilyMap(obj.v6),
  };
}

export function sanitizeNodeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function hasRouteFamilyEntries(familyMap: NodeRouteFamilyMap | null | undefined): boolean {
  if (!familyMap) return false;
  return ROUTE_CARRIERS.some((carrier) => Boolean(familyMap[carrier]?.route?.trim()));
}

export function getAvailableRouteFamilies(route: NodeRouteInfo | null | undefined): RouteFamily[] {
  if (!route) return [];
  const families: RouteFamily[] = [];
  if (hasRouteFamilyEntries(route.v4)) families.push("v4");
  if (hasRouteFamilyEntries(route.v6)) families.push("v6");
  return families;
}

export function getRouteEntry(
  route: NodeRouteInfo | null | undefined,
  carrier: RouteCarrier,
  family: RouteFamily,
): NodeRouteEntry | null {
  const familyMap = family === "v6" ? route?.v6 : route?.v4;
  return familyMap?.[carrier] ?? null;
}

export function resolvePingLineRouteSlot(
  line: Pick<HomepagePingLine, "carrier" | "family" | "taskName">,
): { carrier: RouteCarrier; family: RouteFamily } | null {
  const carrier = isRouteCarrier(line.carrier)
    ? line.carrier
    : inferPingCarrierFromName(line.taskName);
  if (!carrier) return null;
  const family = isRouteFamily(line.family)
    ? line.family
    : inferPingFamilyFromName(line.taskName);
  return family ? { carrier, family } : null;
}

/**
 * 为单条 Ping 任务行匹配对应的回程线路结果（优先使用显式 carrier/family，空则按任务名回退）。
 */
export function resolvePingLineRouteEntry(
  route: NodeRouteInfo | null | undefined,
  line: Pick<HomepagePingLine, "carrier" | "family" | "taskName">,
): NodeRouteEntry | null {
  if (!route) return null;
  const slot = resolvePingLineRouteSlot(line);
  return slot ? getRouteEntry(route, slot.carrier, slot.family) : null;
}

/**
 * 格式化回程检测时间为 `MM/DD HH:mm`（本地时区）。
 * 兼容秒级时间戳与毫秒级时间戳。
 */
export function formatRouteTestedAt(testedAt: number | null | undefined): string {
  if (typeof testedAt !== "number" || !Number.isFinite(testedAt) || testedAt <= 0) {
    return "—";
  }
  const ms = testedAt > 1_000_000_000_000 ? testedAt : testedAt * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "—";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

export function inferPingCarrierFromName(name: string | null | undefined): RouteCarrier | null {
  const raw = (name ?? "").replaceAll("_", " ");
  const candidates: RouteCarrier[] = [];
  if (/电信|\b(ct|chinanet|(?:china)?telecom|189)\b/i.test(raw)) candidates.push("ct");
  if (/联通|\b(cu|(?:china)?unicom|10010)\b/i.test(raw)) candidates.push("cu");
  if (/移动|\b(cm|cmcc|cmi|(?:china)?mobile|10086)\b/i.test(raw)) candidates.push("cm");
  return candidates.length === 1 ? candidates[0] : null;
}

export function inferPingFamilyFromName(name: string | null | undefined): RouteFamily | null {
  const raw = name ?? "";
  const v4 = /(?:^|[^a-z0-9])(?:ip)?v4(?![a-z0-9])/i.test(raw);
  const v6 = /(?:^|[^a-z0-9])(?:ip)?v6(?![a-z0-9])/i.test(raw);
  if (v4 && v6) return null;
  return v6 ? "v6" : "v4";
}

export function matchTriNetPingLines(
  lines: readonly HomepagePingLine[],
): Map<TriNetSlot["key"], HomepagePingLine> {
  const matched = new Map<TriNetSlot["key"], HomepagePingLine>();
  const priority = (line: HomepagePingLine) => Number(Boolean(line.carrier)) + Number(Boolean(line.family));
  const ordered = [...lines].sort((a, b) => priority(b) - priority(a) || a.taskId - b.taskId);
  for (const line of ordered) {
    const carrier = line.carrier ?? inferPingCarrierFromName(line.taskName);
    const family = line.family ?? inferPingFamilyFromName(line.taskName);
    if (!carrier || !family) continue;
    const key = `${carrier}:${family}` as const;
    if (!matched.has(key)) matched.set(key, line);
  }
  return matched;
}

/**
 * T04 规范：有匹配 ping 任务时用任务名，否则用 `{region}电信/联通/移动(+V6)`，region 缺省为「福建」。
 */
export function resolveTriNetRowLabel(
  slot: TriNetSlot,
  matchedLine: Pick<HomepagePingLine, "taskName"> | undefined,
  region?: string | null,
): string {
  const taskName = matchedLine?.taskName?.trim();
  if (taskName) return taskName;
  const resolvedRegion = region?.trim() || DEFAULT_ROUTE_REGION;
  const carrierLabel = CARRIER_FULL_LABEL[slot.carrier];
  return slot.family === "v6"
    ? `${resolvedRegion}${carrierLabel}V6`
    : `${resolvedRegion}${carrierLabel}`;
}

export interface SelectVisibleTriNetSlotsParams {
  hasIpv4?: boolean | null;
  hasIpv6?: boolean | null;
  route?: NodeRouteInfo | null;
  matchedPingLines?: ReadonlyMap<TriNetSlot["key"], HomepagePingLine>;
}

export function selectVisibleTriNetSlots({
  hasIpv4,
  hasIpv6,
  route,
  matchedPingLines,
}: SelectVisibleTriNetSlotsParams): readonly TriNetSlot[] {
  const hasV4Route = hasRouteFamilyEntries(route?.v4);
  const hasV6Route = hasRouteFamilyEntries(route?.v6);
  const hasSuccessfulPing = (family: RouteFamily) => TRI_NET_SLOTS.some((slot) => {
    if (slot.family !== family) return false;
    const line = matchedPingLines?.get(slot.key);
    return line && ((line.lastValue != null && line.lastValue >= 0) ||
      line.samples.some((sample) => sample.value >= 0 && sample.loss !== 100));
  });

  const supportsV6 = Boolean(hasIpv6 || hasV6Route || hasSuccessfulPing("v6"));
  if (!supportsV6) {
    return TRI_NET_SLOTS.filter((slot) => slot.family === "v4");
  }

  const isV6Only = !hasIpv4 && !hasV4Route && !hasSuccessfulPing("v4");
  if (isV6Only) {
    return TRI_NET_SLOTS.filter((slot) => slot.family === "v6");
  }

  return TRI_NET_SLOTS;
}

export interface ResolveVisibleTriNetParams {
  hasIpv4?: boolean | null;
  hasIpv6?: boolean | null;
  route?: NodeRouteInfo | null;
  pingLines: readonly HomepagePingLine[];
}

export function resolveVisibleTriNetSlots({
  hasIpv4,
  hasIpv6,
  route,
  pingLines,
}: ResolveVisibleTriNetParams): {
  matchedBySlot: Map<TriNetSlot["key"], HomepagePingLine>;
  visibleSlots: readonly TriNetSlot[];
} {
  const matchedBySlot = matchTriNetPingLines(pingLines);
  const visibleSlots = selectVisibleTriNetSlots({
    hasIpv4,
    hasIpv6,
    route,
    matchedPingLines: matchedBySlot,
  });
  return { matchedBySlot, visibleSlots };
}

/**
 * 返回当前节点在 `NodeTriNetDetails` 中实际可见并展示的 Ping 任务 ID 集合，
 * 供标准卡片对多线/单线 Ping 区块做精确去重（保留非重叠的自定义或同运营商额外线路）。
 */
export function getVisibleTriNetTaskIds(params: ResolveVisibleTriNetParams): Set<number> {
  const { matchedBySlot, visibleSlots } = resolveVisibleTriNetSlots(params);
  const taskIds = new Set<number>();
  for (const slot of visibleSlots) {
    const line = matchedBySlot.get(slot.key);
    if (line) taskIds.add(line.taskId);
  }
  return taskIds;
}
