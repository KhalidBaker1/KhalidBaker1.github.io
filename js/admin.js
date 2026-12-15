/* =========================================================
   Khalid Baker – CMS (admin.html)
   Praat met de API op Vercel (/api/...). Het wachtwoord en de
   GitHub-sleutel staan veilig op de server, niet in de browser.
   ========================================================= */
(() => {
  'use strict';

  const PREVIEW_KEY = 'kb-cms-preview';
  const MAX_IMAGE_WIDTH = 1600;
  const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;
  // Reservelijst; normaal komt de lijst met iconen uit de repository (via /api/content)
  const DEFAULT_ICONS = [
    'bootstrap',
    'css3',
    'git',
    'github',
    'html5',
    'javascript',
    'laravel',
    'linux',
    'mysql',
    'nextjs',
    'php',
    'postgresql',
    'postman',
    'prisma',
    'shadcn-ui',
    'symfony',
    'tailwindcss',
    'typescript',
    'vim',
  ].map((name) => `img/icons/${name}.svg`);
  const MAX_ICON_SIZE = 256;
  const MAX_SVG_BYTES = 200 * 1024;

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const state = {
    data: null,
    savedJson: '',
    sha: '',
    tab: 'profile',
    busy: false,
    pending: new Map(), // pad → { blob, url } van nog te uploaden afbeeldingen
    previews: new Map(), // pad → object-URL, zodat net geüploade afbeeldingen zichtbaar blijven
    icons: DEFAULT_ICONS,
  };

  /* ---------------------------------------------------------
     API
     --------------------------------------------------------- */
  async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(`/api/${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error('Geen verbinding. Controleer je internet en probeer het opnieuw.');
    }

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      /* geen JSON */
    }

    if (!res.ok) {
      const error = new Error((data && data.error) || `Er ging iets mis (${res.status}).`);
      error.status = res.status;
      throw error;
    }
    return data;
  }

  /* ---------------------------------------------------------
     Kleine hulpjes
     --------------------------------------------------------- */
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([key, value]) => {
      if (value == null || value === false) return;
      if (key === 'class') el.className = value;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? '' : value);
    });
    children.flat().forEach((child) => {
      if (child == null || child === false) return;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return el;
  }

  // Nederlandse tekst van een (tweetalige) waarde
  const nl = (value) => (value && typeof value === 'object' ? value.nl || '' : value || '');

  const slug = (text) =>
    String(text || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'project';

  function toast(message, isError) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.toggle('toast-error', Boolean(isError));
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), isError ? 6000 : 3500);
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  const blobToBase64 = async (blob) => bytesToBase64(new Uint8Array(await blob.arrayBuffer()));

  const blobToDataUrl = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  /* ---------------------------------------------------------
     Status: zijn er niet-gepubliceerde wijzigingen?
     --------------------------------------------------------- */
  const isDirty = () => Boolean(state.data) && JSON.stringify(state.data) !== state.savedJson;

  function updateStatus() {
    const dirty = isDirty();
    const status = $('#saveStatus');
    status.classList.toggle('is-dirty', dirty);
    $('.save-text', status).textContent = state.busy
      ? 'Bezig met publiceren…'
      : dirty
        ? 'Niet-gepubliceerde wijzigingen'
        : 'Alles is gepubliceerd';
    $('#publishBtn').disabled = state.busy || !dirty;
    $('#discardBtn').disabled = state.busy || !dirty;
    $('#previewBtn').disabled = state.busy || !state.data;
  }

  /* ---------------------------------------------------------
     Formuliervelden
     --------------------------------------------------------- */
  function control(value, onChange, opts = {}) {
    const el = opts.multiline
      ? h('textarea', { rows: opts.rows || 3, placeholder: opts.placeholder })
      : h('input', {
          type: opts.type || 'text',
          placeholder: opts.placeholder,
          list: opts.list,
          spellcheck: opts.type === 'url' ? 'false' : null,
        });
    el.value = value == null ? '' : value;
    el.addEventListener('input', () => onChange(el.value));
    return el;
  }

  const hint = (text) => (text ? h('small', { class: 'field-hint' }, text) : null);

  function textField(label, obj, key, opts = {}) {
    return h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, label),
      control(
        obj[key],
        (value) => {
          obj[key] = value;
        },
        opts,
      ),
      hint(opts.hint),
    );
  }

  // Twee velden naast elkaar: NL en EN
  function biField(label, obj, key, opts = {}) {
    const read = (lang) => {
      const value = obj[key];
      if (value && typeof value === 'object') return value[lang] || '';
      return lang === 'nl' ? value || '' : '';
    };
    const write = (lang, text) => {
      if (!obj[key] || typeof obj[key] !== 'object') obj[key] = { nl: obj[key] || '', en: '' };
      obj[key][lang] = text;
    };
    const column = (lang) =>
      h(
        'label',
        { class: 'bi-col' },
        h('span', { class: 'lang-chip' }, lang.toUpperCase()),
        control(read(lang), (text) => write(lang, text), opts),
      );

    return h(
      'fieldset',
      { class: 'field' },
      h('legend', { class: 'field-label' }, label),
      h('div', { class: 'bi' }, column('nl'), column('en')),
      hint(opts.hint),
    );
  }

  // Tweetalige lijst, één regel per item
  function biLinesField(label, obj, key, hintText) {
    const read = (lang) => ((obj[key] && obj[key][lang]) || []).join('\n');
    const write = (lang, text) => {
      if (!obj[key] || typeof obj[key] !== 'object' || Array.isArray(obj[key])) obj[key] = { nl: [], en: [] };
      obj[key][lang] = text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
    };
    const column = (lang) =>
      h(
        'label',
        { class: 'bi-col' },
        h('span', { class: 'lang-chip' }, lang.toUpperCase()),
        control(read(lang), (text) => write(lang, text), { multiline: true, rows: 4 }),
      );

    return h(
      'fieldset',
      { class: 'field' },
      h('legend', { class: 'field-label' }, label),
      h('div', { class: 'bi' }, column('nl'), column('en')),
      hint(hintText),
    );
  }

  function tagsField(label, obj, key) {
    return h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, label),
      control(
        (obj[key] || []).join(', '),
        (text) => {
          obj[key] = text
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
        },
        { placeholder: 'Bijv. Laravel, TypeScript' },
      ),
      hint("Gescheiden door komma's."),
    );
  }

  function checkField(label, obj, key) {
    const input = h('input', { type: 'checkbox' });
    input.checked = Boolean(obj[key]);
    input.addEventListener('change', () => {
      obj[key] = input.checked;
    });
    return h('label', { class: 'check' }, input, h('span', null, label));
  }

  function selectField(label, obj, key, options) {
    const select = h(
      'select',
      null,
      options.map((o) => h('option', { value: o.value }, o.label)),
    );
    select.value = obj[key] || options[0].value;
    select.addEventListener('change', () => {
      obj[key] = select.value;
    });
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), select);
  }

  function setImage(img, src) {
    if (src) {
      img.src = src;
      img.hidden = false;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
    }
  }

  // Zet een gekozen bestand klaar voor upload bij de volgende keer publiceren
  function queueUpload(folder, baseName, prepared) {
    const name = `${slug(baseName)}-${Date.now().toString(36)}.${prepared.ext}`;
    const path = `img/${folder}/${name}`;
    state.pending.set(path, { name, folder, blob: prepared.blob, url: URL.createObjectURL(prepared.blob) });
    return path;
  }

  const previewSrc = (path) => {
    const pending = state.pending.get(path);
    return pending ? pending.url : state.previews.get(path) || path;
  };

  function iconField(obj) {
    const preview = h('img', { class: 'icon-preview', alt: '' });
    const warning = h(
      'small',
      { class: 'field-warning', hidden: true },
      'Dit icoon bestaat niet. Kies er een uit de lijst of upload er een.',
    );
    preview.addEventListener('load', () => {
      warning.hidden = true;
    });
    preview.addEventListener('error', () => {
      warning.hidden = !obj.icon;
    });

    const sync = () => {
      warning.hidden = true;
      setImage(preview, obj.icon ? previewSrc(obj.icon) : '');
    };
    const input = control(
      obj.icon,
      (value) => {
        obj.icon = value.trim();
        sync();
      },
      { list: 'iconList', placeholder: 'img/icons/naam.svg' },
    );
    input.setAttribute('aria-label', 'Icoon');

    const file = h('input', {
      type: 'file',
      accept: 'image/svg+xml,image/png,image/jpeg,image/webp,image/gif',
      class: 'visually-hidden',
    });
    file.addEventListener('change', async () => {
      const chosen = file.files && file.files[0];
      file.value = '';
      if (!chosen) return;
      try {
        const prepared = await prepareImage(chosen, {
          maxWidth: MAX_ICON_SIZE,
          keepTransparency: true,
          allowSvg: true,
        });
        const path = queueUpload('icons', obj.name || 'icoon', prepared);
        obj.icon = path;
        input.value = path;
        sync();
        updateStatus();
        toast('Icoon klaargezet. Het wordt geüpload zodra je op Publiceren klikt.');
      } catch (error) {
        toast(error.message, true);
      }
    });

    sync();
    return h(
      'div',
      { class: 'field' },
      h('span', { class: 'field-label' }, 'Icoon'),
      h(
        'div',
        { class: 'icon-row' },
        preview,
        input,
        h(
          'label',
          { class: 'btn btn-white btn-sm upload-btn', title: 'Eigen icoon uploaden' },
          h('i', { class: 'fas fa-upload' }),
          ' Upload',
          file,
        ),
      ),
      warning,
      hint('Kies uit de lijst, upload een eigen icoon (SVG of PNG), of laat leeg: dan verschijnt de eerste letter.'),
    );
  }

  function imageField(project) {
    const preview = h('img', { class: 'image-preview', alt: '' });
    const sync = () => setImage(preview, project.image ? previewSrc(project.image) : '');
    const pathInput = control(
      project.image,
      (value) => {
        project.image = value.trim();
        sync();
      },
      {
        placeholder: 'img/projects/naam.png',
      },
    );

    const file = h('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp,image/gif',
      class: 'visually-hidden',
    });
    file.addEventListener('change', async () => {
      const chosen = file.files && file.files[0];
      file.value = '';
      if (!chosen) return;
      try {
        const prepared = await prepareImage(chosen);
        const path = queueUpload('projects', nl(project.title) || 'project', prepared);
        project.image = path;
        pathInput.value = path;
        sync();
        updateStatus();
        toast('Afbeelding klaargezet. Hij wordt geüpload zodra je op Publiceren klikt.');
      } catch (error) {
        toast(error.message, true);
      }
    });

    sync();
    return h(
      'div',
      { class: 'field' },
      h('span', { class: 'field-label' }, 'Afbeelding'),
      h(
        'div',
        { class: 'image-row' },
        preview,
        h(
          'div',
          { class: 'image-controls' },
          pathInput,
          h(
            'label',
            { class: 'btn btn-white btn-sm upload-btn' },
            h('i', { class: 'fas fa-upload' }),
            ' Nieuwe afbeelding kiezen',
            file,
          ),
        ),
      ),
      hint("Grote foto's worden automatisch verkleind."),
    );
  }

  // Zelfde controle als op de server (api/_lib/cms.js): geen scripts, ingesloten pagina's of
  // verstopte tekens (&#...;) in een SVG
  const isSafeSvg = (text) =>
    /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE\s+svg[^>[]*>\s*)*<svg[\s>]/i.test(text) &&
    !/<script|<foreignObject|<iframe|<embed|<object|<!ENTITY|\bon[a-z]+\s*=|javascript:|&#|data:(?!image\/(png|jpe?g|gif|webp)[;,])/i.test(
      text,
    );

  // Maakt een afbeelding klaar voor upload: grote foto's worden verkleind
  async function prepareImage(file, { maxWidth = MAX_IMAGE_WIDTH, keepTransparency = false, allowSvg = false } = {}) {
    const types = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
    if (allowSvg) types['image/svg+xml'] = 'svg';
    if (!types[file.type]) {
      throw new Error(
        allowSvg ? 'Kies een SVG-, PNG-, JPG-, WebP- of GIF-bestand.' : 'Kies een PNG-, JPG-, WebP- of GIF-afbeelding.',
      );
    }

    if (file.type === 'image/svg+xml') {
      if (file.size > MAX_SVG_BYTES) throw new Error('Deze SVG is te groot (max. 200 KB).');
      if (!isSafeSvg(await file.text())) throw new Error('Deze SVG bevat scripts of is geen geldige SVG.');
      return { blob: file, ext: 'svg' };
    }
    if (file.type === 'image/gif') {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('Deze GIF is te groot (max. 3,5 MB).');
      return { blob: file, ext: 'gif' };
    }

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Deze afbeelding kan niet gelezen worden.'));
        image.src = url;
      });

      if (img.naturalWidth <= maxWidth && file.size <= 1.5 * 1024 * 1024) {
        return { blob: file, ext: types[file.type] };
      }

      const scale = Math.min(1, maxWidth / img.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!keepTransparency) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const [type, ext, quality] = keepTransparency ? ['image/png', 'png'] : ['image/jpeg', 'jpg', 0.85];
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
      if (!blob) throw new Error('Verkleinen van de afbeelding is mislukt.');
      return { blob, ext };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------------------------------------------------------
     Lijsten met inklapbare items (toevoegen, verplaatsen, verwijderen)
     --------------------------------------------------------- */
  function listEditor({ items, title, body, create, addLabel, addToTop = false }) {
    const wrap = h('div', { class: 'list' });
    const open = new WeakSet();
    const label = (item, i) => title(item, i) || '(nog zonder naam)';

    function draw() {
      const cards = items.map((item, i) => {
        const titleEl = h('span', { class: 'item-title' }, label(item, i));
        const action = (icon, text, fn, disabled) =>
          h(
            'button',
            {
              type: 'button',
              class: 'icon-btn',
              title: text,
              'aria-label': text,
              disabled,
              onclick: (event) => {
                event.preventDefault();
                event.stopPropagation();
                fn();
              },
            },
            h('i', { class: icon }),
          );

        const card = h(
          'details',
          { class: 'item', open: open.has(item) },
          h(
            'summary',
            null,
            h('span', { class: 'item-num' }, String(i + 1).padStart(2, '0')),
            titleEl,
            h(
              'span',
              { class: 'item-actions' },
              action('fas fa-arrow-up', 'Omhoog', () => move(i, -1), i === 0),
              action('fas fa-arrow-down', 'Omlaag', () => move(i, 1), i === items.length - 1),
              action('fas fa-trash-can', 'Verwijderen', () => remove(i)),
            ),
          ),
          h('div', { class: 'item-body' }, body(item, i)),
        );

        card.addEventListener('toggle', () => (card.open ? open.add(item) : open.delete(item)));
        card.addEventListener('input', () => {
          titleEl.textContent = label(item, i);
        });
        card.addEventListener('change', () => {
          titleEl.textContent = label(item, i);
        });
        return card;
      });

      const addButton = h(
        'button',
        { type: 'button', class: 'btn btn-white btn-sm add-btn', onclick: add },
        h('i', { class: 'fas fa-plus' }),
        ` ${addLabel}`,
      );
      wrap.replaceChildren(...cards, addButton);
    }

    function move(i, direction) {
      const j = i + direction;
      [items[i], items[j]] = [items[j], items[i]];
      draw();
      updateStatus();
    }

    function remove(i) {
      if (!window.confirm(`"${label(items[i], i)}" verwijderen?`)) return;
      items.splice(i, 1);
      draw();
      updateStatus();
    }

    function add() {
      const item = create();
      if (addToTop) items.unshift(item);
      else items.push(item);
      open.add(item);
      draw();
      updateStatus();
      const cards = $$(':scope > details.item', wrap);
      const card = addToTop ? cards[0] : cards[cards.length - 1];
      const first = card && $('input, textarea', card);
      if (first) first.focus();
    }

    draw();
    return wrap;
  }

  const panel = (title, description, ...children) =>
    h(
      'section',
      { class: 'panel' },
      h('h2', { class: 'panel-title' }, title),
      description ? h('p', { class: 'panel-desc' }, description) : null,
      ...children,
    );

  /* ---------------------------------------------------------
     Tabbladen
     --------------------------------------------------------- */
  function profileTab() {
    const d = state.data;
    const p = d.profile;
    const c = d.contact;
    return [
      panel(
        'Bovenaan de pagina',
        null,
        biField('Status (groene knop)', p, 'status'),
        biField('Ronde sticker', p, 'badge', { hint: 'Kort houden: ongeveer 45 tekens. Gebruik ✦ als scheiding.' }),
        biField('Introductie', p, 'subtitle', { multiline: true }),
      ),
      panel(
        'Over mij',
        null,
        biField('Openingszin', p, 'aboutLead', { multiline: true, rows: 2 }),
        biField('Alinea 1', p, 'aboutP1', { multiline: true, rows: 4 }),
        biField('Alinea 2', p, 'aboutP2', {
          multiline: true,
          rows: 4,
          hint: 'Zet **sterretjes** om een woord om het vetgedrukt te maken.',
        }),
      ),
      panel(
        'Kaartjes',
        'De blokken naast je verhaal.',
        biField('"Nu"-kaart: titel', p, 'nowTitle'),
        biField('"Nu"-kaart: tekst', p, 'nowText'),
        biField('Droom-kaart: tekst', p, 'dreamText'),
        biField('Werk-kaart: titel', p, 'workTitle'),
        biField('Werk-kaart: tekst', p, 'workText'),
      ),
      panel(
        'Nu aan het leren',
        'Het eerste item staat ook op de groene sticker bij je foto.',
        listEditor({
          items: d.learning,
          title: (x) => x.name,
          body: (x) => [textField('Naam', x, 'name'), iconField(x)],
          create: () => ({ name: '', icon: '' }),
          addLabel: 'Toevoegen',
        }),
      ),
      panel(
        'Contact',
        'Leeg laten verbergt de knop op de site.',
        textField('E-mail', c, 'email', { type: 'email' }),
        textField('Telefoon', c, 'phone', { type: 'tel' }),
        textField('LinkedIn-link', c, 'linkedin', { type: 'url', placeholder: 'https://www.linkedin.com/in/...' }),
        textField('GitHub-link', c, 'github', { type: 'url', placeholder: 'https://github.com/...' }),
      ),
    ];
  }

  function experienceTab() {
    return [
      panel(
        'Ervaring & opleiding',
        'Het bovenste item komt als eerste op de site. Nieuwe items komen bovenaan.',
        listEditor({
          items: state.data.experience,
          addToTop: true,
          title: (x) => [nl(x.title), x.org].filter(Boolean).join(' · '),
          body: (x) => [
            biField('Functie of opleiding', x, 'title'),
            textField('Bedrijf of school', x, 'org'),
            biField('Periode', x, 'period', { hint: 'Bijv. "sep 2026 – heden" en "Sep 2026 – present".' }),
            checkField('Hier werk of leer ik nu (toont een groen "Nu"-label)', x, 'current'),
            biField('Label (optioneel)', x, 'label', {
              hint: 'Bijv. "Opleiding". Alleen zichtbaar als "Nu" uit staat.',
            }),
            tagsField('Technologieën (optioneel)', x, 'tech'),
            biLinesField('Taken', x, 'bullets', 'Eén taak per regel.'),
            biField('Of een korte tekst', x, 'text', {
              multiline: true,
              hint: 'Wordt getoond als er geen taken zijn.',
            }),
          ],
          create: () => ({
            title: { nl: '', en: '' },
            org: '',
            period: { nl: '', en: '' },
            current: false,
            label: { nl: '', en: '' },
            tech: [],
            bullets: { nl: [], en: [] },
            text: { nl: '', en: '' },
          }),
          addLabel: 'Ervaring toevoegen',
        }),
      ),
    ];
  }

  function skillsTab() {
    return [
      panel(
        'Skills',
        'Groepen met tegels. Vink "Nieuw" aan voor dingen die je op dit moment leert.',
        listEditor({
          items: state.data.skills,
          title: (group) => nl(group.name),
          body: (group) => [
            biField('Naam van de groep', group, 'name'),
            h(
              'div',
              { class: 'sublist' },
              h('span', { class: 'field-label' }, 'Skills in deze groep'),
              listEditor({
                items: group.items,
                title: (s) => (s.name ? `${s.name}${s.isNew ? ' · nieuw' : ''}` : ''),
                body: (s) => [
                  textField('Naam', s, 'name'),
                  iconField(s),
                  checkField('Nieuw (krijgt een "Nieuw"-sticker)', s, 'isNew'),
                ],
                create: () => ({ name: '', icon: '', isNew: true }),
                addLabel: 'Skill toevoegen',
              }),
            ),
          ],
          create: () => ({ name: { nl: '', en: '' }, items: [] }),
          addLabel: 'Groep toevoegen',
        }),
      ),
    ];
  }

  function projectsTab() {
    return [
      panel(
        'Projecten',
        'Op de site in deze volgorde. "In ontwikkeling" wordt een brede kaart met strepen.',
        listEditor({
          items: state.data.projects,
          title: (p) => `${nl(p.title)}${p.soon ? ' · in ontwikkeling' : ''}`,
          body: (p) => [
            biField('Titel', p, 'title', { hint: 'Laat EN leeg als de naam in beide talen hetzelfde is.' }),
            selectField('Soort', p, 'category', [
              { value: 'web', label: 'Web app' },
              { value: 'game', label: 'Game' },
            ]),
            checkField('Nog in ontwikkeling (brede kaart zonder afbeelding en knop)', p, 'soon'),
            imageField(p),
            biField('Beschrijving', p, 'description', { multiline: true }),
            tagsField('Technologieën', p, 'tech'),
            selectField('Knop', p, 'linkType', [
              { value: 'code', label: 'Bekijk code (GitHub)' },
              { value: 'play', label: 'Speel nu' },
              { value: 'live', label: 'Bekijk live' },
              { value: 'none', label: 'Geen knop' },
            ]),
            textField('Link van de knop', p, 'link', { placeholder: 'https://github.com/... of projects/spel.html' }),
          ],
          create: () => ({
            title: '',
            category: 'web',
            soon: false,
            image: '',
            description: { nl: '', en: '' },
            tech: [],
            linkType: 'code',
            link: '',
          }),
          addLabel: 'Project toevoegen',
        }),
      ),
    ];
  }

  const TABS = { profile: profileTab, experience: experienceTab, skills: skillsTab, projects: projectsTab };

  function render() {
    $$('.admin-tab').forEach((tab) => {
      const active = tab.dataset.tab === state.tab;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    $('#editor').replaceChildren(...TABS[state.tab]());
    updateStatus();
  }

  /* ---------------------------------------------------------
     Laden, controleren, voorbeeld en publiceren
     --------------------------------------------------------- */
  function normalize(data) {
    const d = data && typeof data === 'object' ? data : {};
    d.profile = d.profile || {};
    d.contact = d.contact || {};
    ['learning', 'experience', 'skills', 'projects'].forEach((key) => {
      if (!Array.isArray(d[key])) d[key] = [];
    });
    d.skills.forEach((group) => {
      if (!Array.isArray(group.items)) group.items = [];
    });
    return d;
  }

  function fillIconList() {
    $('#iconList').replaceChildren(...state.icons.map((icon) => h('option', { value: icon })));
  }

  async function loadContent() {
    $('#editor').replaceChildren(
      h('p', { class: 'loading' }, h('i', { class: 'fas fa-spinner fa-spin' }), ' Inhoud laden…'),
    );
    const { data, sha, icons } = await api('content');
    state.icons = Array.isArray(icons) && icons.length ? icons : DEFAULT_ICONS;
    fillIconList();
    state.data = normalize(data);
    state.savedJson = JSON.stringify(state.data);
    state.sha = sha;
    state.pending.clear();
    render();
  }

  function validate() {
    const d = state.data;
    if (d.projects.some((p) => !nl(p.title).trim())) return ['projects', 'Elk project heeft een titel nodig.'];
    if (d.experience.some((x) => !nl(x.title).trim()))
      return ['experience', 'Elke ervaring heeft een functie of opleiding nodig.'];
    if (d.skills.some((g) => g.items.some((s) => !String(s.name || '').trim())))
      return ['skills', 'Elke skill heeft een naam nodig.'];
    if (d.learning.some((x) => !String(x.name || '').trim()))
      return ['profile', 'Elk item bij "Nu aan het leren" heeft een naam nodig.'];
    if (d.contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact.email))
      return ['profile', 'Het e-mailadres klopt niet.'];
    return null;
  }

  // Afbeeldingen die nog geüpload moeten worden én nog gebruikt worden
  function usedUploads() {
    const json = JSON.stringify(state.data);
    return Array.from(state.pending.entries()).filter(([path]) => json.includes(`"${path}"`));
  }

  async function publish() {
    if (state.busy || !isDirty()) return;
    const problem = validate();
    if (problem) {
      state.tab = problem[0];
      render();
      toast(problem[1], true);
      return;
    }

    state.busy = true;
    updateStatus();
    try {
      const uploads = usedUploads();
      const images = await Promise.all(
        uploads.map(async ([, file]) => ({
          name: file.name,
          folder: file.folder,
          base64: await blobToBase64(file.blob),
        })),
      );
      const size = images.reduce((sum, image) => sum + image.base64.length, 0);
      if (size > MAX_UPLOAD_BYTES * 1.37)
        throw new Error('De afbeeldingen zijn samen te groot. Publiceer ze in delen.');

      const result = await api('content', { method: 'POST', body: { data: state.data, sha: state.sha, images } });
      state.sha = result.sha;
      state.savedJson = JSON.stringify(state.data);
      uploads.forEach(([path, file]) => state.previews.set(path, file.url));
      const newIcons = uploads.map(([path]) => path).filter((path) => path.startsWith('img/icons/'));
      if (newIcons.length) {
        state.icons = Array.from(new Set([...state.icons, ...newIcons])).sort();
        fillIconList();
      }
      state.pending.clear();
      toast('Gepubliceerd! Binnen een minuut of twee staat het live op je site. 🎉');
    } catch (error) {
      if (error.status === 401)
        return showLogin('Je sessie is verlopen. Log opnieuw in; je wijzigingen zijn nog niet gepubliceerd.');
      toast(error.message, true);
    } finally {
      state.busy = false;
      updateStatus();
    }
    return undefined;
  }

  async function preview() {
    // Venster meteen openen (anders blokkeert de browser het als pop-up)
    const win = window.open('', '_blank');
    let json = JSON.stringify(state.data);

    // Nieuwe afbeeldingen meesturen als data-URL, zodat ze ook in het voorbeeld te zien zijn
    for (const [path, file] of usedUploads()) {
      json = json.split(`"${path}"`).join(`"${await blobToDataUrl(file.blob)}"`);
    }

    try {
      localStorage.setItem(PREVIEW_KEY, json);
    } catch (e) {
      try {
        localStorage.setItem(PREVIEW_KEY, JSON.stringify(state.data));
        toast('Voorbeeld zonder de nieuwe afbeeldingen (te groot om mee te sturen).');
      } catch (e2) {
        if (win) win.close();
        toast('Het voorbeeld kon niet worden geopend.', true);
        return;
      }
    }

    const url = new URL('index.html?preview=1', window.location.href).href;
    if (win) {
      win.opener = null;
      win.location.href = url;
    } else {
      window.location.href = url;
    }
  }

  async function discard() {
    if (!window.confirm('Alle niet-gepubliceerde wijzigingen weggooien?')) return;
    try {
      await loadContent();
      toast('Wijzigingen ongedaan gemaakt.');
    } catch (error) {
      toast(error.message, true);
    }
  }

  /* ---------------------------------------------------------
     Inloggen / uitloggen
     --------------------------------------------------------- */
  function showLogin(message, notice) {
    $('#appView').hidden = true;
    $('#loginView').hidden = false;
    const error = $('#loginError');
    error.textContent = message || '';
    error.hidden = !message;
    const noticeEl = $('#loginNotice');
    noticeEl.textContent = notice || '';
    noticeEl.hidden = !notice;
    $('#loginForm').hidden = Boolean(notice);
    if (!notice) $('#passwordInput').focus();
  }

  async function showApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    try {
      await loadContent();
    } catch (error) {
      if (error.status === 401) return showLogin('Log opnieuw in.');
      $('#editor').replaceChildren(h('p', { class: 'form-error' }, error.message));
    }
    return undefined;
  }

  async function onLogin(event) {
    event.preventDefault();
    const password = $('#passwordInput').value;
    if (!password) return showLogin('Vul je wachtwoord in.');

    const button = $('#loginBtn');
    button.disabled = true;
    try {
      await api('login', { method: 'POST', body: { password, remember: $('#rememberInput').checked } });
      $('#passwordInput').value = '';
      $('#loginError').hidden = true;
      await showApp();
    } catch (error) {
      showLogin(error.message);
      $('#passwordInput').select();
    } finally {
      button.disabled = false;
    }
    return undefined;
  }

  async function onLogout() {
    if (isDirty() && !window.confirm('Je hebt niet-gepubliceerde wijzigingen. Toch uitloggen?')) return;
    try {
      await api('logout', { method: 'POST' });
    } catch (e) {
      /* toch uitloggen in de browser */
    }
    state.data = null;
    state.savedJson = '';
    state.pending.clear();
    showLogin('');
  }

  async function start() {
    fillIconList();

    $('#loginForm').addEventListener('submit', onLogin);
    $('#logoutBtn').addEventListener('click', onLogout);
    $('#publishBtn').addEventListener('click', publish);
    $('#previewBtn').addEventListener('click', preview);
    $('#discardBtn').addEventListener('click', discard);
    $$('.admin-tab').forEach((tab) =>
      tab.addEventListener('click', () => {
        state.tab = tab.dataset.tab;
        render();
      }),
    );

    const editor = $('#editor');
    editor.addEventListener('input', updateStatus);
    editor.addEventListener('change', updateStatus);

    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && state.data) {
        event.preventDefault();
        publish();
      }
    });
    window.addEventListener('beforeunload', (event) => {
      if (isDirty()) {
        event.preventDefault();
        event.returnValue = '';
      }
    });

    try {
      const session = await api('session');
      if (!session.configured) return showLogin('', session.problem);
      if (session.authenticated) return showApp();
      return showLogin('');
    } catch (error) {
      if (error.status === 404 || error.status === 405) {
        return showLogin(
          '',
          'Het CMS werkt alleen op de Vercel-versie van je site (daar draait de server die je inlog controleert). Open /admin op je Vercel-adres.',
        );
      }
      return showLogin(error.message);
    }
  }

  start();
})();
