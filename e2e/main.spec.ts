import { createServer, get } from "node:http";
import { expect, test } from "@playwright/test";

test("locate → list → detail sheet → navigation link", async ({ page }) => {
  await page.goto("/?at=10:30");

  // First run: location is only requested after the button press.
  await page.getByRole("radio", { name: /Diesel/ }).click();
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();

  // Summary card + list.
  await expect(page.getByText("내 주변 최저가 · Diesel")).toBeVisible();
  await expect(page.getByText(/\d{2}:\d{2} 기준/)).toBeVisible();
  const rows = page.locator("section[aria-labelledby=list-heading] li button:first-child");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(2);

  // Price-ascending among open stations.
  const prices = await rows.evaluateAll((els) =>
    els.map((el) => Number(el.querySelector(".num .sr-only")?.textContent?.match(/(\d),(\d{3})/)?.slice(1).join(".") ?? "NaN")),
  );
  expect(prices.every((p, i) => i === 0 || p >= prices[i - 1])).toBe(true);

  // Detail sheet.
  await rows.first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("list", { name: "연료별 가격" })).toBeVisible();

  const primary = sheet.getByRole("link", { name: /Apple 지도로 길안내/ });
  const href = await primary.getAttribute("href");
  expect(href).toMatch(/^https:\/\/maps\.apple\.com\/\?daddr=\d+\.\d+%2C\d+\.\d+&dirflg=d/);

  const google = sheet.getByRole("link", { name: /Google 지도로 열기/ });
  expect(await google.getAttribute("href")).toMatch(
    /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=\d+\.\d+%2C\d+\.\d+&travelmode=driving$/,
  );

  // Favourite toggles and the sheet closes with Escape.
  await sheet.getByRole("button", { name: "즐겨찾기에 추가" }).click();
  await expect(sheet.getByRole("button", { name: "즐겨찾기에서 빼기" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "즐겨찾기" })).toBeVisible();
});

test("API key never reaches the client", async ({ page, request }) => {
  const responses: string[] = [];
  page.on("response", async (res) => {
    if (res.url().startsWith("http://localhost")) responses.push(await res.text().catch(() => ""));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
  const api = await request.get("/api/stations?lat=49.87&lng=8.65&rad=5");
  responses.push(await api.text());
  for (const body of responses) {
    expect(body).not.toMatch(/apikey|TANKERKOENIG_API_KEY/i);
  }
});

test("WebKit reopens saved prices after the local server stops", async ({ page, browserName, baseURL }) => {
  test.skip(browserName !== "webkit", "Chromium uses offline emulation below");
  // WebKit's offline emulation can abort navigations before dispatching to the worker.
  const proxy = createServer((req, res) => {
    const target = new URL(req.url!, baseURL);
    if (target.origin !== new URL(baseURL!).origin) return res.destroy();
    get(target, { headers: req.headers }, upstream => {
      res.writeHead(upstream.statusCode!, upstream.headers);
      upstream.pipe(res);
    }).on("error", () => res.destroy());
  });
  await new Promise<void>(resolve => proxy.listen(0, "127.0.0.1", resolve));
  try {
    const addr = proxy.address();
    if (!addr || typeof addr === "string") throw Error("No port");
    await page.goto("http://127.0.0.1:" + addr.port + "/");
    await page.getByText("내 주변 가격 보기").click();
    await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  } finally {
    proxy.close();
    proxy.closeAllConnections();
  }
  await page.reload({waitUntil:"domcontentloaded"});
  await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
});

test("works offline with the last result and labels it", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "Server shutdown test above covers WebKit");
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
  // First offline launch, without a second online load.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^가격 .* 기준/ })).toContainText("오프라인");
  await context.setOffline(false);
});

