/**
 * Walks the whole site like a person would, on a desktop and a phone screen:
 *   BASE=http://localhost:3000 ADMIN_LINK="<link from scripts/admin.ts>" node scripts/e2e/site.cjs
 * Needs Playwright with Chromium, a running web + worker with a few crawled jobs, and a
 * worker that can parse CVs (a fake CLAUDE_BIN is enough). Creates accounts: use a throwaway database.
 */
const { chromium, devices } = require("playwright");
const { join } = require("node:path");

const BASE = process.env.BASE ?? "http://localhost:3000", SHOTS = process.env.SHOTS;
const CV = join(__dirname, "../concierge/sample/cv.txt");
const problems = [], stamp = Date.now();
let step = "";
const check = (ok, what) => { if (!ok) problems.push(`${step}: ${what}`); };

(async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const open = async (opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, ignoreHTTPSErrors: true, ...opts });
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) problems.push(`${step}: console: ${m.text().slice(0, 200)}`); });
    p.on("pageerror", (e) => problems.push(`${step}: page error: ${e.message.slice(0, 200)}`));
    return p;
  };
  const look = async (p, name) => {
    step = name;
    await p.locator("h1").first().waitFor().catch(() => {});
    check(await p.locator("h1").count() >= 1, "no h1");
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(wide <= 0, `scrolls sideways by ${wide}px`);
    const bare = await p.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter((e) => !e.labels?.length && !e.getAttribute("aria-label")).map((e) => e.name));
    check(!bare.length, `fields without a label: ${bare}`);
    if (SHOTS) await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
  };
  const go = async (p, path, name) => { step = name; await p.goto(BASE + path); await look(p, name); };
  const count = (p, n) => p.locator("p.small", { hasText: new RegExp(`^${n} `) }).first().waitFor();
  const press = (p, text) => p.getByRole("button", { name: text, exact: true }).first().click();

  // A person: register, upload, confirm facts, report, vacancies, draft, apply, track.
  const p = await open(), email = `olena.${stamp}@example.com`;
  await go(p, "/", "01-home");
  await go(p, "/app", "02-login-required"); check(p.url().endsWith("/login"), "the cabinet opened without login");
  await go(p, "/register", "03-register");
  await p.getByLabel("Пошта").fill(email); await p.getByLabel("Пароль").fill("test password 1");
  await press(p, "Зареєструватися"); await p.waitForURL("**/app"); await look(p, "04-first-visit");
  await go(p, "/app/jobs", "05-jobs-before-cv"); await go(p, "/app/report", "06-report-before-cv");
  await go(p, "/app/cv", "07-cv");
  await p.locator("#cv").setInputFiles({ name: "photo.txt", mimeType: "text/plain", buffer: Buffer.from("short") });
  await p.locator("[name=consent]").check(); await press(p, "Завантажити"); await p.waitForURL("**error=scan"); await look(p, "08-cv-error");
  await p.locator("#cv").setInputFiles(CV); await p.locator("[name=consent]").check(); await press(p, "Завантажити");
  await p.getByText("Розбираємо резюме").waitFor(); await look(p, "09-parsing");
  await p.getByRole("link", { name: "Перевірити факти" }).waitFor({ timeout: 30000 }); await look(p, "10-parsed"); // the page updates by itself
  await p.getByRole("link", { name: "Перевірити факти" }).click(); await p.waitForURL("**/app/profile**"); await look(p, "11-facts");
  await press(p, "Позначити або зняти всі"); await press(p, "Підтвердити і відкрити звіт"); await p.waitForURL("**/app/report"); await look(p, "12-report");
  await go(p, "/app", "13-dashboard");
  await go(p, "/app/jobs", "14-jobs");
  const before = await p.locator("article.job").count(); check(before > 0, "no vacancies matched");
  const total = parseInt(await p.locator("p.small").first().innerText(), 10);
  await p.locator("details.menu summary").first().click(); await press(p, "Не мій рівень"); await count(p, total - 1); await look(p, "15-jobs-skip");
  await press(p, "Зберегти"); await count(p, total - 2);
  await go(p, "/app/jobs?show=save", "16-jobs-saved"); check(await p.locator("article.job").count() === 1, "saved vacancy missing");
  await go(p, "/app/jobs?show=skip", "17-jobs-hidden"); check(await p.locator("article.job").count() === 1, "hidden vacancy missing");
  await go(p, "/app/jobs?q=zzzz", "18-jobs-empty");
  await go(p, "/app/jobs", "14-jobs"); await p.locator("article.job h2 a").first().click(); await p.waitForURL("**/app/jobs/*"); await look(p, "19-job");
  const job = p.url().split("#")[0];
  await press(p, "Скласти відгук"); await p.locator("#msg").waitFor(); await look(p, "20-draft"); check((await p.locator("#msg").inputValue()).length > 80, "draft too short");
  await press(p, "Заявку надіслано"); await p.waitForURL("**/app/applications**"); await look(p, "21-applied");
  await p.locator("details summary").first().click(); await p.getByLabel("Стан").selectOption("interview"); await p.getByLabel("Нотатки").fill("Дзвінок у четвер");
  await press(p, "Зберегти"); await p.waitForURL("**done=saved"); await look(p, "22-interview"); check(await p.getByText("Дзвінок у четвер").count() > 0, "note not saved");
  step = "23-prep"; await p.goto(job); await look(p, "23-prep"); check(await p.getByText("Підготовка до інтервʼю").count() > 0, "no interview prep");
  await go(p, "/app/settings", "24-settings"); await go(p, "/app/billing", "25-billing"); await go(p, "/privacy", "26-privacy"); await go(p, "/app/nothing", "27-404");
  await go(p, "/admin", "28-admin-hidden"); check(await p.getByText("Такої сторінки немає").count() > 0, "a normal user sees the admin panel");
  await go(p, "/app/profile", "29-profile"); await p.getByLabel("Гібрид").uncheck(); await press(p, "Зберегти умови"); await p.waitForURL("**done=prefs");
  step = "export"; check((await (await p.request.get(`${BASE}/api/me/export`)).json()).account.email === email, "export");

  // The same pages on a phone.
  const m = await open({ ...devices["iPhone 13"], defaultBrowserType: undefined });
  await m.context().addCookies(await p.context().cookies());
  for (const [path, name] of [["/", "home"], ["/app", "dashboard"], ["/app/jobs", "jobs"], [new URL(job).pathname, "job"], ["/app/applications", "applications"], ["/app/report", "report"], ["/app/profile", "profile"], ["/app/cv", "cv"], ["/app/settings", "settings"], ["/app/billing", "billing"]]) await go(m, path, `m-${name}`);

  // Old sessions end when the password changes.
  await go(p, "/app/settings", "24-settings"); await p.getByLabel("Поточний пароль").fill("test password 1"); await p.getByLabel("Новий пароль").fill("test password 2");
  await press(p, "Змінити пароль"); await p.waitForURL("**done=password"); step = "sessions"; await m.goto(`${BASE}/app`); check(m.url().endsWith("/login"), "old session still works");

  if (process.env.ADMIN_LINK) {
    const a = await open(); step = "30-reset"; await a.goto(process.env.ADMIN_LINK); await look(a, "30-reset");
    await a.getByLabel("Придумай пароль").fill("admin password 1"); await press(a, "Зберегти і увійти"); await a.waitForURL("**/app");
    await go(a, "/admin", "31-admin"); await go(a, "/admin/users", "32-users"); await go(a, "/admin/cv?all=1", "33-cvs"); await go(a, "/admin/jobs", "34-admin-jobs"); await go(a, "/admin/payments", "35-payments");
    await go(a, "/admin/cv?all=1", "33-cvs"); await a.getByRole("link", { name: "cv.txt" }).first().click(); await a.waitForURL("**/admin/cv/*-*"); await look(a, "36-cv");
    await go(a, `/admin/users?q=${email}`, "32-users"); await a.getByRole("link", { name: email }).click(); await a.waitForURL("**/admin/users/*"); await look(a, "37-user");
    await press(a, "Надати"); await a.waitForURL("**done=gift");
    await press(a, "Створити посилання для нового пароля"); const link = await a.locator("#link").inputValue(); await look(a, "38-user-link");
    step = "39-new-password"; const r = await open(); await r.goto(link); await r.getByLabel("Придумай пароль").fill("test password 3"); await press(r, "Зберегти і увійти"); await r.waitForURL("**/app");
    step = "40-block"; await press(a, "Закрити доступ"); await a.waitForURL("**done=blocked"); await r.goto(`${BASE}/app`); check(r.url().endsWith("/login"), "a blocked user is still inside");
    await press(a, "Відкрити доступ"); await a.waitForURL("**done=unblocked");
    const am = await open({ ...devices["iPhone 13"], defaultBrowserType: undefined }); await am.context().addCookies(await a.context().cookies());
    for (const [path, name] of [["/admin", "admin"], ["/admin/users", "users"], ["/admin/jobs", "admin-jobs"], [new URL(a.url()).pathname, "user"]]) await go(am, path, `m-${name}`);
  }

  // Delete everything and make sure the login is gone.
  const d = await open(); step = "50-delete"; await d.goto(`${BASE}/register`); await d.getByLabel("Пошта").fill(`bye.${stamp}@example.com`); await d.getByLabel("Пароль").fill("test password 1"); await press(d, "Зареєструватися"); await d.waitForURL("**/app");
  await d.goto(`${BASE}/app/settings`); await d.getByText("Видалити акаунт і всі дані").click(); await d.locator("#confirm").fill("видалити"); await press(d, "Видалити все"); await d.waitForURL("**deleted=1");
  await d.goto(`${BASE}/login`); await d.getByLabel("Пошта").fill(`bye.${stamp}@example.com`); await d.getByLabel("Пароль").fill("test password 1"); await press(d, "Увійти"); await d.waitForURL("**error=wrong_password");
  await b.close();
})().catch((e) => problems.push(`${step}: stopped: ${e.message.split("\n").slice(0, 3).join(" ")}`)).finally(() => {
  console.log(problems.length ? `${problems.length} problems\n${problems.join("\n")}` : "all good");
  process.exit(problems.length ? 1 : 0);
});
