#!/usr/bin/env node
/**
 * gpt-image-edit.js — GPT Image Edit API wrapper.
 *
 * Usage: node scripts/image-gen/gpt-image-edit.js <source-image-path> "<instruction>" <output-path>
 *
 * Reads .env for GPT_IMAGE_BASEURL and GPT_IMAGE_APIKEY.
 * Exit codes:
 *   0  success
 *   1  missing arguments
 *   2  missing .env or required variables
 *   3  network error
 *   4  authentication / authorization error
 *   5  rate limit or server error
 *   6  write error
 *   7  source image not found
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
  const sourcePath = process.argv[2];
  const instruction = process.argv[3];
  const outputPath = process.argv[4];

  if (!sourcePath || !instruction || !outputPath) {
    console.error('Usage: node scripts/image-gen/gpt-image-edit.js <source-image-path> "<instruction>" <output-path>');
    process.exit(1);
  }

  if (!fs.existsSync(sourcePath)) {
    console.error(`Error: Source image not found: ${sourcePath}`);
    process.exit(7);
  }

  const projectRoot = path.resolve(__dirname, '..', '..');
  const env = loadEnv(projectRoot);

  const baseUrl = env.GPT_IMAGE_BASEURL;
  const apiKey = env.GPT_IMAGE_APIKEY;

  if (!baseUrl || !apiKey) {
    console.error('Error: Missing GPT_IMAGE_BASEURL or GPT_IMAGE_APIKEY in .env');
    process.exit(2);
  }

  const url = new URL(baseUrl);

  // Build multipart/form-data payload manually
  const boundary = '----FormBoundary' + Math.random().toString(36).slice(2);
  const imageData = fs.readFileSync(sourcePath);
  const filename = path.basename(sourcePath);

  const parts = [];
  parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`);
  parts.push(imageData);
  parts.push(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="prompt"\r\n\r\n${instruction}\r\n`);
  parts.push(`--${boundary}--\r\n`);

  const prefix = Buffer.from(parts[0], 'utf-8');
  const suffix = Buffer.from(parts.slice(2).join(''), 'utf-8');
  const postData = Buffer.concat([prefix, imageData, suffix]);

  const options = {
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: url.pathname + url.search,
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Authorization': `Bearer ${apiKey}`,
      'Content-Length': postData.length,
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
          console.log(`Edited image saved to ${path.resolve(outputPath)}`);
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
        console.log(`Edited image saved to ${path.resolve(outputPath)}`);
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
