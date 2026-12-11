import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
    expect(html).toContain("CN2 GIA*");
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
      expect(html).toContain("CN2 GIA*");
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
    expect(html).toContain("CN2 GIA*");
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
});
