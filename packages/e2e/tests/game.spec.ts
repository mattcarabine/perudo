import { test, expect } from '@playwright/test';

test('Full Game Loop', async ({ browser }) => {
    // Create two isolated browser contexts for two players
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();

    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    // 1. Player 1 creates game
    await page1.goto('http://localhost:5173');
    await page1.getByPlaceholder('Enter your name').fill('Player 1');
    await page1.getByText('Create Game').click();

    // Verify Player 1 is in lobby/game room
    await expect(page1.getByText('Room:')).toBeVisible();
    const roomUrl = page1.url(); // Capture URL? Or we need to join via lobby list

    // 2. Player 2 joins game
    await page2.goto('http://localhost:5173');
    await page2.getByPlaceholder('Enter your name').fill('Player 2');
    // Wait for game to appear in lobby list
    await expect(page2.getByText(/Game .+/)).toBeVisible();
    await page2.getByText('Join').click();

    // Verify Player 2 is in room
    await expect(page2.getByText('Room:')).toBeVisible();

    // 3. Verify both players listed
    await expect(page1.getByText('Player 2')).toBeVisible();
    await expect(page2.getByText('Player 1')).toBeVisible();

    // 4. Game Start (Auto start with 2 players as per logic)
    await expect(page1.getByText('Phase: BIDDING')).toBeVisible();

    // 5. Bidding Logic
    // Assuming Player 1 starts (random, but let's check UI)
    // If inputs visible, it is turn.
    // We can check for "Waiting for..." text.

    // Note: Detailed steps depend on dynamic turn. This test scaffolds the flow.
});
