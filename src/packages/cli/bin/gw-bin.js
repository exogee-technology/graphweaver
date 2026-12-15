#!/usr/bin/env node
import fs from 'node:fs';

if (fs.existsSync(new URL('./index.js', import.meta.url))) {
	await import('./index.js');
} else {
	console.log('You need to build the cli package first');
}
