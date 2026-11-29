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
    const skipBtn  = landing.querySelector('.landing__skip');
    const soundBtn = landing.querySelector('.landing__sound');

    let muted = localStorage.getItem('thl-muted') === '1';
    const paintSound = () => soundBtn && soundBtn.classList.toggle('is-muted', muted);
    paintSound();

    let hasPlayed = false;

    function play(el, vol) {
      if (muted || !el) return;
      try {
        el.currentTime = 0;
        el.volume = vol;
        el.play().then(() => {
                   hasPlayed = true;
                   landing.classList.add('has-sounded');   // retire the "tap for sound" cue
                 })
                 .catch(() => {});   // blocked before any gesture — expected, not an error
      } catch (err) {}
    }

    // Browsers refuse audio until the visitor has interacted with the page,
    // so arm the chime to fire on their very first tap or click anywhere -
    // Enter, Skip, the page itself. Runs at most once, and never if they
    // have deliberately muted.
    // The intro reveal finishes at ~3.5s; from then on hold the control
    // visible with a plain opacity so it can be toggled instantly.
    setTimeout(() => landing.classList.add('sound-ready'), 3600);

    // Hide the sound control once the landing has been scrolled past.
    function watchScroll() {
      const onScroll = () => {
        const past = window.scrollY > landing.offsetHeight - 160;
        landing.classList.toggle('is-past', past);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
    watchScroll();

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

    if (soundBtn) {
      soundBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        // If the chime has not actually been heard yet, the first tap means
        // "I want sound", never "mute it" — otherwise someone who heard
        // nothing because the browser blocked autoplay taps the speaker
        // hoping for sound and silences it instead, for good.
        muted = hasPlayed ? !muted : false;
        landing.classList.add('has-sounded');   // they have found the control; stop nudging
        localStorage.setItem('thl-muted', muted ? '1' : '0');
        paintSound();
        if (!muted) play(sig, 0.75);
      });
    }

    const alreadySeen  = sessionStorage.getItem('thl-intro-seen');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (alreadySeen || reduceMotion) {
      skip();   // returning visitors, or anyone who's asked for less motion, see it settled
    } else {
      play(sig, 0.75);                       // try straight away; usually blocked
      armFirstGesture();                     // ...so it also fires on their first tap
      landing.classList.add('is-started');   // the visual reveal always plays, regardless of audio
    }

    if (skipBtn) skipBtn.addEventListener('click', skip);

    sessionStorage.setItem('thl-intro-seen', '1');
  }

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
