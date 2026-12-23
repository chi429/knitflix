// What is kept on this device: the piece on the needles, the finished pieces, and small settings.
import { Knitting } from './stitches.js';

const WORK = 'knitflix_play_work', PIECES = 'knitflix_play_pieces', MOST = 24;

export const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }; // full, or private mode
const remove = (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } };
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

export function loadWork() {
  const k = Knitting.load(parse(get(WORK)));
  return k && k.phase !== 'done' ? k : null;
}
export const saveWork = (k) => set(WORK, JSON.stringify(k.save()));
export const dropWork = () => remove(WORK);

/** Finished pieces, newest first: { id, made, data, photo }. */
export function pieces() {
  const list = parse(get(PIECES));
  return Array.isArray(list) ? list.filter((p) => p && typeof p.id === 'string' && Knitting.load(p.data)?.phase === 'done') : [];
}
export const keepPiece = (piece) => {
  const list = [piece, ...pieces().filter((p) => p.id !== piece.id)].sort((a, b) => b.made - a.made).slice(0, MOST);
  return set(PIECES, JSON.stringify(list));
};
export const dropPiece = (id) => set(PIECES, JSON.stringify(pieces().filter((p) => p.id !== id)));
export const shelfIsFull = () => pieces().length >= MOST;
