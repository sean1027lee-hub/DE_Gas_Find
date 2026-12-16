import { expect, test } from "@playwright/test";

test("German legal notices are accessible before location access and offline", async ({page,context}) => {
  await page.goto("/");
  const privacy = page.getByRole("link",{name:"개인정보",exact:true});
  await expect(privacy).toHaveAttribute("href","/datenschutz");
  await expect(page.getByRole("link",{name:"Impressum"})).toHaveAttribute("href","/impressum");
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await privacy.click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Datenschutzerklärung");
  await expect(page.locator("html")).toHaveAttribute("lang","de");
  await page.getByRole("link",{name:"Impressum"}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Impressum");
  await context.setOffline(false);
});

test("local price learning is optional and disabling it clears stored history",async ({page})=>{
  await page.goto("/");
  await page.getByText("내 주변 가격 보기").click();
  await page.getByRole("button",{name:"설정"}).click();
  const consent = page.getByRole("checkbox",{name:/가격 예측/});
  await expect(consent).not.toBeChecked();
  await consent.check();
  await page.evaluate(()=>localStorage.setItem("tp:obs",'[{"t":1,"price":1.7}]'));
  await consent.uncheck();
  expect(await page.evaluate(()=>localStorage.getItem("tp:obs"))).toBeNull();
});
