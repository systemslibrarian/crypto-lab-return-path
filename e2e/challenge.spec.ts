import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const program = (path: string): string =>
  readFileSync(new URL(`../python/${path}`, import.meta.url), 'utf8');

/* ---------- This lab ---------- */

const LAB = {
  kind: 'Recover',
  level: 'Advanced',
  kit: 'return-path-python-kit.zip',
  reading: '#further-reading',
  readingItems: 1,
  define: 'def recover(oracle) -> bytes:',
  /** Programs that break a rule of the game, and words the error must contain. */
  misuse: [
    { body: 'return 7', says: /must return 2 bytes: bytes\(\[k3, k4\]\)/ },
    { body: 'return bytes(3)', says: /exactly 2 bytes, bytes\(\[k3, k4\]\), but it returned 3 bytes/ },
    { body: 'oracle.encrypt(5)\n    return bytes(2)', says: /Call oracle\.encrypt\(values\) with a list of 1 to 256 whole numbers from 0 to 255/ },
    { body: 'oracle.decrypt([256])\n    return bytes(2)', says: /Call oracle\.decrypt\(values\) with a list of 1 to 256 whole numbers/ },
    {
      body: 'oracle.decrypt(list(range(200)))\n    oracle.decrypt(list(range(57)))\n    return bytes(2)',
      says: /allows 256 decryptions, and this call with 57 values brings your total to 257/,
    },
    { body: 'oracle.info(1)\n    return bytes(2)', says: /oracle\.info\(\) with nothing between the parentheses/ },
  ],
};

const SOLUTION = program('solutions/last_two_keys.py');
/**
 * The control makes both changes to the ciphertexts, outside the cipher, as Act 4 does. Then the
 * guess changes nothing, every guess gets the same count, and the program answers bytes([0, 0]).
 * Both loss titles end in "is wrong"; it wins only when K3 and K4 are both 0.
 */
const CONTROL = SOLUTION
  .replace('return S[S_inv[c ^ g] ^ 0x11] ^ g', 'return c ^ 0x11')
  .replace('return S[P[S[S_inv[P_inv[S_inv[c ^ k4] ^ g]] ^ 0x22]] ^ g] ^ k4', 'return c ^ 0x22');

const EXERCISES: { id: string; starter: string; solution: string; control: string; controlSays: string }[] = [
  {
    id: 'last-two-keys',
    starter: program('starters/last_two_keys.py'),
    solution: SOLUTION,
    control: CONTROL,
    controlSays: 'is wrong',
  },
];

