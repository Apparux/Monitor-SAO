import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_THEME_SETTINGS, type ResolvedThemeSettings } from "@/utils/themeSettings";
import type {
  HomepagePingDisplayLine,
  HomepagePingLine,
  NodeRouteInfo,
  PingOverviewItem,
} from "@/types/komari";

let mockThemeSettings: ResolvedThemeSettings & { isReady: boolean } = {
  ...DEFAULT_THEME_SETTINGS,
  isReady: true,
};
let mockModel: Record<string, unknown> = {};

vi.mock("@/hooks/useThemeSettings", () => ({
  useThemeSettings: () => mockThemeSettings,
}));

vi.mock("@/hooks/usePreferences", () => ({
  usePreferences: () => ({ resolvedAppearance: "light" }),
}));

vi.mock("@/hooks/useMetricColors", () => ({
  useMetricColorsVersion: () => 0,
}));

vi.mock("@/hooks/useNodeCardModel", () => ({
  useNodeCardModel: () => mockModel,
}));

vi.mock("@/components/node/MetricBar", () => ({
  MetricBar: ({ label, detailText }: { label: string; detailText?: string }) => (
    <div data-testid={`metric-${label}`} data-detail={detailText ?? ""} />
  ),
}));

vi.mock("@/components/node/LatencyBars", () => ({
  LatencyBars: () => <div data-testid="latency-bars" />,
}));

vi.mock("@/components/node/QualityBars", () => ({
  QualityBars: () => <div data-testid="quality-bars" />,
}));

vi.mock("@/components/node/CanvasStrip", () => ({
  CanvasStrip: () => <div data-testid="canvas-strip" />,
  mixSrgbTowardWhite: (color: string) => color,
  safeCanvasColor: (color: string) => color,
}));

vi.mock("@/components/node/NodeTodayTrafficPopover", () => ({
  NodeTodayTrafficPopover: () => null,
}));

import { NodeCard } from "@/components/node/NodeCard";

const V4_ROUTE: NodeRouteInfo = {
  tested_at: 1765359000,
  region: "福建",
  pending: false,
  can_retest: true,
  v4: {
    ct: { route: "CN2 GIA", inferred: true },
    cu: { route: "4837", inferred: true },
    cm: { route: "CMIN2", inferred: true },
  },
  v6: null,
};

function makeLine(
  overrides: Partial<HomepagePingDisplayLine> & Pick<HomepagePingLine, "taskId" | "taskName">,
): HomepagePingDisplayLine {
  return {
    client: "node-7",
    isAssigned: true,
    loadState: "ready",
    lastValue: 155,
    samples: [],
    max: 180,
    loss: 0,
    buckets: [],
    ...overrides,
  };
}

const TRI_NET_V4_LINES: HomepagePingDisplayLine[] = [
  makeLine({ taskId: 2, taskName: "福建电信", carrier: "ct", family: "v4", lastValue: 155 }),
  makeLine({ taskId: 3, taskName: "福建联通", carrier: "cu", family: "v4", lastValue: 162 }),
  makeLine({ taskId: 4, taskName: "福建移动", carrier: "cm", family: "v4", lastValue: 148 }),
];

const EMPTY_PING: PingOverviewItem = {
  client: "node-7",
  isAssigned: false,
  loadState: "ready",
  lastValue: null,
  samples: [],
  max: 1,
  loss: null,
};

function createBaseModel(overrides: Record<string, unknown> = {}) {
  return {
    node: {
      uuid: "node-7",
      name: "ShanDun_DE",
      group: "",
      region: "DE",
      hidden: false,
      cpu_name: "EPYC",
      cpu_cores: 1,
      arch: "x86_64",
      virtualization: "KVM",
      os: "debian",
      kernel_version: "6.12",
      gpu_name: "",
      mem_total: 1024 ** 3,
      swap_total: 0,
      disk_total: 10 * 1024 ** 3,
      weight: 0,
      price: 3,
      billing_cycle: "monthly",
      auto_renewal: false,
      currency: "USD",
      expired_at: null,
      tags: "",
      public_remark: "",
      traffic_limit: 0,
      traffic_limit_type: "sum",
      ipv4: "",
      ipv6: "",
      node_tags: [],
      has_ipv4: true,
      has_ipv6: false,
      bandwidth: null,
      route: V4_ROUTE,
      created_at: "",
      updated_at: "",
      online: true,
      cpuPct: 3,
      ramUsed: 512 * 1024 ** 2,
      ramTotal: 1024 ** 3,
      ramPct: 50,
      swapUsed: 0,
      swapTotal: 0,
      diskUsed: 3 * 1024 ** 3,
      diskTotal: 10 * 1024 ** 3,
      diskPct: 30,
      load1: 0.1,
      load5: 0.2,
      load15: 0.3,
      netUp: 1024,
      netDown: 2048,
      trafficUp: 1024 ** 3,
      trafficDown: 1024 ** 3,
      connectionsTcp: 10,
      connectionsUdp: 2,
      uptime: 86400,
      processes: 80,
      updatedAt: Date.now(),
    },
    traffic: {
      fraction: 0.1,
      color: "#10b981",
      remainingLabel: "∞",
      detail: "1 GB / ∞",
      typeLabel: "双向",
    },
    trafficTrend: { up: [], down: [] },
    ping: EMPTY_PING,
    pingBuckets: [],
    homepagePingLines: TRI_NET_V4_LINES,
    allPingLines: TRI_NET_V4_LINES,
    nodeTags: [],
    hasIpv4: true,
    hasIpv6: false,
    route: V4_ROUTE,
    footerTags: [],
    subtitle: "",
    expire: { value: "34", unit: "天" },
    expireColor: "var(--text-secondary)",
    uptime: { value: "1", unit: "天" },
    renewalPrice: null,
    bandwidth: null,
    loadFraction: 0.1,
    upRate: { value: "1.0", unit: "KB/s" },
    downRate: { value: "2.0", unit: "KB/s" },
    hasRealHomepagePingBinding: true,
    singleBoundTaskId: null,
    shouldRenderPingBars: true,
    pingLoading: false,
    pingError: false,
    isOnline: true,
    isOffline: false,
    osName: "Debian",
    ...overrides,
  };
}

