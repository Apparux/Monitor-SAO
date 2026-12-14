import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { HomepagePingDisplayLine, NodeRouteInfo } from "@/types/komari";

vi.mock("@/components/node/LatencyBars", () => ({
  LatencyBars: () => <div data-testid="latency-bars" />,
}));

vi.mock("@/components/node/QualityBars", () => ({
  QualityBars: () => <div data-testid="quality-bars" />,
}));

import { MultiPingStatus } from "@/components/node/MultiPingStatus";

const LINES: HomepagePingDisplayLine[] = [
  {
    client: "n1",
    taskId: 1,
    taskName: "福建电信",
    carrier: "ct",
    family: "v4",
    isAssigned: true,
    loadState: "ready",
    lastValue: 45,
    samples: [],
    max: 60,
    loss: 0,
    buckets: [],
  },
  {
    client: "n1",
    taskId: 2,
    taskName: "福建联通",
    carrier: "cu",
    family: "v4",
    isAssigned: true,
    loadState: "ready",
    lastValue: 52,
    samples: [],
    max: 70,
    loss: 0,
    buckets: [],
  },
  {
    client: "n1",
    taskId: 3,
    taskName: "福建移动",
    carrier: "cm",
    family: "v4",
    isAssigned: true,
    loadState: "ready",
    lastValue: 61,
    samples: [],
    max: 80,
    loss: 1.5,
    buckets: [],
  },
];

describe("MultiPingStatus", () => {
  it("renders inferred routes without asterisk and unknown routes as muted em-dash badges", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: false,
      v4: {
        ct: { route: "CN2 GIA", inferred: true },
        cu: { route: "unknown", inferred: false },
        cm: { route: null, inferred: false },
      },
      v6: null,
    };

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <MultiPingStatus lines={LINES} density="compact" route={route} />
      </QueryClientProvider>,
    );

    expect(html.toLowerCase()).not.toContain("unknown");
    expect(html).not.toContain("*");
    expect(html).toContain(
      '<span class="multi-ping-route-badge" data-tag="orange" title="电信 V4 回程：CN2 GIA（依据骨干特征推断）">CN2 GIA</span>',
    );
    expect(html).toContain("福建电信 (CN2 GIA)");
    expect(html).toContain(
      '<span class="multi-ping-route-badge is-empty" data-tag="gray" title="联通 V4 回程：已到达目标，未识别骨干线路">—</span>',
    );
    expect(html).toContain("福建联通 (—)");
  });
});