test.describe('Return Path Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the control really differs from the solution, and the result counts both oracles', async ({ page }) => {
    expect(CONTROL).not.toBe(SOLUTION);
    expect(CONTROL.match(/return c \^ 0x/g)).toHaveLength(2);
    await page.goto('./#challenge');
    await expect(page.locator('#challenge')).toContainText('256 encryptions and 256 decryptions per game, counted separately');
    // Named by its title alone: the strip's number beside it is aria-hidden.
    await expect(page.locator('.chapter-link').last()).toHaveAccessibleName('Challenge');
    await expect(page.locator('.chapter-link').last()).toHaveAttribute('href', '#challenge');
    await page.locator('#student-code').fill(SOLUTION);
    await page.locator('#student-trials').fill('10');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 120_000 });
    await expect(page.locator('#student-wins')).toHaveText('10');
    await expect(page.locator('#student-trial')).toContainText('You used 256 of 256 encryptions and 256 of 256 decryptions.');
  });

  for (const reader of ['stays', 'scrolls away'] as const) {
    test(`the exhibits fill in after a Challenge link was followed, and the reader ${reader}`, async ({ page }) => {
      // Hold the Worker's file back, so that the exhibits are still empty when the page opens.
      let release = (): void => {};
      const held = new Promise<void>((resolve) => { release = resolve; });
      await page.route(/experiments\.worker[^/]*\.js/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto('./#challenge');
      const heading = page.locator('#challenge h2').first();
      await expect(heading).toBeInViewport();
      await expect(page.locator('#app [aria-busy="true"]')).not.toHaveCount(0);
      if (reader === 'scrolls away') {
        await page.mouse.move(400, 400);
        await page.mouse.wheel(0, -200_000);
        await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(50);
      }
      release();
      await expect(page.locator('#app [aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
      await page.waitForTimeout(300);
      if (reader === 'stays') await expect(heading).toBeInViewport();
      else expect(await page.evaluate(() => scrollY)).toBeLessThan(50);
    });
  }

  test('the solution, opened, stands clear of its border and names the other attacks that work', async ({ page }) => {
    await page.goto('./#challenge');
    await expect(page.locator('#challenge')).toContainText('The key sieve of Act 3 and a differential attack find both keys here with encryptions alone.');
    await page.locator('#student-worked summary').click();
    // One paragraph for K4, one for K3 and one for the change outside the cipher.
    expect((await page.locator('#student-reference-explanation').innerText()).split(/\n+/)).toHaveLength(3);
    const gap = await page.locator('#student-worked').evaluate((box) =>
      box.querySelector('summary')!.getBoundingClientRect().left - box.getBoundingClientRect().left);
    expect(gap).toBeGreaterThan(8);
  });
});

/* ---------- The same in every lab ---------- */

const FIRST = EXERCISES[0]!;
const RUNTIME = { timeout: 120_000 };

/** Start a run and wait for that run, not an earlier one, to finish. */
async function run(page: Page, source: string, trials = 10): Promise<string> {
  const state = page.locator('#student-state');
  const previous = await state.getAttribute('data-run-id');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(state).not.toHaveAttribute('data-run-id', previous ?? '', RUNTIME);
  await expect(state).toHaveAttribute('data-state', /^(complete|error)$/, RUNTIME);
  return (await state.getAttribute('data-state'))!;
}

async function wins(page: Page, source: string, trials = 10): Promise<number> {
  const state = await run(page, source, trials);
  expect(state, await page.locator('#student-state').innerText()).toBe('complete');
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

async function expectError(page: Page, source: string, says: string | RegExp): Promise<void> {
  expect(await run(page, source)).toBe('error');
  await expect(page.locator('#student-state')).toContainText(says);
  await expect(page.locator('#student-wins')).toHaveText('0');
}

test.describe('Python Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the panel has the shared layout and loads no Python before the first run', async ({ page }) => {
    const runtimeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('#challenge h2').first()).toBeInViewport();
    await expect(page.locator('.challenge-kind')).toHaveText(LAB.kind);
    await expect(page.locator('.challenge-level')).toHaveText(LAB.level);
    // The panel stands after every exhibit and before the page's footer and its reading list.
    expect(await page.evaluate((reading) => {
      const panel = document.querySelector('#challenge')!;
      const before = (selector: string) =>
        Boolean(panel.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { count: document.querySelectorAll('#challenge').length, footer: before('footer'), reading: before(reading) };
    }, LAB.reading)).toEqual({ count: 1, footer: true, reading: true });
    // The reading list keeps every entry that it had. Later additions are welcome.
    expect(await page.locator(`${LAB.reading} li`).count()).toBeGreaterThanOrEqual(LAB.readingItems);
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);

    for (const exercise of EXERCISES) {
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      await expect(page.locator('#student-code')).toHaveValue(exercise.starter);
      expect(exercise.starter).toContain(LAB.define);
    }
    const kit = page.locator('#student-python-kit a');
    await expect(kit).toHaveAttribute('href', LAB.kit);
    const file = await page.request.get(new URL(LAB.kit, page.url()).href);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 2).toString()).toBe('PK');
    expect(runtimeRequests).toEqual([]);
  });

  test('earlier Challenge links open the same panel', async ({ page }) => {
    for (const anchor of ['student-adversary', 'attack-challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#challenge h2').first()).toBeInViewport();
    }
    await page.evaluate(() => { location.hash = '#attack-challenge'; });
    await expect(page).toHaveURL(/#challenge$/);
  });

  for (const exercise of EXERCISES) {
    test(`${exercise.id}: the solution wins every game, the starter and the control win none`, async ({ page }) => {
      await page.goto('./#challenge');
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      expect(await wins(page, exercise.starter)).toBe(0);
      expect(await wins(page, exercise.control)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText(exercise.controlSays);
      expect(await wins(page, exercise.solution)).toBe(10);
      await expect(page.locator('#student-success')).toHaveText(/100/);

      // The solution on the page is the program that was just measured.
      await page.locator('#student-worked summary').click();
      await expect(page.locator('#student-worked-code')).toHaveText(exercise.solution);
      await page.locator('#student-load-worked').click();
      await expect(page.locator('#student-code')).toHaveValue(exercise.solution);
    });
  }

  test('a result stays until the program really changes, and every run is new', async ({ page }) => {
    await page.goto('./#challenge');
    const state = page.locator('#student-state');
    expect(await wins(page, FIRST.solution)).toBe(10);
    const first = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(state).toHaveAttribute('data-state', 'complete');
    await expect(state).toHaveAttribute('data-run-id', first);

    await page.locator('#student-code').fill(`${FIRST.solution}\n# a real change\n`);
    await expect(state).toHaveAttribute('data-state', 'retired');
    await expect(state).toContainText('Run again');

    await page.locator('#student-run').click();
    await expect(state).not.toHaveAttribute('data-run-id', first);
    const second = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-run').dispatchEvent('click');
    await expect(state).toHaveAttribute('data-state', 'complete', RUNTIME);
    await expect(state).toHaveAttribute('data-run-id', second);
  });

  test('breaking a rule of the game is an error, never a win, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    for (const { body, says } of LAB.misuse) {
      await expectError(page, `${LAB.define}\n    ${body}\n`, says);
    }
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('exceptions, missing answers and endless loops are named, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    await expectError(page, `${LAB.define}\n    raise RuntimeError("student marker")\n`, 'student marker');
    await expectError(page, `${LAB.define}\n    pass\n`, 'finished without returning anything');
    await expectError(page, `${LAB.define}\n    while True:\n        pass\n`, 'exceeded its 4000 ms time limit');
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('when Python cannot load, the page says so and still offers the kit', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.abort());
    await page.goto('./#challenge');
    await expectError(page, FIRST.solution, 'Python could not be loaded');
    await expect(page.locator('#student-python-kit a')).toBeVisible();
  });

  test('shared links carry the program without running it, and bad links are refused', async ({ page, context }) => {
    await page.goto('./#challenge');
    await page.locator('#student-code').fill(FIRST.control);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').evaluate((node) =>
      (node as HTMLInputElement).value || (node as HTMLAnchorElement).href || node.textContent || '',
    );
    expect(link).toContain('#share=');

    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${FIRST.control}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
    await expect(page.locator('#student-share-link')).toBeHidden();

    for (const [url, opened] of [[link, true], [`${page.url().split('#')[0]}#share=not-really-base64!!`, false]] as const) {
      const other = await context.newPage();
      const requested: string[] = [];
      other.on('request', (request) => requested.push(request.url()));
      await other.goto(url);
      if (opened) await expect(other.locator('#student-code')).toHaveValue(FIRST.control);
      else await expect(other.locator('#student-share-status')).toContainText('damaged');
      await expect(other.locator('#student-completed')).toHaveText('0');
      expect(requested.some((request) => request.includes('/pyodide/'))).toBe(false);
      await other.close();
    }
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 380], ['small phone', 320]] as const) {
    test(`the finished panel passes axe and fits a ${name} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./#challenge');
      expect(await wins(page, FIRST.solution)).toBe(10);
      await page.locator('#student-worked summary').click();
      const results = await new AxeBuilder({ page }).include('#challenge').include(LAB.reading).analyze();
      expect(results.violations).toEqual([]);
      const tooWide = await page.locator(`#challenge, ${LAB.reading}`).evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id),
      );
      expect(tooWide).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
