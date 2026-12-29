// The browser for sheets: Edge or Chrome as installed, driven by the playwright-core of the project.
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { join } from 'path';
import { PROJECT } from './config.mjs';
import { stop } from './stop.mjs';

export async function launch() {
  const { chromium } = createRequire(join(PROJECT, 'package.json'))('playwright-core');
  for (const channel of [process.env.PW_CHANNEL, 'msedge', 'chrome', undefined].filter((c, i, a) => a.indexOf(c) === i)) {
    try { return await chromium.launch(channel ? { channel } : {}); } catch { /* try the next browser */ }
  }
  stop('No browser found. Install Microsoft Edge or Google Chrome, or set PW_CHANNEL.');
}

// The same mistake in every frame gives a long list that differs only in numbers: this is what such messages share.
export const alike = (message) => message.replace(/…?[-.\d]*\d/g, '#');

// Opens a file with the program the system has for it.
export function open(file) {
  const [cmd, ...args] = { win32: ['cmd', '/c', 'start', '""', file], darwin: ['open', file] }[process.platform] ?? ['xdg-open', file];
  spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref();
}
