'use strict';
const form = document.querySelector('#login');
const username = document.querySelector('#username');
const password = document.querySelector('#password');
const toggle = document.querySelector('#toggle');
const submit = document.querySelector('#submit');
const message = document.querySelector('#message');
submit.disabled = false;
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const wrap = document.querySelector('#password-wrap');
const line = document.querySelector('#sling-line');
const dots = document.querySelector('#sling-dots');
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const svgNS = 'http://www.w3.org/2000/svg';
const curve = dip => line.setAttribute('d', 'M3 47 Q160 ' + (47 + dip * 2) + ' 317 47');
const bend = n => Math.min(7, n * .36);
const dotHeight = (x, dip) => 47 + 4 * dip * (x/320) * (1-x/320) - 5;
function frameLoop(ms, draw) {
  return new Promise(resolve => {
    let start;
    function frame(now) {
      start ??= now;
      const progress = Math.min(1, (now-start)/ms);
      draw(progress);
      if (progress < 1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
}
password.addEventListener('focus', () => wrap.classList.add('focused'));
password.addEventListener('blur', () => wrap.classList.remove('focused'));
password.addEventListener('input', () => {
  wrap.classList.remove('reject','accept');
  if (!reducedMotion()) curve(bend(password.value.length));
});
async function animateSling(accepted, length) {
  wrap.classList.remove('reject','accept');
  wrap.classList.add(accepted ? 'accept' : 'reject');
  if (reducedMotion()) { curve(0); return; }
  wrap.classList.add('animating');
  // Only synthetic circles are animated. Password characters are never copied into the artwork.
  const count = Math.max(3, Math.min(19,length));
  const particles = Array.from({length:count},(_,i)=>{
    const node = document.createElementNS(svgNS,'circle');
    node.setAttribute('r','3.15');
    dots.append(node);
    return {node,x:25+Math.min(250,(count-1)*12)*(i/Math.max(1,count-1)),i};
  });
  const place = (p,x,y,r=3.15,opacity=1)=>{
    p.node.setAttribute('cx',String(x));p.node.setAttribute('cy',String(y));p.node.setAttribute('r',String(r));p.node.setAttribute('opacity',String(opacity));
  };
  try {
    await frameLoop(230,t=>{
      const dip = bend(length)+(32-bend(length))*t*t;
      curve(dip);
      particles.forEach(p=>place(p,p.x,19+(dotHeight(p.x,dip)-19)*t));
    });
    if (accepted) {
      // A green bowl gathers the dots before the check-mark reveal.
      await frameLoop(350,t=>{
        const dip=32*(1-t);curve(dip);
        particles.forEach(p=>place(p,p.x+(160-p.x)*t,dotHeight(p.x,dip)-26*t,3.15*(1-.7*t),1-t*.7));
      });
    } else {
      // Elastic recoil launches the masked characters upward and outward.
      await frameLoop(640,t=>{
        const dip=32*Math.exp(-6*t)*Math.cos(17*t);curve(dip);
        particles.forEach(p=>{
          const offset=(p.i-(count-1)/2);
          place(p,p.x+offset*10*t,dotHeight(p.x,32)*(1-t)-122*Math.sin(Math.PI*t)+95*t*t,3.15,1-Math.max(0,(t-.63)/.37));
        });
      });
    }
  } finally { dots.replaceChildren();curve(0);wrap.classList.remove('animating'); }
}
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
  const attemptedLength = password.value.length;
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
    document.body.classList.remove('busy');
    await animateSling(true, attemptedLength);
    document.body.classList.add('unlocked');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await new Promise(resolve => setTimeout(resolve, reduced ? 0 : 950));
    const snapshot = URL.createObjectURL(new Blob([payload.snapshot],{type:'application/json'}));
    const html = payload.html.replace('href="status.json"', 'download="status.json" href="' + snapshot + '"');
    document.open(); document.write(html); document.close();
  } catch(error) {
    password.value = '';
    message.className = 'message error';
    message.textContent = error.message === 'invalid' ? 'Incorrect username or password.' : 'Dashboard unavailable. Try again shortly.';
    document.body.classList.remove('busy');
    if (error.message === 'invalid') await animateSling(false, attemptedLength);
    else curve(0);
    submit.disabled = false; password.focus();
  } finally { credentials?.fill(0); }
});
