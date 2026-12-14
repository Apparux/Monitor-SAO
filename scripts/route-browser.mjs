import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("回程栏、三网详情与重测响应顺序", async (t) => {
  const server = await createServer({ server: { host: "127.0.0.1" } });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://**", (route) => route.abort());
  const url = server.resolvedUrls.local[0];
  const card = page.locator("#node-card-tokyo-edge-01");
  for (const mode of ["large", "compact", "mini", "list"]) {
    await page.goto(`${url}?mock=1&viewMode=${mode}&appearance=dark`);
    const bar = card.locator(".route-bar-items");
    await bar.getByText("线路机", { exact: true }).waitFor();
    assert.deepEqual(
      await bar.locator(".route-capsule-label").allTextContents(),
      ["CN2 GIA", "CN2 GIA", "CN2 GIA"],
    );
    assert.equal(
      await bar.locator(".route-capsule-pill").first().getAttribute("title"),
      "电信 V4 回程：CN2 GIA（依据骨干特征推断）",
    );
    await bar.getByRole("tab", { name: "V6" }).click();
    await bar.getByText("CMIN2").waitFor();
    if (mode === "compact") {
      await card.locator(".multi-ping-metric-row").first().waitFor();
      const multiPingBadges = await card.locator(".multi-ping-route-badge").allTextContents();
      assert.ok(multiPingBadges.length > 0 && multiPingBadges.every((text) => !text.includes("*")));
    }
    if (mode !== "large") await card.getByRole("button", { name: /展开三网|三网详情/ }).click();
    await card.locator(".tri-net-row").nth(5).waitFor();
    const triNetBadges = await card.locator(".tri-net-route-badge").allTextContents();
    assert.deepEqual(triNetBadges, ["CN2 GIA", "CN2 GIA", "CN2 GIA", "9929", "9929", "CMIN2"]);
    if (mode === "large") {
      assert.equal(await card.locator(".multi-ping-metric-row").count(), 0);
      const singleStack = page.locator("#node-card-hongkong-bgp-02");
      await singleStack.locator(".tri-net-row").nth(2).waitFor();
      assert.equal(await singleStack.locator(".tri-net-row").count(), 3);
      assert.equal(await singleStack.locator(".multi-ping-metric-row").count(), 0);
    }
    if (mode === "mini") {
      await card.getByRole("link", { name: "Tokyo Edge", exact: true }).click();
      await page.locator(".tri-net-row").nth(5).waitFor();
      await page.getByRole("button", { name: "重测", exact: true }).click();
      await page.getByText("已更新", { exact: true }).waitFor();
    }
  }
  await page.evaluate(() => localStorage.setItem("monitor_mock_theme_settings", JSON.stringify({ showTriNetDetails: false })));
  await page.goto(`${url}?mock=1&viewMode=large&appearance=dark`);
  await card.locator(".multi-ping-metric-row").first().waitFor();
  assert.equal(await card.locator(".tri-net-row").count(), 0);
  const largeMultiPingBadges = await card.locator(".multi-ping-route-badge").allTextContents();
  assert.ok(largeMultiPingBadges.length > 0 && largeMultiPingBadges.every((text) => !text.includes("*")));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem("monitor_mock_theme_settings", JSON.stringify({ showRouteBadges: false })));
  await page.goto(`${url}?mock=1&template=classic&appearance=light`);
  await card.locator(".multi-ping-metric-row").first().waitFor();
  assert.equal(await card.locator(".multi-ping-route-badge").count(), 0);
  await card.getByRole("button", { name: /展开三网/ }).click();
  await card.locator(".tri-net-row").nth(5).waitFor();

  const sample = await page.evaluate(async () => (await (await fetch("/api/nodes")).json()).nodes[0]);
  const route = { ...sample.route, pending: false, can_retest: true };
  const snapshot = (patch = {}) => ({ admin: true, nodes: [{ ...sample, route: { ...route, ...patch } }] });
  const sockets = [];
  const post = Promise.withResolvers();
  const lateRead = Promise.withResolvers();
  const reconnect = Promise.withResolvers();
  let admin = true;
  let publicPage = true;
  let nodeStatus = 200;
  let disconnected = false;
  let slowRead;
  let showRouteBadges = true;
  let status = 409;
  await page.routeWebSocket(/\/api\/ws/, (ws) => {
    sockets.push(ws);
    if (disconnected) reconnect.resolve(ws);
    if (slowRead?.status === 403) return ws.close();
  });
  await page.route("**/api/**", (request) => {
    const path = new URL(request.request().url()).pathname;
    if (path.endsWith("/route-test")) {
      assert.equal(path, "/api/nodes/tokyo-edge-01/route-test");
      if (status === 202) return post.resolve(request);
      if (status === "lost") return request.fulfill({ status: 202, json: { request_id: "lost" } });
      return request.fulfill({ status });
    }
    if (path === "/api/me") return request.fulfill({ json: { authed: admin, public_page: publicPage, site_name: "Monitor" } });
    if (path === "/api/nodes") {
      if (disconnected) return lateRead.resolve(request);
      if (slowRead) {
        slowRead.count++;
        return slowRead.resolve(request);
      }
      if (nodeStatus === "offline") return request.abort("internetdisconnected");
      if (nodeStatus !== 200) return request.fulfill({ status: nodeStatus });
      return request.fulfill({ json: { ...snapshot(), admin } });
    }
    if (path.endsWith("/metrics")) return request.fulfill({ json: {
      metrics: [], probes: { 1: "有样本", 2: "无样本" }, ping: [{ task_id: 1, ts: Math.floor(Date.now() / 1000), latency: 12 }],
    } });
    if (path.endsWith("/config")) return request.fulfill({ json: { showRouteBadges, showTriNetDetails: true, mobileNodeViewMode: "mini" } });
    return request.fulfill({ json: { ping: [], metrics: [], probes: {} } });
  });
  await page.goto(`${url}?mock=0`);
  const click = card.getByRole("button", { name: "重新检测回程线路" });
  await click.click();
  await card.getByText(/节点当前离线/).waitFor();
  status = 429;
  await click.click();
  await card.getByText(/重测冷却中/).waitFor();
  status = 202;
  await click.click();
  const accepted = await post.promise;
  const ws = sockets.at(-1);
  ws.send(JSON.stringify(snapshot({ completed_request_id: "same-second", v4: null, v6: null, can_retest: false })));
  await card.getByRole("tab", { name: "V6" }).waitFor({ state: "detached" });
  await accepted.fulfill({ status: 202, json: { request_id: "same-second" } });
  await card.getByLabel("回程检测已完成").waitFor();

  disconnected = true;
  await ws.close();
  const oldRequest = await lateRead.promise;
  const live = await reconnect.promise;
  await page.waitForTimeout(1450);
  const privateNode = { ...sample, id: "hidden", name: "私有节点", public: false, remark: "私有备注" };
  const cancelled = page.waitForEvent("requestfailed", (r) => r === oldRequest.request());
  live.send(JSON.stringify({ admin: true, nodes: [sample, privateNode] }));
  const hidden = page.locator("#node-card-hidden");
  await hidden.waitFor();
  await oldRequest.fulfill({ status: 401 });
  await cancelled;
  await hidden.waitFor();
  admin = false;
  const identity = page.waitForResponse((response) => response.url().endsWith("/api/me"));
  live.send(JSON.stringify({ admin, nodes: [{ ...sample, tags: ["访客"] }] }));
  await identity;
  await hidden.waitFor({ state: "detached" });
  await card.getByText("访客", { exact: true }).waitFor();
  live.send(JSON.stringify({ admin, nodes: [] }));
  await card.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(async () => {
    const store = await import("/src/services/wsStore.ts");
    return store.getStoreStatusSnapshot().hydrated && !Object.keys(store.getAllRawNodes()).length;
  }), true);

  disconnected = false;
  for (const denied of [401, 403]) {
    admin = denied === 401;
    publicPage = !admin;
    nodeStatus = 200;
    await page.goto(`${url}?mock=0`);
    await card.waitFor();
    const current = sockets.at(-1);
    current.send(JSON.stringify({ admin, nodes: [sample, ...(admin ? [privateNode] : [])] }));
    if (admin) await hidden.waitFor();
    nodeStatus = 503;
    const transient = page.waitForResponse((r) => r.status() === 503 && r.url().endsWith("/api/nodes"));
    await current.close();
    await transient;
    await page.waitForFunction(async () => (await import("/src/services/wsStore.ts")).getStoreStatusSnapshot().failureStreak > 0);
    assert.ok(await card.isVisible());
    if (admin) assert.ok(await hidden.isVisible());
    admin = false;
    publicPage = false;
    nodeStatus = denied;
    const refresh = page.waitForResponse((r) => r.url().endsWith("/api/me"));
    await refresh;
    await page.getByText(/该探针已被站长设为私有访问/).waitFor();
    assert.equal(await page.evaluate(async () => {
      const store = await import("/src/services/wsStore.ts");
      return store.getSnapshotAdmin() === undefined && !Object.keys(store.getAllRawNodes()).length;
    }), true);
  }
  for (const code of [401, 403, 200]) {
    admin = true;
    publicPage = false;
    nodeStatus = 200;
    await page.goto(`${url}?mock=0`);
    await card.waitFor();
    const current = sockets.at(-1);
    current.send(JSON.stringify({ admin, nodes: [sample, privateNode] }));
    await hidden.waitFor();
    const read = { ...Promise.withResolvers(), count: 0, status: code };
    nodeStatus = "offline";
    if (code !== 401) slowRead = read;
    await current.close();
    if (code === 401) {
      await page.waitForFunction(async () => (await import("/src/services/wsStore.ts")).getStoreStatusSnapshot().failureStreak > 0);
      slowRead = read;
    }
    const request = await read.promise;
    // 两个 2s 轮询周期，403 时重连也立即断开。期间不能另发读取使原请求失效。
    await page.waitForTimeout(4450);
    assert.equal(slowRead.count, 1);
    assert.ok(await hidden.isVisible());
    assert.equal(await page.evaluate(async () => (await import("/src/services/wsStore.ts")).getRawNode("hidden").remark), "私有备注");
    slowRead = undefined;
    if (code === 200) {
      await request.fulfill({ json: { admin, nodes: [{ ...sample, tags: ["慢快照"] }] } });
      await card.getByText("慢快照", { exact: true }).waitFor();
      await hidden.waitFor({ state: "detached" });
      continue;
    }
    admin = false;
    nodeStatus = code;
    const refresh = page.waitForResponse((r) => r.url().endsWith("/api/me"));
    await request.fulfill({ status: code });
    await refresh;
    await page.getByText(/该探针已被站长设为私有访问/).waitFor();
    assert.equal(await page.evaluate(async () => {
      const store = await import("/src/services/wsStore.ts");
      return store.getSnapshotAdmin() === undefined && !Object.keys(store.getAllRawNodes()).length;
    }), true);
  }
  nodeStatus = 200;
  admin = true;
  publicPage = true;
  await page.goto(`${url}?mock=0`);
  await card.getByRole("link", { name: "Tokyo Edge", exact: true }).click();
  const emptyTask = page.locator(".instance-ping-task").filter({ hasText: "无样本" });
  assert.match(await emptyTask.getAttribute("title"), /丢包 —/);
  assert.equal(await emptyTask.locator(".instance-ping-task-loss").textContent(), "—");

  await page.evaluate(() => localStorage.removeItem("monitor_mock_theme_settings"));
  const start = Date.UTC(2026, 11, 12);
  await page.clock.install({ time: new Date(start) });
  await page.goto(`${url}?mock=0`);
  await click.waitFor();
  await page.clock.pauseAt(new Date(start + 30_000));
  status = "lost";
  const acceptedLost = page.waitForResponse((r) => r.url().endsWith("/route-test"));
  await click.click();
  await (await acceptedLost).finished();
  const pending = (id) => sockets.at(-1).send(JSON.stringify(snapshot({ pending: true, pending_request_id: id, can_retest: false })));
  pending("lost");
  const waitPending = (id) => page.waitForFunction(async (expected) => {
    const store = await import("/src/services/wsStore.ts");
    return store.getRawNode("tokyo-edge-01")?.route?.pending_request_id === expected;
  }, id);
  await waitPending("lost");
  await page.clock.fastForward(62_001);
  await card.getByText("检测超时，未收到新结果", { exact: true }).waitFor();
  await page.clock.fastForward(5000);
  await card.getByRole("alert").waitFor({ state: "detached" });
  assert.equal(await card.getByLabel("回程检测进行中").count(), 0);
  pending("next");
  await card.getByLabel("回程检测进行中").waitFor();

  await page.clock.resume();
  showRouteBadges = false;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${url}?mock=0&viewMode=large`);
  const detailButton = card.locator(".tri-net-retest-btn");
  await detailButton.waitFor();
  await click.waitFor({ state: "detached" });
  await page.clock.pauseAt(new Date(start + 130_000));
  for (const reset of ["terminal", "eviction"]) {
    const accepted = page.waitForResponse((r) => r.url().endsWith("/route-test"));
    await detailButton.click();
    await (await accepted).finished();
    pending("lost");
    await waitPending("lost");
    await page.clock.fastForward(62_001);
    await card.getByText("检测超时，未收到新结果", { exact: true }).waitFor();
    await page.clock.fastForward(5000);
    await card.getByRole("alert").waitFor({ state: "detached" });
    assert.equal(await detailButton.textContent(), "重测");
    assert.equal(await card.locator(".route-bar-spin").count(), 0);
    if (reset === "terminal") {
      sockets.at(-1).send(JSON.stringify(snapshot({ pending_request_id: null })));
      await waitPending(null);
      await card.getByRole("button", { name: "重测", exact: true, disabled: false }).waitFor();
    }
    if (reset === "eviction") {
      sockets.at(-1).send(JSON.stringify({ admin, nodes: [] }));
      await card.waitFor({ state: "detached" });
    }
    pending("lost");
    await card.getByRole("button", { name: "检测中", exact: true }).waitFor();
    sockets.at(-1).send(JSON.stringify(snapshot({ pending_request_id: null })));
    await card.getByRole("button", { name: "重测", exact: true, disabled: false }).waitFor();
  }

  await page.clock.resume();
  showRouteBadges = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${url}?mock=1&admin=0&publicRetest=1&routeOutcome=timeout`);
  await click.waitFor();
  await page.clock.pauseAt(new Date(start + 300_000));
  // Start halfway between two real polling ticks: the first poll after the 60s expiry runs at +61s.
  await page.clock.fastForward(2000);
  await page.clock.runFor(1000);
  await click.click();
  await card.getByLabel("回程检测进行中").waitFor();
  await page.clock.runFor(1000);
  await page.waitForFunction(async () => {
    const store = await import("/src/services/wsStore.ts");
    return Boolean(store.getRawNode("tokyo-edge-01")?.route?.pending_request_id);
  });
  for (let tick = 0; tick < 29; tick++) await page.clock.fastForward(2000);
  await page.clock.runFor(1000);
  await page.clock.runFor(1000);
  await waitPending(null);
  await card.getByText("检测中断或超时，未收到新结果", { exact: true }).waitFor();
  assert.equal(await card.getByLabel("回程检测已完成").count(), 0);
  assert.equal(await click.count(), 0);
  assert.deepEqual(errors, []);
});

