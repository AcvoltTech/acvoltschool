// Guardián 11-dic-2026: `npm run lint:errors` fallaba por no-func-assign en acvolt-quiz-leccion.js
// (se reasignaba la función `detalle`). El envoltorio que detiene el video sigue igual.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const src = readFileSync(resolve(__dirname, '..', 'js', 'acvolt-quiz-leccion.js'), 'utf8');

describe('acvolt-quiz-leccion: detalle sin reasignar una función', () => {
  it('no reasigna la declaración de función', () => {
    expect(src).not.toMatch(/^\s*detalle\s*=\s*function/m);
    expect(src).toMatch(/async function detalleBase\(course\)/);
  });
  it('el detalle público sigue deteniendo el video antes de pintar la lista', () => {
    expect(src).toMatch(/var detalle = function \(course\) \{ soltarJugador\(\); leccionActiva = null; marcarUrl\(null\); return detalleBase\(course\); \};/);
    expect(src).toMatch(/window\.AcvQuizLeccion = \{ detalle: detalle,/);
  });
  it('el archivo sigue siendo JavaScript válido', () => {
    expect(() => new Function(src.replace(/\basync function\b/g, 'async function'))).not.toThrow();
  });
});
