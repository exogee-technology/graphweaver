// Waits until the Graphweaver API and admin UI that `pnpm start-server` starts in the background
// answer requests, so tests don't start while the server is still building or generating types.
// Pass URLs to wait for others. Exits with an error if they aren't up within the timeout.
const urls =
	process.argv.length > 2
		? process.argv.slice(2)
		: ['http://localhost:9001', 'http://localhost:9000'];
const timeoutMs = Number(process.env.WAIT_FOR_SERVER_TIMEOUT_MS ?? 180_000);
const deadline = Date.now() + timeoutMs;

const answers = async (url) => {
	try {
		// Any response will do, whatever its status: it means the server is listening.
		await fetch(url, { signal: AbortSignal.timeout(5_000) });
		return true;
	} catch {
		return false;
	}
};

for (const url of urls) {
	while (!(await answers(url))) {
		if (Date.now() > deadline) {
			console.error(`${url} did not answer within ${timeoutMs / 1000} seconds.`);
			process.exit(1);
		}
		await new Promise((resolve) => setTimeout(resolve, 1_000));
	}
	console.log(`${url} is up.`);
}
