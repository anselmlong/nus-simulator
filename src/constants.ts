import type { PlayerAppearance } from './types';

export const NUS_ORIGIN = { lat: 1.2966, lon: 103.7764 };

export const WS_SERVER_URL =
  import.meta.env.VITE_WS_URL ||
  (typeof location !== 'undefined' && location.hostname === 'localhost'
    ? 'ws://localhost:8787'
    : 'wss://ws.nus.anselmlong.com');

export const API_SERVER_URL =
  import.meta.env.VITE_API_URL ||
  (typeof location !== 'undefined' && location.hostname === 'localhost'
    ? 'http://localhost:8787'
    : 'https://ws.nus.anselmlong.com');

export const SKIN_PALETTE = [
  '#f6d7c3',
  '#e8be9e',
  '#d4a076',
  '#b97d50',
  '#8d5834',
  '#5c3822',
];

export const HAIR_PALETTE = [
  '#191614',
  '#31231b',
  '#563b28',
  '#8b603c',
  '#d0a96b',
  '#8f2f2b',
  '#d48ca6',
  '#4a6fb0',
  '#c4c1bc',
];

export const TOP_PALETTE = [
  '#003D7C', // NUS Blue
  '#EF7C00', // NUS Orange
  '#f3efe6', // Cream
  '#1f2228', // Charcoal
  '#2c6b4f', // Forest
  '#9e2a2b', // Crimson
  '#5b4b8a', // SoC Violet
  '#3f7cac', // Sky
  '#d8a43b', // Mustard
  '#d98b9b', // Blush
];

export const PANTS_PALETTE = [
  '#232833',
  '#37455e',
  '#6b5e4c',
  '#c7ba9e',
  '#1b1c20',
  '#4f5d4b',
];

export const SHOE_PALETTE = [
  '#f2f0eb',
  '#1c1e24',
  '#b83a2d',
  '#2d5488',
  '#d9822b',
];

export const BACKPACK_PALETTE = [
  '#1f2430',
  '#003D7C',
  '#c85a17',
  '#355c47',
  '#7c3f58',
  '#a68a64',
];

export const FACULTIES = [
  'Computing',
  'Engineering',
  'FASS',
  'Science',
  'Business',
  'CDE / Design',
  'Medicine',
  'Law',
  'CHS',
  'UTown RC',
];

const ADJ = ['Sleepy', 'Caffeinated', 'Chope', 'Mala', 'Kiasu', 'Late', 'Steady', 'Chill', 'Speedy', 'Boba'];
const NOUN = ['Freshie', 'Senior', 'Coder', 'Hiker', 'Climber', 'Mugger', 'Rider', 'Cat', 'Otter', 'Owl'];

export function randomStudentName(): string {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const b = NOUN[Math.floor(Math.random() * NOUN.length)];
  const n = Math.floor(10 + Math.random() * 89);
  return `${a}${b}${n}`;
}

export function defaultAppearance(): PlayerAppearance {
  return {
    name: randomStudentName(),
    skin: SKIN_PALETTE[1],
    hair: HAIR_PALETTE[0],
    hairStyle: 0,
    top: TOP_PALETTE[0],
    topStyle: 'tee',
    pants: PANTS_PALETTE[0],
    shoes: SHOE_PALETTE[0],
    backpack: BACKPACK_PALETTE[0],
    faculty: FACULTIES[0],
  };
}

export function loadAppearance(): PlayerAppearance {
  try {
    const raw = localStorage.getItem('nus-sim.appearance.v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaultAppearance(), ...parsed };
    }
  } catch {
    // ignore storage failures
  }
  const app = defaultAppearance();
  saveAppearance(app);
  return app;
}

export function saveAppearance(app: PlayerAppearance): void {
  try {
    localStorage.setItem('nus-sim.appearance.v1', JSON.stringify(app));
  } catch {
    // ignore storage failures
  }
}
