const { test, expect } = require('@playwright/test');
const fs = require('fs');

test('Auto PDF Upload and Website Test', async ({ page }) => {
  const errors = [];
  
  // ওয়েবসাইটে কোনো জাভাস্ক্রিপ্ট এরর হলে তা ধরে রাখবে
  page.on('pageerror', err => errors.push(err.message));

  // ১. আপনার লাইভ ওয়েবসাইট ওপেন করবে
  await page.goto('https://ut-tech-solution.github.io/UT-pdf-studio/');
  await expect(page.locator('body')).toBeVisible();

  // ২. টেস্ট করার জন্য বট নিজেই একটি আসল মিনি-PDF ফাইল তৈরি করবে
  const samplePdfContent = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer << /Size 4 /Root 1 0 R >>
startxref
190
%%EOF`;
  fs.writeFileSync('test-sample.pdf', samplePdfContent);

  // ৩. পেজের ভেতরে থাকা প্রথম টুল বা বাটনে ক্লিক করার চেষ্টা করবে
  const firstTool = page.locator('button, .tool-card, .card, a').first();
  if (await firstTool.isVisible()) {
    await firstTool.click().catch(() => {});
  }

  // ৪. ফাইল আপলোড করার বক্স খুঁজে পেলে তাতে PDF ফাইলটি আপলোড করবে
  const fileInput = page.locator('input[type="file"]').first();
  if (await fileInput.count() > 0) {
    await fileInput.setInputFiles('test-sample.pdf');
    await page.waitForTimeout(2000);
  }

  // ৫. কোনো এরর না থাকলে টেস্ট পাস করবে
  expect(errors).toEqual([]);
});
