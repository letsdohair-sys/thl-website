// The landing must clear the fixed header. Its height varies with device and
// with the reader's text-size setting, so measure it rather than assume: a
// hard-coded value left the logo tucked under the header on some phones.
(function () {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const setNavHeight = () => {
    document.documentElement.style.setProperty('--nav-h', Math.ceil(nav.getBoundingClientRect().height) + 'px');
  };
  setNavHeight();
  window.addEventListener('resize', setNavHeight, { passive: true });
  window.addEventListener('orientationchange', setNavHeight, { passive: true });
  // Fonts load after first paint and can change the header's height.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setNavHeight);
  if (window.ResizeObserver) new ResizeObserver(setNavHeight).observe(nav);
})();

// Nav scroll state + mobile toggle
document.addEventListener('DOMContentLoaded', () => {
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav__toggle');
  const links = document.querySelector('.nav__links');

  if (nav) {
    const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('is-open'));
    links.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => links.classList.remove('is-open'))
    );
  }

  // ---- Landing entrance (home page only) ----
  // The reveal plays on its own the moment the page loads — no click
  // required. Sound tries to play automatically too, but this is a hard
  // browser rule, not a choice: unmuted audio is blocked before any click
  // has happened anywhere on the page, on a first visit in most browsers.
  // When that happens the attempt just fails quietly and the small sound
  // toggle stays there for anyone who wants to turn it on themselves.
  const landing = document.querySelector('.landing');
  if (landing) {
    const sig      = document.getElementById('thlSound');
    // Sound is never muted: with no speaker control there would be no way
    // back, and any previously stored preference would silence that visitor
    // permanently. The old setting is cleared rather than read.
    let muted = false;
    try { localStorage.removeItem('thl-muted'); } catch (e) {}

    let hasPlayed = false;

    function play(el, vol) {
      if (muted || !el) return;
      try {
        el.currentTime = 0;
        el.volume = vol;
        el.play().then(() => { hasPlayed = true; })
                 .catch(() => {});   // blocked before any gesture — expected, not an error
      } catch (err) {}
    }

    // Browsers refuse audio until the visitor has interacted with the page,
    // so arm the chime to fire on their very first tap or click anywhere -
    // Enter, Skip, the page itself. Runs at most once, and never if they
    // have deliberately muted.
    function armFirstGesture() {
      const fire = () => {
        if (!muted && !hasPlayed) play(sig, 0.75);
        ['pointerdown', 'keydown', 'touchstart'].forEach((ev) =>
          document.removeEventListener(ev, fire));
      };
      ['pointerdown', 'keydown', 'touchstart'].forEach((ev) =>
        document.addEventListener(ev, fire, { once: false, passive: true }));
    }

    const skip = () => {
      if (sig) sig.pause();
      landing.classList.add('is-started', 'is-skipped');
    };

    const alreadySeen  = sessionStorage.getItem('thl-intro-seen');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (alreadySeen || reduceMotion) {
      skip();   // returning visitors, or anyone who's asked for less motion, see it settled
    } else {
      play(sig, 0.75);                       // try straight away; usually blocked
      armFirstGesture();                     // ...so it also fires on their first tap
      landing.classList.add('is-started');   // the visual reveal always plays, regardless of audio
    }


    sessionStorage.setItem('thl-intro-seen', '1');
  }

  // ---- Every phone number: offer a call or a text ----
  // The link stays a plain tel: href, so if this never runs - no JS, an old
  // browser, a crawler - tapping it still dials. The choice is an addition,
  // never a dependency.
  const phoneLinks = Array.from(document.querySelectorAll('a[href^="tel:"]'));

  if (phoneLinks.length && window.HTMLDialogElement &&
      typeof document.createElement('dialog').showModal === 'function') {
    const tel = phoneLinks[0].getAttribute('href');
    const raw = tel.slice(4);
    const digits = raw.replace(/\D/g, '').replace(/^1/, '');
    const pretty = digits.length === 10
      ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
      : raw;

    const dialog = document.createElement('dialog');
    dialog.className = 'reach';
    dialog.innerHTML = `
      <h2 class="reach__title">Call or text</h2>
      <p class="reach__number">${pretty}</p>
      <div class="reach__actions">
        <a class="reach__btn" href="${tel}">Call</a>
        <a class="reach__btn" href="sms:${raw}">Text</a>
      </div>
      <button class="reach__cancel" type="button">Cancel</button>`;
    document.body.appendChild(dialog);

    const close = () => dialog.close();
    dialog.querySelector('.reach__cancel').addEventListener('click', close);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    dialog.querySelectorAll('.reach__btn').forEach(a => a.addEventListener('click', close));

    phoneLinks.forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      dialog.showModal();
    }));
  }

  // ---- Booking click tracking ----
  // Booking itself happens on Salon Lofts (hair) and Mangomint (head spa).
  // Both are third-party, so the click is the last thing this site can
  // measure — a completed booking is only visible inside those systems.
  // Named rather than left to GA4's generic outbound click so it reads as a
  // number per page in Reports > Engagement > Events.
  const bookingLinks = document.querySelectorAll(
    'a[href*="salonlofts.com"], a[href*="booking.mangomint.com"]'
  );
  bookingLinks.forEach(a => {
    a.addEventListener('click', () => {
      const isHair = a.href.indexOf('salonlofts.com') !== -1;

      // Also count it on the private stats page's own counter. keepalive so
      // it survives the new tab opening; failures are swallowed, because a
      // counter must never get in the way of someone booking.
      try {
        // p= is for the function as currently deployed, which ignores c= and
        // would otherwise file a click with no path as a homepage view. The
        // updated function returns on c= before it ever reads p.
        const kind = isHair ? 'hair' : 'head_spa';
        const ping = 'https://us-central1-thl-3cdd0.cloudfunctions.net/recordVisit' +
                     '?c=' + kind + '&p=' + encodeURIComponent('/_click-' + kind.replace('_', '-'));
        if (window.fetch) {
          fetch(ping, { method: 'GET', mode: 'cors', keepalive: true, cache: 'no-store' })
            .catch(() => {});
        } else {
          new Image().src = ping;
        }
      } catch (e) { /* never block the booking */ }

      if (typeof window.gtag !== 'function') return;
      window.gtag('event', 'book_click', {
        booking_platform: isHair ? 'salon_lofts' : 'mangomint',
        booking_service:  isHair ? 'hair' : 'head_spa',
        source_page:      window.location.pathname.replace(/^\//, '') || 'index.html',
        link_text:        (a.textContent || '').trim().slice(0, 60),
        transport_type:   'beacon'
      });
    });
  });

  // ---- Scroll reveal ----
  const revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    revealEls.forEach(el => io.observe(el));
  }
});