function renderNodeCard(
  settingsPatch: Partial<ResolvedThemeSettings> = {},
  modelPatch: Record<string, unknown> = {},
) {
  mockThemeSettings = {
    ...DEFAULT_THEME_SETTINGS,
    enableHomepageMultiPing: true,
    homepageMultiPingTaskIds: [2, 3, 4],
    showTriNetDetails: true,
    showRouteBadges: true,
    ...settingsPatch,
    isReady: true,
  };
  mockModel = createBaseModel(modelPatch);

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <NodeCard uuid="node-7" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("NodeCard tri-net & ping deduplication", () => {
  it("renders only NodeTriNetDetails without duplicating MultiPingStatus when all multi-ping tasks are tri-net tasks (layered & classic)", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      const html = renderNodeCard({ serverCardTemplate });

      expect(html.match(/class="tri-net-row"/g)).toHaveLength(3);
      expect(html).toContain("回程 · ");
      expect(html).toContain("重测");
      expect(html).not.toContain("multi-ping-status");
      expect(html).not.toContain("server-health-grid");
    }
  });

  it("preserves custom non-carrier ping tasks in MultiPingStatus below NodeTriNetDetails without duplicating tri-net rows", () => {
    const customLine = makeLine({
      taskId: 20,
      taskName: "Cloudflare",
      carrier: null,
      family: null,
      lastValue: 18,
    });
    const combined = [...TRI_NET_V4_LINES, customLine];
    const html = renderNodeCard(
      { homepageMultiPingTaskIds: [2, 3, 4, 20] },
      { homepagePingLines: combined, allPingLines: combined },
    );

    expect(html.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(html).toContain("multi-ping-status");
    // MultiPingStatus renders latency + loss columns -> 1 task = 2 metric rows
    expect(html.match(/class="multi-ping-metric-row"/g)).toHaveLength(2);
    expect(html).toContain('<span class="multi-ping-name">Cloudflare</span>');
    expect(html).not.toContain('<span class="multi-ping-name">福建电信</span>');
  });

  it("preserves a secondary same-carrier ping task not picked by NodeTriNetDetails", () => {
    const extraCtLine = makeLine({
      taskId: 30,
      taskName: "上海电信",
      carrier: "ct",
      family: "v4",
      lastValue: 170,
    });
    const combined = [...TRI_NET_V4_LINES, extraCtLine];
    const html = renderNodeCard(
      { homepageMultiPingTaskIds: [2, 3, 4, 30] },
      { homepagePingLines: combined, allPingLines: combined },
    );

    expect(html.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(html.match(/class="multi-ping-metric-row"/g)).toHaveLength(2);
    expect(html).toContain('<span class="multi-ping-name">上海电信</span>');
    expect(html).not.toContain('<span class="multi-ping-name">福建电信</span>');
  });

  it("suppresses redundant single-ping NodeHealthSection for a tri-net task, while preserving a custom single-ping task", () => {
    const triNetSingleHtml = renderNodeCard(
      { enableHomepageMultiPing: false },
      {
        homepagePingLines: [],
        allPingLines: TRI_NET_V4_LINES,
        hasRealHomepagePingBinding: true,
        singleBoundTaskId: 2,
        ping: { ...EMPTY_PING, isAssigned: true, lastValue: 155, loss: 0 },
      },
    );
    expect(triNetSingleHtml.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(triNetSingleHtml).not.toContain("server-health-grid");

    const customSingleHtml = renderNodeCard(
      { enableHomepageMultiPing: false },
      {
        homepagePingLines: [],
        allPingLines: TRI_NET_V4_LINES,
        hasRealHomepagePingBinding: true,
        singleBoundTaskId: 20,
        ping: { ...EMPTY_PING, isAssigned: true, lastValue: 22, loss: 0 },
      },
    );
    expect(customSingleHtml.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(customSingleHtml).toContain("server-health-grid");
  });

  it("does not render unassigned placeholder MultiPingStatus rows or cold-start pending flashes below NodeTriNetDetails", () => {
    const unassignedLines = [2, 3, 4].map((taskId) =>
      makeLine({
        taskId,
        taskName: `任务 #${taskId}`,
        isAssigned: false,
        loadState: "ready",
        lastValue: null,
        loss: null,
      }),
    );
    const unassignedHtml = renderNodeCard(
      {},
      { homepagePingLines: unassignedLines, allPingLines: [] },
    );
    expect(unassignedHtml.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(unassignedHtml).not.toContain("multi-ping-status");

    const pendingLines = [2, 3, 4].map((taskId) =>
      makeLine({
        taskId,
        taskName: `任务 #${taskId}`,
        isAssigned: false,
        loadState: "pending",
        lastValue: null,
        loss: null,
      }),
    );
    const pendingHtml = renderNodeCard(
      {},
      { homepagePingLines: pendingLines, allPingLines: [], pingLoading: true },
    );
    expect(pendingHtml.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(pendingHtml).not.toContain("multi-ping-status");
  });

  it("keeps full MultiPingStatus with route badges when showTriNetDetails is false", () => {
    const html = renderNodeCard({
      showTriNetDetails: false,
      showRouteBadges: true,
    });

    expect(html).not.toContain("tri-net-details");
    expect(html).toContain("multi-ping-status");
    // 3 lines * 2 columns = 6 metric rows
    expect(html.match(/class="multi-ping-metric-row"/g)).toHaveLength(6);
    expect(html).toContain("CN2 GIA");
    expect(html).toContain("4837");
    expect(html).toContain("CMIN2");
  });
});

describe("NodeCard bandwidth pill display", () => {
  it("renders bandwidth pill next to price pill in both layered and classic templates", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      const html = renderNodeCard(
        { serverCardTemplate },
        { renewalPrice: "USD3/月", bandwidth: "500Mbps" },
      );

      expect(html).toContain('class="dstatus-tags-row"');
      expect(html).toContain('class="dstatus-price-chip"');
      expect(html).toContain("USD3/月");
      expect(html).toContain('class="dstatus-bandwidth-chip"');
      expect(html).toContain('title="端口带宽：500Mbps"');
      expect(html).toContain("500Mbps");
      expect(html.indexOf("dstatus-price-chip")).toBeLessThan(
        html.indexOf("dstatus-bandwidth-chip"),
      );
    }
  });

  it("renders bandwidth pill cleanly on free nodes without a price pill (layered & classic)", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      const html = renderNodeCard(
        { serverCardTemplate },
        { renewalPrice: null, bandwidth: "200Mbps" },
      );

      expect(html).toContain('class="dstatus-tags-row"');
      expect(html).not.toContain('class="dstatus-price-chip"');
      expect(html).toContain('class="dstatus-bandwidth-chip"');
      expect(html).toContain('title="端口带宽：200Mbps"');
      expect(html).toContain("200Mbps");
    }
  });

  it("renders nothing for bandwidth when unset (zero layout change)", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      const noPriceHtml = renderNodeCard(
        { serverCardTemplate },
        { renewalPrice: null, bandwidth: null, footerTags: [] },
      );
      expect(noPriceHtml).not.toContain("dstatus-tags-row");
      expect(noPriceHtml).not.toContain("dstatus-bandwidth-chip");

      const priceOnlyHtml = renderNodeCard(
        { serverCardTemplate },
        { renewalPrice: "USD3/月", bandwidth: null, footerTags: [] },
      );
      expect(priceOnlyHtml).toContain('class="dstatus-price-chip"');
      expect(priceOnlyHtml).not.toContain("dstatus-bandwidth-chip");
    }
  });
});

describe("NodeCard CPU model and memory spec display", () => {
  it("renders cleaned CPU model and memory spec in MetricBar detailText across templates", () => {
    const base = createBaseModel();
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      const html = renderNodeCard(
        { serverCardTemplate },
        {
          memType: "DDR4",
          node: {
            ...base.node,
            cpu_cores: 1,
            cpu_name: "AMD EPYC 7K62 48-Core Processor",
            mem_type: "DDR4",
          },
        },
      );

      expect(html).toContain('data-testid="metric-CPU" data-detail="1 核 · EPYC 7K62"');
      expect(html).toContain('data-testid="metric-内存" data-detail="512 MB / 1.00 GB · DDR4"');
    }
  });
});
