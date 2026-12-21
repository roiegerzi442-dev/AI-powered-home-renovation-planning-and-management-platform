import { expect, test } from "@playwright/test";

test("primary renovation journey (demo)", async ({ page }) => {
  // Open demo
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "שיפוץ הבית מתחיל בהחלטה חכמה" })).toBeVisible();
  await page.getByTestId("cta-demo").click({ force: true }); // the hero 3D scene keeps animating, so Playwright never sees the button as "stable"
  await expect(page.getByTestId("demo-badge")).toBeVisible({ timeout: 30000 }); // dashboard now renders a WebGL 3D hero; software rendering in CI is slow

  // Select property
  await page.getByRole("link", { name: "הנכסים שלי" }).first().click();
  await page.getByRole("link", { name: "פתיחת פרופיל" }).first().click();

  // Select bathroom on floor plan → panel shows auto dimensions
  await page.getByTestId("room-room-bath").click();
  const panel = page.getByTestId("room-panel");
  await expect(panel).toContainText("חדר רחצה ראשי");
  await expect(panel).toContainText("6 מ״ר");
  await expect(panel).toContainText("10 מ׳"); // perimeter
  await expect(panel).toContainText("2.7 מ׳"); // ceiling
  await expect(panel).toContainText("27 מ״ר"); // gross wall area

  // Renovate this space → wizard prefilled with measurements
  await page.getByTestId("renovate-room").click();
  await expect(page.getByRole("heading", { name: "בחרו חדרים לשיפוץ" }).or(page.getByRole("heading", { name: "היקף העבודה" }))).toBeVisible();
  // started at step 3 (scope) because the room was preselected; go back to verify auto-populated measurements
  await page.getByRole("button", { name: "הקודם" }).click();
  const meas = page.getByTestId("wizard-measurements");
  await expect(meas).toContainText("חדר רחצה ראשי");
  await expect(meas).toContainText("3×2");
  await expect(meas).toContainText("6 מ״ר");
  await page.getByTestId("wizard-next").click();

  // Choose renovation work
  for (const label of ["הריסה ופירוק", "פינוי פסולת", "איטום", "אינסטלציה", "חשמל", "ריצוף", "שיפוץ חדר רחצה", "צבע"]) await page.getByLabel(label, { exact: true }).check();
  await page.getByTestId("wizard-next").click();

  // Upload a demo photo
  await page.getByTestId("demo-photo-current").click();
  await expect(page.getByTestId("photo-item")).toHaveCount(1);
  // real file upload path with MIME validation
  await page.getByTestId("upload-inspiration").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await page.getByTestId("wizard-next").click();

  // Existing-condition checklist (rule-based, no AI)
  await page.getByLabel("סימני רטיבות, עובש או כתמי מים").check();
  await expect(page.getByTestId("analysis-result")).toContainText("ללא AI");
  await expect(page.getByTestId("analysis-result")).toContainText("איטום");
  await page.getByTestId("wizard-next").click();

  // Budget
  await page.getByLabel("תקציב רצוי (₪)").fill("35000");
  await page.getByTestId("wizard-next").click();
  await expect(page.getByTestId("wizard-review")).toContainText("חדר רחצה ראשי");

  // Generate BOQ
  await page.getByTestId("create-project").click();
  await expect(page.getByTestId("boq-table")).toBeVisible();
  await expect(page.getByTestId("boq-total")).toContainText("₪");
  await page.getByTestId("confirm-uncertain").click();
  await page.getByTestId("confirm-boq").click();
  await expect(page.getByText("כתב הכמויות אושר")).toBeVisible();

  // Load demo contractor quotes and compare
  await page.getByTestId("to-quotes").click();
  await page.getByTestId("load-demo-quotes").click();
  await expect(page.getByTestId("comparison")).toBeVisible();
  await expect(page.getByTestId("ai-insights")).toBeVisible();
  await page.locator('[data-testid^="select-"]').nth(1).click();

  // Forecast
  await page.getByTestId("to-forecast").click();
  await expect(page.getByTestId("forecast-final")).toContainText("₪");
  await page.getByTestId("scn-high").click();
  await expect(page.getByTestId("forecast-compare")).toBeVisible();
});

