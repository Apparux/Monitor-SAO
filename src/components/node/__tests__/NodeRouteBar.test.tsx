import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IpStackBadges } from "@/components/node/IpStackBadges";
import { NodeRouteBar } from "@/components/node/NodeRouteBar";
import type { NodeRouteInfo } from "@/types/komari";

function renderRouteBar(props: Parameters<typeof NodeRouteBar>[0]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NodeRouteBar {...props} />
    </QueryClientProvider>,
  );
}

const V4_ROUTES = {
  ct: { route: "CN2 GIA", inferred: true },
  cu: { route: "9929", inferred: false },
  cm: { route: "CMIN2", inferred: false },
};

const V6_ROUTES = {
  ct: { route: "163", inferred: false },
  cu: { route: "4837", inferred: false },
  cm: { route: "CMI", inferred: false },
};

describe("NodeRouteBar", () => {
  it("renders V4|V6 family switcher when both v4 and v6 routes exist", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: V4_ROUTES,
      v6: V6_ROUTES,
    };

    const html = renderRouteBar({ uuid: "dual-node", route, density: "large" });
    expect(html).toContain("route-family-switch");
    expect(html).toContain('role="tablist"');
    expect(html).toContain(">V4<");
    expect(html).toContain(">V6<");
    expect(html).toContain('<span class="route-capsule-label">CN2 GIA</span>');
    expect(html).toContain('title="电信 V4 回程：CN2 GIA（依据骨干特征推断）"');
    expect(html).not.toContain("*");
    expect(html).toContain("9929");
    expect(html).toContain("CMIN2");
    expect(html).toContain('aria-label="重新检测回程线路"');
  });

  it("omits family switcher for v4-only nodes across all densities", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: V4_ROUTES,
      v6: null,
    };

    for (const density of ["large", "compact", "mini", "list"] as const) {
      const html = renderRouteBar({ uuid: `v4-only-${density}`, route, density });
      expect(html).not.toContain("route-family-switch");
      expect(html).not.toContain("route-family-static");
      expect(html).not.toContain('role="tablist"');
      expect(html).toContain('<span class="route-capsule-label">CN2 GIA</span>');
      expect(html).toContain('title="电信 V4 回程：CN2 GIA（依据骨干特征推断）"');
      expect(html).not.toContain("*");
      expect(html).toContain("9929");
      expect(html).toContain("CMIN2");
      expect(html).toContain('aria-label="重新检测回程线路"');
    }
  });

  it("omits family switcher for v6-only nodes and renders v6 carrier capsules directly", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: null,
      v6: V6_ROUTES,
    };

    const html = renderRouteBar({ uuid: "v6-only", route, density: "compact" });
    expect(html).not.toContain("route-family-switch");
    expect(html).not.toContain("route-family-static");
    expect(html).toContain("163");
    expect(html).toContain("4837");
    expect(html).toContain("CMI");
    expect(html).toContain('aria-label="重新检测回程线路"');
  });

  it("omits family switcher when secondary family has no non-empty route entries", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: false,
      v4: V4_ROUTES,
      v6: { ct: { route: null, inferred: false } },
    };

    const html = renderRouteBar({ uuid: "v4-with-empty-v6", route });
    expect(html).not.toContain("route-family-switch");
    expect(html).toContain('<span class="route-capsule-label">CN2 GIA</span>');
    expect(html).not.toContain("*");
    expect(html).not.toContain('aria-label="重新检测回程线路"');
  });

  it("renders non-interactive dual-stack family indicator without buttons", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: V4_ROUTES,
      v6: V6_ROUTES,
    };

    const html = renderRouteBar({
      uuid: "dual-static",
      route,
      interactive: false,
    });
    expect(html).toContain("route-family-switch");
    expect(html).toContain("route-family-static");
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain(">V4<");
    expect(html).toContain(">V6<");
    expect(html).not.toContain('aria-label="重新检测回程线路"');
  });

  it("merges leading tags/group/V4 badge and single-stack route pills into one row", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: V4_ROUTES,
      v6: null,
    };

    const html = renderRouteBar({
      uuid: "merged-single",
      route,
      density: "large",
      leading: (
        <>
          <span className="node-tag-pill" data-tag="gray">线路机</span>
          <span className="server-card-subtitle">生产</span>
          <IpStackBadges hasIpv4={true} hasIpv6={false} />
        </>
      ),
    });

    expect(html).toContain("route-bar-items");
    expect(html).not.toContain("route-family-switch");
    const tagIdx = html.indexOf("线路机");
    const groupIdx = html.indexOf("生产");
    const v4Idx = html.indexOf(">V4<");
    const routeIdx = html.indexOf("CN2 GIA");
    expect(html).not.toContain("*");
    const statusIdx = html.indexOf("route-bar-status");
    expect(tagIdx).toBeGreaterThan(-1);
    expect(groupIdx).toBeGreaterThan(tagIdx);
    expect(v4Idx).toBeGreaterThan(groupIdx);
    expect(routeIdx).toBeGreaterThan(v4Idx);
    expect(statusIdx).toBeGreaterThan(routeIdx);
  });

  it("merges leading V4/V6 badges with dual-stack switcher and route pills", () => {
    const route: NodeRouteInfo = {
      tested_at: 1765359000,
      region: "福建",
      pending: false,
      can_retest: true,
      v4: V4_ROUTES,
      v6: V6_ROUTES,
    };

    const html = renderRouteBar({
      uuid: "merged-dual",
      route,
      density: "compact",
      leading: <IpStackBadges hasIpv4={true} hasIpv6={true} />,
    });

    expect(html).toContain("route-bar-items");
    expect(html).toContain("ip-stack-badge");
    expect(html).toContain("route-family-switch");
    expect(html).toContain('<span class="route-capsule-label">CN2 GIA</span>');
    expect(html).not.toContain("*");
    expect(html.indexOf("ip-stack-badge")).toBeLessThan(html.indexOf("route-family-switch"));
  });

  it("renders leading badges alone when route is null and omits everything when both are empty", () => {
    const leadingOnlyHtml = renderRouteBar({
      uuid: "leading-only",
      route: null,
      leading: <IpStackBadges hasIpv4={true} hasIpv6={false} />,
    });
    expect(leadingOnlyHtml).toContain("route-bar-items");
    expect(leadingOnlyHtml).toContain(">V4<");
    expect(leadingOnlyHtml).not.toContain("route-capsule-pill");
    expect(leadingOnlyHtml).not.toContain("route-bar-status");

    const emptyHtml = renderRouteBar({ uuid: "empty", route: null });
    expect(emptyHtml).toBe("");
  });

  it("renders unknown routes as muted em-dash pills with informative tooltip across all densities", () => {
    const route: NodeRouteInfo = {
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

    for (const density of ["large", "compact", "mini", "list"] as const) {
      const html = renderRouteBar({ uuid: `unknown-${density}`, route, density });
      expect(html.toLowerCase()).not.toContain("unknown");
      expect(html).not.toContain("—*");
      expect(html.match(/class="route-capsule-pill is-empty" data-tag="gray"/g)).toHaveLength(3);
      expect(html.match(/<span class="route-capsule-label">—<\/span>/g)).toHaveLength(3);
      expect(html).toContain('title="电信 V4 回程：已到达目标，未识别骨干线路"');
      expect(html).toContain('title="联通 V4 回程：已到达目标，未识别骨干线路"');
      expect(html).toContain('title="移动 V4 暂无回程结果"');
    }
  });
});
