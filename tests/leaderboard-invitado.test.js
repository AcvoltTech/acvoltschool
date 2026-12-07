// 7-dic-2026 · Guardián: leaderboard_top no se puede leer sin sesión; el invitado recibía 401
// en cada visita. Solo se consulta cuando hay sesión.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { loadScript } from './setup.js';

const leer = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');

function clienteEspia() {
  const limit = vi.fn(() => Promise.resolve({ data: [], error: null }));
  const from = vi.fn(() => ({ select: () => ({ limit, eq: () => ({ limit }), order: () => ({ limit }) }) }));
  return { from };
}

describe('Leaderboard sin sesión', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="leaderboardTop10"></div><div id="lbFull"></div>';
    localStorage.clear();
    window.currentUser = null;
    window.supabaseClient = clienteEspia();
    loadScript('js/gamification.js');
  });

  it('como invitado no pide leaderboard_top', () => {
    window.Gamification.renderTop3Banner('leaderboardTop10');
    window.Gamification.renderFullLeaderboard('lbFull');
    expect(window.supabaseClient.from).not.toHaveBeenCalledWith('leaderboard_top');
  });

  it('con sesión sí lo pide', () => {
    localStorage.setItem('tecnico_authenticated', 'true');
    window.Gamification.renderTop3Banner('leaderboardTop10');
    expect(window.supabaseClient.from).toHaveBeenCalledWith('leaderboard_top');
  });

  it('las páginas de borrado redirigen a maestrohvacr.com', () => {
    const r = leer('_redirects');
    expect(r).toMatch(/^\/data-deletion\.html\s+https:\/\/maestrohvacr\.com\/data-deletion\.html\s+301/m);
    expect(r).toMatch(/^\/account-deletion\.html\s+https:\/\/maestrohvacr\.com\/account-deletion\.html\s+301/m);
  });
});
