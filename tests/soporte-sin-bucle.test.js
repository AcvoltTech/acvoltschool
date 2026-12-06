// 6-dic-2026 · Guardián: support.html de acvoltschool.com se redirigía a www.acvoltschool.com/support.html,
// es decir, a sí mismo (mismo proyecto de Cloudflare Pages) → bucle de recarga y el alumno nunca veía el soporte.
// La página de soporte real vive en maestrohvacr.com/soporte (igual que en la app).
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const leer = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');

describe('Soporte sin bucle de redirección', () => {
  it('support.html no se redirige a acvoltschool.com (a sí mismo)', () => {
    const html = leer('support.html');
    const destino = (html.match(/http-equiv="refresh" content="0;url=([^"]+)"/) || [])[1];
    expect(destino).toBe('https://maestrohvacr.com/soporte');
    expect(html).not.toMatch(/acvoltschool\.com\/support/);
  });
  it('el enlace «Soporte Técnico» de index.html va directo a la página real', () => {
    const html = leer('index.html');
    expect(html).not.toContain('acvoltschool.com/support.html');
    expect(html).toContain('href="https://maestrohvacr.com/soporte"');
  });
});
