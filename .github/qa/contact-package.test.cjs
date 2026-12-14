const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');

const root = resolve(__dirname, '../..');
const archive = resolve(root, 'lambda/contact-handler-deploy.zip');
const handler = readFileSync(resolve(root, 'lambda/contact-handler.mjs'));
const homepage = readFileSync(resolve(root, 'index.html'), 'utf8');

test('the Lambda deployment package contains the current contact handler', () => {
  const entries = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split(/\r?\n/);
  assert.deepEqual(entries, ['contact-handler.mjs']);
  const packagedHandler = execFileSync('unzip', ['-p', archive, entries[0]]);
  assert.ok(packagedHandler.equals(handler), 'Rebuild lambda/contact-handler-deploy.zip from contact-handler.mjs.');
});

test('the contact form and Lambda agree on every service option', () => {
  const select = homepage.match(/<select\b[^>]*\bid="service-type"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(select, 'The service selector must exist in the contact form.');
  const formServices = [...select[1].matchAll(/<option value="([^"]+)"/g)].map(match => match[1]);

  const allowlist = handler.toString('utf8').match(/const ALLOWED_SERVICES = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(allowlist, 'The Lambda handler must declare its service allowlist.');
  const acceptedServices = [...allowlist[1].matchAll(/'([^']+)'/g)].map(match => match[1]);

  assert.ok(formServices.includes('Reputation management'));
  assert.deepEqual(formServices.sort(), acceptedServices.sort());
});
