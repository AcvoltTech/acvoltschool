// Pruebas de autorización de administradores — identidades 100 % sintéticas, cliente de Supabase simulado.
// No toca red ni producción. Verifica que verifyAdminAuth exige un JWT válido de personal activo.
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { verifyAdminAuth as nuevo } from '../../supabase/functions/_shared/admin-auth.ts';

const STAFF = [
  { id: 's1', email: 'duena@ejemplo.test', rol: 'master', activo: true },
  { id: 's2', email: 'soporte@ejemplo.test', rol: 'student_success', activo: true },
  { id: 's3', email: 'exempleado@ejemplo.test', rol: 'master', activo: false },
];
const LEGACY = [{ email: 'heredado@ejemplo.test' }];
const TOKENS = {
  'jwt-duena': { email: 'duena@ejemplo.test' },
  'jwt-soporte': { email: 'Soporte@Ejemplo.test' },
  'jwt-alumna': { email: 'alumna@ejemplo.test' },
  'jwt-ex': { email: 'exempleado@ejemplo.test' },
  'jwt-heredado': { email: 'heredado@ejemplo.test' },
  'jwt-sin-correo': {},
};
const ANON_KEY = 'llave-publica-anon-sintetica';

// ILIKE de Postgres: % = cualquier cadena, _ = un carácter, sin distinguir mayúsculas.
function ilike(valor, patron) {
  const re = '^' + String(patron).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$';
  return new RegExp(re, 'i').test(String(valor));
}
function supabaseFalso({ authCae = false } = {}) {
  return {
    auth: {
      getUser: async (token) => {
        if (authCae) throw new Error('auth caído');
        const u = TOKENS[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } };
      },
    },
    from(tabla) {
      let filas = tabla === 'admin_staff' ? STAFF.slice() : tabla === 'admin_students' ? LEGACY.slice() : [];
      const q = {
        select: () => q,
        eq: (c, v) => { filas = filas.filter((f) => f[c] === v); return q; },
        ilike: (c, p) => { filas = filas.filter((f) => ilike(f[c], p)); return q; },
        limit: async (n) => ({ data: filas.slice(0, n), error: null }),
      };
      return q;
    },
  };
}
const req = (bearer) => new Request('https://ejemplo.test/functions/v1/delete-user-data', {
  method: 'POST', headers: bearer === undefined ? {} : { authorization: 'Bearer ' + bearer, apikey: ANON_KEY },
});

// Casos NEGATIVOS: el correo del cuerpo nunca autoriza por sí solo.
const ATAQUES = [
  ['llave pública + correo de admin en el cuerpo', ANON_KEY, 'duena@ejemplo.test'],
  ['sin Authorization + correo de admin en el cuerpo', undefined, 'duena@ejemplo.test'],
  ['JWT de alumna + correo de admin en el cuerpo', 'jwt-alumna', 'duena@ejemplo.test'],
  ['token basura + correo de admin en el cuerpo', 'basura', 'soporte@ejemplo.test'],
];

describe('verifyAdminAuth — fail-closed', () => {
  for (const [nombre, bearer, cuerpo] of ATAQUES) {
    it(`NEGATIVO: ${nombre} → rechazado`, async () => {
      const r = await nuevo(req(bearer), supabaseFalso(), cuerpo);
      expect(r.verified).toBe(false);
      expect([401, 403]).toContain(r.status);
      expect(r.email).toBe(''); expect(r.role).toBe('');
    });
  }
  it('NEGATIVO: auth caído → 401, nunca entra', async () => {
    const r = await nuevo(req('jwt-duena'), supabaseFalso({ authCae: true }), 'duena@ejemplo.test');
    expect(r).toMatchObject({ verified: false, status: 401 });
  });
  it('NEGATIVO: sin Authorization y sin cuerpo → 401', async () => {
    expect(await nuevo(req(undefined), supabaseFalso())).toMatchObject({ verified: false, status: 401 });
  });
  it('NEGATIVO: JWT válido de alumna → 403', async () => {
    expect(await nuevo(req('jwt-alumna'), supabaseFalso())).toMatchObject({ verified: false, status: 403 });
  });
  it('NEGATIVO: JWT de ex empleado (activo=false) → 403', async () => {
    expect(await nuevo(req('jwt-ex'), supabaseFalso())).toMatchObject({ verified: false, status: 403 });
  });
  it('NEGATIVO: JWT de admin solo en tabla heredada → 403', async () => {
    expect(await nuevo(req('jwt-heredado'), supabaseFalso())).toMatchObject({ verified: false, status: 403 });
  });
  it('NEGATIVO: JWT sin correo → 401', async () => {
    expect(await nuevo(req('jwt-sin-correo'), supabaseFalso())).toMatchObject({ verified: false, status: 401 });
  });
  it('NEGATIVO: JWT de soporte que dice ser la dueña en el cuerpo → 403', async () => {
    expect(await nuevo(req('jwt-soporte'), supabaseFalso(), 'duena@ejemplo.test')).toMatchObject({ verified: false, status: 403 });
  });
  it('POSITIVO: JWT de la dueña → verificado, rol master', async () => {
    expect(await nuevo(req('jwt-duena'), supabaseFalso())).toMatchObject({ verified: true, email: 'duena@ejemplo.test', role: 'master' });
  });
  it('POSITIVO: JWT de la dueña + su mismo correo en el cuerpo (clientes actuales) → verificado', async () => {
    expect(await nuevo(req('jwt-duena'), supabaseFalso(), 'Duena@Ejemplo.test ')).toMatchObject({ verified: true, role: 'master' });
  });
  it('POSITIVO: el rol sale de la base, no del pedido (soporte = student_success)', async () => {
    expect(await nuevo(req('jwt-soporte'), supabaseFalso())).toMatchObject({ verified: true, email: 'soporte@ejemplo.test', role: 'student_success' });
  });
});
