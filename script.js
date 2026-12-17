// ---------- settings ----------
const W = 9, H = 13; // width and height of each character cell
const FADE = 1000; // how long a lit character takes to fade, in milliseconds
const R = 10; // radius of the cursor trail, in pixels
const CALM = '.:+*#'; // characters used while resting
const SPARK = '.:+$%#^&*'; // characters used while shimmering
const HARSH = '#@%&$01/\\<>'; // characters used while glitching
const MIN_HOLD = 500; // shortest press that counts as a bloom
const MAX_HOLD = 4300; // longest hold, matching the 4.3 second sound
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; // does the visitor want less motion?
const pick = set => set[Math.floor(Math.random() * set.length)]; // returns one random character from a set

// ---------- sounds ----------
const clickSound = new Audio('sounds/distorted-kick.wav'); // sound for a normal click
const transitionSound = new Audio('sounds/mass-distorted-kick_B_minor.wav'); // sound for a page change
const bloomSound = new Audio('sounds/bloom.wav'); // sound for a held bloom
const fireworkSound = new Audio('sounds/pop.wav'); // sound for a firework


function play(sound, rate = 1) { // plays a sound from the start at a given speed
  sound.playbackRate = rate; // 1 is normal, higher is faster
  sound.currentTime = 0; // rewind to the beginning
  sound.play().catch(() => {}); // play, ignoring a browser block
} // ends play

// ---------- canvases ----------
function makeCanvas(id) { // creates one full-screen drawing layer
  const el = document.createElement('canvas'); // make the element
  el.id = id; // name it so CSS can style it
  el.setAttribute('aria-hidden', 'true'); // hide decoration from screen readers
  document.body.append(el); // add it to the page
  return el; // hand it back
} // ends makeCanvas

const canvas = makeCanvas('trail'); // layer for resting characters
const lit = makeCanvas('lit'); // layer for glowing characters
const ctx = canvas.getContext('2d'); // drawing tool for the resting layer
const litCtx = lit.getContext('2d'); // drawing tool for the glowing layer
let cells = []; // every character in the grid
let running = false; // is the fade animation active?

function paint(c, now) { // draws one character
  const glow = Math.max(0, 1 - (now - c.hit) / FADE); // 1 when just touched, falling to 0
  let spark = 0; // extra flicker brightness
  if (glow > 0) { // only lit characters shimmer
    if (Math.random() < 0.15) c.ch = pick(SPARK); // sometimes swap the character
    spark = Math.random() * 0.3 * glow; // random flicker that fades with the glow
  } // ends shimmer
  ctx.clearRect(c.x, c.y, W, H); // erase from the resting layer
  const target = glow > 0 ? litCtx : ctx; // choose which layer to draw on
  target.fillStyle = `rgba(201,166,255,${0.07 + glow * 0.6 + spark})`; // lavender at the right strength
  target.fillText(c.ch, c.x, c.y); // draw the character
  c.on = glow > 0; // remember whether it was drawn lit
} // ends paint

function setup() { // builds the grid to fit the window
  for (const el of [canvas, lit]) { // do the same for both layers
    el.width = innerWidth; // match window width
    el.height = innerHeight; // match window height
    const tool = el.getContext('2d'); // get its drawing tool
    tool.font = '12px monospace'; // character font
    tool.textBaseline = 'top'; // position text from its top edge
  } // ends the layer loop
  const cols = Math.ceil(innerWidth / W); // characters across
  const rows = Math.ceil(innerHeight / H); // characters down
  cells = Array.from({ length: cols * rows }, (_, i) => ({ // make one object per character
    x: (i % cols) * W, // horizontal position
    y: Math.floor(i / cols) * H, // vertical position
    ch: pick(CALM), // starting character
    hit: -FADE, // starts unlit
    on: false // not drawn as glowing
  })); // ends the grid creation
  cells.forEach(c => paint(c, performance.now())); // draw everything once
} // ends setup

function animate(now) { // fades lit characters each frame
  running = false; // assume nothing is left
  litCtx.clearRect(0, 0, lit.width, lit.height); // wipe the entire glowing layer, leaving no slivers
  cells.forEach(c => { // check every character
    if (!c.on && now - c.hit >= FADE) return; // skip resting ones
    paint(c, now); // redraw it
    if (c.on) running = true; // still glowing, so keep going
  }); // ends the loop
  if (running) requestAnimationFrame(animate); // schedule the next frame
} // ends animate
function wake() { // starts the fade animation if it's idle
  if (running) return; // already going
  running = true; // mark it active
  requestAnimationFrame(animate); // start it
} // ends wake