test("no axe violations on list and detail sheet", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.goto("/?at=10:30");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.locator("section[aria-labelledby=list-heading] li button:first-child").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(400);
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    const results = await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze();
    expect(results.violations.map((v) => `${scheme}: ${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  }
});

test("compare tab: local range first, then national trend, neighbours and taxes", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.goto("/?scenario=history");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  // Optional local history (preview: labelled sample) links to the compare tab.
  const insight = page.getByRole("button", { name: /이 동네 평소 가격/ });
  await expect(insight.getByText("샘플")).toBeVisible();
  await expect(insight.getByRole("img", { name: /이 동네 평소 범위/ })).toBeVisible();
  await insight.click();
  await expect(page.getByRole("heading", { name: "가격 비교" })).toBeVisible();
  await expect(page.getByText(/우리 동네 평소 가격 · Super E10/)).toBeVisible();
  await expect(page.getByText(/샘플 데이터예요/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "우리 동네 가격 추이" })).toBeVisible();

  // Local chart: keyboard-explorable, announces the range too.
  const local = page.getByRole("group", { name: /우리 동네 Super E10 주간 가격/ });
  await local.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("[aria-live=polite]").filter({ hasText: /범위/ })).toHaveCount(1);
  expect((await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze()).violations).toEqual([]);

  // National view keeps the Oil Bulletin context.
  await page.getByRole("radio", { name: "독일 전체" }).click();
  await expect(page.getByText(/최근 3년 평균\(/)).toBeVisible();
  await expect(page.getByText(/E10이 따로 없어/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "이웃 나라와 비교" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1리터 가격 중 세금" })).toBeVisible();
  const chart = page.getByRole("group", { name: /주간 평균 가격 추이/ });
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("[aria-live=polite]").filter({ hasText: /주, 리터당/ })).toHaveCount(1);

  await page.getByRole("radio", { name: "Diesel" }).first().click();
  await page.getByRole("button", { name: "EU 전체 보기" }).click();
  await expect(page.getByRole("heading", { name: "EU 27개국과 비교" })).toBeVisible();
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(200);
    const results = await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze();
    expect(results.violations.map((v) => `${scheme}: ${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  }
});

test("default (no local history): today's live spread and why the national average is higher", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  const insight = page.getByRole("button", { name: /오늘 이 주변 가격/ });
  await expect(insight.getByText(/전국 평균은 Super 95/)).toBeVisible();
  await insight.click();
  await expect(page.getByRole("radio", { name: "우리 동네" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /오늘 이 주변 최저가 · Super E10/ })).toBeVisible();
  await expect(page.getByText(/독일 전국 평균보다 리터당/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /독일 전국 평균 · 휘발유/ })).toBeVisible();
  await expect(page.getByText("샘플", { exact: true })).toHaveCount(0);
});

test("compare tab: Korea card (preview) puts both countries on one euro scale", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.goto("/?scenario=korea");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await page.getByRole("button", { name: "비교", exact: true }).click();
  const card = page.getByRole("region", { name: /한국과 비교/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("샘플", { exact: true })).toBeVisible();
  await expect(card.getByText(/한국 휘발유는 리터당 .*원/)).toBeVisible();
  const bars = card.getByRole("list", { name: "리터당 가격 비교 (유로)" });
  await expect(bars.getByRole("listitem")).toHaveCount(3);
  await expect(card.getByText(/1 € = .*원 \(ECB/)).toBeVisible();
  // Daily trend in won: keyboard moves the readout.
  const trend = card.getByRole("group", { name: /한국 휘발유 최근 \d+일/ });
  await trend.focus();
  await page.keyboard.press("Home");
  await expect(card.locator("[aria-live=polite]")).toContainText("원");
  // Diesel switches the Korean product too.
  await page.getByRole("radio", { name: "Diesel" }).first().click();
  await expect(card.getByText(/한국 경유는 리터당/)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze()).violations).toEqual([]);
});

test("compare tab: real Korea file shows without the sample label", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await page.getByRole("button", { name: "비교", exact: true }).click();
  const card = page.getByRole("region", { name: /한국과 비교/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("샘플", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/한국 가격: 오피넷/)).toBeVisible();
});

test("compare tab: no Korea card without data", async ({ page }) => {
  await page.route("**/data/korea.json", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await page.getByRole("button", { name: "비교", exact: true }).click();
  await expect(page.getByRole("heading", { name: "가격 비교" })).toBeVisible();
  await expect(page.getByRole("region", { name: /한국과 비교/ })).toHaveCount(0);
});

test("timing: '지금 넣을까?' explains the 12:00 rule with a 24-hour forecast", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.goto("/?at=10:30");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  const card = page.getByRole("button", { name: /지금 넣을까/ });
  await expect(card).toContainText("지금 넣어도 좋아요");
  await card.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("list", { name: "시간대별 가격 흐름 예상" }).getByRole("listitem")).toHaveCount(24);
  await expect(sheet).toContainText("12시에만 휘발유·경유 가격을 올릴 수 있어요");
  // No precise future prices — only directions and ranges.
  await expect(sheet).toContainText("인상 폭을 정하지 않아요");
  await expect(sheet).not.toContainText("최대 약 15ct");
  await expect(sheet.getByRole("link", { name: /KPAnG/ })).toHaveAttribute("href", "https://www.gesetze-im-internet.de/kpang/__2.html");
  await expect(sheet.getByRole("list", { name: "시간대별 가격 흐름 예상" })).not.toContainText(/\d,\d{3}/);
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2aa"]).analyze()).violations).toEqual([]);
});

