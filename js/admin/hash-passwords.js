    if (typeof _addTranslations === 'function') _addTranslations({
      adm_hp_no_connection: { es: 'Sin conexión', en: 'No connection' },
    });

    // ==================== #14 HASH PASSWORDS ADMIN ====================
    // PBKDF2 hash function (WebCrypto API — 100,000 iterations)
    async function hashPasswordPBKDF2(password, salt) {
      var enc = new TextEncoder();
      var keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
      var bits = await crypto.subtle.deriveBits({
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations: 100000,
        hash: 'SHA-256'
      }, keyMaterial, 256);
      var hashArray = Array.from(new Uint8Array(bits));
      return hashArray.map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
    }

    // Legacy SHA-256 hash (for backward compatibility during migration)
    async function hashPasswordLegacy(password) {
      var encoder = new TextEncoder();
      var data = encoder.encode(password + '_maestroac_salt_2026');
      var hashBuffer = await crypto.subtle.digest('SHA-256', data);
      var hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
    }

    // Main hashPassword — uses PBKDF2 with per-user salt (email)
    async function hashPassword(password, userEmail) {
      if (userEmail) {
        return 'pbkdf2:' + await hashPasswordPBKDF2(password, 'acvolt_' + userEmail.toLowerCase());
      }
      // Fallback to legacy for callers that don't pass email
      return await hashPasswordLegacy(password);
    }
    
    // 8-dic-2026 · TODO el login del personal lo hace admin-session del lado del servidor: revisa la contraseña
    // (PBKDF2 o el hash viejo, que ahí mismo se pasa al nuevo), exige cuenta activa, pone last_login y abre la sesión
    // real de Supabase. El navegador ya NO llama admin_login / admin_login_by_email / admin_email_by_username /
    // migrate_admin_password / update_admin_last_login (se cerraron a anon: con migrate_admin_password cualquiera
    // podía cambiar el hash de un admin). Acepta correo o usuario.
    async function handleAdminLoginSecure(usuario, password) {
      var _sbUrl = (window.SUPABASE_URL || 'https://htklsowiyjwsjnacnvnr.supabase.co');
      var _k = (typeof SUPABASE_KEY !== 'undefined' ? SUPABASE_KEY : (window.SUPABASE_KEY || ''));
      var _r = await fetch(_sbUrl + '/functions/v1/admin-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': _k, 'Authorization': 'Bearer ' + _k },
        body: JSON.stringify({ usuario: String(usuario || '').trim().toLowerCase(), clave: password })
      });
      var _j = {}; try { _j = await _r.json(); } catch (e) {}
      if (!_r.ok || !_j || !_j.staff) {
        console.log('[Security] Admin login failed:', _r.status, _j && _j.error);
        return null;
      }
      if (_j.ok && _j.access_token && window.supabaseClient && window.supabaseClient.auth) {
        try {
          await window.supabaseClient.auth.setSession({ access_token: _j.access_token, refresh_token: _j.refresh_token });
          console.log('[admin] sesión de Supabase abierta');
        } catch (e) { console.warn('[admin] setSession falló:', e && e.message); }
      } else {
        // La contraseña sí era buena; sin sesión de Supabase el panel sigue en modo viejo (nunca deja a Mario fuera).
        console.warn('[admin] sin sesión de Supabase:', _j.error);
      }
      return _j.staff;
    }

    // Form handler for admin login screen
    async function handleAdminLogin(event) {
      event.preventDefault();
      var user = document.getElementById('adminLoginUser').value.trim();
      var pass = document.getElementById('adminLoginPassword').value;
      var errorDiv = document.getElementById('adminLoginError');
      if (!user || !pass) { errorDiv.classList.add('show'); return false; }

      var staff = null;
      if (typeof supabaseClient !== 'undefined' && supabaseClient) {
        try {
          staff = await handleAdminLoginSecure(user, pass);
          if (staff) {
            var staffEmail = staff.email || localStorage.getItem('tecnico_email') || '';
            // Store admin session in BOTH localStorage (persists, survives iOS Safari) AND
            // sessionStorage (many legacy readers still use it). Mario 2026-06-05.
            var _adminSess = {
              admin_authenticated: 'true',
              admin_role: staff.rol || 'master',
              admin_name: staff.nombre || user,
              admin_email: staffEmail,
              admin_login_ts: String(Date.now())
            };
            for (var _ak in _adminSess) {
              try { localStorage.setItem(_ak, _adminSess[_ak]); } catch(e) {}
              try { sessionStorage.setItem(_ak, _adminSess[_ak]); } catch(e) {}
            }
            window._adminSession = { email: staffEmail, role: staff.rol || 'master', name: staff.nombre || user, id: staff.id };
            if (staffEmail) localStorage.setItem('tecnico_email', staffEmail);
            errorDiv.classList.remove('show');
            if (typeof showScreen === 'function') showScreen('adminDashboardScreen');
            return false;
          }
        } catch(e) { console.log('[Admin] Login error:', e); }
      }
      errorDiv.classList.add('show');
      return false;
    }

    // Restore admin session from sessionStorage on page load
    (function _restoreAdminSession() {
      if (localStorage.getItem('admin_authenticated') === 'true') {
        window._adminSession = {
          email: localStorage.getItem('admin_email') || '',
          role: localStorage.getItem('admin_role') || 'master',
          name: localStorage.getItem('admin_name') || 'Admin'
        };
      }
    })();

    // isAdminAuthenticated — checks window._adminSession or supabase auth session
    if (typeof isAdminAuthenticated !== 'function') {
      window.isAdminAuthenticated = function isAdminAuthenticated() {
        if (window._adminSession && window._adminSession.email) return true;
        if (localStorage.getItem('admin_authenticated') === 'true') return true;
        try {
          if (typeof supabaseClient !== 'undefined' && supabaseClient && supabaseClient.auth) {
            var s = supabaseClient.auth._session;
            if (s && s.user && s.user.email) return true;
          }
        } catch(e) {}
        return false;
      };
    }

