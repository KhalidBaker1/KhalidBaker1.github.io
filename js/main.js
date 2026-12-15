/* =========================================================
   Khalid Baker – Portfolio interacties & animaties
   De inhoud (projecten, ervaring, skills, teksten) komt uit
   data/content.js en is aan te passen via het CMS (admin.html).
   ========================================================= */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

  const storage = {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch (e) {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch (e) {
        /* genegeerd */
      }
    },
  };

  /* ---------------------------------------------------------
     Inhoud: uit data/content.js, of een CMS-voorbeeld
     --------------------------------------------------------- */
  const PREVIEW_KEY = 'kb-cms-preview';
  let DATA = window.SITE_CONTENT || null;
  let isPreview = false;

  if (new URLSearchParams(window.location.search).has('preview')) {
    try {
      const draft = JSON.parse(storage.get(PREVIEW_KEY) || 'null');
      if (draft && typeof draft === 'object') {
        DATA = draft;
        isPreview = true;
      }
    } catch (e) {
      /* geen geldig voorbeeld: gewone inhoud tonen */
    }
  }

  if (!DATA) console.warn('data/content.js is niet geladen: de inhoud kan niet getoond worden.');

  /* ---------------------------------------------------------
     Vertalingen van vaste teksten (Nederlands staat in de HTML)
     --------------------------------------------------------- */
  const EN = {
    'nav.about': 'About',
    'nav.experience': 'Experience',
    'nav.skills': 'Skills',
    'nav.projects': 'Projects',
    'nav.contact': 'Contact',
    'nav.cv': 'View CV',

    'hero.hello': "Hi, I'm",
    'hero.build': 'I build',
    'hero.cta1': 'View my work',
    'hero.cta2': 'My CV',
    'hero.caption': "that's me! :)",
    'hero.stickerNew': 'New:',

    'bands.text': 'Motivated ✺ Always on time ✺ Eager to learn ✺ Team player ✺ Structured ✺ ',

    'about.title1': 'About',
    'about.title2': 'me',
    'bento.now': 'Now',
    'bento.learning': 'Currently learning',
    'bento.dreamTitle': 'My dream',
    'bento.langs': 'Languages',
    'stats.projects': 'projects built',
    'stats.tech': 'tools & technologies',

    'exp.title1': 'My',
    'exp.title2': 'journey',

    'skills.title1': 'My',
    'skills.sub':
      'Everything with a <span class="new-sticker new-sticker-inline">New</span> sticker is what I\'m learning right now.',
    'skills.nl': 'Dutch',
    'skills.en': 'English',
    'skills.ar': 'Arabic',

    'projects.title1': "Things I've",
    'projects.title2': 'built',
    'projects.all': 'All',
    'projects.web': 'Web apps',
    'projects.more': 'More on GitHub',

    'contact.title': 'Let\'s build something <span class="outline">awesome</span>!',
    'contact.sub':
      'Looking for a motivated intern or junior developer, or just want to chat? Feel free to send me a message.',
    'contact.copy': 'Copy',
    'contact.download': 'Download CV',

    'footer.made': 'Built with ❤️ and lots of coffee',
  };

  const LABELS = {
    nl: {
      now: 'Nu',
      code: 'Bekijk code',
      play: 'Speel nu',
      live: 'Bekijk live',
      soon: 'In ontwikkeling',
      new: 'Nieuw',
      game: 'Game',
      web: 'Web app',
    },
    en: {
      now: 'Now',
      code: 'View code',
      play: 'Play now',
      live: 'View live',
      soon: 'In development',
      new: 'New',
      game: 'Game',
      web: 'Web app',
    },
  };

  const FLIP = {
    nl: ['websites', 'web-apps', "API's", 'dashboards', 'games'],
    en: ['websites', 'web apps', 'APIs', 'dashboards', 'games'],
  };

  const UI = {
    nl: {
      copied: 'E-mailadres gekopieerd! 📋',
      copyFail: 'Kopiëren lukte niet, selecteer het adres handmatig.',
      menuOpen: 'Menu openen',
      menuClose: 'Menu sluiten',
    },
    en: {
      copied: 'Email address copied! 📋',
      copyFail: 'Copy failed, please select the address manually.',
      menuOpen: 'Open menu',
      menuClose: 'Close menu',
    },
  };

  let lang = 'nl';
  let currentFilter = 'all';
  const originals = new Map();

  /* ---------------------------------------------------------
     Hulpjes om inhoud veilig in HTML te zetten
     --------------------------------------------------------- */
  const esc = (value) =>
    String(value == null ? '' : value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );

  // **tekst** wordt vetgedrukt; al het andere blijft gewone tekst
  const rich = (value) => esc(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  // Tweetalige waarde ({ nl, en }) of gewone tekst
  const t = (value) => {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    return value[lang] || value.nl || '';
  };

  const tList = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    const list = (value[lang] && value[lang].length ? value[lang] : value.nl) || [];
    return list.filter(Boolean);
  };

  // Alleen http(s), mailto, tel, paden binnen de site en (voor afbeeldingen in het CMS-voorbeeld) data-URL's
  function safeUrl(url, { image = false } = {}) {
    // Browsers negeren tabs/enters in URLs ("java\tscript:"), dus die eerst weghalen
    const u = Array.from(String(url || ''))
      .filter((ch) => ch > '\u001F' && ch !== '\u007F')
      .join('')
      .trim();
    if (!u) return '';
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    if (image && /^data:image\//i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
    return u;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const unique = (list) => Array.from(new Set(list));

  const L = () => LABELS[lang];

  // Bestaat een icoon niet (meer)? Toon dan de eerste letter, of niets, in plaats van een kapot plaatje
  function handleBrokenIcons(container) {
    $$('img', container).forEach((img) => {
      const fallback = () => {
        if (!img.dataset.letter) return img.remove();
        const letter = document.createElement('span');
        letter.className = 'tile-letter';
        letter.setAttribute('aria-hidden', 'true');
        letter.textContent = img.dataset.letter;
        return img.replaceWith(letter);
      };
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) fallback();
      else img.addEventListener('error', fallback, { once: true });
    });
  }

  const iconImg = (src) => {
    const url = safeUrl(src, { image: true });
    return url ? `<img src="${esc(url)}" alt="" loading="lazy">` : '';
  };

  const techTags = (tech) => {
    const list = (tech || []).filter(Boolean);
    return list.length ? `<div class="tags">${list.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '';
  };

  /* ---------------------------------------------------------
     Secties opbouwen uit de inhoud
     --------------------------------------------------------- */
  function jobHtml(job, i) {
    let tag = '';
    if (job.current)
      tag = `<span class="tag tag-live"><span class="pulse-dot pulse-dark"></span> ${esc(L().now)}</span>`;
    else if (t(job.label)) tag = `<span class="tag">${esc(t(job.label))}</span>`;

    const bullets = tList(job.bullets);
    const details = bullets.length
      ? `<ul class="job-list">${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
      : `<p class="job-text">${esc(t(job.text))}</p>`;

    return `
      <article class="job" data-reveal>
        <div class="job-meta">
          <span class="job-num">${pad(i + 1)}</span>
          <span class="job-date">${esc(t(job.period))}</span>
          ${tag}
        </div>
        <div class="job-main">
          <h3 class="job-title">${esc(t(job.title))}</h3>
          <p class="job-org">${esc(job.org)}</p>
          ${techTags(job.tech)}
        </div>
        ${details}
      </article>`;
  }

  function skillRowHtml(category) {
    const items = (category.items || []).filter((s) => s && s.name);
    const tiles = items
      .map((s, i) => {
        const iconUrl = safeUrl(s.icon, { image: true });
        const icon = iconUrl
          ? `<img src="${esc(iconUrl)}" alt="" loading="lazy" data-letter="${esc(s.name.charAt(0))}">`
          : `<span class="tile-letter" aria-hidden="true">${esc(s.name.charAt(0))}</span>`;
        const sticker = s.isNew ? `<em class="new-sticker">${esc(L().new)}</em>` : '';
        return `<li class="tile${s.isNew ? ' is-new' : ''}" style="--ti:${i}">${icon}<span>${esc(s.name)}</span>${sticker}</li>`;
      })
      .join('');

    return `
      <div class="skill-row" data-reveal>
        <h3 class="skill-cat">${esc(t(category.name))}</h3>
        <ul class="tiles">${tiles}</ul>
      </div>`;
  }

  function projectLink(p) {
    const url = safeUrl(p.link);
    if (!url || p.linkType === 'none') return '';
    const target = /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';
    if (p.linkType === 'code') {
      return `<a href="${esc(url)}"${target} class="btn btn-white btn-sm"><i class="fab fa-github"></i> ${esc(L().code)}</a>`;
    }
    if (p.linkType === 'play') {
      return `<a href="${esc(url)}"${target} class="btn btn-green btn-sm"><i class="fas fa-play"></i> ${esc(L().play)}</a>`;
    }
    return `<a href="${esc(url)}"${target} class="btn btn-green btn-sm"><i class="fas fa-arrow-up-right-from-square"></i> ${esc(L().live)}</a>`;
  }

  function projectHtml(p, i) {
    const category = p.category === 'game' ? 'game' : 'web';
    const title = esc(t(p.title));
    const desc = esc(t(p.description));

    if (p.soon) {
      return `
        <article class="project project-soon" data-category="${category}" data-reveal>
          <div class="soon-stripes" aria-hidden="true"></div>
          <div class="project-info">
            <div class="project-top"><span class="project-num">${pad(i + 1)}</span><span class="tag tag-live"><span class="pulse-dot pulse-dark"></span> ${esc(L().soon)}</span></div>
            <h3 class="project-title">${title}</h3>
            <p class="project-desc">${desc}</p>
            ${techTags(p.tech)}
          </div>
        </article>`;
    }

    const image = safeUrl(p.image, { image: true });
    const thumb = image
      ? `<div class="project-thumb"><img src="${esc(image)}" alt="${title}" loading="lazy"></div>`
      : `<div class="project-thumb project-thumb-empty" aria-hidden="true"><span>${title}</span></div>`;

    return `
      <article class="project" data-category="${category}" data-reveal style="--d:${i % 2}">
        ${thumb}
        <div class="project-info">
          <div class="project-top"><span class="project-num">${pad(i + 1)}</span><span class="tag">${esc(L()[category])}</span></div>
          <h3 class="project-title">${title}</h3>
          <p class="project-desc">${desc}</p>
          ${techTags(p.tech)}
          ${projectLink(p)}
        </div>
      </article>`;
  }

  function applyContact(contact) {
    const c = contact || {};
    const hrefs = {
      email: c.email ? 'mailto:' + c.email : '',
      phone: c.phone ? 'tel:' + String(c.phone).replace(/[^\d+]/g, '') : '',
      linkedin: safeUrl(c.linkedin),
      github: safeUrl(c.github),
    };
    const texts = { email: c.email || '', phone: c.phone || '' };

    $$('[data-contact]').forEach((el) => {
      const key = el.dataset.contact;
      if (!hrefs[key]) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.href = hrefs[key];
      const textEl = el.hasAttribute('data-contact-text') ? el : $('[data-contact-text]', el);
      if (textEl && texts[key]) textEl.textContent = texts[key];
    });

    const copy = $('#copyEmail');
    if (copy) {
      copy.dataset.email = c.email || '';
      copy.hidden = !c.email;
    }
  }

  function renderContent(instant) {
    if (!DATA) return;
    const profile = DATA.profile || {};

    $$('[data-c]').forEach((el) => {
      el.textContent = t(profile[el.dataset.c]);
    });
    $$('[data-c-html]').forEach((el) => {
      el.innerHTML = rich(t(profile[el.dataset.cHtml]));
    });

    // "Nu aan het leren" + sticker in de hero
    const learning = (DATA.learning || []).filter((x) => x && x.name);
    $('#learningList').innerHTML = learning.map((x) => `<li>${iconImg(x.icon)}${esc(x.name)}</li>`).join('');
    handleBrokenIcons($('#learningList'));
    $('#stickerNew').hidden = !learning.length;
    $('#stickerSkill').textContent = learning.length ? learning[0].name : '';

    // Groene band met alle skills
    const skills = DATA.skills || [];
    const names = unique(skills.flatMap((c) => (c.items || []).map((s) => s && s.name)).filter(Boolean));
    if (names.length) {
      const repeat = Math.max(1, Math.ceil(16 / names.length));
      const line = Array(repeat).fill(names.join(' ✦ ')).join(' ✦ ') + ' ✦ ';
      $('#bandSkills').innerHTML = `<span>${esc(line)}</span><span>${esc(line)}</span>`;
    }

    // Tellers
    const projects = DATA.projects || [];
    const counts = { projects: projects.filter((p) => !p.soon).length, skills: names.length };
    $$('.counter[data-count]').forEach((el) => {
      el.dataset.target = counts[el.dataset.count] || 0;
      if (instant) el.textContent = el.dataset.target;
    });

    $('#jobsList').innerHTML = (DATA.experience || []).map(jobHtml).join('');
    $('#skillRows').innerHTML = skills.map(skillRowHtml).join('');
    handleBrokenIcons($('#skillRows'));
    $('#projectsGrid').innerHTML = projects.map(projectHtml).join('');
    applyFilter(currentFilter, false);

    applyContact(DATA.contact);

    // Na een taalwissel meteen tonen, zonder opnieuw in te faden
    if (instant)
      $$('#jobsList [data-reveal], #skillRows [data-reveal], #projectsGrid [data-reveal]').forEach((el) =>
        el.classList.add('revealed'),
      );
  }

  function translateStatic() {
    $$('[data-i18n]').forEach((el) => {
      if (!originals.has(el)) originals.set(el, el.textContent);
      const value = EN[el.dataset.i18n];
      el.textContent = lang === 'en' && value ? value : originals.get(el);
    });

    $$('[data-i18n-html]').forEach((el) => {
      if (!originals.has(el)) originals.set(el, el.innerHTML);
      const value = EN[el.dataset.i18nHtml];
      el.innerHTML = lang === 'en' && value ? value : originals.get(el);
    });

    const toggle = $('#navToggle');
    if (toggle) {
      const open = $('#nav').classList.contains('nav-open');
      toggle.setAttribute('aria-label', open ? UI[lang].menuClose : UI[lang].menuOpen);
    }
  }

  function applyLang(next) {
    lang = next === 'en' ? 'en' : 'nl';
    root.lang = lang;
    storage.set('lang', lang);
    translateStatic();
    renderContent(true);
    flipper.restart();
  }

  /* ---------------------------------------------------------
     Naam in de hero: letters één voor één omhoog laten komen
     --------------------------------------------------------- */
  function splitChars() {
    $$('.split').forEach((el) => {
      const chars = Array.from(el.textContent);
      el.textContent = '';
      chars.forEach((ch, i) => {
        const span = document.createElement('span');
        span.className = 'char';
        span.style.setProperty('--ci', i);
        span.textContent = ch;
        el.appendChild(span);
      });
    });
  }

  /* ---------------------------------------------------------
     "Ik bouw [woord]" – wisselend woord in het groene blok
     --------------------------------------------------------- */
  const flipper = (() => {
    const word = $('#flipWord');
    if (!word) return { restart() {}, fit() {} };
    const box = word.parentElement;
    let words = FLIP.nl;
    let index = 0;
    let timer = null;

    function fit() {
      const cs = getComputedStyle(box);
      const extra =
        parseFloat(cs.paddingLeft) +
        parseFloat(cs.paddingRight) +
        parseFloat(cs.borderLeftWidth) +
        parseFloat(cs.borderRightWidth);
      box.style.width = Math.ceil(word.offsetWidth + extra) + 'px';
    }

    function show(next) {
      word.classList.add('out');
      setTimeout(() => {
        word.textContent = next;
        word.classList.remove('out');
        word.classList.add('in');
        fit();
        void word.offsetWidth; // start de animatie opnieuw
        word.classList.remove('in');
      }, 300);
    }

    function tick() {
      index = (index + 1) % words.length;
      show(words[index]);
      timer = setTimeout(tick, 2400);
    }

    function restart() {
      clearTimeout(timer);
      words = FLIP[lang];
      index = 0;
      word.textContent = words[0];
      fit();
      if (!reduceMotion) timer = setTimeout(tick, 2600);
    }

    return { restart, fit };
  })();

  /* ---------------------------------------------------------
     Navigatie: mobiel menu, verbergen bij omlaag scrollen, actieve link
     --------------------------------------------------------- */
  function navigation() {
    const nav = $('#nav');
    const toggle = $('#navToggle');
    const links = $$('.nav-link');

    const setOpen = (open) => {
      nav.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? UI[lang].menuClose : UI[lang].menuOpen);
      if (open) nav.classList.remove('nav-hidden');
    };

    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('nav-open')));
    $$('#navLinks a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
    document.addEventListener('click', (e) => {
      if (!nav.contains(e.target)) setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 880) setOpen(false);
    });

    if ('IntersectionObserver' in window) {
      const band = { rootMargin: '-45% 0px -50% 0px' };
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = '#' + entry.target.id;
          links.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === id));
        });
      }, band);
      links
        .map((link) => $(link.getAttribute('href')))
        .filter(Boolean)
        .forEach((s) => observer.observe(s));

      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) links.forEach((l) => l.classList.remove('active'));
      }, band).observe($('#home'));
    }
  }

  /* ---------------------------------------------------------
     Scroll: voortgangsbalk + nav verbergen/tonen
     --------------------------------------------------------- */
  function scrollEffects() {
    const nav = $('#nav');
    let lastY = window.scrollY;
    let ticking = false;

    function update() {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      root.style.setProperty('--progress', max > 0 ? clamp(y / max, 0, 1).toFixed(4) : 0);

      if (!nav.classList.contains('nav-open')) {
        if (y > lastY + 4 && y > 320) nav.classList.add('nav-hidden');
        else if (y < lastY - 4 || y <= 320) nav.classList.remove('nav-hidden');
      }
      lastY = y;
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true },
    );
    window.addEventListener('resize', update);
    update();
  }

  /* ---------------------------------------------------------
     Elementen laten verschijnen tijdens het scrollen
     --------------------------------------------------------- */
  function reveals() {
    const items = $$('[data-reveal]');
    if (!('IntersectionObserver' in window) || reduceMotion) {
      items.forEach((el) => el.classList.add('revealed'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    items.forEach((el) => observer.observe(el));
  }

  /* ---------------------------------------------------------
     Tellers
     --------------------------------------------------------- */
  function counters() {
    const els = $$('.counter');
    const run = (el) => {
      const target = Number(el.dataset.target) || 0;
      if (reduceMotion) {
        el.textContent = target;
        return;
      }
      const duration = 1500;
      const start = performance.now();
      const tick = (now) => {
        const p = clamp((now - start) / duration, 0, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    if (!('IntersectionObserver' in window)) {
      els.forEach(run);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            run(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.6 },
    );
    els.forEach((el) => observer.observe(el));
  }

  /* ---------------------------------------------------------
     Groene cursor-stip die groter wordt boven klikbare dingen
     --------------------------------------------------------- */
  function cursorDot() {
    if (!finePointer || reduceMotion) return;
    const dot = $('.cursor-dot');
    let x = 0;
    let y = 0;
    let queued = false;

    window.addEventListener(
      'pointermove',
      (e) => {
        x = e.clientX;
        y = e.clientY;
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          dot.style.setProperty('--cx', x + 'px');
          dot.style.setProperty('--cy', y + 'px');
          dot.classList.add('is-active');
          queued = false;
        });
      },
      { passive: true },
    );

    document.addEventListener('pointerover', (e) => {
      dot.classList.toggle('is-hover', Boolean(e.target.closest('a, button, .tile, .chips li')));
    });
    document.documentElement.addEventListener('pointerleave', () => dot.classList.remove('is-active'));
  }

  /* ---------------------------------------------------------
     Projecten filteren
     --------------------------------------------------------- */
  function applyFilter(filter, animate) {
    $$('#projectsGrid .project').forEach((card) => {
      const show = filter === 'all' || card.dataset.category === filter;
      card.classList.toggle('is-hidden', !show);
      card.classList.remove('pop');
      if (show && animate) {
        card.classList.add('revealed');
        void card.offsetWidth; // start de animatie opnieuw
        card.classList.add('pop');
      }
    });
  }

  function projectFilter() {
    const buttons = $$('.filter-btn');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        applyFilter(currentFilter, true);
      });
    });
  }

  /* ---------------------------------------------------------
     E-mail kopiëren + melding
     --------------------------------------------------------- */
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function copyEmail() {
    const btn = $('#copyEmail');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const email = btn.dataset.email;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(email);
        } else {
          const area = document.createElement('textarea');
          area.value = email;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          const ok = document.execCommand('copy');
          area.remove();
          if (!ok) throw new Error('copy failed');
        }
        toast(UI[lang].copied);
        const icon = $('i', btn);
        icon.className = 'fas fa-check';
        setTimeout(() => {
          icon.className = 'far fa-copy';
        }, 2000);
      } catch (e) {
        toast(UI[lang].copyFail);
      }
    });
  }

  /* ---------------------------------------------------------
     Balk bovenaan tijdens een CMS-voorbeeld
     --------------------------------------------------------- */
  function previewBanner() {
    if (!isPreview) return;
    const bar = document.createElement('div');
    bar.className = 'preview-bar';
    bar.innerHTML =
      '<span><i class="fas fa-eye"></i> Voorbeeld: niet-gepubliceerde wijzigingen uit het CMS</span><a href="index.html">Bekijk de echte site</a>';
    document.body.appendChild(bar);
  }

  /* ---------------------------------------------------------
     Start
     --------------------------------------------------------- */
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  if (storage.get('lang') === 'en') lang = 'en';
  root.lang = lang;

  translateStatic();
  splitChars();
  renderContent(false);
  navigation();
  scrollEffects();
  reveals();
  counters();
  cursorDot();
  projectFilter();
  copyEmail();
  previewBanner();

  $('#langToggle').addEventListener('click', () => applyLang(lang === 'nl' ? 'en' : 'nl'));
  flipper.restart();

  // Breedte van het groene woord-blok opnieuw meten zodra de fonts geladen zijn
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(flipper.fit);
  window.addEventListener('resize', flipper.fit);
})();
