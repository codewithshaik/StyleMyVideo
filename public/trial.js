// Free trial gate (client-side placeholder until accounts and billing exist).
// Trial gating is temporarily disabled. Keep the timer logic for a future billing rollout.
import {icon} from './icons.js';

export const trialGateEnabled = false;
export const trialSeconds = 120;
export const trialWindowHours = 24;
const stateKey = 'smv-trial', planKey = 'smv-plan';

export function trialRemaining(state, now, limit = trialSeconds) {
  if (!state?.startedAt) return limit;
  if (now - state.startedAt > trialWindowHours * 3600e3) return limit;
  return Math.max(0, limit - (now - state.startedAt) / 1000);
}
export function nextTrialState(state, now) {
  if (!state?.startedAt || now - state.startedAt > trialWindowHours * 3600e3) return {startedAt: now};
  return state;
}
export const formatClock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }

export function hasFullAccess() {
  const plan = new URLSearchParams(location.search).get('plan');
  if (plan === 'pro') write(planKey, 'pro');           // placeholder for a real signed-in plan
  if (plan === 'free') localStorage.removeItem(planKey);
  return read(planKey) === 'pro';
}

// isBusy: returns true while something must not be interrupted (an export).
export function startTrial({enabled = trialGateEnabled, isBusy = () => false, onLock = () => {}} = {}) {
  if (!enabled) {
    // Existing trial storage is intentionally left alone: no countdown, modal,
    // key trap or lock is installed while free editing is enabled.
    if(typeof document!=='undefined')for(const node of document.querySelectorAll('.trial-pill,.trial-gate'))node.remove();
    return null;
  }
  if (hasFullAccess()) return null;
  const state = nextTrialState(read(stateKey), Date.now());
  write(stateKey, state);
  const pill = document.createElement('span');
  pill.className = 'trial-pill';pill.title = 'Free trial time left today';
  document.querySelector('.top .actions')?.prepend(pill);
  let locked = false;
  const tick = () => {
    const left = trialRemaining(state, Date.now());
    pill.innerHTML = icon('clock', {size: 14}) + `<span>Free trial ${formatClock(left)}</span>`;
    pill.classList.toggle('low', left <= 30);
    if (left <= 0 && !locked && !isBusy()) { locked = true; clearInterval(timer); onLock(); showGate(); }
  };
  const timer = setInterval(tick, 500);
  tick();
  return {stop: () => clearInterval(timer)};
}

function showGate() {
  document.querySelector('.trial-gate')?.remove();
  const gate = document.createElement('div');
  gate.className = 'trial-gate';gate.setAttribute('role', 'dialog');gate.setAttribute('aria-modal', 'true');gate.setAttribute('aria-labelledby', 'trial-title');
  gate.innerHTML = `<div class="trial-card">
    <span class="lock">${icon('lock', {size: 22})}</span>
    <h2 id="trial-title">Your free session is over</h2>
    <p>Free accounts get ${trialSeconds / 60} minutes in the editor each day. Your project is saved on this device, so you can pick it up again.</p>
    <div class="trial-actions">
      <a class="button primary" href="/#pricing">${icon('generate')}Upgrade for unlimited editing</a>
      <a class="button" href="/#signup">Create a free account</a>
      <a class="button" href="/">${icon('home')}Back to home</a>
    </div>
    <small>Your trial resets ${trialWindowHours} hours after it started.</small>
  </div>`;
  document.body.append(gate);
  gate.querySelector('a.primary').focus();
  document.addEventListener('keydown', event => { if (gate.isConnected) { event.stopPropagation(); if (event.key === 'Tab') { const links = [...gate.querySelectorAll('a')]; const i = links.indexOf(document.activeElement); event.preventDefault(); links[(i + (event.shiftKey ? -1 : 1) + links.length) % links.length].focus(); } } }, true);
}
