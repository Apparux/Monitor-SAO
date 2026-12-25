import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_THEME_SETTINGS, type ResolvedThemeSettings } from "@/utils/themeSettings";
import type { NodeInfo, NodeMetrics, PingOverviewItem } from "@/types/komari";

let mockThemeSettings: ResolvedThemeSettings & { isReady: boolean } = {
  ...DEFAULT_THEME_SETTINGS,
  isReady: true,
};
let mockModel: Record<string, unknown> = {};
let mockMeta: NodeInfo | undefined;
let mockMetrics: NodeMetrics | undefined;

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

vi.mock("@/hooks/useNode", () => ({
  useNodeMeta: () => mockMeta,
  useNodeMetrics: () => mockMetrics,
  useAllNodeMeta: () => (mockMeta ? [mockMeta] : []),
}));

vi.mock("@/hooks/useTodayTrafficStats", () => ({
  useTodayTrafficStats: () => ({
    data: undefined,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/components/node/LatencyBars", () => ({
  LatencyBars: () => <div data-testid="latency-bars" />,
}));

vi.mock("@/components/node/CanvasStrip", () => ({
  CanvasStrip: () => <div data-testid="canvas-strip" />,
  fillRoundedRect: () => {},
  mixSrgbTowardWhite: (color: string) => color,
  safeCanvasColor: (color: string) => color,
}));

vi.mock("@/components/node/NodeTodayTrafficPopover", () => ({
  NodeTodayTrafficPopover: () => null,
}));

vi.mock("@/components/instance/InstanceSwitcher", () => ({
  InstanceSwitcher: () => null,
}));

import { CompactNodeCard } from "@/components/node/CompactNodeCard";
import { MiniNodeCard } from "@/components/node/MiniNodeCard";
import { NodeListView } from "@/components/node/NodeListView";
import { InstanceDetails } from "@/components/instance/InstanceDetails";

const EMPTY_PING: PingOverviewItem = {
  client: "node-1",
  isAssigned: false,
  loadState: "ready",
  lastValue: null,
  samples: [],
  max: 1,
  loss: null,
};

function createBaseMeta(overrides: Partial<NodeInfo> = {}): NodeInfo {
  return {
    uuid: "node-1",
    name: "TencentCloud_Silicon",
    group: "",
    region: "US",
    hidden: false,
    cpu_name: "AMD EPYC",
    cpu_cores: 2,
    arch: "x86_64",
    virtualization: "KVM",
    os: "debian",
    kernel_version: "6.12",
    gpu_name: "",
    mem_total: 2 * 1024 ** 3,
    mem_type: null,
    swap_total: 0,
    disk_total: 40 * 1024 ** 3,
    weight: 0,
    price: 0,
    billing_cycle: "",
    auto_renewal: false,
    currency: "USD",
    expired_at: "",
    tags: "",
    node_tags: [],
    public_remark: "",
    traffic_limit: 0,
    traffic_limit_type: "sum",
    traffic_base: 1024,
    ipv4: "",
    ipv6: "",
    has_ipv4: true,
    has_ipv6: false,
    bandwidth: null,
    route: null,
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

function createBaseMetrics(overrides: Partial<NodeMetrics> = {}): NodeMetrics {
  return {
    online: true,
    cpuPct: 12.5,
    ramUsed: 512 * 1024 ** 2,
    ramTotal: 2 * 1024 ** 3,
    ramPct: 25,
    swapUsed: 0,
    swapTotal: 0,
    diskUsed: 10 * 1024 ** 3,
    diskTotal: 40 * 1024 ** 3,
    diskPct: 25,
    netUp: 1024,
    netDown: 2048,
    trafficUp: 1024 ** 3,
    trafficDown: 2 * 1024 ** 3,
    uptime: 86400 * 5,
    load1: 0.25,
    load5: 0.2,
    load15: 0.15,
    process: 64,
    connectionsTcp: 12,
    connectionsUdp: 3,
    updatedAt: Date.now(),
    ...overrides,
  };
}

function createBaseModel(overrides: Record<string, unknown> = {}) {
  const meta = createBaseMeta();
  const metrics = createBaseMetrics();
  return {
    node: { ...meta, ...metrics },
    traffic: {
      fraction: 0.1,
      color: "#10b981",
      remainingLabel: "∞",
      detail: "3 GB / ∞",
      typeLabel: "双向",
    },
    trafficTrend: { up: [], down: [] },
    ping: EMPTY_PING,
    pingBuckets: [],
    homepagePingLines: [],
    allPingLines: [],
    nodeTags: [],
    hasIpv4: true,
    hasIpv6: false,
    route: null,
    footerTags: [],
    subtitle: "",
    expire: { value: "30", unit: "天" },
    expireColor: "var(--text-secondary)",
    uptime: { value: "5", unit: "天" },
    renewalPrice: null,
    compactRenewalPrice: null,
    isPriceVisible: true,
    bandwidth: null,
    latencyColor: "var(--text-secondary)",
    lossColor: "var(--text-secondary)",
    loadFraction: 0.1,
    upRate: { value: "1.0", unit: "KB/s" },
    downRate: { value: "2.0", unit: "KB/s" },
    hasRealHomepagePingBinding: false,
    singleBoundTaskId: null,
    shouldRenderPingBars: false,
    pingLoading: false,
    pingError: false,
    isOnline: true,
    isOffline: false,
    osName: "Debian",
    ...overrides,
  };
}

function renderWithProviders(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("CompactNodeCard bandwidth display", () => {
  it("renders bandwidth pill in both layered and classic templates even when tags/ip/route are off", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      mockThemeSettings = {
        ...DEFAULT_THEME_SETTINGS,
        serverCardTemplate,
        showNodeTags: false,
        showIpStack: false,
        showRouteBadges: false,
        compactShowBilling: false,
        isReady: true,
      };
      mockModel = createBaseModel({ bandwidth: "500Mbps" });

      const html = renderWithProviders(<CompactNodeCard uuid="node-1" />);
      expect(html).toContain('class="dstatus-bandwidth-chip"');
      expect(html).toContain('title="端口带宽：500Mbps"');
      expect(html).toContain("500Mbps");
    }
  });

  it("hides bandwidth pill when bandwidth is unset", () => {
    mockThemeSettings = {
      ...DEFAULT_THEME_SETTINGS,
      showNodeTags: false,
      showIpStack: false,
      showRouteBadges: false,
      isReady: true,
    };
    mockModel = createBaseModel({ bandwidth: null });

    const html = renderWithProviders(<CompactNodeCard uuid="node-1" />);
    expect(html).not.toContain("dstatus-bandwidth-chip");
    expect(html).not.toContain("route-capsule-bar");
  });
});

describe("MiniNodeCard bandwidth display", () => {
  it("renders bandwidth next to price and independently when price is absent (layered & classic)", () => {
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      mockThemeSettings = {
        ...DEFAULT_THEME_SETTINGS,
        serverCardTemplate,
        isReady: true,
      };

      mockModel = createBaseModel({
        renewalPrice: "USD3/月",
        bandwidth: "30M/100M",
      });
      const bothHtml = renderWithProviders(<MiniNodeCard uuid="node-1" />);
      expect(bothHtml).toContain('class="mini-node-meta-row"');
      expect(bothHtml).toContain('class="mini-node-price-tag"');
      expect(bothHtml).toContain('class="mini-node-bandwidth-tag"');
      expect(bothHtml).toContain('title="端口带宽：30M/100M"');
      expect(bothHtml).toContain("30M/100M");

      mockModel = createBaseModel({
        renewalPrice: null,
        bandwidth: "1Gbps",
      });
      const bwOnlyHtml = renderWithProviders(<MiniNodeCard uuid="node-1" />);
      expect(bwOnlyHtml).toContain('class="mini-node-meta-row"');
      expect(bwOnlyHtml).not.toContain("mini-node-price-tag");
      expect(bwOnlyHtml).toContain('class="mini-node-bandwidth-tag"');
      expect(bwOnlyHtml).toContain("1Gbps");

      mockModel = createBaseModel({
        renewalPrice: null,
        bandwidth: null,
      });
      const emptyHtml = renderWithProviders(<MiniNodeCard uuid="node-1" />);
      expect(emptyHtml).not.toContain("mini-node-meta-row");
      expect(emptyHtml).not.toContain("mini-node-bandwidth-tag");
    }
  });
});

describe("NodeListView bandwidth display", () => {
  it("renders bandwidth badge alongside price or alone, and hides when unset", () => {
    mockThemeSettings = { ...DEFAULT_THEME_SETTINGS, isReady: true };

    mockModel = createBaseModel({
      renewalPrice: "USD3/月",
      bandwidth: "500Mbps",
    });
    const bothHtml = renderWithProviders(<NodeListView uuids={["node-1"]} />);
    expect(bothHtml).toContain('class="node-list-meta-chips"');
    expect(bothHtml).toContain('class="dstatus-price-chip"');
    expect(bothHtml).toContain('class="dstatus-bandwidth-chip"');
    expect(bothHtml).toContain('title="端口带宽：500Mbps"');
    expect(bothHtml).toContain("带宽 500Mbps");

    mockModel = createBaseModel({
      renewalPrice: null,
      bandwidth: "200Mbps",
    });
    const bwOnlyHtml = renderWithProviders(<NodeListView uuids={["node-1"]} />);
    expect(bwOnlyHtml).toContain('class="node-list-meta-chips"');
    expect(bwOnlyHtml).not.toContain("dstatus-price-chip");
    expect(bwOnlyHtml).toContain('class="dstatus-bandwidth-chip"');
    expect(bwOnlyHtml).toContain("200Mbps");

    mockModel = createBaseModel({
      renewalPrice: null,
      bandwidth: null,
    });
    const emptyHtml = renderWithProviders(<NodeListView uuids={["node-1"]} />);
    expect(emptyHtml).not.toContain("node-list-meta-chips");
    expect(emptyHtml).not.toContain("dstatus-bandwidth-chip");
  });
});

describe("InstanceDetails bandwidth display", () => {
  it("renders 带宽 row inside the 网络 group when set and omits it when empty", () => {
    mockThemeSettings = { ...DEFAULT_THEME_SETTINGS, isReady: true };
    mockMetrics = createBaseMetrics();

    mockMeta = createBaseMeta({ bandwidth: " 500Mbps " });
    const withBwHtml = renderWithProviders(<InstanceDetails uuid="node-1" />);
    expect(withBwHtml).toContain(
      '<span class="instance-info-label">带宽</span><div class="instance-info-value">500Mbps</div>',
    );

    for (const emptyBw of [null, "", "   "]) {
      mockMeta = createBaseMeta({ bandwidth: emptyBw });
      const withoutBwHtml = renderWithProviders(<InstanceDetails uuid="node-1" />);
      expect(withoutBwHtml).not.toContain('<span class="instance-info-label">带宽</span>');
    }
  });
});

describe("CompactNodeCard & InstanceDetails hardware info display", () => {
  it("renders CPU cores+model, RAM capacity+type, disk capacity, and load5/load15 under CompactNodeCard gauges", () => {
    const base = createBaseModel();
    for (const serverCardTemplate of ["layered", "classic"] as const) {
      mockThemeSettings = {
        ...DEFAULT_THEME_SETTINGS,
        serverCardTemplate,
        isReady: true,
      };
      mockModel = createBaseModel({
        memType: "DDR4",
        node: {
          ...base.node,
          cpu_cores: 1,
          cpu_name: "AMD EPYC 7K62 48-Core Processor",
          ramTotal: 980 * 1024 ** 2,
          mem_total: 980 * 1024 ** 2,
          mem_type: "DDR4",
          diskTotal: 14.6 * 1024 ** 3,
          disk_total: 14.6 * 1024 ** 3,
          load1: 0,
          load5: 0,
          load15: 0,
        },
      });

      const html = renderWithProviders(<CompactNodeCard uuid="node-1" />);
      expect(html).toContain('<div class="compact-node-gauge-sub" title="1核 · EPYC 7K62">1核 · EPYC 7K62</div>');
      expect(html).toContain('<div class="compact-node-gauge-sub" title="1G DDR4">1G DDR4</div>');
      expect(html).toContain('<div class="compact-node-gauge-sub" title="15G">15G</div>');
      expect(html).toContain('<div class="compact-node-gauge-sub" title="0.00 / 0.00">0.00 / 0.00</div>');
    }
  });

  it("renders cleaned CPU model and memory type in InstanceDetails", () => {
    mockThemeSettings = { ...DEFAULT_THEME_SETTINGS, isReady: true };
    mockMetrics = createBaseMetrics({
      ramUsed: 512 * 1024 ** 2,
      ramTotal: 1024 ** 3,
    });
    mockMeta = createBaseMeta({
      cpu_cores: 1,
      cpu_name: "AMD EPYC 7K62 48-Core Processor",
      mem_type: " DDR4 ",
    });

    const html = renderWithProviders(<InstanceDetails uuid="node-1" />);
    expect(html).toContain("EPYC 7K62 (x1)");
    expect(html).toContain("512 MB / 1.00 GB · DDR4");
  });
});
