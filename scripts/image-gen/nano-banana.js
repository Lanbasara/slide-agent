#!/usr/bin/env node
/**
 * nano-banana.js — Nano banana pro image generation wrapper.
 *
 * Usage: node scripts/image-gen/nano-banana.js "<prompt>" <output-path>
 *
 * Reads .env for NANO_BANANA_BASEURL and NANO_BANANA_APIKEY.
 * Exit codes:
 *   0  success
 *   1  missing arguments
 *   2  missing .env or required variables
 *   3  network error
 *   4  authentication / authorization error
 *   5  rate limit or server error
 *   6  write error
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

function loadEnv(projectRoot) {
  const envPath = path.join(projectRoot, '.env');
  if (!fs.existsSync(envPath)) {
    return {};
  }
  const content = fs.readFileSync(envPath, 'utf-8');
  const vars = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    vars[key] = value;
  }
  return vars;
}

function main() {
  const prompt = process.argv[2];
  const outputPath = process.argv[3];

  if (!prompt || !outputPath) {
    console.error('Usage: node scripts/image-gen/nano-banana.js "<prompt>" <output-path>');
    process.exit(1);
  }

  const projectRoot = path.resolve(__dirname, '..', '..');
  const env = loadEnv(projectRoot);

  const baseUrl = env.NANO_BANANA_BASEURL;
  const apiKey = env.NANO_BANANA_APIKEY;

  if (!baseUrl || !apiKey) {
    console.error('Error: Missing NANO_BANANA_BASEURL or NANO_BANANA_APIKEY in .env');
    process.exit(2);
  }

  const url = new URL(baseUrl);
  const postData = JSON.stringify({ prompt, size: '1024x1024', n: 1 });

  const options = {
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: url.pathname + url.search,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'Content-Length': Buffer.byteLength(postData),
    },
  };

  const client = url.protocol === 'https:' ? https : http;

  const req = client.request(options, (res) => {
    if (res.statusCode === 401 || res.statusCode === 403) {
      console.error(`Error: Authentication failed (HTTP ${res.statusCode})`);
      process.exit(4);
    }
    if (res.statusCode === 429) {
      console.error(`Error: Rate limited (HTTP ${res.statusCode})`);
      process.exit(5);
    }
    if (res.statusCode >= 500) {
      console.error(`Error: Server error (HTTP ${res.statusCode})`);
      process.exit(5);
    }
    if (res.statusCode !== 200) {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        console.error(`Error: Unexpected HTTP ${res.statusCode} — ${body}`);
        process.exit(5);
      });
      return;
    }

    // Try to parse JSON and extract image URL or base64
    let body = '';
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => {
      try {
        const json = JSON.parse(body);
        const imageUrl = json.data?.[0]?.url || json.url || json.image_url;
        const imageB64 = json.data?.[0]?.b64_json || json.b64_json;

        if (imageUrl) {
          downloadImage(imageUrl, outputPath);
        } else if (imageB64) {
          const buf = Buffer.from(imageB64, 'base64');
          fs.writeFileSync(outputPath, buf);
          console.log(`Image saved to ${path.resolve(outputPath)}`);
        } else {
          console.error('Error: No image URL or base64 data in response');
          process.exit(5);
        }
      } catch (err) {
        console.error('Error: Failed to parse API response:', err.message);
        process.exit(5);
      }
    });
  });

  req.on('error', (err) => {
    console.error('Error: Network error —', err.message);
    process.exit(3);
  });

  req.write(postData);
  req.end();
}

function downloadImage(imageUrl, outputPath) {
  const url = new URL(imageUrl);
  const client = url.protocol === 'https:' ? https : http;

  const req = client.get(url, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      downloadImage(res.headers.location, outputPath);
      return;
    }
    if (res.statusCode !== 200) {
      console.error(`Error: Image download failed (HTTP ${res.statusCode})`);
      process.exit(5);
    }

    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const fileStream = fs.createWriteStream(outputPath);
    res.pipe(fileStream);
    fileStream.on('finish', () => {
      fileStream.close(() => {
        console.log(`Image saved to ${path.resolve(outputPath)}`);
      });
    });
    fileStream.on('error', (err) => {
      console.error('Error: Failed to write image —', err.message);
      process.exit(6);
    });
  });

  req.on('error', (err) => {
    console.error('Error: Network error during image download —', err.message);
    process.exit(3);
  });
}

main();
