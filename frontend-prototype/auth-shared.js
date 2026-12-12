(() => {
  const SESSION_KEY = 'foodloop_session';
  const ACCOUNTS_KEY = 'foodloop_accounts';
  const ROLES = [
    ['restaurant', 'utensils', 'Restaurant'],
    ['supplier', 'warehouse', 'Supplier'],
    ['ngo', 'heart-handshake', 'NGO'],
    ['volunteer', 'bike', 'Volunteer'],
    ['admin', 'shield-check', 'Admin']
  ];
  const DEFAULT_NAMES = {
    restaurant: 'Green Fork',
    supplier: 'FreshHarvest Supply',
    ngo: 'Asha Kiran Trust',
    volunteer: 'Arjun K.',
    admin: 'Platform admin'
  };

  function getParams() {
    const p = new URLSearchParams(location.search);
    const role = ROLES.some(r => r[0] === p.get('role')) ? p.get('role') : 'restaurant';
    const next = (p.get('next') === 'index.html' || p.get('next') === 'foodloop-app.html') ? p.get('next') : 'foodloop-app.html';
    return {
      role,
      next,
      email: p.get('email') || '',
      created: p.get('created') === '1',
      signedout: p.get('signedout') === '1'
    };
  }

  function getAccounts() {
    try {
      const raw = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  }

  function saveAccounts(map) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  }

  function accountKey(role, email) {
    return `${role}:${String(email || '').trim().toLowerCase()}`;
  }

  function showFeedback(el, text, isError = false, actionLabel = '', actionHref = '') {
    if (!text) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `<div class="notice ${isError ? 'err' : ''}" role="alert"><span></span></div>`;
    el.querySelector('span').textContent = text;
    if (actionLabel && actionHref) {
      const a = document.createElement('a');
      a.className = 'btn s sm';
      a.href = actionHref;
      a.textContent = actionLabel;
      el.querySelector('.notice').append(a);
    }
  }

  function renderSessionBanner(el, nextUrl, signedout) {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (saved && saved.role && DEFAULT_NAMES[saved.role]) {
        const who = saved.name || DEFAULT_NAMES[saved.role];
        el.innerHTML = `<div class="notice"><span>Signed in as <b></b> (${saved.role})</span><span style="display:flex;gap:6px"><a class="btn sm" href="${nextUrl}">Continue</a><button type="button" class="btn s sm" id="clear-session-btn">Sign out</button></span></div>`;
        el.querySelector('b').textContent = who;
        el.querySelector('#clear-session-btn').addEventListener('click', () => {
          localStorage.removeItem(SESSION_KEY);
          el.innerHTML = '';
        });
        return;
      }
    } catch {}
    if (signedout) {
      el.innerHTML = '<div class="notice" role="status"><span>You have been signed out.</span></div>';
    }
  }

  function renderRoles(listEl, selectedRole, onChange) {
    listEl.innerHTML = ROLES.map(([id, icon, label]) => `
      <label class="role-opt">
        <input type="radio" name="role" value="${id}" ${selectedRole === id ? 'checked' : ''}>
        <span class="role-chip">
          <i data-lucide="${icon}" class="ic"></i>
          <span>${label}</span>
        </span>
      </label>
    `).join('');
    listEl.querySelectorAll('input[name="role"]').forEach(radio => {
      radio.addEventListener('change', () => onChange(radio.value));
    });
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function bindPasswordToggle(pwInput, pwToggle) {
    pwToggle.addEventListener('click', () => {
      const showing = pwInput.type === 'text';
      pwInput.type = showing ? 'password' : 'text';
      pwToggle.setAttribute('aria-pressed', String(!showing));
      pwToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      pwToggle.innerHTML = `<i data-lucide="${showing ? 'eye' : 'eye-off'}" class="ic"></i>`;
      if (typeof lucide !== 'undefined') lucide.createIcons();
    });
  }

  function initFormValidation(form) {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.classList.add('visually-hidden');
    document.body.append(announcer);
    let announceTimer;
    let announcedField;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('selector(:user-invalid)');

    function linkError(el, shown) {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    }

    function clearControlState(el) {
      el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
    }

    function spokenText(node) {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach(n => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach(n => n.replaceWith(`${n.getAttribute('aria-label')}: `));
      return copy.textContent.replace(/\s+/g, ' ').trim();
    }

    function announceError(el) {
      const error = document.getElementById(el.dataset.error);
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    }

    function syncAria(el, announce = false, forceCheck = false) {
      if (!el.matches?.('input') || el.type === 'radio') return;
      const invalid = forceCheck
        ? !el.validity.valid
        : (supportsUserInvalid ? el.matches(':user-invalid') : el.classList.contains('user-invalid-fallback'));
      if (forceCheck) {
        el.classList.toggle('user-invalid-fallback', invalid);
        el.classList.toggle('user-valid-fallback', !invalid);
      }
      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    }

    form.querySelectorAll('input:not([type="radio"])').forEach(el => syncAria(el));
    form.addEventListener('blur', e => {
      if (e.target.matches('input:not([type="radio"])')) {
        syncAria(e.target, true, !supportsUserInvalid && e.target.value.length > 0);
      }
    }, true);
    form.addEventListener('input', e => {
      if (e.target.hasAttribute('aria-invalid')) {
        syncAria(e.target, false, e.target.classList.contains('user-invalid-fallback'));
      }
    });

    function validateAll() {
      const controls = [...form.querySelectorAll('input:not([type="radio"])')];
      let firstInvalid = null;
      for (const el of controls) {
        if (!el.checkValidity()) {
          announced.add(el);
          syncAria(el, false, true);
          if (!firstInvalid) firstInvalid = el;
        } else {
          syncAria(el, false, true);
        }
      }
      if (firstInvalid) {
        firstInvalid.focus();
        return false;
      }
      return true;
    }

    return { validateAll, clearControlState };
  }

  window.FoodLoopAuth = {
    SESSION_KEY,
    ACCOUNTS_KEY,
    ROLES,
    DEFAULT_NAMES,
    getParams,
    getAccounts,
    saveAccounts,
    accountKey,
    showFeedback,
    renderSessionBanner,
    renderRoles,
    bindPasswordToggle,
    initFormValidation
  };
})();
