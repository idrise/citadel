export const MUSIC_BPM = 128;
export const SIXTEENTH = 60 / MUSIC_BPM / 4;
export type MusicSection = "intro" | "groove" | "breakdown" | "build" | "drop" | "melodic";
export type Voice =
  | "kick"
  | "bass"
  | "sub"
  | "lead"
  | "pulse"
  | "player"
  | "hit"
  | "hat"
  | "openHat"
  | "clap"
  | "snare"
  | "tom"
  | "pad"
  | "arp"
  | "organ"
  | "pluck"
  | "riser"
  | "crash"
  | "damage"
  | "breach"
  | "breath"
  | "open"
  | "mutedHat"
  | "harmony"
  | "acid"
  | "brass"
  | "tic"
  | "answer"
  | "unlock"
  | "success"
  | "serve"
  | "ricochet"
  | "countdown"
  | "eliminate"
  | "victory";
export interface MusicCue {
  voice: Voice;
  note: number;
  notes?: readonly number[];
  duration: number;
  velocity: number;
  brightness?: number;
  /** Arranged lead colour only; live feedback retains its independent mix. */
  pan?: number;
  echo?: number;
}
export interface MusicFrame {
  elapsed: number;
  balls: number;
  alive: readonly boolean[];
}
export interface MusicVisuals {
  /** Envelopes indexed by MIDI pitch class, C through B. */
  pitches?: Float32Array;
  pulse: number;
  phase: number;
  energy: number;
}
