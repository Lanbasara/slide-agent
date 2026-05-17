#!/usr/bin/env node
/**
 * init-project.js — Scaffold a new reveal.js + GSAP slide project.
 *
 * Usage: node scripts/init-project.js <target-directory>
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const TEMPLATE_DIR = path.resolve(__dirname, '..', 'templates', 'slide-project');

function main() {
  const targetDir = process.argv[2];

  if (!targetDir) {
    console.error('Usage: node scripts/init-project.js <target-directory>');
    process.exit(1);
  }

  const resolvedTarget = path.resolve(targetDir);

  if (fs.existsSync(resolvedTarget)) {
    const entries = fs.readdirSync(resolvedTarget);
    if (entries.length > 0) {
      console.error(`Error: target directory "${resolvedTarget}" already exists and is not empty.`);
      process.exit(2);
    }
  } else {
    fs.mkdirSync(resolvedTarget, { recursive: true });
  }

  if (!fs.existsSync(TEMPLATE_DIR)) {
    console.error(`Error: template directory not found at "${TEMPLATE_DIR}".`);
    process.exit(3);
  }

  copyRecursive(TEMPLATE_DIR, resolvedTarget);

  try {
    execSync('git init', { cwd: resolvedTarget, stdio: 'inherit' });
  } catch (err) {
    console.error('Error: git init failed.', err.message);
    process.exit(4);
  }

  try {
    execSync('git add -A && git commit -m "init: scaffold reveal.js + GSAP slide project"', {
      cwd: resolvedTarget,
      stdio: 'inherit',
      shell: true,
    });
  } catch (err) {
    console.error('Error: git commit failed.', err.message);
    process.exit(5);
  }

  console.log('\n✅ Slide project scaffolded successfully!');
  console.log(`   Directory: ${resolvedTarget}`);
  console.log('\nNext steps:');
  console.log('  1. cd ' + targetDir);
  console.log('  2. cp .env.example .env   # Add your API keys if you plan to use image generation');
  console.log('  3. node scripts/preview-server.js');
  console.log('  4. Open the printed URL in your browser.\n');
}

function copyRecursive(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      if (!fs.existsSync(destPath)) {
        fs.mkdirSync(destPath, { recursive: true });
      }
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

main();
