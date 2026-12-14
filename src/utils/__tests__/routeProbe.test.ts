import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatRouteBadgeText,
  formatRouteTestedAt,
  formatRouteTooltip,
  getAvailableRouteFamilies,
  getVisibleTriNetTaskIds,
  isUnknownRoute,
  matchTriNetPingLines,
  resolvePingLineRouteEntry,
  resolveRouteRegion,
  resolveRouteTagTone,
  resolveTriNetRowLabel,
  sanitizeNodeRoute,
  sanitizeNodeTags,
  selectVisibleTriNetSlots,
  TRI_NET_SLOTS,
} from "@/utils/routeProbe";
import { calculateCarrierLoss } from "@/utils/carrierLoss";
import { convertMonitorNodeToInfo, safeMonitorNodes } from "@/types/monitor";
import { normalizeThemeSettings } from "@/utils/themeSettings";
import { ApiRequestError, triggerNodeRouteTest } from "@/services/api";
import type { HomepagePingLine } from "@/types/komari";

function makePingLine(
  overrides: Partial<HomepagePingLine> & Pick<HomepagePingLine, "taskId" | "taskName">,
): HomepagePingLine {
  return {
    client: "node-1",
    isAssigned: true,
    loadState: "ready",
    lastValue: 120,
    samples: [],
    max: 150,
    loss: 0,
    ...overrides,
  };
}

