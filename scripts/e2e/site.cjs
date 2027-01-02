/**
 * Walks the whole site like a person would, on a desktop and a phone screen:
 *   BASE=http://localhost:3000 ADMIN_LINK="<link from scripts/admin.ts>" node scripts/e2e/site.cjs
 * Needs Playwright with Chromium, a running web + worker with a few crawled jobs, and a
 * worker that can parse CVs (a fake CLAUDE_BIN is enough). Creates accounts: use a throwaway database.
 * WFP_SECRET=<the same as the site has> with PAYWALL=1 on the site also buys a subscription from a pretend bank.
 * In English by default; SPEAK=uk walks the same site in Ukrainian. The pretend bank is WayForPay, so it needs SPEAK=uk,
 * and the admin's own language has to be the same.
 * SHOTS=<folder> saves every screen. AXE=<path to axe.min.js> also checks accessibility rules.
 */
const { chromium, devices } = require("playwright");
const { join } = require("node:path"), { createHmac } = require("node:crypto");

const BASE = process.env.BASE ?? "http://localhost:3000", { SHOTS, AXE, SPEAK = "en" } = process.env, uk = SPEAK === "uk";
const L = (en, ua) => (uk ? ua : en), at = (path) => (uk && /^\/(|register|login|privacy|results)$/.test(path) ? `/uk${path}` : path);
const CV = join(__dirname, "../concierge/sample/cv.txt");
const problems = [], stamp = Date.now(), iphone = { ...devices["iPhone 13"], defaultBrowserType: undefined };
let step = "";
const check = (ok, what) => { if (!ok) problems.push(`${step}: ${what}`); };

