// Guardián 8-dic-2026: /privacy y /terms se salían de la pantalla en teléfono (tablas de 470 px en 390 px).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

describe('páginas legales caben en el teléfono', () => {
  for (const f of ['privacy.html', 'terms.html']) {
    it(f + ': la tabla se desplaza dentro de sí misma y los enlaces largos se cortan', () => {
      const html = readFileSync(resolve(__dirname, '..', f), 'utf8');
      expect(html).toMatch(/@media \(max-width: 600px\) \{ table \{ display: block; overflow-x: auto; \}/);
      expect(html).toMatch(/a \{ overflow-wrap: anywhere; \}/);
    });
  }
});
