'use strict';
const form = document.querySelector('#login');
const username = document.querySelector('#username');
const password = document.querySelector('#password');
const toggle = document.querySelector('#toggle');
const submit = document.querySelector('#submit');
const message = document.querySelector('#message');
submit.disabled = false;
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
toggle.addEventListener('click', () => {
  const showing = password.type === 'password';
  password.type = showing ? 'text' : 'password';
  toggle.textContent = showing ? 'Hide' : 'Show';
  toggle.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  document.body.classList.add('busy');
  message.className = 'message'; message.textContent = 'Checking credentials…';
  let credentials = null;
  try {
    const response = await fetch('dashboard.enc.json', {cache:'no-store', credentials:'omit'});
    if (!response.ok) throw new Error('unavailable');
    const envelope = await response.json();
    if (envelope.version !== 1 || envelope.iterations !== 600000) throw new Error('unavailable');
    credentials = new TextEncoder().encode(JSON.stringify([username.value.trim(), password.value]));
    password.value = '';
    const material = await crypto.subtle.importKey('raw', credentials, 'PBKDF2', false, ['deriveKey']);
    credentials.fill(0);
    const key = await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(envelope.salt),iterations:envelope.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
    let clear;
    try { clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(envelope.iv)},key,decode(envelope.ciphertext)); }
    catch { throw new Error('invalid'); }
    const payload = JSON.parse(new TextDecoder().decode(clear));
    new Uint8Array(clear).fill(0);
    if (typeof payload.html !== 'string' || typeof payload.snapshot !== 'string') throw new Error('unavailable');
    username.value = '';
    message.className = 'message success'; message.textContent = 'Access granted.';
    document.body.classList.remove('busy');document.body.classList.add('unlocked');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await new Promise(resolve => setTimeout(resolve, reduced ? 0 : 700));
    const snapshot = URL.createObjectURL(new Blob([payload.snapshot],{type:'application/json'}));
    const html = payload.html.replace('href="status.json"', 'download="status.json" href="' + snapshot + '"');
    document.open(); document.write(html); document.close();
  } catch(error) {
    password.value = '';
    message.className = 'message error';
    message.textContent = error.message === 'invalid' ? 'Incorrect username or password.' : 'Dashboard unavailable. Try again shortly.';
    document.body.classList.remove('busy'); submit.disabled = false;
    password.focus();
  } finally { credentials?.fill(0); }
});
