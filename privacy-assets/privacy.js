(function () {
  'use strict';
  var script = document.currentScript;
  var features = { analytics: script.dataset.analytics === 'true', external: script.dataset.external === 'true' };
  var key = 'site-privacy-v1', lifetime = 180 * 24 * 60 * 60 * 1000;
  var en = document.documentElement.lang.toLowerCase().indexOf('en') === 0;
  var words = en ? {
    title: 'Your privacy choices', intro: 'Optional services stay off until you choose. You can change your choice at any time.',
    accept: 'Accept all', reject: 'Reject all', preferences: 'Preferences', save: 'Save preferences', close: 'Close',
    necessary: 'Necessary storage', necessaryText: 'Always active. Saves your privacy choice and supports essential site features.',
    analytics: 'Visitor statistics', analyticsText: 'Allows Google Analytics to measure website use. Google receives connection and usage information; processing may take place abroad.',
    external: 'YouTube videos', externalText: 'Allows YouTube videos to connect to Google. Google receives connection information, may use cookies and may process information abroad.',
    none: 'This page has no optional analytics or embedded services to enable.', policy: 'Cookie policy', policyUrl: script.dataset.cookiePolicy || '/cookie-policy.html'
  } : {
    title: 'Gizlilik tercihleriniz', intro: 'İsteğe bağlı hizmetler siz izin verene kadar kapalıdır. Tercihinizi dilediğiniz zaman değiştirebilirsiniz.',
    accept: 'Tümünü kabul et', reject: 'Tümünü reddet', preferences: 'Tercihler', save: 'Tercihleri kaydet', close: 'Kapat',
    necessary: 'Zorunlu depolama', necessaryText: 'Her zaman etkin. Gizlilik tercihinizi saklar ve sitenin temel işlevlerini destekler.',
    analytics: 'Ziyaretçi istatistikleri', analyticsText: 'Site kullanımının Google Analytics ile ölçülmesine izin verir. Google bağlantı ve kullanım bilgilerinizi alır; veriler yurt dışında işlenebilir.',
    external: 'YouTube videoları', externalText: 'YouTube videolarının Google’a bağlanmasına izin verir. Google bağlantı bilgilerinizi alır, çerez kullanabilir ve verileri yurt dışında işleyebilir.',
    none: 'Bu sayfada etkinleştirilecek isteğe bağlı analiz veya gömülü hizmet bulunmuyor.', policy: 'Çerez politikası', policyUrl: script.dataset.cookiePolicy || '/cerez-politikasi.html'
  };
  var state = { version: 1, updated: 0, expires: 0, analytics: false, external: false }, saved = false;
  var banner, dialog, previousFocus, execution = Promise.resolve();
  try {
    var stored = JSON.parse(localStorage.getItem(key)), now = Date.now();
    if (stored && stored.version === 1 && typeof stored.analytics === 'boolean' && typeof stored.external === 'boolean' &&
        Number.isFinite(stored.updated) && Number.isFinite(stored.expires) && stored.updated <= now &&
        stored.expires > now && stored.expires <= stored.updated + lifetime) {
      state = stored;
      state.analytics = features.analytics && stored.analytics;
      state.external = features.external && stored.external;
      saved = true;
    }
  } catch (_) { /* Unavailable storage leaves optional services disabled. */ }
  function allowed(category) { return category === 'necessary' || !!(features[category] && state[category]); }
  function getState() {
    return { version: 1, updated: state.updated, expires: state.expires, analytics: allowed('analytics'), external: allowed('external') };
  }
  function clearAnalyticsCookies() {
    var names = document.cookie.split(';').map(function (value) { return value.trim().split('=')[0]; })
      .filter(function (name) { return /^_ga(?:_|$)|^_gid$|^_gat(?:_|$)/.test(name); });
    var domains = [''], labels = location.hostname.split('.'), paths = ['/'];
    for (var i = 0; i < labels.length - 1; i++) {
      var domain = labels.slice(i).join('.');
      domains.push(domain, '.' + domain);
    }
    var segments = location.pathname.split('/').filter(Boolean), path = '';
    segments.forEach(function (segment) { path += '/' + segment; paths.push(path, path + '/'); });
    names.forEach(function (name) {
      domains.forEach(function (domain) {
        paths.forEach(function (cookiePath) {
          document.cookie = name + '=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=' + cookiePath +
            (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
        });
      });
    });
  }
  function applyFrames() {
    document.querySelectorAll('iframe[data-privacy-src]').forEach(function (frame) {
      var enabled = allowed('external'), placeholder = frame.previousElementSibling;
      if (enabled && frame.getAttribute('src') !== frame.dataset.privacySrc) frame.setAttribute('src', frame.dataset.privacySrc);
      if (!enabled) frame.removeAttribute('src');
      frame.hidden = !enabled;
      if (placeholder && (placeholder.hasAttribute('data-privacy-placeholder') || placeholder.classList.contains('privacy-placeholder'))) placeholder.hidden = enabled;
    });
    document.querySelectorAll('img[data-privacy-src]').forEach(function (picture) {
      var enabled = allowed('external');
      if (enabled) {
        picture.setAttribute('src', picture.dataset.privacySrc);
        if (picture.dataset.privacySrcset) picture.setAttribute('srcset', picture.dataset.privacySrcset);
      } else { picture.removeAttribute('src'); picture.removeAttribute('srcset'); }
      picture.hidden = !enabled;
    });
  }
  function applyScripts() {
    document.querySelectorAll('script[type="text/plain"][data-privacy-category]').forEach(function (source) {
      var category = source.dataset.privacyCategory;
      if ((category !== 'analytics' && category !== 'external') || !allowed(category) || source.dataset.privacyQueued) return;
      source.dataset.privacyQueued = 'true';
      execution = execution.then(function () {
        if (!allowed(category) || !source.isConnected) { delete source.dataset.privacyQueued; return; }
        return new Promise(function (resolve) {
          var active = document.createElement('script');
          Array.from(source.attributes).forEach(function (attribute) {
            if (!/^(type|data-privacy-category|data-privacy-src|data-privacy-queued)$/.test(attribute.name)) active.setAttribute(attribute.name, attribute.value);
          });
          if (source.dataset.privacySrc) active.src = source.dataset.privacySrc;
          active.async = false;
          active.textContent = source.textContent;
          if (active.src) { active.onload = resolve; active.onerror = resolve; }
          source.replaceWith(active);
          if (!active.src) resolve();
        });
      }).catch(function () { /* A blocked optional script must not affect the website. */ });
    });
  }
  function close() { if (dialog && dialog.open) dialog.close(); }
  function persist(analytics, external) {
    var withdrew = (allowed('analytics') && !analytics) || (allowed('external') && !external);
    var now = Date.now();
    state = { version: 1, updated: now, expires: now + lifetime, analytics: features.analytics && analytics, external: features.external && external };
    saved = true;
    try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) { /* The choice still applies for this page. */ }
    if (banner) banner.hidden = true;
    close();
    if (!allowed('analytics')) clearAnalyticsCookies();
    applyFrames();
    window.dispatchEvent(new CustomEvent('privacy:change', { detail: getState() }));
    if (withdrew) { location.reload(); return; }
    applyScripts();
  }
  function button(label, action) {
    var element = document.createElement('button');
    element.type = 'button'; element.className = 'privacy-button'; element.textContent = label;
    element.addEventListener('click', action);
    return element;
  }
  function policyLink() {
    var link = document.createElement('a');
    link.href = words.policyUrl; link.textContent = words.policy; link.className = 'privacy-policy-link';
    return link;
  }
  function actions(container, withSave) {
    container.appendChild(button(words.reject, function () { persist(false, false); }));
    container.appendChild(button(words.accept, function () { persist(true, true); }));
    container.appendChild(button(withSave ? words.save : words.preferences, withSave ? function () {
      persist(!!dialog.querySelector('[name="analytics"]:checked'), !!dialog.querySelector('[name="external"]:checked'));
    } : open));
  }
  function buildDialog() {
    dialog = document.createElement('dialog'); dialog.id = 'privacy-dialog'; dialog.className = 'privacy-dialog';
    dialog.setAttribute('aria-labelledby', 'privacy-dialog-title');
    dialog.innerHTML = '<div class="privacy-heading"><h2 id="privacy-dialog-title">' + words.title + '</h2></div>' +
      '<p>' + words.intro + '</p><div class="privacy-category"><strong>' + words.necessary + '</strong><p>' + words.necessaryText + '</p></div>';
    dialog.querySelector('.privacy-heading').appendChild(button(words.close, close));
    ['analytics', 'external'].forEach(function (category) {
      if (!features[category]) return;
      var row = document.createElement('div'); row.className = 'privacy-category';
      row.innerHTML = '<label><input type="checkbox" name="' + category + '"> <strong>' + words[category] + '</strong></label>' +
        '<p id="privacy-' + category + '-description">' + words[category + 'Text'] + '</p>';
      row.querySelector('input').setAttribute('aria-describedby', 'privacy-' + category + '-description');
      dialog.appendChild(row);
    });
    if (!features.analytics && !features.external) {
      var explanation = document.createElement('p'); explanation.textContent = words.none; dialog.appendChild(explanation);
    } else {
      var controls = document.createElement('div'); controls.className = 'privacy-actions'; actions(controls, true); dialog.appendChild(controls);
    }
    dialog.appendChild(policyLink());
    dialog.addEventListener('close', function () { if (previousFocus && previousFocus.isConnected) previousFocus.focus(); });
    document.body.appendChild(dialog);
  }
  function open() {
    if (!dialog) buildDialog();
    if (dialog.open) return;
    previousFocus = document.activeElement;
    dialog.querySelectorAll('input[name]').forEach(function (input) { input.checked = allowed(input.name); });
    dialog.showModal();
  }
  window.SitePrivacy = { allowed: allowed, open: open, getState: getState };
  Object.defineProperty(window.SitePrivacy, 'state', { get: getState });
  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element && event.target.closest('[data-privacy-settings], [data-privacy-load]');
    if (target) { event.preventDefault(); open(); }
  });
  function init() {
    if (!saved && (features.analytics || features.external)) {
      banner = document.createElement('section'); banner.className = 'privacy-banner';
      banner.setAttribute('aria-labelledby', 'privacy-banner-title');
      banner.innerHTML = '<div><h2 id="privacy-banner-title">' + words.title + '</h2><p>' + words.intro + '</p></div>';
      banner.firstElementChild.appendChild(policyLink());
      var controls = document.createElement('div'); controls.className = 'privacy-actions'; actions(controls, false); banner.appendChild(controls);
      document.body.appendChild(banner);
    }
    if (!allowed('analytics')) clearAnalyticsCookies();
    applyFrames(); applyScripts();
    window.dispatchEvent(new CustomEvent('privacy:change', { detail: getState() }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}());