function light(x, y, outer, inner = 0) { // lights a circle or ring around a point
  const now = performance.now(); // current time
  cells.forEach(c => { // check every character
    const d = Math.hypot(c.x + W / 2 - x, c.y + H / 2 - y); // distance from the point
    if (d <= outer && d >= inner) c.hit = now; // light it if it's inside the ring
  }); // ends the loop
  wake(); // make sure it fades
} // ends light

// ---------- trail ----------
addEventListener('pointermove', e => light(e.clientX, e.clientY, R), ); // glow under the cursor

// ---------- pulse and bloom ----------
let press = null; // details of the current press
let wasHold = false; // was the last press a bloom?

function burst(x, y, size, duration) { // grows a circle, then empties it from the middle
  const start = performance.now(); // when it began
  function frame(now) { // draws one step
    const progress = Math.min((now - start) / duration, 1); // 0 to 1 over the duration
    const outer = size * Math.min(progress * 2, 1); // grows during the first half
    const inner = size * Math.max(progress * 2 - 1, 0); // hole grows during the second half
    light(x, y, outer, inner); // light the ring between them
    if (progress < 1) requestAnimationFrame(frame); // continue until finished
  } // ends frame
  requestAnimationFrame(frame); // start the first step
} // ends burst

function release() { // ends a press
  if (!press) return; // nothing is being held
  clearTimeout(press.timer); // cancel the automatic release
  const held = Math.min(performance.now() - press.start, MAX_HOLD); // hold length, capped
  wasHold = held >= MIN_HOLD; // long enough to be a bloom?
  const duration = wasHold ? held : 300; // a bloom lasts as long as the hold
  burst(press.x, press.y, 40 + held * 0.3, duration); // longer holds make bigger circles
  if (wasHold) play(bloomSound, MAX_HOLD / (held + FADE + 300)); // stretch the sound over the wave AND its fade // squeeze the whole sound into that time
  press = null; // the press is over
} // ends release

addEventListener('pointerdown', e => { // runs when you press
  wasHold = false; // assume a normal click
 if (e.button !== 0 || e.target.closest('a, #fire')) return; // left button only, not on links or the fireworks button// left button only, not on links
  press = { x: e.clientX, y: e.clientY, start: performance.now() }; // remember where and when
  press.timer = setTimeout(release, MAX_HOLD); // bloom automatically at the maximum
}); // ends pointerdown
addEventListener('pointerup', release); // letting go releases it
addEventListener('pointercancel', () => { // runs if the browser interrupts
  if (press) clearTimeout(press.timer); // stop the timer
  press = null; // forget the press
}); // ends pointercancel

// ---------- page transition ----------
let glitching = false; // is a transition under way?

function glitch(duration, done) { // glitches for a set time, then runs done
  const start = performance.now(); // when it began
  document.body.classList.add('glitching'); // bring the layers forward
  function frame(now) { // draws one glitch frame
    cells.forEach(c => { // check every character
      if (Math.random() >= 0.08) return; // only about 8% change
      c.ch = pick(HARSH); // swap in a harsh symbol
      c.hit = now; // light it
      paint(c, now); // redraw it
    }); // ends the loop
    for (let i = 0; i < 6; i++) { // tear six strips
      const y = Math.random() * lit.height; // strip position
      const h = 5 + Math.random() * 30; // strip thickness
      const shift = (Math.random() - 0.5) * 120; // sideways slide
      litCtx.drawImage(lit, 0, y, lit.width, h, shift, y, lit.width, h); // redraw it offset
    } // ends tearing
    const jitter = (Math.random() - 0.5) * 12; // small shake
    canvas.style.transform = lit.style.transform = `translateX(${jitter}px)`; // shake both layers
    if (now - start < duration) requestAnimationFrame(frame); // keep going
    else done(); // time's up
  } // ends frame
  requestAnimationFrame(frame); // start glitching
} // ends glitch

function settle() { // returns everything to normal
  document.body.classList.remove('glitching'); // send the layers back
  canvas.style.transform = lit.style.transform = ''; // stop the shake
  setup(); // rebuild a clean grid
} // ends settle