describe("routeProbe utilities", () => {
  it("maps route types strictly according to contract palette", () => {
    expect(resolveRouteTagTone("CN2 GIA")).toBe("orange");
    expect(resolveRouteTagTone("CN2 GT")).toBe("orange");
    expect(resolveRouteTagTone("9929")).toBe("purple");
    expect(resolveRouteTagTone("CMIN2")).toBe("cyan");
    expect(resolveRouteTagTone("CMI")).toBe("cyan");
    expect(resolveRouteTagTone("CTG")).toBe("blue");
    expect(resolveRouteTagTone("163")).toBe("blue");
    expect(resolveRouteTagTone("4837")).toBe("red");
    expect(resolveRouteTagTone("unknown")).toBe("gray");
    expect(resolveRouteTagTone(null)).toBe("gray");
  });

  it("formats inferred route badges without trailing asterisk and unknown routes as em-dash", () => {
    expect(isUnknownRoute("unknown")).toBe(true);
    expect(isUnknownRoute(" UNKNOWN ")).toBe(true);
    expect(isUnknownRoute(null)).toBe(false);
    expect(isUnknownRoute("CN2 GIA")).toBe(false);

    expect(formatRouteBadgeText({ route: "CN2 GIA", inferred: true })).toBe("CN2 GIA");
    expect(formatRouteBadgeText({ route: "4837", inferred: true })).toBe("4837");
    expect(formatRouteBadgeText({ route: "CMIN2", inferred: true })).toBe("CMIN2");
    expect(formatRouteBadgeText({ route: "9929", inferred: false })).toBe("9929");
    expect(formatRouteBadgeText({ route: "unknown", inferred: false })).toBe("—");
    expect(formatRouteBadgeText({ route: "UNKNOWN", inferred: true })).toBe("—");
    expect(formatRouteBadgeText({ route: " unknown ", inferred: true })).toBe("—");
    expect(formatRouteBadgeText({ route: null, inferred: false })).toBeNull();
  });

  it("formats route tooltips distinguishing known, inferred, unknown, and empty entries", () => {
    expect(formatRouteTooltip({ route: "CN2 GIA", inferred: true }, "ct", "v4")).toBe(
      "电信 V4 回程：CN2 GIA（依据骨干特征推断）",
    );
    expect(formatRouteTooltip({ route: "9929", inferred: false }, "cu", "v6")).toBe(
      "联通 V6 回程：9929",
    );
    expect(formatRouteTooltip({ route: "unknown", inferred: false }, "ct", "v4")).toBe(
      "电信 V4 回程：已到达目标，未识别骨干线路",
    );
    expect(formatRouteTooltip({ route: "UNKNOWN", inferred: true }, "cm", "v6")).toBe(
      "移动 V6 回程：已到达目标，未识别骨干线路",
    );
    expect(formatRouteTooltip({ route: null, inferred: false }, "cm", "v4")).toBe(
      "移动 V4 暂无回程结果",
    );
    expect(formatRouteTooltip(null, "ct", "v4")).toBe("电信 V4 暂无回程结果");
  });

  it("reports available route families only when non-empty route entries exist", () => {
    const v4Map = {
      ct: { route: "CN2 GIA", inferred: false },
      cu: { route: "9929", inferred: false },
      cm: { route: "CMIN2", inferred: false },
    };
    const v6Map = {
      ct: { route: "163", inferred: false },
      cu: { route: "4837", inferred: false },
      cm: { route: "CMI", inferred: false },
    };

    expect(getAvailableRouteFamilies(null)).toEqual([]);
    expect(
      getAvailableRouteFamilies({
        tested_at: 1,
        pending: false,
        can_retest: false,
        v4: v4Map,
        v6: null,
      }),
    ).toEqual(["v4"]);
    expect(
      getAvailableRouteFamilies({
        tested_at: 1,
        pending: false,
        can_retest: false,
        v4: null,
        v6: v6Map,
      }),
    ).toEqual(["v6"]);
    expect(
      getAvailableRouteFamilies({
        tested_at: 1,
        pending: false,
        can_retest: false,
        v4: v4Map,
        v6: v6Map,
      }),
    ).toEqual(["v4", "v6"]);
    expect(
      getAvailableRouteFamilies({
        tested_at: 1,
        pending: false,
        can_retest: false,
        v4: { ct: { route: "unknown", inferred: false } },
        v6: null,
      }),
    ).toEqual(["v4"]);
    expect(
      getAvailableRouteFamilies({
        tested_at: 1,
        pending: false,
        can_retest: false,
        v4: v4Map,
        v6: { ct: { route: null, inferred: false } },
      }),
    ).toEqual(["v4"]);
  });

  it("defaults region to 福建 and uses matched task name when present (T04)", () => {
    expect(resolveRouteRegion(null)).toBe("福建");
    expect(resolveRouteRegion({ tested_at: 1, pending: false, can_retest: false, v4: null, v6: null })).toBe("福建");
    expect(
      resolveRouteRegion({
        tested_at: 1,
        region: "广东",
        pending: false,
        can_retest: false,
        v4: null,
        v6: null,
      }),
    ).toBe("广东");

    expect(resolveTriNetRowLabel(TRI_NET_SLOTS[0], undefined, null)).toBe("福建电信");
    expect(resolveTriNetRowLabel(TRI_NET_SLOTS[4], undefined, null)).toBe("福建联通V6");
    expect(resolveTriNetRowLabel(TRI_NET_SLOTS[0], undefined, "上海")).toBe("上海电信");
    expect(
      resolveTriNetRowLabel(
        TRI_NET_SLOTS[0],
        { taskName: "厦门电信" },
        "福建",
      ),
    ).toBe("厦门电信");
  });

  it("matches ping lines by explicit carrier/family first and falls back to task name", () => {
    const lines: HomepagePingLine[] = [
      makePingLine({ taskId: 10, taskName: "电信备选", lastValue: 200 }),
      makePingLine({
        taskId: 1,
        taskName: "自定义A",
        carrier: "ct",
        family: "v4",
        lastValue: 110,
      }),
      makePingLine({ taskId: 2, taskName: "福建联通", lastValue: 130 }),
      makePingLine({ taskId: 3, taskName: "福建移动v6", lastValue: 155 }),
      makePingLine({
        taskId: 4,
        taskName: "联通V6测试",
        carrier: "cu",
        family: null,
        lastValue: 145,
      }),
    ];

    const matched = matchTriNetPingLines(lines);
    expect(matched.get("ct:v4")?.taskId).toBe(1);
    expect(matched.get("cu:v4")?.taskId).toBe(2);
    expect(matched.get("cm:v6")?.taskId).toBe(3);
    expect(matched.get("cu:v6")?.taskId).toBe(4);
    expect(matched.get("ct:v6")).toBeUndefined();
    expect(matched.get("cm:v4")).toBeUndefined();
  });

  it("resolves route entry for individual ping lines using explicit carrier/family or name fallback", () => {
    const route = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: {
        ct: { route: "CN2 GIA", inferred: true },
        cu: { route: "9929", inferred: false },
        cm: { route: "CMIN2", inferred: false },
      },
      v6: {
        ct: { route: "163", inferred: false },
        cu: { route: "4837", inferred: true },
        cm: { route: "CMI", inferred: false },
      },
    };

    expect(
      resolvePingLineRouteEntry(route, {
        taskName: "自定义A",
        carrier: "ct",
        family: "v4",
      }),
    ).toEqual({ route: "CN2 GIA", inferred: true });
    expect(
      resolvePingLineRouteEntry(route, {
        taskName: "福建联通",
        carrier: null,
        family: null,
      }),
    ).toEqual({ route: "9929", inferred: false });
    expect(
      resolvePingLineRouteEntry(route, {
        taskName: "福建联通V6",
        carrier: null,
        family: null,
      }),
    ).toEqual({ route: "4837", inferred: true });
    expect(
      resolvePingLineRouteEntry(route, {
        taskName: "未知任务",
        carrier: null,
        family: null,
      }),
    ).toBeNull();
    expect(resolvePingLineRouteEntry(null, { taskName: "福建电信" })).toBeNull();
  });

  it("prefers explicit bindings to names, ignores ambiguity and uses the same carrier in the overview", () => {
    const lines = [
      makePingLine({ taskId: 1, taskName: "CT_V6" }),
      makePingLine({ taskId: 2, taskName: "电信", family: "v6" }),
      makePingLine({ taskId: 3, taskName: "电信联通" }),
      makePingLine({ taskId: 4, taskName: "移动 V4/V6" }),
      makePingLine({ taskId: 5, taskName: "移动 v60" }),
      makePingLine({ taskId: 6, taskName: "电信", carrier: "cu", family: "v4", loss: 10 }),
    ];
    const matched = matchTriNetPingLines(lines);
    expect(matched.get("ct:v6")?.taskId).toBe(2);
    expect(matched.has("ct:v4")).toBe(false);
    expect(matched.has("cm:v6")).toBe(false);
    expect(matched.get("cm:v4")?.taskId).toBe(5);
    expect(matched.get("cu:v4")?.taskId).toBe(6);
    const summary = calculateCarrierLoss(new Map([["node-1", [lines[5]]]]), new Map());
    expect(summary.cu.loss).toBe(10);
    expect(summary.ct.loss).toBeNull();
  });

  it.each(["v4", "v6"] as const)("does not infer %s capability just from assignments or loss", (family) => {
    const slots = (samples: HomepagePingLine["samples"]) => selectVisibleTriNetSlots({
      hasIpv4: family === "v6",
      hasIpv6: family === "v4",
      matchedPingLines: matchTriNetPingLines([
        makePingLine({ taskId: 1, taskName: "移动", family, lastValue: null, samples }),
      ]),
    });
    expect(slots([]).some((slot) => slot.family === family)).toBe(false);
    expect(slots([{ time: 1, value: -1, loss: 100 }])).toHaveLength(3);
    expect(slots([{ time: 1, value: 10, loss: 0 }])).toHaveLength(6);
  });

  it("selects visible tri-net slots based on v4/v6 capability, routes, and matched pings", () => {
    const v4Route = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: {
        ct: { route: "163", inferred: false },
        cu: { route: "4837", inferred: false },
        cm: { route: "CMI", inferred: false },
      },
      v6: null,
    };
    const v6OnlyRoute = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: null,
      v6: {
        ct: { route: "9929", inferred: false },
        cu: { route: "9929", inferred: false },
        cm: { route: "CMIN2", inferred: false },
      },
    };
    const dualRoute = { ...v4Route, v6: v6OnlyRoute.v6 };

    // V4 单栈：隐藏 V6 三行，仅显示 V4 三行
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: true,
        hasIpv6: false,
        route: v4Route,
        matchedPingLines: new Map(),
      }).map((s) => s.key),
    ).toEqual(["ct:v4", "cu:v4", "cm:v4"]);

    // 空 v6 对象不误判为支持 V6
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: true,
        hasIpv6: false,
        route: { ...v4Route, v6: { ct: { route: null, inferred: false } } },
        matchedPingLines: new Map(),
      }).map((s) => s.key),
    ).toEqual(["ct:v4", "cu:v4", "cm:v4"]);

    // 双栈：完整显示 6 行（即使尚未测出 v6 回程）
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: true,
        hasIpv6: true,
        route: v4Route,
        matchedPingLines: new Map(),
      }).map((s) => s.key),
    ).toEqual(["ct:v4", "cu:v4", "cm:v4", "ct:v6", "cu:v6", "cm:v6"]);

    // 即使 hasIpv6=false，存在 v6 回程结果或已匹配 v6 ping 也显示 6 行
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: true,
        hasIpv6: false,
        route: dualRoute,
        matchedPingLines: new Map(),
      }),
    ).toHaveLength(6);
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: true,
        hasIpv6: false,
        route: v4Route,
        matchedPingLines: new Map([
          ["ct:v6", makePingLine({ taskId: 4, taskName: "福建电信V6", carrier: "ct", family: "v6" })],
        ]),
      }),
    ).toHaveLength(6);

    // 纯 V6 节点：隐藏 V4 三行，仅显示 V6 三行
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: false,
        hasIpv6: true,
        route: v6OnlyRoute,
        matchedPingLines: new Map(),
      }).map((s) => s.key),
    ).toEqual(["ct:v6", "cu:v6", "cm:v6"]);

    // 纯 V6 标记但存在 v4 回程或 v4 ping 时保留 6 行
    expect(
      selectVisibleTriNetSlots({
        hasIpv4: false,
        hasIpv6: true,
        route: dualRoute,
        matchedPingLines: new Map(),
      }),
    ).toHaveLength(6);

    // 未知状态：保留 V4 三行、隐藏 V6 三行
    expect(
      selectVisibleTriNetSlots({
        route: null,
        matchedPingLines: new Map(),
      }).map((s) => s.key),
    ).toEqual(["ct:v4", "cu:v4", "cm:v4"]);
  });

  it("returns only task IDs actually rendered in visible tri-net slots", () => {
    const v4Route = {
      tested_at: 1765359000,
      pending: false,
      can_retest: false,
      v4: { ct: { route: "CN2 GIA", inferred: false } },
      v6: null,
    };
    const pingLines = [
      makePingLine({ taskId: 2, taskName: "福建电信", carrier: "ct", family: "v4" }),
      makePingLine({ taskId: 3, taskName: "福建联通", carrier: "cu", family: "v4" }),
      makePingLine({ taskId: 4, taskName: "福建移动", carrier: "cm", family: "v4" }),
      makePingLine({ taskId: 16, taskName: "福建电信V6", carrier: "ct", family: "v6", lastValue: null }),
      makePingLine({ taskId: 20, taskName: "Cloudflare", carrier: null, family: null }),
      makePingLine({ taskId: 30, taskName: "上海电信", carrier: "ct", family: "v4" }),
    ];

    // V4 单栈：仅匹配 V4 三槽（2/3/4），不包含隐藏 V6(16)、自定义任务(20) 或同运营商次优任务(30)
    expect(
      Array.from(
        getVisibleTriNetTaskIds({
          hasIpv4: true,
          hasIpv6: false,
          route: v4Route,
          pingLines,
        }),
      ).sort((a, b) => a - b),
    ).toEqual([2, 3, 4]);

    // 双栈：V6 槽可见，因此包含 16，但仍不包含自定义任务(20)与次优 CT(30)
    expect(
      Array.from(
        getVisibleTriNetTaskIds({
          hasIpv4: true,
          hasIpv6: true,
          route: v4Route,
          pingLines,
        }),
      ).sort((a, b) => a - b),
    ).toEqual([2, 3, 4, 16]);
  });

  it("formats tested_at timestamp as MM/DD HH:mm", () => {
    const sample = new Date(2026, 11, 10, 17, 30, 0).getTime() / 1000;
    expect(formatRouteTestedAt(sample)).toBe("12/10 17:30");
    expect(formatRouteTestedAt(null)).toBe("—");
    expect(formatRouteTestedAt(0)).toBe("—");
  });

  it("sanitizes node tags, has_ipv4/has_ipv6, and route in convertMonitorNodeToInfo", () => {
    expect(sanitizeNodeTags([" 线路机 ", "线路机", "", 123])).toEqual(["线路机"]);
    expect(sanitizeNodeRoute(null)).toBeNull();
    expect(
      sanitizeNodeRoute({
        tested_at: 1765359000,
        v4: { ct: { route: "unknown", inferred: false }, cu: { route: null, inferred: false } },
        v6: null,
      })?.v4,
    ).toEqual({
      ct: { route: "unknown", inferred: false },
      cu: { route: null, inferred: false },
    });

    const [node] = safeMonitorNodes([
      {
        id: 42,
        name: "FJ-Test",
        sort: 1,
        tags: ["线路机", "双栈"],
        has_ipv4: true,
        has_ipv6: false,
        route: {
          tested_at: 1765359000,
          region: "福建",
          pending: false,
          can_retest: true,
          v4: {
            ct: { route: "CN2 GIA", inferred: true },
            cu: { route: "9929", inferred: false },
            cm: { route: "CMIN2", inferred: false },
          },
          v6: null,
        },
      },
    ]);

    const info = convertMonitorNodeToInfo(node);
    expect(info.node_tags).toEqual(["线路机", "双栈"]);
    expect(info.has_ipv4).toBe(true);
    expect(info.has_ipv6).toBe(false);
    expect(info.route?.region).toBe("福建");
    expect(info.route?.v4?.ct).toEqual({ route: "CN2 GIA", inferred: true });
    expect(info.route?.v6).toBeNull();
  });

  it("normalizes the 4 new route/tag/v4v6/tri-net theme toggles defaulting to true", () => {
    const defaults = normalizeThemeSettings({});
    expect(defaults.showNodeTags).toBe(true);
    expect(defaults.showIpStack).toBe(true);
    expect(defaults.showRouteBadges).toBe(true);
    expect(defaults.showTriNetDetails).toBe(true);

    const disabled = normalizeThemeSettings({
      showNodeTags: false,
      showIpStack: false,
      showRouteBadges: false,
      showTriNetDetails: false,
    });
    expect(disabled.showNodeTags).toBe(false);
    expect(disabled.showIpStack).toBe(false);
    expect(disabled.showRouteBadges).toBe(false);
    expect(disabled.showTriNetDetails).toBe(false);
  });
});

describe("triggerNodeRouteTest endpoint and error handling", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("calls admin endpoint when logged in and public endpoint when guest", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        status: 202,
        headers: new Headers(),
        text: async () => "",
      };
    });

    await triggerNodeRouteTest("node-1", true);
    await triggerNodeRouteTest("node-1", false);
    expect(calls).toEqual([
      "/api/nodes/node-1/route-test",
      "/api/public/nodes/node-1/route-test",
    ]);
  });

  it("surfaces 409 offline and 429 cooldown errors cleanly", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: new Headers({ "content-type": "text/plain; charset=utf-8" }),
      text: async () => "节点离线",
    });
    await expect(triggerNodeRouteTest("node-off", true)).rejects.toMatchObject({
      status: 409,
      message: "节点离线",
    });

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => "",
    });
    try {
      await triggerNodeRouteTest("node-cool", false);
      expect.unreachable("should reject");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiRequestError);
      expect((err as ApiRequestError).status).toBe(429);
      expect((err as ApiRequestError).message).toContain("30 分钟");
    }
  });
});