test("timing after the noon raise suggests waiting", async ({ page }) => {
  await page.goto("/?at=13:10");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  const card = page.getByRole("button", { name: /지금 넣을까/ });
  await expect(card).toContainText("기다려 보세요");
  await expect(card).toContainText(/50L에 약 \d+,\d0(–\d+,\d0)? €/);
});

test("preview scenarios: empty and error states lead somewhere", async ({ page }) => {
  await page.goto("/?scenario=empty");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await expect(page.getByRole("button", { name: "10 km로 넓히기" })).toBeVisible();

  await page.goto("/?scenario=error");
  await expect(page.getByText("가격을 불러오지 못했어요")).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
});

test.describe("German device", () => {
  test.use({ locale: "de-DE" });
  test("UI follows the device language", async ({ page }) => {
    await page.goto("/?at=10:30");
    await page.getByRole("button", { name: "Preise in meiner Nähe" }).click();
    await expect(page.getByText(/Günstigste in der Nähe/)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await page.getByRole("button", { name: "Einstellungen" }).click();
    await page.getByRole("radio", { name: "한국어" }).click();
    await expect(page.getByRole("heading", { name: "설정" })).toBeVisible();
  });
});

test.describe("Threads in-app browser", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 389.0.0.0",
    permissions: [],
  });
  test("explains how to open in a real browser", async ({ page }) => {
    await page.goto("/?at=10:30");
    await expect(page.getByText("Threads 앱 안에서 열려 있어요")).toBeVisible();
    await expect(page.getByRole("button", { name: "주소 복사" })).toBeVisible();
  });
});

test("local target, filtered list, favorite and efficiency conversion", async ({ page }) => {
  await page.goto("/?at=10:30");
  await page.getByText("내 주변 가격 보기").click();
  await page.locator("#hero-label").waitFor();
  await page.getByRole("button", { name: "설정" }).click();
  const target = page.getByRole("textbox", { name: /Super E10/ });
  await target.fill("1,810");
  await page.getByText("저장", { exact: true }).first().click();
  await page.getByRole("textbox", { name: "L/100 km" }).fill("8");
  await page.getByText("저장", { exact: true }).last().click();
  await page.getByRole("radio", { name: "km/L" }).click();
  await expect(page.getByRole("textbox", { name: "km/L" })).toHaveValue("12,50");
  await page.reload();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("tp:settings")!).efficiency)).toBe(8);
  await page.locator("nav").getByText("주변", { exact: true }).click();
  await page.getByRole("button", { name: /목표 이하/ }).click();
  const rows = page.locator("section[aria-labelledby=list-heading] li");
  await expect(rows).toHaveCount(1);
  await rows.first().getByRole("button", { name: /즐겨찾기/ }).click();
  await expect(rows.first().locator("[aria-pressed]")).toHaveAttribute("aria-pressed", "true");
  await page.getByText("전체 보기", { exact: true }).click();
  expect(await rows.count()).toBeGreaterThan(1);
});