(async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const open = async (opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, reducedMotion: "reduce", locale: uk ? "uk-UA" : "en-GB", timezoneId: uk ? "Europe/Kyiv" : "Europe/London", ...opts });
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) problems.push(`${step}: console: ${m.text().slice(0, 200)}`); });
    p.on("pageerror", (e) => problems.push(`${step}: page error: ${e.message.slice(0, 200)}`));
    return p;
  };
  const look = async (p, name) => {
    step = name;
    await p.locator("h1").first().waitFor().catch(() => {});
    // After a server action the title is swapped for a moment; it still has to be there.
    await p.waitForFunction(() => document.title, null, { timeout: 5000 }).catch(() => {});
    check(await p.locator("h1").count() === 1, `${await p.locator("h1").count()} h1 headings`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(wide <= 0, `scrolls sideways by ${wide}px`);
    const bare = await p.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter((e) => !e.labels?.length && !e.getAttribute("aria-label")).map((e) => e.name));
    check(!bare.length, `fields without a label: ${bare}`);
    if (AXE) {
      await p.evaluate(require("node:fs").readFileSync(AXE, "utf8"));
      const bad = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })).violations.map((v) => `${v.id} x${v.nodes.length}: ${v.nodes[0].target} ${(v.nodes[0].any[0]?.message ?? "").slice(0, 120)}`));
      bad.forEach((x) => check(false, `axe ${x}`));
    }
    if (SHOTS) await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
  };
  const go = async (p, path, name) => { step = name; await p.goto(BASE + at(path)); await look(p, name); };
  const press = (p, text) => p.getByRole("button", { name: text, exact: true }).first().click();
  const toast = (p, text) => p.locator(".toast", { hasText: text }).waitFor();
  const amount = async (p, tab) => Number((await p.locator(".seg button", { hasText: tab }).innerText()).match(/\d+/)[0]);
  const amountIs = (p, tab, n) => p.locator(".seg button", { hasText: new RegExp(`${tab}\\s*${n}$`) }).waitFor();

  // Before an account: the market, and one vacancy checked by its link.
  const p = await open(), email = `olena.${stamp}@example.com`;
  await go(p, "/", "01-home");
  // The street: walk to a house, a lit window speaks up; knock on the open door; the picture can be stopped.
  await p.locator(".fields button").nth(5).click(); await p.locator(".fields button").nth(5).and(p.locator("[aria-pressed=true]")).waitFor(); check(await p.locator(".walk").evaluate((e) => e.scrollLeft) > 0, "the street did not move");
  await p.locator(".bubble a").waitFor(); check(/^https:/.test(await p.locator(".bubble a").getAttribute("href")), "the window has no address");
  await p.locator(".stop").click(); check(await p.locator(".night.still").count() === 1, "the motion does not stop");
  await p.locator(".door").nth(2).click(); await p.locator(".heard").getByText(L("They opened", "Відчинили")).waitFor();
  await p.locator("#check .link, #check button").filter({ hasText: "," }).first().click(); await p.locator("#check").getByText(/за 30 днів|даних|days|date|data|Published|Опубліковано/).first().waitFor(); await look(p, "02-checked");
  await go(p, "/app", "03-login-required"); check(p.url().endsWith("/login"), "the cabinet opened without login");

  // A person: register, upload, check facts next to the CV, see the market.
  await go(p, "/register", "04-register");
  await p.getByLabel(L("Email", "Пошта")).fill(email); await p.getByLabel(L("Password", "Пароль")).fill("test password 1");
  await press(p, L("Sign up", "Зареєструватися")); await p.waitForURL("**/app"); await look(p, "05-first-visit");
  await go(p, "/app/jobs", "06-jobs-before-cv"); await go(p, "/app/report", "07-report-before-cv"); await go(p, "/app/applications", "08-applications-empty");
  await go(p, "/app/cv", "09-cv");
  await p.locator("#cv").setInputFiles({ name: "photo.txt", mimeType: "text/plain", buffer: Buffer.from("short") });
  await p.locator("[name=consent]").check(); await press(p, L("Read my CV", "Прочитати резюме")); await p.getByText(/не знайшли тексту|скан|no text|scan/i).first().waitFor(); await look(p, "10-cv-error");
  await p.locator("#cv").setInputFiles(CV); await p.locator("[name=consent]").check(); await press(p, L("Read my CV", "Прочитати резюме"));
  await p.getByText(L("Reading it properly", "Читаємо детально")).waitFor(); await look(p, "11-reading");
  await p.getByRole("heading", { name: /Це правда|Is it true/ }).waitFor({ timeout: 40000 }); await look(p, "12-facts"); // the page updates by itself
  await p.locator(".fact input[type=checkbox]").first().check();
  for (let i = 0; i < 8 && await p.getByRole("button", { name: L("All true", "Усе правда") }).count(); i++) { const n = await p.getByRole("button", { name: L("All true", "Усе правда") }).count(); await press(p, L("All true", "Усе правда")); await p.waitForFunction(([n, s]) => [...document.querySelectorAll("button")].filter((x) => x.textContent === s).length < n, [n, L("All true", "Усе правда")]); }
  await press(p, L("Show my market", "Показати мій ринок")); await p.waitForURL("**/app/report"); await look(p, "13-report");
  await go(p, "/app", "14-overview");

  // Somebody they know works where there is a job: the list, the vacancy and the overview all say so, and the words are ready.
  await go(p, "/app/people", "14-people");
  const firm = await p.locator(".line b").first().innerText();
  await p.getByLabel(L("Name", "Ім’я"), { exact: true }).fill("Іра"); await p.getByLabel(L("Where they work now", "Де працює тепер")).fill(firm.toUpperCase()); await press(p, L("Add", "Додати"));
  await toast(p, L("Added", "Додано")); const ira = p.locator(".todo", { hasText: "Іра" }); await ira.getByText(L("For you there:", "Для тебе там:")).waitFor(); await look(p, "14-people-added");
  await go(p, "/app", "14-overview-people"); check(await p.locator(".todo", { hasText: "Іра" }).count() === 1, "the overview does not mention the acquaintance");
  await go(p, "/app/jobs", "15-jobs"); await p.locator(".fresh.friend").first().waitFor();
  await go(p, "/app/people", "14-people"); await ira.getByRole("link").first().click(); await p.locator("#inside").getByRole("button", { name: L("Show the text", "Показати текст") }).click(); await p.locator("#inside .speech").waitFor(); await look(p, "14-inside");
  await press(p, L("I’ve written to them", "Повідомлення надіслано")); await p.locator("#inside").getByRole("button", { name: L("They helped", "Допомогли") }).waitFor();
  await go(p, "/results", "14-results");

  // Vacancies: save, refuse with a reason, take it back, search.
  await go(p, "/app/jobs", "15-jobs");
  const before = await amount(p, L("New", "Нові")); check(before > 3, `only ${before} vacancies matched`);
  await p.locator(".vac").first().click(); await p.waitForURL("**/app/jobs/*"); await look(p, "16-job");
  const first = p.url();
  await press(p, L("Save", "Зберегти")); await amountIs(p, L("Saved", "Збережені"), 1);
  await press(p, L("Not for me", "Не те")); await p.locator("dialog[open] .choices button", { hasText: /рівень|level/i }).click(); await toast(p, L("Hidden.", "Приховали")); await amountIs(p, L("Hidden", "Приховані"), 1);
  await p.waitForURL((u) => String(u) !== first);
  await p.locator(".toast").getByRole("button", { name: L("Undo", "Повернути") }).click(); await amountIs(p, L("Hidden", "Приховані"), 0);
  await p.getByLabel(L("Search by job title or company", "Пошук за посадою або компанією")).fill("zzzz"); await press(p, L("Clear the search", "Очистити пошук")); await p.locator(".vac").first().waitFor();
  step = "17-command"; await p.keyboard.press("Control+KeyK"); await p.getByLabel(L("What are we looking for", "Що шукаємо")).fill(L("appl", "зая")); await p.getByRole("option", { name: /Заявки|Applications/ }).waitFor(); await p.keyboard.press("Enter"); await p.waitForURL("**/app/applications");

  // The letter: every sentence has a source, edits stay, applying can be undone.
  step = "18-draft"; await p.goto(first); await press(p, L("Write a letter", "Скласти відгук")); await p.locator("#msg").waitFor(); await look(p, "18-draft");
  check((await p.locator("#msg").innerText()).length > 80, "draft too short");
  await p.locator("#msg .s").first().focus(); await p.getByText(L("Where this comes from:", "Звідки це:")).waitFor();
  await press(p, L("Edit", "Редагувати")); await p.getByLabel(L("Letter text", "Текст відгуку")).fill("Добрий день! Це мій власний текст відгуку для перевірки."); await p.waitForTimeout(1500); await p.reload();
  check(/мій власний текст/.test(await p.getByLabel(L("Letter text", "Текст відгуку")).inputValue()), "the edited letter was lost");
  await press(p, L("I’ve sent it", "Заявку надіслано")); await toast(p, /./); await p.locator(".toast").getByRole("button", { name: L("Undo", "Повернути") }).click(); await p.getByRole("button", { name: L("I’ve sent it", "Заявку надіслано") }).waitFor();
  await press(p, L("I’ve sent it", "Заявку надіслано")); await p.getByRole("link", { name: L("To applications", "До заявок") }).waitFor(); await look(p, "19-sent");
  await go(p, "/app/applications", "20-board");
  await p.locator(".app-card select").first().selectOption("interview"); await toast(p, /./); await p.locator(".col", { hasText: L("Interview", "Інтерв’ю") }).locator(".app-card").waitFor();
  await p.locator(".app-card h3 button").first().click(); await p.getByLabel(L("Notes", "Нотатки")).fill("Дзвінок у четвер"); await p.getByText(L("Saved", "Збережено")).waitFor(); await look(p, "21-card");
  await p.keyboard.press("Escape"); await p.reload(); check(await p.getByText(L("has a note", "є нотатка")).count() === 1, "note not saved");
  step = "22-prep"; await p.goto(first); await look(p, "22-prep"); check(await p.getByText(/Підготовка|розмов|interview|prepar/i).count() > 0, "no interview prep");

  await go(p, "/app/settings", "23-settings"); await go(p, "/app/billing", "24-billing"); await go(p, "/privacy", "25-privacy"); await go(p, "/app/nothing", "26-404");
  await go(p, "/admin", "27-admin-hidden"); check(await p.getByText(L("There is no such page", "Такої сторінки немає")).count() > 0, "a normal user sees the admin panel");
  await go(p, "/app/profile", "28-profile"); await p.locator("label", { hasText: L("Hybrid", "Гібрид") }).click(); await press(p, L("Save", "Зберегти")); await toast(p, L("Saved, the jobs are", "Умови збережено"));
  step = "export"; check((await (await p.request.get(`${BASE}/api/me/export`)).json()).account.email === email, "export");

  // The same pages on a phone.
  const m = await open(iphone);
  await m.context().addCookies(await p.context().cookies());
  for (const [path, name] of [["/", "home"], ["/app", "overview"], ["/app/jobs", "jobs"], [new URL(first).pathname, "job"], ["/app/applications", "applications"], ["/app/people", "people"], ["/results", "results"], ["/app/report", "report"], ["/app/profile", "profile"], ["/app/cv", "cv"], ["/app/cv/check", "facts"], ["/app/settings", "settings"], ["/app/billing", "billing"], ["/privacy", "privacy"]]) await go(m, path, `m-${name}`);
  // Between a phone and a desk: pictures must fit, whatever the width.
  const t = await open({ viewport: { width: 820, height: 1100 } });
  await t.context().addCookies(await p.context().cookies());
  for (const [path, name] of [["/", "home"], ["/app", "overview"], ["/app/jobs", "jobs"], ["/app/report", "report"]]) await go(t, path, `t-${name}`);

  // On a phone, with a thumb: a letter, copied and sent, three free ones, then the subscription and back to the same vacancy.
  const inBar = (text) => m.locator(".jobbar").getByRole("button", { name: text }).click();
  if (process.env.WFP_SECRET && uk) {
    step = "m-bank"; await m.context().route(/secure\.wayforpay\.com/, async (r) => {
      const f = Object.fromEntries(new URLSearchParams(r.request().postData())), sign = (a) => createHmac("md5", process.env.WFP_SECRET).update(a.join(";")).digest("hex");
      const c = { merchantAccount: f.merchantAccount, orderReference: f.orderReference, amount: Number(f.amount), currency: "UAH", authCode: "541963", cardPan: "44****4242", transactionStatus: "Approved", reasonCode: 1100 };
      c.merchantSignature = sign([c.merchantAccount, c.orderReference, c.amount, c.currency, c.authCode, c.cardPan, c.transactionStatus, c.reasonCode]);
      const forged = await fetch(`${BASE}/api/pay/wayforpay`, { method: "POST", body: JSON.stringify({ ...c, merchantSignature: "0" }) }); check(forged.status === 400, "a forged payment was accepted");
      const a = await fetch(`${BASE}/api/pay/wayforpay`, { method: "POST", body: JSON.stringify(c) }); check((await a.json()).status === "accept", "the callback was refused");
      const back = new URL(f.returnUrl); await r.fulfill({ contentType: "text/html", body: `<form method="post" action="${BASE}${back.pathname}${back.search}"></form><script>document.forms[0].submit()</script>` });
    });
    await m.goto(`${BASE}/app/jobs`); await m.locator(".vac").first().click(); await m.waitForURL("**/app/jobs/*");
    const sheet = m.locator("dialog[open]");
    for (let i = 0; i < 5; i++) {
      step = `m-letter-${i}`; await inBar(/Скласти відгук|Write a letter/); await m.locator("#msg").or(sheet).first().waitFor({ timeout: 30000 });
      if (await sheet.count()) break;
      const was = m.url(); await inBar(L("Next", "Далі")); await m.waitForURL((u) => String(u) !== was); await m.locator(".jobbar").getByRole("button", { name: /Скласти відгук|Write a letter/ }).waitFor();
    }
    await look(m, "m-pay"); await m.goBack(); await sheet.waitFor({ state: "detached" }); check(/\/app\/jobs\/./.test(m.url()), "Back left the vacancy instead of closing the sheet");
    const wanted = new URL(m.url()).pathname;
    step = "m-buy"; await inBar(/Скласти відгук|Write a letter/); await sheet.getByRole("button", { name: /Місяць за|A month for/ }).click(); await look(m, "m-confirm"); await sheet.getByRole("button", { name: /Підписатися|Оплатити|Subscribe for|^Pay/ }).click();
    await m.waitForURL("**/app/billing?order=*"); await m.getByText(L("Payment received", "Оплату отримано")).waitFor(); await m.waitForURL((u) => u.pathname === wanted); await m.locator("#msg").waitFor({ timeout: 30000 }); await look(m, "m-paid-letter");
    await go(m, "/app/billing", "m-subscribed"); await m.getByRole("button", { name: L("Turn renewal off", "Вимкнути продовження") }).click(); await toast(m, /вимкнено|Прийняли|is off|Got it/);
    await m.getByRole("button", { name: L("Get a refund", "Повернути гроші") }).click(); await m.getByRole("button", { name: L("Yes, return it", "Так, повернути") }).click(); await m.getByText(/Запит на повернення|request to return/i).first().waitFor(); await look(m, "m-refund");
  }
  step = "m-more"; await m.goto(`${BASE}/app`); await press(m, L("More", "Ще")); await m.locator("dialog[open]").getByRole("link", { name: L("Profile", "Профіль") }).click(); await m.waitForURL("**/app/profile");

  // Old sessions end when the password changes.
  await go(p, "/app/settings", "23-settings"); await p.getByLabel(L("Current password", "Поточний пароль")).fill("test password 1"); await p.getByLabel(L("New password", "Новий пароль")).fill("test password 2");
  await press(p, L("Change password", "Змінити пароль")); await toast(p, /[Пп]ароль|assword/); step = "sessions"; await m.goto(`${BASE}/app`); check(m.url().endsWith("/login"), "old session still works");

  if (process.env.ADMIN_LINK) {
    const a = await open(); step = "30-reset"; await a.goto(process.env.ADMIN_LINK); await look(a, "30-reset");
    await a.getByLabel(L("Choose a password", "Придумай пароль")).fill("admin password 1"); await press(a, L("Save and log in", "Зберегти і увійти")); await a.waitForURL("**/app");
    await go(a, "/admin", "31-admin"); await go(a, "/admin/users", "32-users"); await go(a, "/admin/jobs", "33-admin-jobs"); await go(a, "/admin/payments", "34-payments");
    await go(a, "/admin/cv", "35-cvs"); await a.locator(".seg button", { hasText: L("All", "Усі") }).click(); await a.locator(".vac", { hasText: email }).first().click(); await a.waitForURL("**/admin/cv/*"); await look(a, "36-cv");
    await go(a, "/admin/users", "32-users"); await a.getByLabel(L("Search by email or job title", "Пошук за поштою або посадою")).fill(email); await a.locator(".vac", { hasText: email }).click(); await a.waitForURL("**/admin/users/*"); await look(a, "37-user");
    await press(a, L("Give", "Надати")); await toast(a, /./);
    await press(a, L("Create a link", "Створити посилання")); const link = await a.locator("#link").inputValue(); await look(a, "38-user-link");
    step = "39-new-password"; const r = await open(); const to = new URL(link); await r.goto(BASE + to.pathname + to.search); await r.getByLabel(L("Choose a password", "Придумай пароль")).fill("test password 3"); await press(r, L("Save and log in", "Зберегти і увійти")); await r.waitForURL("**/app");
    step = "40-block"; await press(a, L("Close access", "Закрити доступ")); await a.getByRole("button", { name: L("Open access", "Відкрити доступ") }).waitFor(); await r.goto(`${BASE}/app`); check(r.url().endsWith("/login"), "a blocked user is still inside");
    await press(a, L("Open access", "Відкрити доступ")); await a.getByRole("button", { name: L("Close access", "Закрити доступ") }).waitFor();
    step = "41-admin-search"; await a.keyboard.press("Control+KeyK"); await a.getByLabel(L("What are we looking for", "Що шукаємо")).fill(email); await a.getByRole("option", { name: new RegExp(email) }).click(); await a.waitForURL("**/admin/users/*");
    const am = await open(iphone); await am.context().addCookies(await a.context().cookies());
    for (const [path, name] of [["/admin", "admin"], ["/admin/users", "users"], ["/admin/jobs", "admin-jobs"], ["/admin/cv", "cvs"], ["/admin/payments", "payments"], [new URL(a.url()).pathname, "user"]]) await go(am, path, `m-${name}`);
  }

  // Delete everything and make sure the login is gone.
  const d = await open(); step = "50-delete"; await d.goto(BASE + at("/register")); await d.getByLabel(L("Email", "Пошта")).fill(`bye.${stamp}@example.com`); await d.getByLabel(L("Password", "Пароль")).fill("test password 1"); await press(d, L("Sign up", "Зареєструватися")); await d.waitForURL("**/app");
  await d.goto(`${BASE}/app/settings`); await d.getByText(L("Delete the account and all data", "Видалити акаунт і всі дані")).click(); await d.locator("#confirm").fill(L("delete", "видалити")); await press(d, L("Delete everything", "Видалити все")); await d.waitForURL("**deleted=1");
  await d.goto(BASE + at("/login")); await d.getByLabel(L("Email", "Пошта")).fill(`bye.${stamp}@example.com`); await d.getByLabel(L("Password", "Пароль")).fill("test password 1"); await press(d, L("Log in", "Увійти")); await d.getByRole("alert").or(d.locator(".notice.error")).first().waitFor(); check(d.url().includes("/login"), "a deleted account can still log in");
  await b.close();
})().catch((e) => problems.push(`${step}: stopped: ${e.message.split("\n").slice(0, 4).join(" ")}`)).finally(() => {
  console.log(problems.length ? `${problems.length} problems\n${problems.join("\n")}` : "all good");
  process.exit(problems.length ? 1 : 0);
});
