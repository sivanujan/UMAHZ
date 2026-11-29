import { test, expect } from '@playwright/test';
import { clinicUrl, CLINIC_SLUG, USERS, loginAtClinic } from './helpers';

test.describe('Clinic Test Library (/app/tests)', () => {
    test('browse, filter by region, play video with controls, Next, Esc, and deep link', async ({ page }) => {
        await loginAtClinic(page, CLINIC_SLUG, USERS.practitioner);
        await page.goto(clinicUrl(CLINIC_SLUG, '/app/tests'), { waitUntil: 'networkidle' });

        // Card without video shows placeholder
        const lachmanCard = page.locator('article', { hasText: 'Lachman Test' });
        await expect(lachmanCard).toBeVisible();
        await expect(lachmanCard.getByText('Video coming soon')).toBeVisible();

        // Filter by Shoulder region
        await page.getByRole('tab', { name: /Shoulder/i }).click();
        const neerCard = page.locator('article', { hasText: 'Neer Impingement Test' });
        await expect(neerCard).toBeVisible();

        // Open Neer test modal
        await neerCard.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText('AI-generated demonstration – for reference only.')).toBeVisible();

        // Play video, change speed to 0.5x, toggle loop
        await dialog.getByRole('button', { name: 'Play', exact: true }).click();
        await dialog.getByRole('button', { name: 'Set playback speed to 0.5x' }).click();
        await expect(dialog.getByRole('button', { name: 'Set playback speed to 0.5x' })).toHaveAttribute('aria-pressed', 'true');

        const loopBtn = dialog.getByRole('button', { name: 'Toggle loop' });
        await expect(loopBtn).toHaveAttribute('aria-pressed', 'true');
        await loopBtn.click();
        await expect(loopBtn).toHaveAttribute('aria-pressed', 'false');

        // Esc closes modal
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        // Switch back to All so Next moves from Lachman Test (knee) to Neer Impingement Test (shoulder)
        await page.getByRole('tab', { name: /^All/i }).click();
        await lachmanCard.click();
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText('Video coming soon')).toBeVisible();
        await dialog.getByRole('button', { name: 'Next test' }).click();
        await expect(dialog.getByRole('heading', { name: 'Neer Impingement Test' }).first()).toBeVisible();
        await expect(dialog.getByText('AI-generated demonstration – for reference only.')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        // Deep link ?test=neer-impingement-test opens modal directly
        await page.goto(clinicUrl(CLINIC_SLUG, '/app/tests?test=neer-impingement-test'), { waitUntil: 'networkidle' });
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('dialog').getByRole('heading', { name: 'Neer Impingement Test' }).first()).toBeVisible();
    });
});