test("V3 fuel strip, map tab and night gauge share the current search", async ({ page }) => {
  await page.goto("/?at=10:30");
  await page.getByText("내 주변 가격 보기").click();
  await page.getByRole("combobox", { name: "검색 반경" }).selectOption("10");
  await expect(page.locator("#hero-label")).toContainText("10 km");
  await expect(page.locator(".hero-drop")).toBeVisible();
  await page.locator("nav").getByText("지도").click();
  await expect(page.locator("nav [aria-current]")).toHaveText("지도");
  await page.locator("nav").getByText("주변", { exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator(".speedometer")).toBeVisible();
  await expect(page.locator(".gauge-key")).toContainText("주변 평균");
  await expect(page.locator("#hero-label")).toContainText("10 km");
});

test("street search disambiguates branches and keeps missing prices accessible", async ({page}) => {
  await page.route("**/api/stations?*", async route => {
    const response = await route.fetch();
    const data = await response.json();
    const station = data.stations.find((s: {brand:string}) => s.brand === "TotalEnergies");
    data.stations.push({...station, id:"3605db9e-c6b2-4d37-bf6f-b7cd57d394ba", street:"Heidelberger Str.", houseNumber:"55", prices:{...station.prices,e10:null}});
    await route.fulfill({response,json:data});
  });
  await page.goto("/?at=10:30");
  await page.getByText("내 주변 가격 보기").click();
  const search = page.getByRole("searchbox");
  await search.fill("TotalEnergies");
  await expect(page.getByText("Kasinostraße 3", {exact:true}).first()).toBeVisible();
  await search.fill("Heidelberger Straße 55");
  await expect(page.getByText("Kasinostraße 3", {exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:/Heidelberger Str. 55.*가격 미확인/}).click();
  await expect(page.getByRole("dialog")).toContainText("Heidelberger Str. 55");
});

test("Google Maps via link includes a fuel stop", async ({page}) => {
  await page.goto("/?at=10:30");
  await page.getByText("내 주변 가격 보기").click();
  await page.getByRole("button",{name:"경유지 선택"}).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("searchbox").fill("Mainz");
  await sheet.getByRole("button",{name:"검색",exact:true}).click();
  await sheet.getByText("Mainz",{exact:true}).click();
  const link = sheet.getByRole("link").first();
  await expect(link).toHaveAttribute("href", /waypoints=.+destination=49.9929%2C8.2473/);
  await sheet.getByText("이 기기에 출퇴근 목적지 저장").click();
  await page.reload();
  await page.getByRole("button",{name:"경유지 선택"}).click();
  await expect(sheet.getByText("출퇴근 경로 · Mainz")).toBeVisible();
  await sheet.getByText("저장한 목적지 삭제").click();
  await expect(sheet.getByText("출퇴근 경로 · Mainz")).toHaveCount(0);
});

test("GPX stays local and offers directions through a station along the track", async ({page}) => {
  await page.goto("/?at=10:30");
  await page.getByText("내 주변 가격 보기").click();
  await page.getByRole("button",{name:"경유지 선택"}).click();
  const file = page.locator("input[type=file]");
  const gpx = (body: string) => ({name:"route.gpx", mimeType:"application/gpx+xml", buffer:Buffer.from(body)});
  await file.setInputFiles(gpx("<gpx/>"));
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("GPX");
  await file.setInputFiles(gpx('<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="49.84" lon="8.65"/><trkpt lat="49.90" lon="8.65"/></trkseg></trk></gpx>'));
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox")).toHaveValue("1");
  await expect(dialog.getByRole("link").first()).toHaveAttribute("href", /origin=49.84%2C8.65&waypoints=.+destination=49.9%2C8.65/);
});

test("installation is user initiated and installed mode replaces the button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "내 주변 가격 보기" }).click();
  await page.getByRole("button", { name: "설정" }).click();
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => { window.dispatchEvent(new Event("appinstalled")); },
    });
    window.dispatchEvent(event);
  });
  const button = page.getByRole("button", { name: "Tankpreis 설치" });
  await button.click();
  await expect(page.getByText("홈 화면 앱으로 사용 중입니다.")).toBeVisible();
  await expect(button).toHaveCount(0);
});

test("push stays off in demo",async ({request})=>{
  expect(await (await request.get("/api/alerts")).json()).toEqual({enabled:false});
});

test.describe("area request failures", () => {
  test.use({ serviceWorkers: "block" });
  test("switching towns during a cooldown hides the previous results and allows manual retry", async ({ page }) => {
    await page.goto("/");
    await page.getByText("내 주변 가격 보기").click();
    await expect(page.getByText(/내 주변 최저가/)).toBeVisible();
    await page.route(/api\/stations\?lat=49\.99/, route => route.fulfill({
      status: 429, headers: { "Retry-After": "3" }, json: { code: "rate_limited" },
    }), { times: 1 });
    await page.getByRole("button", { name: /위치 바꾸기/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("searchbox").fill("Mainz");
    await sheet.getByRole("button", { name: "검색", exact: true }).click();
    await sheet.getByText("Mainz", { exact: true }).click();
    await expect(page.getByText(/초 후 다시 시도할 수 있어요/)).toBeVisible();
    await expect(page.getByText(/내 주변 최저가/)).toHaveCount(0);
    const retry = page.getByRole("button", { name: "다시 시도", exact: true });
    await expect(retry).toBeDisabled();
    await expect(retry).toBeEnabled({ timeout: 7000 });
    await Promise.all([page.waitForResponse(r => r.url().includes("/api/stations?lat=49.99") && r.ok()), retry.click()]);
    await expect(page.getByText(/초 후 다시 시도할 수 있어요/)).toHaveCount(0);
  });
});
