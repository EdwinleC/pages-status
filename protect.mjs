import { readFile, mkdir, writeFile, copyFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto';
export const iterations = 600000;
export function encryptDashboard(html, snapshot, username, password) {
  if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || password.length < 20)
    throw new Error('Configure PAGES_LOGIN_USERNAME and a unique random PAGES_LOGIN_PASSWORD of at least 20 characters.');
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = pbkdf2Sync(JSON.stringify([username.trim(),password]),salt,iterations,32,'sha256');
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  key.fill(0);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify({html,snapshot}),'utf8'),cipher.final(),cipher.getAuthTag()]);
  return {version:1,iterations,salt:salt.toString('base64'),iv:iv.toString('base64'),ciphertext:ciphertext.toString('base64')};
}
export async function buildProtectedSite() {
  const html = await readFile('_site/index.html','utf8');
  const snapshot = await readFile('_site/status.json','utf8');
  const envelope = encryptDashboard(html,snapshot,process.env.PAGES_LOGIN_USERNAME,process.env.PAGES_LOGIN_PASSWORD);
  await mkdir('_protected',{recursive:true});
  if ((await readdir('_protected')).length) throw new Error('Refusing to publish into a non-empty protected build directory.');
  await copyFile('login.html','_protected/index.html');
  await copyFile('login.js','_protected/login.js');
  await writeFile('_protected/dashboard.enc.json',JSON.stringify(envelope));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildProtectedSite();
}
