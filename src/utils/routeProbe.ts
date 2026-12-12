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

export function formatRouteBadgeText(entry: NodeRouteEntry | null | undefined): string | null {
  const name = entry?.route?.trim();
  if (!name) return null;
  return entry?.inferred ? `${name}*` : name;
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

/**
 * 为单条 Ping 任务行匹配对应的回程线路结果（优先使用显式 carrier/family，空则按任务名回退）。
 */
export function resolvePingLineRouteEntry(
  route: NodeRouteInfo | null | undefined,
  line: Pick<HomepagePingLine, "carrier" | "family" | "taskName">,
): NodeRouteEntry | null {
  if (!route) return null;
  const carrier = isRouteCarrier(line.carrier)
    ? line.carrier
    : inferPingCarrierFromName(line.taskName);
  if (!carrier) return null;
  const family = isRouteFamily(line.family)
    ? line.family
    : inferPingFamilyFromName(line.taskName);
  return getRouteEntry(route, carrier, family);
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
  const raw = (name ?? "").trim();
  if (!raw) return null;
  if (raw.includes("电信") || /(?:^|[^a-z])(ct|chinanet|telecom)(?:[^a-z]|$)/i.test(raw)) {
    return "ct";
  }
  if (raw.includes("联通") || /(?:^|[^a-z])(cu|unicom)(?:[^a-z]|$)/i.test(raw)) {
    return "cu";
  }
  if (raw.includes("移动") || /(?:^|[^a-z])(cm|cmcc|mobile)(?:[^a-z]|$)/i.test(raw)) {
    return "cm";
  }
  return null;
}

export function inferPingFamilyFromName(name: string | null | undefined): RouteFamily {
  const raw = (name ?? "").trim();
  if (/v6|ipv6/i.test(raw)) return "v6";
  return "v4";
}

/**
 * 将节点的 ping 任务列表按 (carrier, family) 映射到 6 行三网槽位：
 * 1. 优先匹配显式 carrier + family 字段；
 * 2. 仅显式 carrier 时按名称回退推断 family；
 * 3. carrier/family 均为空时按名称回退（含 电信/联通/移动，含 V6/v6 为 v6）。
 */
export function matchTriNetPingLines(
  lines: readonly HomepagePingLine[],
): Map<TriNetSlot["key"], HomepagePingLine> {
  const matched = new Map<TriNetSlot["key"], HomepagePingLine>();

  // 第一轮：显式 carrier + 显式 family
  for (const line of lines) {
    if (isRouteCarrier(line.carrier) && isRouteFamily(line.family)) {
      const key = `${line.carrier}:${line.family}` as TriNetSlot["key"];
      if (!matched.has(key)) matched.set(key, line);
    }
  }

  // 第二轮：显式 carrier + 名称推断 family
  for (const line of lines) {
    if (isRouteCarrier(line.carrier) && !isRouteFamily(line.family)) {
      const family = inferPingFamilyFromName(line.taskName);
      const key = `${line.carrier}:${family}` as TriNetSlot["key"];
      if (!matched.has(key)) matched.set(key, line);
    }
  }

  // 第三轮：按名称回退匹配 carrier（family 优先取显式字段，否则按名称推断）
  for (const line of lines) {
    if (isRouteCarrier(line.carrier)) continue;
    const carrier = inferPingCarrierFromName(line.taskName);
    if (!carrier) continue;
    const family = isRouteFamily(line.family)
      ? line.family
      : inferPingFamilyFromName(line.taskName);
    const key = `${carrier}:${family}` as TriNetSlot["key"];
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

/**
 * 按节点 IPv4/IPv6 能力、回程结果与已匹配 ping 任务决定展示哪些三网详情行：
 * - supportsV6 = hasIpv6 || route?.v6 有结果 || 存在已匹配的 v6 ping 任务；
 *   - !supportsV6 时隐藏所有 3 行 V6，仅展示 V4 的 3 行；
 *   - supportsV6 时展示 V6 的 3 行；
 * - 纯 V6 节点（supportsV6 && !hasIpv4 && route?.v4 无结果 && 无已匹配的 v4 ping 任务）：
 *   隐藏 V4 的 3 行，仅展示 V6 的 3 行；其余情况（含双栈及未知状态）保留 V4 的 3 行。
 */
export function selectVisibleTriNetSlots({
  hasIpv4,
  hasIpv6,
  route,
  matchedPingLines,
}: SelectVisibleTriNetSlotsParams): readonly TriNetSlot[] {
  const hasV4Route = hasRouteFamilyEntries(route?.v4);
  const hasV6Route = hasRouteFamilyEntries(route?.v6);
  const v4SlotsHaveMatchedPing = Boolean(
    matchedPingLines &&
      TRI_NET_SLOTS.some(
        (slot) => slot.family === "v4" && matchedPingLines.has(slot.key),
      ),
  );
  const v6SlotsHaveMatchedPing = Boolean(
    matchedPingLines &&
      TRI_NET_SLOTS.some(
        (slot) => slot.family === "v6" && matchedPingLines.has(slot.key),
      ),
  );

  const supportsV6 = Boolean(hasIpv6 || hasV6Route || v6SlotsHaveMatchedPing);
  if (!supportsV6) {
    return TRI_NET_SLOTS.filter((slot) => slot.family === "v4");
  }

  const isV6Only = !hasIpv4 && !hasV4Route && !v4SlotsHaveMatchedPing;
  if (isV6Only) {
    return TRI_NET_SLOTS.filter((slot) => slot.family === "v6");
  }

  return TRI_NET_SLOTS;
}
