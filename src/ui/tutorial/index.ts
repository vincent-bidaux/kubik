// ─────────────────────────────────────────────────────────────
// Onboarding tutorial — light entry point (main bundle). The sheet itself
// (./tutorial.ts + scenes + CSS) is a separate chunk, loaded on first open.
// ─────────────────────────────────────────────────────────────
import type { OpenOptions } from './tutorial';

/** '1' = the user ticked "Ne plus afficher le tutoriel". */
export const LS_TUTORIAL_HIDDEN = 'kallax-designer:tutorial-hidden';
/** QA / debug sessions never get the automatic tutorial. */
const LS_DEBUG = 'kallax-designer:debug';

export function isTutorialHidden(): boolean {
  try { return localStorage.getItem(LS_TUTORIAL_HIDDEN) === '1'; } catch { return false; }
}

let loading: Promise<typeof import('./tutorial')> | null = null;
const load = () => (loading ??= import('./tutorial'));

/** Open the tutorial (chapter 1 unless `chapter` is given). */
export function openTutorial(opts?: OpenOptions): void {
  void load().then(m => m.tutorial().open(opts)).catch(() => { loading = null; });
}

export function isTutorialOpen(): boolean {
  return !!document.querySelector('dialog.tuto[open]');
}

/**
 * Launch: show the tutorial unless the user opted out (or a debug session).
 * Waits for any sheet already open (e.g. an account prompt) to close first.
 */
export function maybeAutoShowTutorial(): void {
  let debug = false;
  try { debug = localStorage.getItem(LS_DEBUG) === '1'; } catch { /* ignore */ }
  if (debug || isTutorialHidden()) return;
  const other = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (other) { other.addEventListener('close', () => maybeAutoShowTutorial(), { once: true }); return; }
  openTutorial();
}
