/**
 * Shared protocol between the Engine root (assets/tidy) and the frontend HUD root (assets/ui).
 *
 * The Engine root owns gameplay state and posts it over `gameHost.port`; the frontend root only
 * renders it and posts commands back. Keep this file dependency-free so both realms can import it.
 */

export const HUD_CHANNEL = 'tidy/hud';
export const COMMAND_CHANNEL = 'tidy/command';

/** One shelf category shown in the HUD legend. */
export interface HudCategory {
  readonly id: number;
  readonly name: string;
  /** CSS colour shared with the cabinet panel in 3D. */
  readonly color: string;
  /** How many of this category are already shelved. */
  readonly placed: number;
  /** How many exist in this round. */
  readonly total: number;
}

export type HudMessageKind = 'ok' | 'error' | 'info';

export interface HudMessage {
  /** Monotonic id so the HUD can retrigger the same text twice. */
  readonly id: number;
  readonly kind: HudMessageKind;
  readonly text: string;
}

/** Full HUD snapshot, posted at ~15 Hz and immediately after any meaningful change. */
export interface HudState {
  readonly phase: 'playing' | 'won';
  readonly placed: number;
  readonly total: number;
  readonly mistakes: number;
  /** Seconds spent in the current round. */
  readonly elapsedSec: number;
  /** Name of the product currently held, or null when the hand is empty. */
  readonly held: string | null;
  /** Category id of the held product, or null. */
  readonly heldCategory: number | null;
  readonly categories: readonly HudCategory[];
  readonly message: HudMessage | null;
}

export interface RestartCommand {
  readonly channel: typeof COMMAND_CHANNEL;
  readonly command: 'restart';
}

export function isRestartCommand(value: unknown): value is RestartCommand {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return record.channel === COMMAND_CHANNEL && record.command === 'restart';
}