addEventListener('click', e => { // handles every click
  if (glitching) return; // ignore clicks during a transition
  const link = e.target.closest('a'); // was a link clicked?
  const isPage = link && link.getAttribute('href')?.endsWith('.html'); // is it one of your pages?
  const newTab = e.ctrlKey || e.metaKey || e.shiftKey; // is it opening elsewhere?
  if (isPage && !newTab && !reduced) { // should this click transition?
    e.preventDefault(); // hold the page change
    glitching = true; // lock out more clicks
    play(transitionSound); // transition sound only
    glitch(200, () => { // glitch on the old page
      sessionStorage.setItem('glitch', 'yes'); // leave a note for the next page
      location.href = link.href; // change pages
    }); // ends the glitch
  } else if (!wasHold && !e.target.closest('#fire')) { // an ordinary click, but not on the fireworks button // an ordinary click
    play(clickSound); // click sound only
  } // ends the choice
}); // ends click

addEventListener('pageshow', e => { // runs when a page is shown
  if (!e.persisted) return; // only for pages restored by Back or Forward
  glitching = false; // unlock clicks
  settle(); // clean up
}); // ends pageshow

addEventListener('resize', setup); // rebuild when the window changes size
setup(); // build the grid on load

if (sessionStorage.getItem('glitch')) { // did we arrive from a transition?
  sessionStorage.removeItem('glitch'); // use the note once
  glitch(110, settle); // finish the glitch, then settle
} // ends the check

const sparkle = new Audio('sounds/sparkle.wav'); // loads the sparkle sound
sparkle.loop = true; // repeats for as long as it's needed
sparkle.volume = 0; // starts silent
const SPARKLE_MAX = 0.75; // loudest it gets, from 0 to 1
let lastMove = -Infinity; // when the cursor last moved
let fader = null; // the timer that changes the volume

function fadeSparkle() { // nudges the volume up or down one step
  const moving = performance.now() - lastMove < 100; // has the cursor moved very recently?
  const step = moving ? 0.01 : -0.005; // fade in faster than it fades out
  sparkle.volume = Math.min(SPARKLE_MAX, Math.max(0, sparkle.volume + step)); // apply it within limits
  if (!moving && sparkle.volume < 0.001) { // fully faded out?
    sparkle.pause(); // stop playing
    clearInterval(fader); // stop the timer
    fader = null; // mark the fader as idle
  } // ends the check
} // ends fadeSparkle

addEventListener('pointermove', () => { // runs whenever the cursor moves
  lastMove = performance.now(); // remember this moment
  if (sparkle.paused) sparkle.play().catch(() => {}); // start it, ignoring a browser block
  if (fader === null) fader = setInterval(fadeSparkle, 20); // start fading, once
}); // ends the listener

function spot(x, y) { // lights the one character at a screen position
  if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) return; // ignore anything off screen
  const c = cells[Math.floor(y / H) * Math.ceil(innerWidth / W) + Math.floor(x / W)]; // find that cell
  if (c) c.hit = performance.now(); // light it
  wake(); // make sure it fades
} // ends spot

const boomSound = new Audio('sounds/pop.wav'); // loads the explosion sound

function boom(volume) { // plays one explosion
  const copy = boomSound.cloneNode(); // a fresh copy, so explosions can overlap
  copy.volume = volume; // loudness, from 0 to 1
  copy.play().catch(() => {}); // play it, ignoring a browser block
} // ends boom

function firework() { // launches one rocket that explodes
  const x = innerWidth * (0.2 + Math.random() * 0.6); // random horizontal position
  const top = innerHeight * (0.15 + Math.random() * 0.3); // random explosion height
  const start = performance.now(); // launch time
  setTimeout(() => boom(.4 + Math.random() * 0.6), 600); // play the sound when the rocket reaches the top
  function frame(now) { // draws one step
    const t = now - start; // time since launch
    if (t < 600) { // first 600ms: the rocket rises
      spot(x, innerHeight - (innerHeight - top) * (t / 600)); // light its current position
    } else {     // afterwards: the explosion
       // play the pop sound at a random speed
      const age = (t - 600) / 900; // 0 to 1 over the explosion
      for (let i = 0; i < 36; i++) { // 36 sparks
        const angle = (i / 36) * Math.PI * 2; // spread them around a circle
        const reach = (i % 2 ? 110 : 180) * Math.sin(age * Math.PI / 2); // two rings that slow down
        spot(x + Math.cos(angle) * reach, top + Math.sin(angle) * reach + 80 * age * age); // add gravity
      } // ends the sparks
    } // ends the choice
    if (t < 1500) requestAnimationFrame(frame); // stop after 1.5 seconds
  }// ends frame
  requestAnimationFrame(frame);
  
   // start the launch
} // ends firework

document.getElementById('fire')?.addEventListener('click', () => { // only runs on pages with the button
  for (let i = 0; i < 6; i++) setTimeout(firework, i * 250); // three rockets, slightly apart
}); // ends the listener