test("断线 GET 读体停滞后可恢复鉴权与快照，WS 新帧可提前取消读取", async (t) => {
  const node = { id: 1, name: "私有节点", public: false, remark: "私有备注", online: false, metrics: null };
  const update = { admin: true, nodes: [{ ...node, name: "新快照", remark: "" }] };
  let outage;
  const server = await createServer({
    server: { host: "127.0.0.1" },
    plugins: [{
      name: "stalled-nodes",
      configureServer(vite) {
        vite.middlewares.use((req, res, next) => {
          if (req.url !== "/api/nodes") return next();
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          if (!outage) return res.end(JSON.stringify({ admin: true, nodes: [node] }));
          outage.reads++;
          if (outage.reads > 1) return outage.retry.resolve(res);
          res.once("close", outage.closed.resolve);
          res.write('{"nodes":[');
        });
      },
    }],
  });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  t.after(() => browser.close());
  for (const outcome of [401, 200, "ws"]) {
    outage = undefined;
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const sockets = [];
    const reconnect = Promise.withResolvers();
    await page.routeWebSocket(/\/api\/ws/, (ws) => {
      sockets.push(ws);
      if (outage) reconnect.resolve(ws);
    });
    await page.route("https://**", (r) => r.abort());
    await page.route("**/api/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === "/api/nodes") return r.continue();
      if (path === "/api/me") return r.fulfill({ json: { authed: !outage || outcome !== 401, public_page: false, site_name: "Monitor" } });
      return r.fulfill({ json: { ping: [], metrics: [], probes: {} } });
    });
    const start = Date.UTC(2026, 11, 12);
    await page.clock.install({ time: new Date(start) });
    await page.goto(`${server.resolvedUrls.local[0]}?mock=0`);
    const card = page.locator("#node-card-1");
    await card.waitFor();
    await page.clock.pauseAt(new Date(start + 30_000));
    const state = () => page.evaluate(async () => {
      const store = await import("/src/services/wsStore.ts");
      return [store.getSnapshotAdmin(), store.getRawNode("1")?.remark, store.getStoreStatusSnapshot().failureStreak];
    });
    outage = { reads: 0, closed: Promise.withResolvers(), retry: Promise.withResolvers() };
    const headers = page.waitForResponse((r) => r.url().endsWith("/api/nodes") && r.status() === 200);
    await sockets.at(-1).close();
    await headers;
    await page.clock.fastForward(6000);
    const live = await reconnect.promise;
    assert.equal(outage.reads, 1);
    assert.deepEqual(await state(), [true, "私有备注", 0]);
    if (outcome === "ws") {
      live.send(JSON.stringify(update));
      await outage.closed.promise;
      await page.clock.fastForward(12_000);
      assert.equal(outage.reads, 1);
      await card.getByText("新快照", { exact: true }).waitFor();
      assert.deepEqual(await state(), [true, "", 0]);
      await page.close();
      continue;
    }
    await page.clock.fastForward(4001);
    await outage.closed.promise;
    assert.ok(await card.isVisible());
    assert.deepEqual(await state(), [true, "私有备注", 1]);
    await page.clock.fastForward(2000);
    const retry = await outage.retry.promise;
    assert.equal(outage.reads, 2);
    retry.statusCode = outcome;
    if (outcome === 401) {
      const refresh = page.waitForResponse((r) => r.url().endsWith("/api/me"));
      retry.end("{}");
      await refresh;
      await card.waitFor({ state: "detached" });
      assert.deepEqual(await state(), [undefined, undefined, 0]);
      await page.close();
      continue;
    }
    retry.end(JSON.stringify(update));
    await card.getByText("新快照", { exact: true }).waitFor();
    assert.deepEqual(await state(), [true, "", 0]);
    await page.close();
  }
});
