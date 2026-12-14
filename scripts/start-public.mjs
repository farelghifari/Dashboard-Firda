#!/usr/bin/env node
/**
 * Starts the Next.js server on localhost:3010 AND opens a Cloudflare Quick Tunnel
 * in one command, printing both Local and Public URLs.
 * Usage:
 *   npm run dev:public    (Next.js dev mode + trycloudflare.com)
 *   npm run start:public  (Next.js production mode + trycloudflare.com)
 */

import { spawn } from 'node:child_process';

const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const port = process.env.APP_PORT || '3010';

console.log(`Starting Credit Card Control Tower (${mode}) on http://localhost:${port} ...`);

const nextProc = spawn('npx', ['next', mode, '-p', port], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

let tunnelProc = null;
setTimeout(() => {
  tunnelProc = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${port}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });

  const handleOutput = (chunk) => {
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match) {
      console.log('\n============================================================');
      console.log(`Local URL : http://localhost:${port}/login`);
      console.log(`Public URL: ${match[0]}/login`);
      console.log('Login     : admin / admin');
      console.log('============================================================\n');
    }
  };

  tunnelProc.stdout?.on('data', handleOutput);
  tunnelProc.stderr?.on('data', handleOutput);
  tunnelProc.on('error', (err) => {
    console.error('Failed to start cloudflared. Install via: brew install cloudflared');
    console.error(err.message);
  });
}, 2000);

function shutdown() {
  if (tunnelProc) tunnelProc.kill('SIGINT');
  nextProc.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