test("sample project: quotes reconcile, cheapest quote is not lowest final cost", async ({ page }) => {
  await page.goto("/projects");
  await page.getByTestId("project-card").first().click();
  await expect(page.getByTestId("snap-area")).toHaveText("6");
  await page.getByRole("navigation", { name: "מסכי פרויקט" }).getByRole("link", { name: "הצעות מחיר" }).click();
  await expect(page.getByTestId("displayed-quote-a")).toContainText("28,500");
  await expect(page.getByTestId("displayed-quote-b")).toContainText("32,000");
  await expect(page.getByTestId("displayed-quote-c")).toContainText("36,500");
  await expect(page.locator('[data-status="missing"]').first()).toBeVisible();
  await page.getByTestId("select-quote-a").click();
  await page.getByTestId("to-forecast").click();
  await expect(page.getByTestId("forecast-remaining")).toContainText("₪");
  await expect(page.getByTestId("forecast-compare")).toContainText("הזולה ביותר");
});

test("calculator validates input and shows demo disclaimer", async ({ page }) => {
  await page.goto("/calculator");
  await expect(page.getByText("להמחשה בלבד").first()).toBeVisible();
  await page.getByLabel("שטח (מ\"ר)").fill("-3");
  await page.getByTestId("calc-submit").click();
  await expect(page.getByText("השטח חייב להיות חיובי")).toBeVisible();
  await page.getByLabel("שטח (מ\"ר)").fill("6");
  await page.getByTestId("calc-submit").click();
  await expect(page.getByTestId("calc-result")).toBeVisible();
});

test("quote import from a PDF (on-device text extraction) → candidate for review", async ({ page }) => {
  const stream = "BT /F1 14 Tf 50 700 Td (Waterproofing floor 3,000) Tj 0 -30 Td (Tiling work 4,200) Tj 0 -30 Td (Total 7,200) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n"; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  await page.goto("/projects");
  await page.getByTestId("project-card").first().click();
  await page.getByRole("navigation", { name: "מסכי פרויקט" }).getByRole("link", { name: "הצעות מחיר" }).click();
  await page.getByTestId("doc-import").setInputFiles({ name: "quote.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });
  await expect(page.getByLabel("טקסט ההצעה")).toHaveValue(/Waterproofing/, { timeout: 30000 });
  await page.getByLabel("שם הקבלן").fill("קבלן מייבוא");
  await page.getByRole("button", { name: "פענוח" }).click();
  await expect(page.getByText("מועמד לבדיקה")).toBeVisible();
  await expect(page.locator("li", { hasText: "Waterproofing floor" })).toBeVisible();
});

test("rule-based assistant answers from project data", async ({ page }) => {
  await page.goto("/assistant");
  await page.getByRole("button", { name: 'כמה מ"ר ריצוף נדרשים?' }).click();
  await expect(page.getByTestId("assistant-log")).toContainText("6.6");
  await expect(page.getByTestId("assistant-log")).toContainText("מנתוני הפרויקט");
});

test("theme toggle switches dark/light and remembers the choice", async ({ page }) => {
  await page.goto("/dashboard");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "מצב בהיר" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("radio", { name: "מצב כהה" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("project management retains edited milestones and an approved invoice after reload", async ({ page }) => {
  await page.goto("/projects/proj-demo-bathroom/quotes");
  await page.getByTestId("select-quote-a").click();
  await page.goto("/projects/proj-demo-bathroom/manage");
  await page.getByLabel("שם אבן דרך").fill("בדיקת מסירה");
  await page.getByLabel("תאריך יעד").fill("2027-02-21");
  await page.getByRole("button", { name: "הוספת אבן דרך" }).click();
  await page.getByRole("listitem").filter({ hasText: "בדיקת מסירה" }).getByRole("button", { name: "עריכה" }).click();
  await page.getByLabel("שם אבן דרך").fill("מסירה סופית");
  await page.getByRole("button", { name: "שמירת אבן דרך" }).click();
  await page.getByLabel("תיאור", { exact: true }).last().fill("בדיקת חיוב");
  await page.getByLabel("סכום ₪", { exact: true }).last().fill("250");
  await page.getByRole("button", { name: "הוספת שורה" }).click();
  await page.getByRole("button", { name: "אישור ושמירת חשבונית" }).click();
  await expect(page.getByRole("button", { name: "החשבונית נשמרה" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("מסירה סופית")).toBeVisible();
  await expect(page.getByText("חשבוניות שנשמרו")).toBeVisible();
  await page.locator("summary").filter({ hasText: "250" }).click();
  await expect(page.getByText(/בדיקת חיוב/)).toBeVisible();
});
