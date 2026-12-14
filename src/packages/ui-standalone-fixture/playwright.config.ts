import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: './tests',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? 'html' : 'list',
	use: {
		baseURL: 'http://localhost:4174',
		trace: 'on-first-retry',
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	// Serves the production build, so the test sees exactly what a consumer's bundler produces.
	webServer: {
		command: 'pnpm preview',
		url: 'http://localhost:4174',
		reuseExistingServer: !process.env.CI,
	},
});
