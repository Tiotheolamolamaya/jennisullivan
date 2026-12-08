// Jenni Sullivan — site behavior (menu, header, contact form)

// ▼ Paste the n8n production webhook URL here (Webhook node, POST, path e.g. jenni-sullivan/contact).
//   Leave it empty until the webhook exists — the form will ask visitors to call or email instead.
var FORM_ENDPOINT = '/api/contact';
var SITE_ID = 'jenni-sullivan-household-transitions';
var formLoadedAt = Date.now();

(function () {
  // Mobile menu
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Header border once scrolled
  var header = document.querySelector('.site-header');
  var onScroll = function () { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Footer year
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  // "Become a referral partner" preselects the partner option
  document.querySelectorAll('[data-inquiry="partner"]').forEach(function (el) {
    el.addEventListener('click', function () {
      var sel = document.getElementById('transition_type');
      if (sel) sel.value = 'referral_partner';
    });
  });

  // Contact form → n8n webhook
  var form = document.getElementById('contact-form');
  var status = document.getElementById('form-status');
  if (!form) return;

  // Keep any ad/UTM tags from the landing URL so n8n can see where leads came from
  var params = new URLSearchParams(window.location.search);
  var utm = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'].forEach(function (k) {
    if (params.get(k)) utm[k] = params.get(k);
  });

  var setStatus = function (msg, isError) {
    status.textContent = msg;
    status.classList.toggle('is-error', !!isError);
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = Object.fromEntries(new FormData(form).entries());

    // Spam trap: bots fill the hidden field and submit instantly. Autofill can fill it too,
    // so only a filled trap plus a sub-3-second submit counts. Pretend it worked and send nothing.
    if (data.hp_extra && Date.now() - formLoadedAt < 3000) { form.reset(); return setStatus('Thank you — I’ll be in touch soon.'); }

    var name = (data.name || '').trim();
    var phone = (data.phone || '').trim();
    var email = (data.email || '').trim().toLowerCase();
    if (!name) return setStatus('Please add your name.', true);
    if (phone.replace(/\D/g, '').length < 10) return setStatus('Please add a phone number I can reach you at.', true);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setStatus('That email address doesn’t look quite right.', true);

    if (!FORM_ENDPOINT) return setStatus('The form isn’t connected yet. Please call or email instead.', true);

    // Same shape every time, so n8n workflows can rely on it
    var payload = {
      event: 'contact_form.submitted',
      site: SITE_ID,
      lead_id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      submitted_at: new Date().toISOString(),
      is_referral_partner: data.transition_type === 'referral_partner',
      lead: {
        name: name.slice(0, 120),
        phone: phone.slice(0, 40),
        email: email.slice(0, 160),
        transition_type: data.transition_type || 'other',
        message: (data.message || '').trim().slice(0, 4000)
      },
      context: {
        source_page: data.source_page || 'home',
        page_url: window.location.href,
        referrer: document.referrer || '',
        utm: utm
      }
    };

    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus('Sending…');

    fetch(FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (res.ok) {
          form.reset();
          setStatus('Thank you — I’ll be in touch within one business day.');
        } else {
          setStatus('Something went wrong. Please call or email instead.', true);
        }
      })
      .catch(function () { setStatus('Something went wrong. Please call or email instead.', true); })
      .finally(function () { btn.disabled = false; });
  });
})();
