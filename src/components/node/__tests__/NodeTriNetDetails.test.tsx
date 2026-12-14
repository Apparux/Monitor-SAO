import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { HomepagePingLine, NodeRouteInfo } from "@/types/komari";

vi.mock("@/components/node/LatencyBars", () => ({
  LatencyBars: () => <div data-testid="latency-bars" />,
}));

vi.mock("@/components/node/QualityBars", () => ({
  QualityBars: () => <div data-testid="quality-bars" />,
}));

import { NodeTriNetDetails } from "@/components/node/NodeTriNetDetails";

function renderTriNet(props: Parameters<typeof NodeTriNetDetails>[0]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NodeTriNetDetails {...props} />
    </QueryClientProvider>,
  );
}

const V4_ONLY_ROUTE: NodeRouteInfo = {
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

const V6_ONLY_ROUTE: NodeRouteInfo = {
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

const DUAL_ROUTE: NodeRouteInfo = {
  ...V4_ONLY_ROUTE,
  v6: V6_ONLY_ROUTE.v6,
};

const V4_PING_LINES: HomepagePingLine[] = [
  {
    client: "n1",
    taskId: 1,
    taskName: "福建电信",
    carrier: "ct",
    family: "v4",
    isAssigned: true,
    loadState: "ready",
    lastValue: 161,
    samples: [],
    max: 180,
    loss: 0,
  },
];

describe("NodeTriNetDetails", () => {
  it("hides all three V6 rows for V4-only nodes", () => {
    const html = renderTriNet({
      uuid: "v4-only",
      route: V4_ONLY_ROUTE,
      hasIpv4: true,
      hasIpv6: false,
      pingLines: V4_PING_LINES,
    });

    expect(html.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(html).toContain("福建电信");
    expect(html).toContain("福建联通");
    expect(html).toContain("福建移动");
    expect(html).not.toContain("福建电信V6");
    expect(html).not.toContain("福建联通V6");
    expect(html).not.toContain("福建移动V6");
  });

  it("renders all 6 rows for dual-stack nodes", () => {
    const html = renderTriNet({
      uuid: "dual-stack",
      route: DUAL_ROUTE,
      hasIpv4: true,
      hasIpv6: true,
      pingLines: V4_PING_LINES,
    });

    expect(html.match(/class="tri-net-row"/g)).toHaveLength(6);
    expect(html).toContain("福建电信");
    expect(html).toContain("福建电信V6");
    expect(html).toContain("福建联通V6");
    expect(html).toContain("福建移动V6");
  });

  it("renders only the 3 V6 rows for pure V6 nodes", () => {
    const html = renderTriNet({
      uuid: "v6-only",
      route: V6_ONLY_ROUTE,
      hasIpv4: false,
      hasIpv6: true,
      pingLines: [],
    });

    expect(html.match(/class="tri-net-row"/g)).toHaveLength(3);
    expect(html).toContain("福建电信V6");
    expect(html).toContain("福建联通V6");
    expect(html).toContain("福建移动V6");
    expect(html).not.toContain(">福建电信<");
    expect(html).not.toContain(">福建联通<");
    expect(html).not.toContain(">福建移动<");
  });

  it("renders unknown routes as muted em-dash badges with informative tooltip while keeping null rows empty", () => {
    const unknownRoute: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: false,
      v4: {
        ct: { route: "unknown", inferred: false },
        cu: { route: "UNKNOWN", inferred: true },
        cm: { route: null, inferred: false },
      },
      v6: null,
    };

    const html = renderTriNet({
      uuid: "unknown-tri-net",
      route: unknownRoute,
      hasIpv4: true,
      hasIpv6: false,
      pingLines: V4_PING_LINES,
    });

    expect(html.toLowerCase()).not.toContain("unknown");
    expect(html).not.toContain("—*");
    expect(html).toContain(
      '<span class="tri-net-route-badge is-empty" data-tag="gray" title="电信 V4 回程：已到达目标，未识别骨干线路">—</span>',
    );
    expect(html).toContain(
      '<span class="tri-net-route-badge is-empty" data-tag="gray" title="联通 V4 回程：已到达目标，未识别骨干线路">—</span>',
    );
    expect(html.match(/class="tri-net-route-spacer"/g)).toHaveLength(1);
  });

  it("omits trailing asterisk on inferred route badges while preserving inferred tooltip", () => {
    const inferredRoute: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: false,
      v4: {
        ct: { route: "CN2 GIA", inferred: true },
        cu: { route: "4837", inferred: true },
        cm: { route: "CMIN2", inferred: true },
      },
      v6: null,
    };

    const html = renderTriNet({
      uuid: "inferred-tri-net",
      route: inferredRoute,
      hasIpv4: true,
      hasIpv6: false,
      pingLines: V4_PING_LINES,
    });

    expect(html).not.toContain("*");
    expect(html).toContain(
      '<span class="tri-net-route-badge" data-tag="orange" title="电信 V4 回程：CN2 GIA（依据骨干特征推断）">CN2 GIA</span>',
    );
    expect(html).toContain(
      '<span class="tri-net-route-badge" data-tag="red" title="联通 V4 回程：4837（依据骨干特征推断）">4837</span>',
    );
    expect(html).toContain(
      '<span class="tri-net-route-badge" data-tag="cyan" title="移动 V4 回程：CMIN2（依据骨干特征推断）">CMIN2</span>',
    );
  });
});
