// 4-dic-2026 · Guardián: index.html traía correos «ofuscados» por Cloudflare pegados del HTML de
// producción (`/cdn-cgi/l/email-protection` + `[email protected]`). Sin el script decodificador el
// visitante veía «[email protected]» y el enlace no abría el correo. Van en claro: Cloudflare ofusca al servir.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const HTML = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');

describe('index.html sin correos ofuscados de Cloudflare', () => {
  it('no trae marcas de email-protection', () => {
    expect(HTML).not.toContain('/cdn-cgi/l/email-protection');
    expect(HTML).not.toContain('__cf_email__');
    expect(HTML).not.toContain('[email&#160;protected]');
  });
  it('el contacto de la escuela es un mailto real', () => {
    expect(HTML).toContain('<a href="mailto:ventas@acvolt.school"');
  });
});
