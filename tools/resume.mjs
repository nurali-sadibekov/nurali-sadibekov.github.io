#!/usr/bin/env node
// Resume pipeline: encrypt / decrypt main.tex and turn it into Hugo data.
//
//   node tools/resume.mjs encrypt   main.tex  -> resume.enc  (then main.tex is deleted by encrypt.bat)
//   node tools/resume.mjs decrypt   resume.enc -> main.tex
//   node tools/resume.mjs build     resume.enc -> data/resume.json  (decrypted in memory only)
//
// Password: env RESUME_PASSWORD, otherwise prompted (hidden).
// Crypto:   scrypt (N=2^15) -> AES-256-GCM. File is base64 text so git handles it cleanly.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseResume } from './parse-tex.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEX = path.join(ROOT, 'main.tex');
const ENC = path.join(ROOT, 'resume.enc');
const OUT = path.join(ROOT, 'data', 'resume.json');
const MAGIC = Buffer.from('RSM1');

function encrypt(plain, password) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  const blob = Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
  return blob.toString('base64').replace(/(.{76})/g, '$1\n') + '\n';
}

function decrypt(text, password) {
  const blob = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  if (blob.length < 48 || !blob.subarray(0, 4).equals(MAGIC)) throw new Error('resume.enc is not a valid encrypted resume.');
  const salt = blob.subarray(4, 20);
  const iv = blob.subarray(20, 32);
  const tag = blob.subarray(32, 48);
  const key = crypto.scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(blob.subarray(48)), decipher.final()]);
  } catch {
    throw new Error('Wrong password (or the file was modified).');
  }
}

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) return reject(new Error('No terminal available. Set RESUME_PASSWORD instead.'));
    process.stdout.write(question);
    let value = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = (ch) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        if (c === '\u0003') { process.stdout.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') value = value.slice(0, -1);
        else value += c;
      }
    };
    process.stdin.on('data', onData);
  });
}

async function getPassword(confirm) {
  if (process.env.RESUME_PASSWORD) return process.env.RESUME_PASSWORD;
  const pw = await promptHidden('Password: ');
  if (!pw) throw new Error('Password must not be empty.');
  if (confirm) {
    if (pw.length < 12) console.log('Warning: use a long passphrase (12+ characters). The encrypted file is public.');
    const again = await promptHidden('Repeat password: ');
    if (again !== pw) throw new Error('Passwords do not match.');
  }
  return pw;
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'encrypt') {
    if (!fs.existsSync(TEX)) throw new Error('main.tex not found in the project folder.');
    const plain = fs.readFileSync(TEX);
    parseResume(plain.toString('utf8')); // fail early if the file cannot be parsed
    const pw = await getPassword(true);
    const out = encrypt(plain, pw);
    // verify round trip before the caller deletes the original
    if (!decrypt(out, pw).equals(plain)) throw new Error('Verification failed; original left untouched.');
    fs.writeFileSync(ENC, out);
    console.log('Created resume.enc');
  } else if (cmd === 'decrypt') {
    if (!fs.existsSync(ENC)) throw new Error('resume.enc not found.');
    if (fs.existsSync(TEX)) throw new Error('main.tex already exists; refusing to overwrite it.');
    const pw = await getPassword(false);
    fs.writeFileSync(TEX, decrypt(fs.readFileSync(ENC, 'utf8'), pw));
    console.log('Restored main.tex (re-run encrypt.bat after editing).');
  } else if (cmd === 'build') {
    if (!fs.existsSync(ENC)) throw new Error('resume.enc not found.');
    const pw = await getPassword(false);
    const tex = decrypt(fs.readFileSync(ENC, 'utf8'), pw).toString('utf8');
    const data = parseResume(tex);
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(data, null, 2));
    console.log(`Wrote data/resume.json (${data.experience.length} experience, ${data.projects.length} projects, ${data.education.length} education).`);
  } else {
    console.log('Usage: node tools/resume.mjs <encrypt|decrypt|build>');
    process.exit(2);
  }
}

main().catch((e) => { console.error('Error: ' + e.message); process.exit(1); });
