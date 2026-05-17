#!/usr/bin/env node
/**
 * preview-server.js — Launch a local preview server with auto port detection.
 *
 * Usage: node scripts/preview-server.js [port]
 *   If port is omitted, starts at 8080 and increments until an available port is found.
 *
 * Prefers npx vite if available; falls back to python -m http.server.
 */

const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

const START_PORT = parseInt(process.argv[2], 10) || 8080;
const MAX_PORT = START_PORT + 100;
const PROJECT_ROOT = path.resolve(__dirname, '..');

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

async function findAvailablePort(startPort) {
  for (let port = startPort; port <= MAX_PORT; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found between ${startPort} and ${MAX_PORT}`);
}

function checkCommand(cmd) {
  return new Promise((resolve) => {
    const proc = spawn(cmd, ['--version'], { shell: true, stdio: 'ignore' });
    proc.on('error', () => resolve(false));
    proc.on('exit', (code) => resolve(code === 0));
  });
}

async function main() {
  const port = await findAvailablePort(START_PORT);
  const url = `http://localhost:${port}`;

  const hasVite = await checkCommand('npx vite');

  let proc;
  if (hasVite) {
    console.log(`Starting Vite preview server on ${url} ...`);
    proc = spawn('npx', ['vite', '--port', String(port), '--host', '127.0.0.1'], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true,
    });
  } else {
    console.log(`Starting Python HTTP server on ${url} ...`);
    proc = spawn('python', ['-m', 'http.server', String(port)], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
    });
  }

  proc.on('error', (err) => {
    console.error('Failed to start preview server:', err.message);
    process.exit(1);
  });

  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`Preview server exited with code ${code}`);
      process.exit(code);
    }
  });

  // Print the URL after a short delay so it appears after server startup messages
  setTimeout(() => {
    console.log(`\n🚀 Preview server running at ${url}\n`);
  }, 800);

  // Keep running until the process is killed
  process.on('SIGINT', () => {
    console.log('\nShutting down preview server...');
    proc.kill('SIGINT');
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    proc.kill('SIGTERM');
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
