/* ==========================================================================
   Tests voor de kern: placeholders, zoeken, controles op adressen en paden,
   inhoud laden, rechten, het soortenregister, de verzoeken naar Supabase
   (fetch nagebootst), de werkversies, het gereedschap van Beheer en het
   inlezen van het Copilot-gebruik (met een verzonnen bestand uit
   fixture-copilot.js), de route van een idee per discipline, Mijn gegevens,
   het seizoenskompas, de promptbouwer, het verbetervoorstel bij een prompt en
   de AI-brevetten (miles, plafonds, checkrides, royalty's, onderaan beginnen), de tijdwinst, de Kickstart en de
   termijnen van de beloftes van het AI-team.
   Draait in de browser (tests/index.html), zonder build of npm.
   ========================================================================== */
(function (ns) {
  'use strict';

  const results = [];
  let group = '';

  /* ---- Klein testraamwerk ---------------------------------------------------------- */
  const describe = (name) => {
    group = name;
  };

  async function test(name, run) {
    try {
      await run();
      results.push({ group, name, ok: true });
    } catch (error) {
      results.push({ group, name, ok: false, message: error && error.message ? error.message : String(error) });
    }
  }

  const show = (value) => JSON.stringify(value);

  function equal(actual, expected, what) {
    if (show(actual) !== show(expected)) throw new Error(`${what ? what + ': ' : ''}${show(actual)}, verwacht ${show(expected)}`);
  }

  function ok(value, what) {
    if (!value) throw new Error((what || 'verwacht waar') + `: ${show(value)}`);
  }

  /** fetch nabootsen: ieder verzoek wordt bewaard, het antwoord komt uit de lijst (of 200 []). */
  function fakeFetch(replies) {
    const calls = [];
    const real = window.fetch;
    window.fetch = async (url, init) => {
      calls.push({ url: String(url), init: init || {} });
      const next = replies.shift();
      if (next instanceof Error) throw next;
      const [status, body] = next || [200, []];
      return new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    };
    return { calls, restore: () => { window.fetch = real; } };
  }

  async function run() {
    // De tests gaan uit van het Nederlands, ook als in deze browser English gekozen is (js/i18n.js)
    if (ns.i18n) ns.i18n.use('nl');

    /* ---- taal ---- */
    describe('Taal: Nederlands en Engels (js/i18n.js, js/i18n-en.js)');
    await test('vertalen: vaste teksten, patronen met een getal of naam, en Nederlands als er geen vertaling is', () => {
      const I = ns.i18n;
      try {
        I.use('en');
        equal([I.t('Kopieer prompt'), I.t('Mijn logboek'), I.t('Dit staat nergens')], ['Copy prompt', 'My logbook', 'Dit staat nergens']);
        equal([I.t('Dag 3 van 14'), I.t('Ja, ±20 min'), I.t('Voor managers en partners'), I.t('Usecase · Planning en interimcontroles')], ['Day 3 of 14', 'Yes, ±20 min', 'For managers and partners', 'Use case · Planning and interim audits']);
        equal(I.t('Hallo {naam}', { naam: 'Sanne' }), 'Hallo Sanne', 'invullen werkt ook zonder vertaling');
        equal(I.locale(), 'en-GB');
        I.use('nl');
        equal([I.t('Kopieer prompt'), I.t('Hallo {naam}', { naam: 'Sanne' }), I.locale()], ['Kopieer prompt', 'Hallo Sanne', 'nl-NL'], 'in het Nederlands verandert er niets');
      } finally {
        I.use('nl');
      }
    });
    await test('de pagina vertalen: tekst en aria-label wel, prompts, code, invoer en translate="no" niet', () => {
      const I = ns.i18n;
      const box = document.createElement('div');
      box.innerHTML = '<p> Sluiten </p><button aria-label="Zoeken" title="Mijn logboek">Annuleren</button><pre>Sluiten</pre><code>Sluiten</code><span translate="no">Sluiten</span><textarea placeholder="Zoeken">Sluiten</textarea><input placeholder="Zoeken">';
      try {
        I.use('en');
        I.translateTree(box);
        const [p, button, pre, code, span, textarea, input] = box.children;
        equal([p.textContent, button.textContent, button.getAttribute('aria-label'), button.getAttribute('title')], [' Close ', 'Cancel', 'Search', 'My logbook'], 'tekst (met de spaties eromheen) en attributen');
        equal([pre.textContent, code.textContent, span.textContent, textarea.value], ['Sluiten', 'Sluiten', 'Sluiten', 'Sluiten'], 'prompts, code, translate="no" en wat je typt blijven');
        equal([textarea.getAttribute('placeholder'), input.getAttribute('placeholder')], ['Search', 'Search'], 'een placeholder wel');
      } finally {
        I.use('nl');
      }
    });
    await test('Mag dit?: iedere uitkomst heeft een Engelse vertaling, voor iedere soort tool', () => {
      const C = ns.check;
      const tools = [
        { title: 'Testtool A', kind: 'Microsoft-standaard', status: 'Beschikbaar' },
        { title: 'Testtool B', kind: 'Eigen agent', status: 'Pilot', web: true },
        { title: 'Testtool C', kind: 'Eigen agent', status: 'Beschikbaar' },
        { title: 'Testtool D', kind: 'Extern product', status: 'In ontwikkeling' },
        { title: 'Testtool E', kind: 'Extern product', status: 'Beschikbaar', dataLevel: 'hoog' },
        { title: 'Testtool F', kind: 'Onbekend', status: 'Beschikbaar' },
        { title: 'Testtool G', kind: 'Microsoft-standaard', status: 'Gestopt', stopped: true },
        { title: 'Testtool H', kind: 'Eigen agent', status: 'Testfase', dataLevel: 'vertrouwelijk' },
        C.OTHER
      ];
      const texts = new Set();
      const walk = (value) => {
        if (typeof value === 'string') { if (/\s/.test(value.trim())) texts.add(value.trim()); } else if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') Object.values(value).forEach(walk);
      };
      tools.forEach((tool) => C.DATA.forEach((data) => (C.DESTINATIONS || []).map((d) => d.id).concat([undefined]).forEach((destination) => walk(C.verdict(tool, data.id, destination)))));
      equal(Array.from(texts).filter((text) => ns.i18n.lookup(text) == null), [], 'zonder vertaling');
    });
    await test('vertaallijst: geen sleutels met spaties eromheen, en elk patroon is een geldig paar', () => {
      const keys = Object.keys(ns.i18nEn.words);
      equal(keys.filter((key) => key !== key.trim()), [], 'sleutels zonder spaties eromheen (zo wordt er gezocht)');
      ok(keys.length > 300, 'een flinke lijst: ' + keys.length);
      ok(ns.i18nEn.patterns.every(([pattern, out]) => pattern instanceof RegExp && (typeof out === 'string' || typeof out === 'function')), 'patronen: [RegExp, tekst of functie]');
    });

    /* ---- Engelse versie van de inhoud ---- */
    describe('Inhoud in het Engels (js/content-en.js, js/admin-english.js)');
    const usecaseNl = {
      id: 'risico', title: 'Risico\'s in kaart', phase: 'planning', video: 'assets/videos/a.mp4', steps: ['Open de jaarrekening', 'Plak de prompt'],
      prompts: [{ label: 'Stap 1', text: 'Maak een risicotabel voor [KLANTNAAM].' }, { label: 'Stap 2', text: 'Vat samen voor [NAAM].' }]
    };
    const usecaseEn = { title: 'Mapping the risks', steps: ['Open the financial statements'], prompts: [{}, { text: 'Summarise for [NAME].' }], video: 'evil.mp4' };
    await test('apply: Engels over het Nederlands, onderdelen op volgorde, plaatjes en links uit het Nederlands', () => {
      const E = ns.contentEn;
      const out = E.apply('usecase', Object.assign({}, usecaseNl, { en: usecaseEn }));
      equal([out.title, out.phase, out.video], ['Mapping the risks', 'planning', 'assets/videos/a.mp4'], 'titel vertaald, fase en video uit het Nederlands');
      equal(out.steps, ['Open the financial statements'], 'een lijst met regels: de Engelse lijst');
      equal(out.prompts, [{ label: 'Stap 1', text: 'Maak een risicotabel voor [KLANTNAAM].' }, { label: 'Stap 2', text: 'Summarise for [NAME].' }], 'het tweede Engelse onderdeel hoort bij het tweede Nederlandse');
      ok(!out._dutchOnly, 'vertaald');
      equal(E.apply('usecase', usecaseNl)._dutchOnly, true, 'zonder Engelse versie: Dutch only');
      equal(E.apply('usecase', Object.assign({}, usecaseNl, { en: { title: '  ' } }))._dutchOnly, true, 'een lege Engelse versie telt niet');
    });
    await test('trainingen worden niet vertaald: de taal staat erbij ("In Dutch" of "In het Engels")', () => {
      const E = ns.contentEn;
      const nl = { id: 't', title: 'Copilot voor managers', actions: [{ title: 'Stel je instructies in' }], en: { title: 'Copilot for managers' } };
      const out = E.apply('training', nl);
      equal([out.title, out.actions[0].title, out._dutchOnly], ['Copilot voor managers', 'Stel je instructies in', undefined], 'ook met een (oude) Engelse versie: gewoon zoals hij is');
      ok(!E.SPEC.training, 'geen Engelse versie in Beheer');
      const C = ns.content;
      try {
        C.load({ phase: [], usecase: [], prompt: [], tip: [], agent: [], setting: {}, training: [
          { id: 'nl', title: 'Nederlands', date: '2026-10-01' },
          { id: 'en', title: 'In English', date: '2026-10-02', language: 'en' }
        ] });
        const [dutch, english] = [C.trainingById.get('nl'), C.trainingById.get('en')];
        equal([dutch.language, english.language], ['nl', 'en']);
        const badge = (training) => (ns.ui.languageBadge(training) || {}).textContent || '';
        equal([badge(dutch), badge(english)], ['', 'In het Engels'], 'in het Nederlands: alleen bij een Engelse training');
        ns.i18n.use('en');
        equal([badge(dutch), badge(english)], ['In Dutch', ''], 'in het Engels: alleen bij een Nederlandse training');
      } finally {
        ns.i18n.use('nl');
        C.load();
      }
    });
    await test('AI-specialist in het Engels: "Bring in", en reactietijd en dagen vertaald', () => {
      const L = ns.i18n.lookup;
      equal([L('AI-specialist invliegen'), L('Vlieg Joost in'), L('Joost vliegt in')], ['Bring in the AI specialist', 'Bring in Joost', 'Joost will join you']);
      equal([L('Meestal binnen één werkdag'), L('binnen 2 werkdagen'), L('Binnen 24 uur'), L('doorgaans binnen twee dagen')], ['Usually within one working day', 'within 2 working days', 'Within 24 hours', 'usually within two days']);
      equal([L('Maandag t/m donderdag'), L('maandag tot en met vrijdag'), L('ma, di en do'), L('Maandag en woensdag')], ['Monday to Thursday', 'Monday to Friday', 'Mon, Tue and Thu', 'Monday and Wednesday']);
      equal(L('Je verzoek is binnen: meestal binnen één werkdag. De status zie je in de ideeënhub, bij Jouw inzendingen.'), 'Your request has arrived: usually within one working day. You can see the status in the ideas hub, under Your submissions.');
    });
    await test('extract, vingerafdruk en status: bijwerken als het Nederlands verandert', () => {
      const E = ns.contentEn;
      const nl = E.extract('usecase', usecaseNl);
      equal(Object.keys(nl), ['title', 'steps', 'prompts'], 'alleen de teksten (geen fase, video of id)');
      const en = E.clean('usecase', usecaseEn, usecaseNl);
      equal(en.video, undefined, 'opschonen: geen video in de Engelse versie');
      equal(en.prompts, [{}, { text: 'Summarise for [NAME].' }], 'een leeg onderdeel blijft staan voor de volgorde');
      const saved = Object.assign({}, usecaseNl, { en });
      equal(E.status('usecase', saved), 'ok');
      equal(E.status('usecase', Object.assign({}, saved, { phase: 'afronding', video: 'b.mp4' })), 'ok', 'fase of video veranderen: de vertaling klopt nog');
      equal(E.status('usecase', Object.assign({}, saved, { title: 'Risico\'s in beeld' })), 'verouderd', 'tekst veranderd: bijwerken');
      equal(E.status('usecase', usecaseNl), '', 'niet vertaald');
    });
    await test('inhoud laden in het Engels: vertaalde items, Dutch only, en het Nederlands blijft de bron', () => {
      const C = ns.content;
      const source = {
        phase: [{ id: 'planning', label: 'Planning', en: { label: 'Planning stage' } }],
        usecase: [Object.assign({}, usecaseNl, { en: usecaseEn })],
        prompt: [{ id: 'mail', title: 'Mail aan de klant', phase: 'planning', prompt: 'Schrijf een mail.' }],
        tip: [], training: [], agent: [],
        setting: { tagline: 'Jij bepaalt de koers', en: { tagline: 'You set the course' } }
      };
      try {
        ns.i18n.use('en');
        C.load(source);
        const usecase = C.usecaseById.get('risico');
        equal([usecase.title, usecase.dutchOnly, usecase.phase.label, C.settings.tagline], ['Mapping the risks', false, 'Planning stage', 'You set the course']);
        equal([C.promptById.get('risico-2').prompt, C.promptById.get('risico-2').dutchOnly], ['Summarise for [NAME].', false], 'prompt uit de usecase');
        equal([C.promptById.get('mail').title, C.promptById.get('mail').dutchOnly], ['Mail aan de klant', true], 'niet vertaald: Nederlands met Dutch only');
        ns.i18n.use('nl');
        C.load(source);
        equal([C.usecaseById.get('risico').title, C.promptById.get('mail').dutchOnly, C.settings.tagline], ['Risico\'s in kaart', false, 'Jij bepaalt de koers'], 'in het Nederlands: niets veranderd');
      } finally {
        ns.i18n.use('nl');
        C.load();
      }
    });
    await test('Engelse plaatshouders: [NAME], [ROLE] en [YEAR] uit Mijn gegevens, e.g. als voorbeeld', () => {
      const P = ns.profile;
      const saved = ns.ui.storage.get('profiel', null);
      try {
        P.set({ naam: 'Sanne de Vries', functie: 'Senior auditor', boekjaar: '2026' });
        equal(P.fill('[NAME], [ROLE], [FINANCIAL YEAR], [PREVIOUS YEAR], [CLIENT NAME]'), 'Sanne de Vries, Senior auditor, 2026, 2025, [CLIENT NAME]');
        const fields = ns.ui.parsePlaceholders('[PROCESS, e.g. purchasing process] [PASTE THE MINUTES HERE]');
        equal([fields[0].label, fields[0].hint, fields[1].long], ['PROCESS', 'e.g. purchasing process', true]);
      } finally {
        P.clear();
        if (saved) P.set(saved);
      }
    });
    await test('Copilot-antwoord inlezen: JSON uit een codeblok, alleen bekende velden, en aandachtspunten', () => {
      const A = ns.adminEnglish;
      const answer = 'Hier is de vertaling:\n```json\n{ "title": "Mapping the risks", "prompts": [{ "label": "Step 1", "text": "Make a risk table." }, { "label": "Step 2", "text": "Summarise for [NAME]." }], "phase": "afronding" }\n```';
      const parsed = A.parse(answer, 'usecase', usecaseNl);
      equal(parsed.en.phase, undefined, 'geen fase uit Copilot');
      equal(parsed.en.title, 'Mapping the risks');
      ok(parsed.warnings.some((warning) => /plaatshouders/.test(warning)), 'een plaatshouder kwijt: ' + show(parsed.warnings));
      let message = '';
      try {
        A.parse('Sorry, dat kan ik niet.', 'usecase', usecaseNl);
      } catch (error) {
        message = error.message;
      }
      ok(/geen JSON/.test(message), 'zonder JSON: uitleg');
      const file = A.parseFile('{ "items": [ { "type": "prompt", "id": "mail", "en": { "title": "Email" } }, { "type": "onzin", "id": "x", "en": {} }, { "id": "y" } ] }');
      equal([file.items.length, file.skipped], [1, 2], 'bestand: bruikbare items en overgeslagen regels');
      ok(/Vertaal/.test(A.prompt('prompt', { title: 'Mail', prompt: 'Schrijf [NAAM]', phase: 'x' })) && !/"phase"/.test(A.prompt('prompt', { title: 'Mail', phase: 'x' })), 'de vertaalprompt bevat alleen de teksten');
    });
    await test('Engels veld in Beheer: een groep heeft net zoveel onderdelen als het Nederlands, met het Nederlands als voorbeeld', () => {
      const A = ns.adminEnglish;
      const group = { key: 'prompts', label: 'Prompts', type: 'group', min: 1, fields: [{ key: 'label', type: 'text' }, { key: 'text', type: 'code', required: true, placeholders: true }] };
      const copy = A.mirror(group, usecaseNl.prompts, ns.contentEn.SPEC.usecase.prompts);
      equal([copy.fixed, copy.keepEmpty, copy.min, copy.dutch.length], [true, true, undefined, 2]);
      const text = copy.mirror(group.fields[1], usecaseNl.prompts[1]);
      equal([text.placeholder, text.required], ['Vat samen voor [NAAM].', false], 'het Nederlandse onderdeel als grijze tekst, niet verplicht');
    });

    /* ---- Cockpit Wrapped ---- */
    describe('Cockpit Wrapped (js/wrapped.js, js/admin-wrapped.js)');
    const wrappedSource = () => ({
      phase: [{ id: 'planning', label: 'Planning' }, { id: 'afronding', label: 'Afronding' }],
      usecase: [{ id: 'risico', title: 'Risico\'s in kaart', phase: 'planning', added: '2026-03-02', prompts: [{ label: 'Stap 1', text: 'Maak een tabel.' }] }],
      prompt: [
        { id: 'mail', title: 'Mail aan de klant', phase: 'afronding', prompt: 'Schrijf een mail.', added: '2026-05-01' },
        { id: 'memo', title: 'Memo herschrijven', phase: 'planning', prompt: 'Herschrijf de memo.', added: '2025-05-01' },
        { id: 'concept', title: 'Nog niet live', phase: 'planning', prompt: 'x', added: '2026-05-01', _draft: true }
      ],
      tip: [], training: [], agent: [],
      setting: {}
    });
    await test('jouw jaar: bijhouden per dag en maand, en alleen binnen de periode tellen', () => {
      const W = ns.wrapped;
      const C = ns.content;
      try {
        C.load(wrappedSource());
        let log = W.emptyLog();
        log = W.record(log, 'copy_prompt', 'mail', '2026-03-10');
        log = W.record(log, 'copy_prompt', 'mail', '2026-03-11');
        log = W.record(log, 'copy_prompt', 'memo', '2026-03-11');
        log = W.record(log, 'view_usecase', 'risico', '2026-04-01');
        log = W.record(log, 'copy_prompt', 'mail', '2025-12-31');
        log = W.record(log, 'onzin', 'x', '2026-03-11');
        const me = W.mine({ from: '2026-01-01', to: '2026-12-31' }, log, [{ key: 'prompt:mail', day: '2026-03-10', minutes: 20 }, { key: 'prompt:mail', day: '2025-06-01', minutes: 20 }]);
        equal([me.copies, me.views, me.days, me.saved.minutes, me.saved.count], [3, 1, 3, 20, 1], 'kopieën, bekeken, dagen en tijdwinst in 2026');
        equal([me.prompt.item.id, me.prompt.n, me.usecase.item.id, me.phase.phase.id], ['mail', 2, 'risico', 'afronding'], 'meest gebruikte prompt, usecase en fase');
        equal(W.mine({ from: '2027-01-01', to: '2027-12-31' }, log, []).any, false, 'een andere periode: niets');
        let long = W.emptyLog();
        for (let i = 0; i < 18; i++) long = W.record(long, 'copy_prompt', 'mail', `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`);
        equal([Object.keys(long.months).length, Object.keys(long.months).sort()[0], Object.keys(long.days).sort()[0]], [14, '2025-05', '2025-05-01'], 'hoogstens 14 maanden bewaard, de oudste weg');
      } finally {
        C.load();
      }
    });
    await test('cijfers uit de tellers: alleen de periode, de top op volgorde, tijdwinst, nieuw en de ideeënhub', () => {
      const A = ns.adminWrapped;
      const C = ns.content;
      try {
        C.load(wrappedSource());
        const events = [
          { kind: 'copy_prompt', item_id: 'mail', occurred_at: '2026-03-10T09:00:00Z' },
          { kind: 'copy_prompt', item_id: 'mail', occurred_at: '2026-03-12T09:00:00Z' },
          { kind: 'copy_prompt', item_id: 'memo', occurred_at: '2026-04-01T09:00:00Z' },
          { kind: 'copy_prompt', item_id: 'memo', occurred_at: '2025-12-31T09:00:00Z' },
          { kind: 'view_usecase', item_id: 'risico', occurred_at: '2026-04-02T09:00:00Z' },
          { kind: 'play_demo', item_id: 'risico', occurred_at: '2026-04-02T09:01:00Z' },
          { kind: 'time_saved', item_id: 'prompt:mail', occurred_at: '2026-03-10T09:02:00Z' },
          { kind: 'time_saved', item_id: 'prompt:mail', occurred_at: '2026-03-12T09:02:00Z' }
        ];
        const ideas = [
          { kind: 'idee', created_at: '2026-02-01T10:00:00Z', answer: 'Goed idee', answered_at: '2026-02-03T10:00:00Z', status: 'gerealiseerd', updated_at: '2026-06-01T10:00:00Z' },
          { kind: 'vraag', created_at: '2026-02-05T10:00:00Z', status: 'nieuw' },
          { kind: 'invliegen', created_at: '2026-03-01T10:00:00Z', status: 'nieuw' },
          { kind: 'idee', created_at: '2025-02-01T10:00:00Z', status: 'nieuw' }
        ];
        const s = A.compute({ from: '2026-01-01', to: '2026-12-31' }, events, ideas, C, (key) => (key === 'prompt:mail' ? 20 : 0));
        equal([s.totals.copies, s.totals.views, s.totals.demos, s.events], [3, 1, 1, 7], 'totalen binnen 2026');
        equal(s.top.prompt, [['mail', 2], ['memo', 1]], 'top prompts');
        equal(s.top.usecase, [['risico', 2]], 'usecase: bekeken en demo samen');
        equal(s.saved, { taps: 2, minutes: 40 }, 'tijdwinst: twee keer 20 minuten');
        equal([s.fresh.usecase, s.fresh.prompt], [1, 1], 'nieuw in 2026 (geen concept, geen oude)');
        equal(s.ideas, { submitted: 2, answered: 1, realised: 1, flyins: 1 }, 'ideeënhub en invliegen');
        equal([s.months.length, s.months[2]], [12, ['2026-03', 4]], 'een rij per maand (alle tellingen)');
        equal(A.monthsOf('2026-09-01', '2027-06-30').length, 10, 'een seizoen over de jaargrens');
      } finally {
        C.load();
      }
    });
    await test('Wrapped laden en tonen: gepubliceerd of concept, schermen zonder cijfers weg, aankondiging tot de datum', () => {
      const W = ns.wrapped;
      const C = ns.content;
      const data = { title: 'Cockpit Wrapped 2026', from: '2026-01-01', to: '2026-12-31', until: '2027-01-31', off: ['ideas', 'onzin'], stats: { totals: { copies: 12 }, saved: { taps: 3, minutes: 60 }, top: { prompt: [['mail', 5]] }, months: [['2026-01', 0], ['2026-02', 4]] }, en: { title: 'Cockpit Wrapped 2026 (EN)' } };
      const rows = (status) => [{ namespace: 'ai-audit', type: 'meta', id: 'bron', data: {}, status: 'published' }, { namespace: 'ai-audit', type: 'setting', id: 'wrapped', data, status }];
      try {
        C.load(C.fromCockpitRows(rows('published'), { own: 'ai-audit', general: 'ai-algemeen', discipline: 'audit' }));
        const w = W.current();
        equal([w.title, w.draft, w.off], ['Cockpit Wrapped 2026', false, ['ideas']], 'gepubliceerd, onbekende schermen weg');
        equal(W.screensFor(w), ['totals', 'top', 'mine'], 'tijdwinst onder 5 uur en maar één maand met gebruik: weg');
        equal([W.showOnHome(w, '2027-01-31'), W.showOnHome(w, '2027-02-01')], [true, false], 'aankondiging tot en met de datum');
        C.load(C.fromCockpitRows(rows('draft'), { own: 'ai-audit', general: 'ai-algemeen', discipline: 'audit' }));
        equal(W.current().draft, true, 'concept (alleen beheerders krijgen concepten)');
        C.load(C.fromCockpitRows(rows('trash'), { own: 'ai-audit', general: 'ai-algemeen', discipline: 'audit' }));
        equal(W.current(), null, 'prullenbak: geen Wrapped');
        ns.i18n.use('en');
        C.load(C.fromCockpitRows(rows('published'), { own: 'ai-audit', general: 'ai-algemeen', discipline: 'audit' }));
        equal(W.current().title, 'Cockpit Wrapped 2026 (EN)', 'in het Engels: de Engelse naam');
        equal(W.normalize({ title: 'x', from: '2026-12-31', to: '2026-01-01' }), null, 'een periode die niet klopt: niets');
      } finally {
        ns.i18n.use('nl');
        C.load();
      }
    });
    await test('de Wrapped-pagina is in het Engels helemaal vertaald', () => {
      const C = ns.content;
      const source = wrappedSource();
      source.wrapped = { title: 'Cockpit Wrapped 2026', from: '2026-01-01', to: '2026-12-31', intro: 'Inleiding', highlights: [{ title: 'Kop', text: 'Tekst' }], stats: {
        totals: { copies: 12, views: 30, demos: 4, trainings: 2, agents: 1 }, saved: { taps: 20, minutes: 600 },
        top: { prompt: [['mail', 5], ['memo', 2]], usecase: [['risico', 3]] }, months: [['2026-01', 4], ['2026-02', 9]],
        fresh: { usecase: 1, prompt: 2, tip: 1, training: 1, agent: 1 }, ideas: { submitted: 5, answered: 3, realised: 1, flyins: 2 }
      } };
      const content = new Set(['Cockpit Wrapped 2026', 'Inleiding', 'Kop', 'Tekst', 'Risico\'s in kaart', 'Mail aan de klant', 'Memo herschrijven', 'Planning', 'Afronding']);
      try {
        ns.i18n.use('en');
        C.load(source);
        const node = ns.views.wrapped.render().node;
        const missing = [];
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const textNode = walker.currentNode;
          const value = textNode.nodeValue.trim();
          if (!value || !/[A-Za-zÀ-ÿ]/.test(value) || textNode.parentElement.closest('[translate="no"]') || content.has(value)) continue;
          if (ns.i18n.lookup(value) == null) missing.push(value);
        }
        equal(missing, [], 'zonder vertaling');
      } finally {
        ns.i18n.use('nl');
        C.load();
      }
    });

    /* ---- Open Cockpit, het inloopuur ---- */
    describe('Open Cockpit (js/opencockpit.js)');
    const ocData = () => ({
      teams: 'https://teams.microsoft.com/l/meetup-join/reeks',
      sessions: [
        { date: '2026-12-10', start: '12:30', location: 'Leeuwarden' },
        { date: '2026-11-12', start: '12:30', end: '13:30', location: 'Groningen', news: 'Notebooks\n\nAgents in Teams', recording: 'https://voorbeeld.sharepoint.com/opname' },
        { date: '2027-01-14', start: '09:00', end: '08:00', teams: 'https://teams.microsoft.com/l/meetup-join/eigen' },
        { date: '2027-02-11', cancelled: true },
        { date: '2026-12-10', location: 'dubbel' },
        { date: 'morgen' },
        { date: '2027-03-11', teams: 'http://onveilig.nl', recording: 'javascript:alert(1)' }
      ]
    });
    await test('sessies: op datum, één per dag, eindtijd en Teams-link aangevuld, alleen https', () => {
      const O = ns.openCockpit;
      const cfg = O.settings(ocData());
      equal(cfg.sessions.map((s) => s.id), ['2026-11-12', '2026-12-10', '2027-01-14', '2027-02-11', '2027-03-11'], 'op datum, zonder dubbele dag of ongeldige datum');
      const dec = cfg.sessions[1];
      equal([dec.location, dec.start, dec.end, dec.teams], ['Leeuwarden', '12:30', '13:30', 'https://teams.microsoft.com/l/meetup-join/reeks'], 'standaard een uur, met de link van de reeks');
      equal([cfg.sessions[2].end, cfg.sessions[2].teams], ['10:00', 'https://teams.microsoft.com/l/meetup-join/eigen'], 'einde vóór begin: een uur; eigen link gaat voor');
      equal(cfg.sessions[0].news, ['Notebooks', 'Agents in Teams'], 'nieuws: één per regel, lege regels weg');
      equal([cfg.sessions[4].teams, cfg.sessions[4].recording], ['https://teams.microsoft.com/l/meetup-join/reeks', ''], 'geen http- of javascript-links');
      equal(O.settings({}).sessions, [], 'zonder instelling: geen sessies');
    });
    await test('volgende en eerdere sessies, en bij welke sessie een agendapunt hoort', () => {
      const O = ns.openCockpit;
      const cfg = O.settings(ocData());
      equal(O.next(cfg, '2026-11-20').id, '2026-12-10', 'de eerstvolgende');
      equal(O.next(cfg, '2026-12-10').id, '2026-12-10', 'vandaag telt mee');
      equal(O.upcoming(cfg, '2027-01-20').map((s) => s.id), ['2027-03-11'], 'een afgelaste sessie telt niet');
      equal(O.past(cfg, '2027-01-20').map((s) => s.id), ['2027-01-14', '2026-12-10', '2026-11-12'], 'eerdere sessies: de laatste eerst');
      equal(O.next(cfg, '2027-04-01'), null, 'niets meer gepland');
      const day = '2026-11-20';
      equal(O.sessionOf({ session: '2026-11-12' }, cfg, day), '2026-11-12', 'een bestaande sessie blijft, ook als hij geweest is');
      equal(O.sessionOf({ session: 'volgende' }, cfg, day), '2026-12-10', 'nog niet gepland: de eerstvolgende');
      equal(O.sessionOf({ session: '2027-02-11' }, cfg, day), '2027-03-11', 'afgelast: schuift door naar de volgende');
      equal(O.sessionOf({ session: '2026-12-01' }, cfg, day), '2026-12-10', 'verwijderde sessie: de eerste daarna');
      equal(O.sessionOf({ session: 'volgende' }, cfg, '2027-04-01'), 'volgende', 'zonder geplande sessie: de eerstvolgende die nog komt');
      const groups = O.bySession([
        { id: 1, session: '2026-12-10', votes: 1, created_at: '2026-11-01' },
        { id: 2, session: 'volgende', votes: 4, created_at: '2026-11-02' },
        { id: 3, session: '2026-11-12', votes: 0, created_at: '2026-10-01' }
      ], cfg, day);
      equal(groups.get('2026-12-10').map((item) => item.id), [2, 1], 'per sessie, de meeste stemmen eerst');
      equal(groups.get('2026-11-12').map((item) => item.id), [3], 'een eerdere sessie houdt zijn punten');
    });
    await test('aankondiging: twee weken vooraf, vandaag, nu bezig, en een voorbije sessie telt niet meer', () => {
      const O = ns.openCockpit;
      const cfg = O.settings(ocData());
      const at = (text) => new Date(text);
      equal(O.moment(cfg, at('2026-11-20T09:00:00')), null, 'meer dan twee weken vooraf (20 dagen): niets');
      equal(O.moment(cfg, at('2026-11-26T09:00:00')).state + ' ' + O.moment(cfg, at('2026-11-26T09:00:00')).days, 'soon 14', 'twee weken vooraf');
      equal(O.teaserText(O.moment(cfg, at('2026-12-09T09:00:00'))).title, 'Open Cockpit morgen', 'de dag ervoor');
      const today = O.moment(cfg, at('2026-12-10T09:00:00'));
      equal([today.state, today.session.id, O.teaserText(today).title], ['today', '2026-12-10', 'Open Cockpit vandaag om 12:30 uur'], 'op de dag, voor het begin');
      const live = O.moment(cfg, at('2026-12-10T12:45:00'));
      equal([live.state, O.teaserText(live).title, O.teaserText(live).text], ['live', 'Open Cockpit is nu bezig', 'Tot 13:30 uur · Leeuwarden en online via Teams. Haak gerust nog aan.'], 'tijdens de sessie');
      equal(O.moment(cfg, at('2026-12-10T13:30:00')), null, 'na afloop: de volgende is meer dan twee weken weg');
      equal(O.next(cfg, '2026-12-10', '14:00').id, '2027-01-14', 'na afloop is de volgende sessie de eerstvolgende');
      equal(O.past(cfg, '2026-12-10', '14:00').map((s) => s.id), ['2026-12-10', '2026-11-12'], 'en staat die van vandaag bij eerdere sessies');
      equal(O.next(cfg, '2026-12-10').id, '2026-12-10', 'zonder tijd telt de hele dag mee');
    });
    await test('blok in de ideeënhub: petrolblauw ervoor, rood op de dag, turquoise tijdens de sessie', () => {
      const O = ns.openCockpit;
      const before = ns.content.openCockpit;
      try {
        ns.content.openCockpit = ocData();
        const card = (text) => O.hubCard(new Date(text));
        const state = (node) => [node.className, (node.querySelector('.oc-hub__state') || {}).textContent || '', Boolean(node.querySelector('.oc-hub__join'))];
        equal(state(card('2026-11-20T09:00:00')), ['side-card oc-hub', '', false], 'meer dan twee weken ervoor: een gewoon blok');
        equal(state(card('2026-12-04T09:00:00')), ['side-card oc-hub is-soon', 'Over 6 dagen', false], 'in de twee weken ervoor');
        equal(state(card('2026-12-10T09:00:00')), ['side-card oc-hub is-today', 'Vandaag om 12:30 uur', true], 'op de dag, met de knop naar Teams');
        const live = card('2026-12-10T12:45:00');
        equal(state(live), ['side-card oc-hub is-live', 'Nu bezig', true], 'tijdens de sessie');
        ok(live.textContent.includes('Tot 13:30 uur, Leeuwarden en online via Teams.'), 'tot wanneer, en waar');
      } finally {
        ns.content.openCockpit = before;
      }
    });
    await test('bij Trainingen: de laatste sessies met iets om terug te kijken, en wanneer de volgende is', () => {
      const O = ns.openCockpit;
      const before = ns.content.openCockpit;
      try {
        ns.content.openCockpit = ocData();
        equal(O.trainingsBlock(new Date('2026-11-01T09:00:00')), null, 'nog niets geweest: geen blok');
        const block = O.trainingsBlock(new Date('2027-01-20T09:00:00'));
        equal(Array.from(block.querySelectorAll('.oc-recap__title')).map((n) => n.textContent), ['Donderdag 12 november'], 'alleen sessies met nieuws, samenvatting of opname (het jaar alleen buiten dit jaar)');
        equal(block.querySelector('.oc-recap__meta').textContent, 'Groningen · met opname', 'waar, en of er een opname is');
        equal(Array.from(block.querySelectorAll('.oc-recap__news li')).map((n) => n.textContent), ['Notebooks', 'Agents in Teams'], 'het nieuws');
        ok(block.querySelector('.section__lead').textContent.includes('De volgende sessie is donderdag 11 maart'), 'rustig wanneer de volgende is');
        equal(block.querySelector('.oc-recap__play').getAttribute('href'), 'https://voorbeeld.sharepoint.com/opname', 'meteen naar de opname');
      } finally {
        ns.content.openCockpit = before;
      }
    });
    await test('agenda-item (.ics): Nederlandse tijd, tekens geëscaped, regels van hoogstens 75 tekens', () => {
      const O = ns.openCockpit;
      const session = O.settings(ocData()).sessions[1];
      const raw = O.ics(session, { url: 'https://voorbeeld.nl/cockpit/#/open-cockpit', namespace: 'ai-test', now: new Date('2026-11-13T10:00:00Z') });
      ok(raw.split('\r\n').every((line) => line.length <= 75), 'geen regel langer dan 75 tekens');
      // Gevouwen regels weer aan elkaar (zoals een agenda dat doet)
      const text = raw.replace(/\r\n /g, '');
      ok(text.includes('DTSTART;TZID=Europe/Amsterdam:20261210T123000'), 'begin in Nederlandse tijd');
      ok(text.includes('DTEND;TZID=Europe/Amsterdam:20261210T133000'), 'einde');
      ok(text.includes('BEGIN:VTIMEZONE') && text.includes('TZID:Europe/Amsterdam'), 'met zomer- en wintertijd');
      ok(text.includes('UID:opencockpit-ai-test-2026-12-10@ai-cockpit'), 'vaste UID per sessie: opnieuw downloaden werkt de afspraak bij');
      ok(text.includes('DTSTAMP:20261113T100000Z'), 'tijdstempel in UTC');
      ok(text.includes('LOCATION:Leeuwarden en online via Teams'), 'waar');
      ok(text.includes('Open Cockpit: het inloopuur over Copilot. Vrij binnenlopen\\, op de vestiging of online.\\n'), 'komma en nieuwe regel geëscaped');
      ok(text.includes('Agendapunt aandragen: https://voorbeeld.nl/cockpit/#/open-cockpit'), 'met de link naar de pagina');
      ok(text.endsWith('END:VCALENDAR\r\n'), 'sluit af met een regeleinde');
    });
    await test('agenda lezen: alleen gepubliceerde agendapunten, en zonder stap 19 "missing"', async () => {
      ns.central.init({ config: { centralUrl: 'https://voorbeeld.supabase.co', centralKey: 'sb_publishable_test', namespace: 'ai-test' } });
      const fake = fakeFetch([[200, [{ id: 1, kind: 'agendapunt', session: '2026-12-10' }]], [400, { code: '42703', message: 'column audit_ideas.session does not exist' }], [200, []]]);
      try {
        const result = await ns.central.listAgenda();
        equal([result.status, result.items.length], ['ok', 1]);
        const url = decodeURIComponent(fake.calls[0].url);
        ok(url.includes('kind=eq.agendapunt') && url.includes('is_public=eq.true') && url.includes(',session') && url.includes('namespace=eq.ai-test'), 'filter op soort, gepubliceerd en discipline: ' + url);
        ok(!/name|email/.test(url.split('select=')[1].split('&')[0]), 'nooit naam of e-mailadres');
        equal((await ns.central.listAgenda()).status, 'missing', 'kolom session bestaat nog niet');
        await ns.central.listIdeas();
        ok(decodeURIComponent(fake.calls[2].url).includes('kind=neq.agendapunt'), 'de ideeënhub laat agendapunten weg');
      } finally {
        fake.restore();
        ns.central.init({ config: {} });
      }
    });
    await test('agendapunt insturen: met de sessie erbij', async () => {
      ns.central.init({ config: { centralUrl: 'https://voorbeeld.supabase.co', centralKey: 'sb_publishable_test', namespace: 'ai-test' } });
      const fake = fakeFetch([[201]]);
      try {
        const result = await ns.central.submitIdea({ ref: '00000000-0000-4000-8000-000000000000', kind: 'agendapunt', title: 'Notebooks', body: 'Notebooks', session: '2026-12-10' });
        equal(result, 'ok');
        const row = JSON.parse(fake.calls[0].init.body)[0];
        equal([row.kind, row.session, row.namespace], ['agendapunt', '2026-12-10', 'ai-test']);
      } finally {
        fake.restore();
        ns.central.init({ config: {} });
      }
    });

    /* ---- Beheer → Start: het dashboard Deze week ---- */
    describe('Dashboard Deze week (js/admin-dashboard.js)');
    await test('week, vrijdag en dagwoorden', () => {
      const D = ns.adminDashboard;
      equal(D.week('2026-11-13'), { monday: '2026-11-09', sunday: '2026-11-15', number: 46 }, 'week 46');
      equal(D.week('2027-01-01').number, 53, 'jaargrens: 1 januari 2027 valt in week 53');
      equal(D.week('2026-12-29').number, 53, '29 december 2026 ook');
      equal([D.nextFriday('2026-11-11'), D.nextFriday('2026-11-13'), D.nextFriday('2026-11-14')], ['2026-11-13', '2026-11-20', '2026-11-20'], 'woensdag: deze vrijdag; vrijdag zelf: de volgende');
      equal([D.dayWords('2026-11-13T09:00:00Z', '2026-11-13'), D.dayWords('2026-11-12T09:00:00Z', '2026-11-13')], ['vandaag', 'gisteren']);
    });
    await test('te doen: op urgentie, alleen met rechten, en weg zodra het gedaan is', () => {
      const D = ns.adminDashboard;
      const today = '2026-11-13';
      const now = new Date('2026-11-13T10:00:00');
      const ideas = [
        { id: 1, kind: 'verzoek', title: 'Prompt voor: huurcontract', status: 'nieuw', created_at: '2026-11-10T09:00:00' },
        { id: 2, kind: 'vraag', title: 'PDF met tabellen', status: 'nieuw', created_at: '2026-11-12T09:00:00' },
        { id: 3, kind: 'verbetering', title: 'Betere prompt', status: 'nieuw', created_at: '2026-11-13T08:00:00' },
        { id: 4, kind: 'agendapunt', title: 'Excel', status: 'nieuw', session: '2026-11-19', created_at: '2026-11-13T08:30:00' },
        { id: 5, kind: 'agendapunt', title: 'Agents', status: 'gepland', session: '2026-11-05', created_at: '2026-10-30T08:30:00' },
        { id: 6, kind: 'idee', title: 'Oud idee', status: 'gerealiseerd', created_at: '2026-09-01T08:00:00' },
        { id: 7, kind: 'idee', title: 'Opgepakt idee', status: 'gepland', created_at: '2026-10-01T08:00:00' }
      ];
      const data = {
        ideas,
        reviews: [{ comment: 'Top', is_public: false }, { comment: '', is_public: false }],
        rows: [
          { namespace: 'ai-test', type: 'prompt', id: 'a', status: 'published', data: { title: 'A' }, draft: { data: { title: 'A nieuw' } } },
          { namespace: 'ai-test', type: 'tip', id: 'b', status: 'draft', data: { title: 'B' }, draft: { data: { title: 'B' } }, draft_kind: 'voorstel' },
          { namespace: 'ai-ander', type: 'tip', id: 'c', status: 'draft', data: { title: 'C' } },
          { namespace: 'ai-test', type: 'tip', id: 'd', status: 'draft', data: { title: 'D' }, draft: { data: { title: 'D' } }, publish_at: '2026-11-16T09:00:00Z' }
        ],
        tips: [{ id: 'w1', title: 'Tip 1', weekly: true, release: '2026-11-06' }],
        trainings: [{ id: 't', title: 'Copilot in Excel', date: '2026-11-02', available: false }],
        openCockpit: { sessions: [{ date: '2026-11-05', location: 'Leeuwarden' }, { date: '2026-11-19', location: 'Groningen' }] },
        usage: null, goals: null, onderhoud: { text: '2 zoekvragen zonder resultaat', due: false }, newsletterDay: false
      };
      const all = D.compute(data, { today, now, lastVisit: '2026-11-12T12:00:00', namespaces: ['ai-test'], has: () => true });
      equal(all.todo.map((item) => item.id), ['inzendingen', 'verbeteringen', 'agendapunten', 'sessie-2026-11-05', 'voorstellen', 'weektip', 'reviews', 'werkversies', 'trainingen', 'portfolio', 'onderhoud'], 'op urgentie (een verlopen belofte eerst)');
      const byId = (id) => all.todo.find((item) => item.id === id);
      equal([byId('inzendingen').tone, byId('inzendingen').badge, byId('inzendingen').items[0].meta], ['late', 'Belofte verlopen', 'Belofte verlopen'], 'de prompt op maat (1 werkdag) is te laat, en staat in het punt bovenaan');
      equal(byId('inzendingen').text, '1 verzoek · 1 vraag', 'per soort');
      equal(byId('sessie-2026-11-05').text, 'Nog te doen: reactie bij 1 agendapunt en het nieuws of een samenvatting.', 'sessie afronden');
      equal([byId('voorstellen').items[0].title, byId('werkversies').items[0].title], ['B', 'A nieuw'], 'werkversies van deze discipline, niet van een andere');
      equal(byId('weektip').title, 'Plan de tip van vrijdag 20 nov.', 'nog geen tip voor vrijdag');
      equal(byId('portfolio').title, '2 ideeën nog niet beoordeeld', 'opgepakte ideeën zonder score');
      equal(all.counts, { todo: 11, late: 1, unseen: 2 }, 'tellers');
      equal(all.fresh.map((item) => item.id), [4, 3, 2, 1], 'nieuw binnen: de afgelopen week, nieuwste eerst');
      equal(all.fresh.filter((item) => item.unseen).map((item) => item.id), [4, 3], 'stip bij wat na je vorige bezoek binnenkwam');
      equal(all.info.map((item) => item.id), ['sessie', 'gepland', 'weektip'], 'goed om te weten');

      const editor = D.compute(data, { today, now, lastVisit: '', namespaces: ['ai-test'], has: (id) => id === 'inhoud' });
      equal(editor.todo.map((item) => item.id), ['voorstellen', 'weektip', 'werkversies', 'trainingen'], 'een redacteur ziet alleen wat bij de inhoud hoort');
      equal(editor.fresh, [], 'en geen inzendingen');

      const handled = ideas.map((item) => Object.assign({}, item, { status: item.kind === 'agendapunt' ? 'beantwoord' : 'afgewezen' }));
      const done = D.compute({
        ideas: handled, reviews: [], rows: [], tips: data.tips.concat({ id: 'w2', title: 'Tip 2', weekly: true, release: '2026-11-20' }),
        trainings: [], openCockpit: { sessions: [{ date: '2026-11-05', news: ['Notebooks'] }, { date: '2026-11-19' }] }, usage: null, goals: null, onderhoud: { text: 'Niets dat aandacht vraagt' }, newsletterDay: false
      }, { today, now, lastVisit: '', namespaces: ['ai-test'], has: () => true });
      equal(done.todo, [], 'alles afgehandeld: niets te doen');
    });

    /* ---- Beheer: inhoudsopgave rechts ---- */
    describe('Inhoudsopgave in Beheer (js/admin-toc.js)');
    await test('de zichtbare tussenkopjes, pas vanaf drie, en opnieuw als de pagina verandert', async () => {
      const root = document.createElement('div');
      const heading = (text) => {
        const node = document.createElement('h3');
        node.className = 'form-section__title';
        node.textContent = text;
        return node;
      };
      const closed = document.createElement('details');
      closed.append(document.createElement('summary'), heading('In een dicht blok'));
      root.append(heading('1. Periode en naam'), heading('Route van een idee'), closed);
      document.body.append(root);
      const toc = ns.adminToc.attach(root);
      try {
        toc.refresh();
        equal(Array.from(toc.node.querySelectorAll('.admin-toc__link')).map((a) => a.textContent), ['Periode en naam', 'Route van een idee'], 'zonder nummer, niet uit een dichtgeklapt blok');
        equal(toc.node.hidden, true, 'twee kopjes: geen inhoudsopgave');
        root.append(heading('Kickstart'));
        toc.refresh();
        equal([toc.node.hidden, toc.node.querySelectorAll('.admin-toc__link').length], [false, 3], 'drie kopjes: wel');
        const first = toc.node.querySelector('.admin-toc__link');
        ok(first.getAttribute('href').startsWith('#toc-'), 'een eigen anker per kopje (het adres van de pagina blijft staan)');
        closed.open = true;
        toc.refresh();
        equal(toc.node.querySelectorAll('.admin-toc__link').length, 4, 'klapt het blok open, dan komt het kopje erbij');
      } finally {
        toc.destroy();
        root.remove();
      }
    });

    /* ---- ui: tekst, zoeken en plaatshouders ---- */
    describe('Tekst en zoeken (js/ui.js)');
    await test('normalize: kleine letters, zonder accenten, één spatie', () => {
      equal(ns.ui.normalize('  Continuïteit   ÉÉN  '), 'continuiteit een');
    });
    await test('matches: alle zoekwoorden moeten voorkomen, in elke volgorde', () => {
      const haystack = ns.ui.normalize('Risico-inventarisatie voor de planningsfase');
      ok(ns.ui.matches(haystack, 'planning risico'), 'beide woorden');
      ok(!ns.ui.matches(haystack, 'planning excel'), 'één woord ontbreekt');
      ok(ns.ui.matches(haystack, 'Plánning'), 'accent in de zoekterm');
    });
    await test('formatDate: Nederlandse korte datum; onzin geeft niets', () => {
      equal(ns.ui.formatDate('2026-10-23'), '23 okt. 2026');
      equal(ns.ui.formatDate('geen datum'), '');
    });
    await test('countWord: woord aan het begin van een zin, vanaf 11 het getal', () => {
      equal([1, 4, 10, 11].map(ns.ui.countWord), ['Eén', 'Vier', 'Tien', '11']);
    });

    describe('Plaatshouders in prompts (js/ui.js)');
    const prompt = 'Voor [KLANTNAAM] in het [PROCES, bijv. inkoopproces]: kies [JA / NEE]. [PLAK HIER DE NOTULEN] en nog eens [KLANTNAAM].';
    await test('parsePlaceholders: label, voorbeeld, keuzes, lang veld; dubbele één keer', () => {
      const fields = ns.ui.parsePlaceholders(prompt);
      equal(fields.map((f) => f.label), ['KLANTNAAM', 'PROCES', 'JA / NEE', 'PLAK HIER DE NOTULEN']);
      equal(fields[1].hint, 'bijv. inkoopproces', 'voorbeeld');
      equal(fields[2].options, ['JA', 'NEE'], 'keuzes');
      equal(fields.map((f) => f.long), [false, false, false, true], 'lang veld');
    });
    await test('fillPlaceholders: alleen wat is ingevuld, overal; de rest blijft staan', () => {
      const filled = ns.ui.fillPlaceholders(prompt, { KLANTNAAM: ' Bakkerij Jansen ', 'JA / NEE': '   ' });
      equal(filled, 'Voor Bakkerij Jansen in het [PROCES, bijv. inkoopproces]: kies [JA / NEE]. [PLAK HIER DE NOTULEN] en nog eens Bakkerij Jansen.');
    });

    /* ---- content: controles en laden ---- */
    describe('Controles op adressen en paden (js/content.js)');
    const { ID_PATTERN, LOCAL_PATH, HTTPS_URL } = ns.content.patterns;
    await test('adres (id): kleine letters, cijfers en streepjes, tot 80 tekens', () => {
      ok(ID_PATTERN.test('notulen-review-2'), 'goed adres');
      ['Notulen', 'met spatie', 'a/b', 'x'.repeat(81), ''].forEach((id) => ok(!ID_PATTERN.test(id), `fout adres '${id.slice(0, 12)}'`));
    });
    await test('eigen pad: wel een bestand op de site, geen ander schema of domein', () => {
      ['assets/videos/demo.mp4', 'demos/player.html#notulen'].forEach((path) => ok(LOCAL_PATH.test(path), path));
      ['javascript:alert(1)', 'https://elders.nl/x', '//elders.nl/x', '/\\elders.nl', 'data:text/html,x', 'a b.png'].forEach((path) => ok(!LOCAL_PATH.test(path), path));
    });
    await test('link: alleen https://', () => {
      ok(HTTPS_URL.test('https://visservisser.sharepoint.com/x'), 'https');
      ['http://x.nl', 'javascript:x', 'https://x.nl/"onmouseover'].forEach((url) => ok(!HTTPS_URL.test(url), url));
    });

    describe('Inhoud laden (js/content.js)');
    const rows = [
      { namespace: 'ai-test', type: 'meta', id: 'bron', data: {}, position: 0, status: 'published' },
      { namespace: 'ai-test', type: 'phase', id: 'planning', data: { label: 'Planning', short: 'Plan', accent: 'teal', icon: 'map' }, position: 10, status: 'published' },
      { namespace: 'ai-test', type: 'usecase', id: 'notulen', data: { title: 'Notulen', phase: 'planning', intro: 'x', video: 'javascript:alert(1)', prompts: [{ label: 'Stap 1 · Lezen', text: 'Lees [STUK]' }, { text: 'Vat samen' }] }, position: 10, status: 'published' },
      { namespace: 'ai-test', type: 'prompt', id: 'los', data: { title: 'Losse prompt', phase: 'onbekend', prompt: 'Tekst' }, position: 10, status: 'published' },
      { namespace: 'ai-test', type: 'prompt', id: 'Fout Adres', data: { title: 'X', phase: 'planning', prompt: 'Y' }, position: 20, status: 'published' },
      { namespace: 'ai-test', type: 'prompt', id: 'weg', data: { title: 'In de prullenbak', phase: 'planning', prompt: 'Z' }, position: 30, status: 'trash' },
      { namespace: 'ai-test', type: 'setting', id: 'site', data: { tagline: 'Concept' }, position: 0, status: 'draft' }
    ];
    await test('fromRows: zonder rij meta/bron is de database (nog) niet leidend', () => {
      equal(ns.content.fromRows(rows.filter((row) => row.type !== 'meta')), null);
    });
    await test('load: prullenbak en ongeldige adressen eruit, prompts uit de usecase erbij', () => {
      ns.content.load(ns.content.fromRows(rows));
      equal(ns.content.usecases.map((u) => u.id), ['notulen']);
      equal(ns.content.prompts.map((p) => p.id).sort(), ['los', 'notulen-1', 'notulen-2']);
      equal(ns.content.usecaseById.get('notulen').promptIds, ['notulen-1', 'notulen-2']);
    });
    await test('load: een pad met een ander schema wordt genegeerd, met een melding', () => {
      equal(ns.content.usecaseById.get('notulen').video, '');
      ok(ns.content.issues.some((issue) => issue.includes('javascript:')), 'melding over het pad');
    });
    await test('load: onbekende fase wordt de eerste, met een melding', () => {
      equal(ns.content.promptById.get('los').phase.id, 'planning');
      ok(ns.content.issues.some((issue) => issue.includes("onbekende fase 'onbekend'")), 'melding over de fase');
    });
    await test('load: alleen gepubliceerde teksten van de site', () => {
      equal(ns.content.settings.tagline, undefined);
    });
    await test('search: vindt usecases en prompts op een woord uit de tekst', () => {
      const found = ns.content.search('notulen');
      equal(found.usecases.map((u) => u.id), ['notulen']);
      ok(found.prompts.length >= 2, 'de prompts uit de usecase');
    });
    await test('losse prompt: vervolgstappen en een versie zonder licentie (alleen bij licentie)', () => {
      const extra = rows.concat([
        { namespace: 'ai-test', type: 'prompt', id: 'twee-stappen', data: { title: 'Mail beantwoorden', phase: 'planning', license: true, prompt: 'Zoek de mail [ONDERWERP]', promptBasic: 'Lees de geplakte mail', noteBasic: 'Plak de mail', followUps: [{ label: 'Stap 2 · Antwoord', text: 'Schrijf een antwoord' }, { label: 'Leeg', text: ' ' }, { text: 'Korter' }] }, position: 40, status: 'published' },
        { namespace: 'ai-test', type: 'prompt', id: 'gratis', data: { title: 'Gratis', phase: 'planning', license: false, prompt: 'Tekst', promptBasic: 'Overbodig' }, position: 50, status: 'published' }
      ]);
      ns.content.load(ns.content.fromRows(extra));
      const prompt = ns.content.promptById.get('twee-stappen');
      equal([prompt.promptLabel, prompt.followUps, prompt.promptBasic, prompt.noteBasic], ['Stap 1', [{ label: 'Stap 2 · Antwoord', text: 'Schrijf een antwoord' }, { label: 'Stap 3', text: 'Korter' }], 'Lees de geplakte mail', 'Plak de mail']);
      equal(ns.content.promptById.get('gratis').promptBasic, '', 'geen versie zonder licentie bij een gratis prompt');
      equal(ns.content.promptById.get('notulen-1').followUps, [], 'prompt uit een usecase');
      equal(ns.content.search('geplakte').prompts.map((p) => p.id), ['twee-stappen'], 'zoeken in de versie zonder licentie');
    });
    await test('licenseMatch: een prompt met ook een versie zonder licentie past bij ieder filter', () => {
      equal(['all', 'no', 'yes'].map((wanted) => ns.blocks.licenseMatch(wanted, 'both')), [true, true, true]);
      equal(['no', 'yes'].map((wanted) => ns.blocks.licenseMatch(wanted, true)), [false, true]);
    });

    /* ---- kinds ---- */
    describe('Soortenregister (js/kinds.js)');
    await test('adres en menu bij een soort', () => {
      equal(ns.kinds.href('agent', 'copilot-chat'), '#/agent/copilot-chat');
      equal(ns.kinds.byRoute('training').type, 'training');
      equal([ns.kinds.navFor('usecase'), ns.kinds.navFor('prompts'), ns.kinds.navFor('ideeen'), ns.kinds.navFor('beheer')], ['usecases', 'prompts', 'ideeen', '']);
      equal([ns.kinds.navFor('mijn'), ns.kinds.navFor('promptbouwer'), ns.kinds.navFor('constructor')], ['mijn', 'prompts', ''], 'mijn gegevens, promptbouwer');
    });

    /* ---- mijn gegevens ---- */
    describe('Mijn gegevens (js/profile.js, opslag nagebootst)');
    // Niets in de echte opslag van deze browser: get/set even in het geheugen
    const realGet = ns.ui.storage.get;
    const realSet = ns.ui.storage.set;
    const realRemove = ns.ui.storage.remove;
    const memory = {};
    Object.assign(ns.ui.storage, {
      get: (key, fallback) => (key in memory ? JSON.parse(memory[key]) : fallback),
      set: (key, value) => { memory[key] = JSON.stringify(value); return true; },
      remove: (key) => { delete memory[key]; }
    });
    try {
      await test('vult precies die plaatshouders: [NAAM] en [FUNCTIE] wel, [NAAM AFZENDER] en [NAAM EN FUNCTIE] niet', () => {
        ns.profile.set({ naam: ' Sanne de Vries ', functie: 'Senior auditor', boekjaar: '' });
        equal(['NAAM', 'FUNCTIE, bijv. senior auditor', 'naam', 'NAAM AFZENDER', 'NAAM EN FUNCTIE', 'KLANTNAAM'].map((key) => ns.profile.valueFor(key)), ['Sanne de Vries', 'Senior auditor', 'Sanne de Vries', '', '', '']);
        equal([ns.profile.firstName(), ns.profile.initials()], ['Sanne', 'SV']);
      });
      await test('boekjaar: alleen als je dat wilt; automatisch tot en met juni het vorige jaar; [VORIG JAAR] één eerder', () => {
        equal(ns.profile.valueFor('JAAR'), '', 'niet invullen');
        ns.profile.set({ boekjaar: 'auto' });
        equal([ns.profile.valueFor('JAAR', '2026-03-15'), ns.profile.valueFor('VORIG JAAR', '2026-03-15'), ns.profile.valueFor('JAAR', '2026-10-31')], ['2025', '2024', '2026']);
        ns.profile.set({ boekjaar: '2027' });
        equal(ns.profile.valueFor('BOEKJAAR'), '2027', 'vast jaar');
      });
      await test('fill: je gegevens erin, klantgegevens blijven [PLAATSHOUDER]; canFill zegt of er iets te halen is', () => {
        const text = 'Mail aan [KLANTNAAM] over [JAAR]. Onderteken met [NAAM], [FUNCTIE].';
        equal(ns.profile.fill(text), 'Mail aan [KLANTNAAM] over 2027. Onderteken met Sanne de Vries, Senior auditor.');
        ok(ns.profile.canFill('Groet, [NAAM]') && !ns.profile.canFill('Voor [KLANTNAAM]'), 'canFill');
      });
      await test('wissen: niets meer bewaard, prompts tonen weer de plaatshouders', () => {
        ns.profile.clear();
        equal([Object.keys(memory).length, ns.profile.fill('Groet, [NAAM]'), ns.profile.filled()], [0, 'Groet, [NAAM]', false]);
      });
    } finally {
      ns.profile.clear(); // nog in het geheugen: je echte gegevens in deze browser blijven staan
      Object.assign(ns.ui.storage, { get: realGet, set: realSet, remove: realRemove });
    }

    /* ---- seizoenskompas ---- */
    describe('Seizoenskompas (js/compass.js, data/seizoenen.js)');
    const auditSeasons = ns.compass.seasons({}, 'audit');
    await test('zonder seizoenen in Beheer: de startwaarden van de discipline; onzin valt weg', () => {
      equal(auditSeasons.length, 4, 'audit');
      equal(ns.compass.seasons({ seasons: [{ title: 'Eigen', months: [13, 0, 3, '4'] }, { title: '', months: [1] }, { months: [2] }] }, 'audit').map((s) => [s.title, s.months]), [['Eigen', [3, 4]]]);
      equal(ns.compass.seasons({}, 'bestaat-niet'), [], 'geen kompas');
    });
    await test('wat nu speelt: het langst lopende seizoen eerst (december: interim, dan de voorraad)', () => {
      equal(ns.compass.active(auditSeasons, '2026-12-05').map((s) => s.title), ['Planning en interimcontroles', 'Voorraadinventarisaties']);
      equal(ns.compass.active(auditSeasons, '2027-03-01').map((s) => s.title), ['Risico-inschatting, controle en afronding']);
    });
    await test('wat hierna komt: een seizoen dat nog niet speelt, met de maand waarin het begint', () => {
      const coming = ns.compass.next(auditSeasons, '2026-11-10');
      equal([coming.season.title, coming.month], ['Voorraadinventarisaties', 12]);
      equal(ns.compass.next(auditSeasons, '2026-06-20').season.title, 'Planning en jaarovergang dossier');
    });
    await test('fasen van nu: uit de seizoenen die spelen, het belangrijkste eerst, alleen bestaande fasen', () => {
      const realCockpit = ns.cockpit;
      const realPhases = ns.content.phaseById;
      ns.cockpit = { activeId: () => 'audit' };
      ns.content.phaseById = new Map(['planning', 'beheersing', 'gegevensgericht'].map((id) => [id, { id }]));
      try {
        const now = ns.compass.nowPhases({}, '2026-12-05');
        equal(now.map((entry) => [entry.phase.id, entry.season.title]), [
          ['beheersing', 'Planning en interimcontroles'],
          ['planning', 'Planning en interimcontroles'],
          ['gegevensgericht', 'Voorraadinventarisaties']
        ]);
      } finally {
        ns.cockpit = realCockpit;
        ns.content.phaseById = realPhases;
      }
    });
    await test('maanden als tekst: aaneengesloten als bereik, ook over de jaarwisseling', () => {
      equal([ns.compass.monthsText([11, 12, 1]), ns.compass.monthsText([1, 4, 7, 10]), ns.compass.monthsText([7, 8, 9]), ns.compass.monthsText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])], ['nov – jan', 'jan, apr, jul, okt', 'jul – sep', 'het hele jaar']);
    });

    /* ---- agents per fase ---- */
    describe('Agents & tools per fase (js/view-agents.js)');
    await test('groepen: eerst de fasen van het seizoen, dan "In elke fase", dan de rest in de volgorde van de fasen', () => {
      const realPhases = ns.content.phases;
      const [a, b, c, d] = ['planning', 'beheersing', 'gegevensgericht', 'afronding'].map((id) => ({ id, label: id }));
      ns.content.phases = [a, b, c, d];
      try {
        const agents = [
          { id: 'breed', phases: [a, b, c] }, // hooguit één fase niet: in elke fase
          { id: 'geen', phases: [] },
          { id: 'twee', phases: [a, c] },
          { id: 'een', phases: [b] }
        ];
        const result = ns.views.agents.groups(agents, [{ phase: c, season: { title: 'Voorraad' } }]);
        equal(result.map((g) => [g.phase ? g.phase.id : 'elke', g.items.map((x) => x.id), g.season ? g.season.title : '']), [
          ['gegevensgericht', ['twee'], 'Voorraad'],
          ['elke', ['breed', 'geen'], ''],
          ['planning', ['twee'], ''],
          ['beheersing', ['een'], '']
        ]);
      } finally {
        ns.content.phases = realPhases;
      }
    });

    /* ---- mag dit? ---- */
    describe('Mag dit? (js/check.js, volgens het AI-beleid)');
    const tool = (dataLevel, extra) => Object.assign({ title: 'Tool', kind: 'Eigen agent', status: 'Beschikbaar', dataLevel, web: false, useFor: [], notFor: [] }, extra);
    await test('ChatGPT, Claude of een andere tool via de browser: voor je werk altijd nee (ook met algemene data)', () => {
      const answer = ns.check.verdict(ns.check.OTHER, 'algemeen');
      equal(answer.tone, 'nee');
      ok(answer.reasons.some((line) => /persoonlijk|Buiten je werk/.test(line)), 'de uitzondering voor persoonlijk gebruik staat erbij');
    });
    await test('de tabel uit het beleid: Copilot t/m klantdata (persoonsgegevens: mits), hoog-risico alleen in-house na de CTO', () => {
      const copilot = tool('vertrouwelijk', { kind: 'Microsoft-standaard' });
      equal(['algemeen', 'persoon', 'klant', 'hoog'].map((data) => ns.check.verdict(copilot, data).tone), ['ja', 'mits', 'ja', 'nee'], 'Copilot');
      equal(['algemeen', 'persoon', 'klant', 'hoog'].map((data) => ns.check.verdict(tool('hoog'), data).tone), ['ja', 'mits', 'ja', 'mits'], 'in-house');
      equal(['algemeen', 'persoon', 'klant'].map((data) => ns.check.verdict(tool('algemeen'), data).tone), ['ja', 'nee', 'nee'], 'alleen algemeen');
      equal(['algemeen', 'klant'].map((data) => ns.check.verdict(tool('', { kind: '' }), data).tone), ['ja', 'onbekend'], 'geen soort en niets vastgelegd');
      ok(ns.check.verdict(copilot, 'klant').reasons.some((line) => /Werk-modus/.test(line) && /licentie/.test(line)), 'Copilot: ingelogd en de Werk-modus, licentie maakt niet uit');
    });
    await test('niets vastgelegd: het beleid per soort (Copilot met of zonder licentie t/m klantdata, extern alleen algemeen)', () => {
      const ms = tool('', { kind: 'Microsoft-standaard', title: 'Microsoft 365 Copilot (met licentie)' });
      equal(['algemeen', 'persoon', 'klant', 'hoog'].map((data) => ns.check.verdict(ms, data).tone), ['ja', 'mits', 'ja', 'nee'], 'Microsoft-standaard');
      equal(['klant', 'persoon'].map((data) => ns.check.verdict(tool('', { kind: 'Extern product' }), data).tone), ['nee', 'nee'], 'extern product');
      equal([ns.check.verdict(tool(''), 'klant').tone, ns.check.verdict(tool('', { web: true }), 'klant').tone], ['ja', 'nee'], 'eigen agent, met webtoegang alleen algemeen');
      equal(ns.check.verdict(tool('hoog', { kind: 'Extern product' }), 'klant').tone, 'ja', 'wat het AI-team vastlegt gaat voor');
    });
    await test('status, Work + Web en twijfel', () => {
      equal([ns.check.verdict(tool('vertrouwelijk', { status: 'Pilot' }), 'algemeen').tone, ns.check.verdict(tool('vertrouwelijk', { status: 'In ontwikkeling' }), 'algemeen').tone], ['mits', 'nee'], 'status');
      ok(ns.check.verdict(tool('vertrouwelijk', { web: true }), 'algemeen').reasons.some((line) => /webbronnen/.test(line)), 'webbronnen extra controleren');
      ok(/Bij twijfel/.test(ns.check.verdict(tool('', { kind: '' }), 'klant').doubt) && !ns.check.verdict(tool('vertrouwelijk'), 'klant').doubt, 'twijfel alleen bij mits of niet vastgesteld');
    });
    await test('naar de klant: harde feiten aan de bron, niet letterlijk overnemen, het oordeel blijft van jou (niet bij nee)', () => {
      ok(ns.check.verdict(tool('vertrouwelijk'), 'klant', 'klant').reasons.some((line) => /oordeel/.test(line) && /eigen woorden/.test(line)), 'advies');
      ok(!ns.check.verdict(ns.check.OTHER, 'klant', 'klant').reasons.some((line) => /oordeel/.test(line)), 'niet bij nee');
    });

    /* ---- promptbouwer ---- */
    describe('Promptbouwer (js/view-builder.js)');
    await test('opbouw: rol, doel, context, bron en verwachting, lege stappen vallen weg', () => {
      const text = ns.views.builder.compose({ role: 'Je bent een ervaren auditor', goal: 'Vat de notulen samen', source: 'het bijgevoegde document', onlySource: true, formats: ['een tabel', 'maximaal 200 woorden'], extras: ['Stel me eerst vragen als iets onduidelijk is.'] });
      equal(text, 'Je bent een ervaren auditor.\n\nVat de notulen samen.\n\nGebruik het bijgevoegde document. Gebruik alleen deze bron; staat iets er niet in, zeg dat dan.\n\nLever het op als een tabel en maximaal 200 woorden.\n\nStel me eerst vragen als iets onduidelijk is.');
    });
    await test('meter: leeg 0, alles ingevuld 100, een kort doel of korte context telt half', () => {
      const full = { role: 'Je bent een auditor', goal: 'Vat de notulen samen in besluiten, acties en open punten', context: 'Het overleg ging over de planning van de controle bij een klant', source: 'de Teams-vergadering', formats: ['een tabel'], extras: ['x'] };
      equal([ns.views.builder.score({}).score, ns.views.builder.score(full).score], [0, 100]);
      equal(ns.views.builder.score({ goal: 'Vat samen', context: 'Voor het team' }).score, 30);
    });
    /* ---- AI-brevetten ---- */
    describe('AI-brevetten (js/brevet.js, js/brevet-data.js, js/account.js)');
    const B = ns.brevet;
    // Een moment om 12 uur 's middags (lokale tijd), zodat de dag vast ligt
    const noon = (day, hour) => {
      const [y, m, d] = day.split('-').map(Number);
      return new Date(y, m - 1, d, hour || 12, 0, 0).toISOString();
    };
    const fact = (kind, item, day, detail) => ({ kind, item, at: noon(day), detail });
    const cadetFacts = (day) => [fact('tour_done', '', day), fact('profile_done', '', day), fact('policy_check', '', day)];
    await test('gebruik telt per uniek ding, en hoogstens 25 miles per dag', () => {
      const facts = ['a', 'b', 'c', 'd', 'e', 'f', 'a'].map((id) => fact('prompt_used', id, '2026-10-05'));
      const result = B.compute(facts, { today: '2026-10-05' });
      equal([result.stats.prompts, result.miles], [6, 25]);
      ok(result.entries.some((entry) => entry.capped), 'de zesde prompt staat als plafond in het logboek');
      equal(B.compute(facts.concat(fact('prompt_used', 'g', '2026-10-06')), { today: '2026-10-06' }).miles, 30, 'een nieuwe dag, nieuwe ruimte');
    });
    await test('een brevet = genoeg miles én de checkride (ook van de vorige)', () => {
      equal(B.compute(cadetFacts('2026-10-01'), { today: '2026-10-01' }).level, 0, 'Cadet');
      equal(B.compute(cadetFacts('2026-10-01').slice(0, 2), { today: '2026-10-01' }).level, -1, 'zonder check nog geen brevet');
      const rich = cadetFacts('2026-10-01').concat(fact('bonus', 'b1', '2026-10-02', { miles: 900, reason: 'test' }));
      const result = B.compute(rich, { today: '2026-10-02' });
      equal([result.level, result.next.level.id, result.next.milesNeeded], [0, 'copilot', 0], 'veel miles, maar zonder checkride geen Co-pilot');
      equal(result.next.checks.map((check) => check.stat), ['prompts', 'demos', 'trainings', 'weeks']);
    });
    await test('puntenitems: eigen items per laag, automatische items, eigen namen en checkrides samenstellen', () => {
      const saved = ns.content.brevetRules;
      try {
        ns.content.brevetRules = {
          basis: {
            items: [{ id: 'agent-gebouwd', name: 'Agent gebouwd', miles: 75 }, { id: 'demo-team', name: 'Demo in het teamoverleg', miles: 30, repeat: true }],
            activities: { tip_read: { miles: 2 } },
            labels: { prompt_used: 'Prompt gebruikt' },
            checks: { copilot: { demos: 0, 'activity:tip_read': 3, 'item:agent-gebouwd': 1 } }
          },
          own: {
            items: [{ id: 'agent-gebouwd', miles: 100 }, { id: 'demo-team', off: true }, { id: 'eigen', name: 'Alleen hier', miles: 10 }, { id: 'ONGELDIG', name: 'x', miles: 1 }],
            activities: { tip_read: { miles: 4, name: 'Tip uitgelezen' } },
            checks: { copilot: { 'activity:tip_read': 0 } }
          }
        };
        const r = B.rules();
        equal(r.items.map((i) => [i.id, i.name, i.miles, i.repeat, i.off]), [['agent-gebouwd', 'Agent gebouwd', 100, false, false], ['demo-team', 'Demo in het teamoverleg', 30, true, true], ['eigen', 'Alleen hier', 10, false, false]], 'items samengevoegd op id; een ongeldig adres telt niet');
        equal([r.activities.tip_read.miles, r.activities.tip_read.name, r.activities.agent_opened.miles], [4, 'Tip uitgelezen', 0], 'automatisch: aan bij de discipline, de rest uit');
        equal(r.checks.copilot.map((c) => [c.stat, c.need]), [['prompts', 10], ['trainings', 1], ['weeks', 4], ['item:agent-gebouwd', 1]], 'demo\'s weg, tip_read eerst erbij en bij de discipline weer weg, het eigen item erbij');
        equal(r.checks.copilot[3].label, 'Agent gebouwd', 'de naam van het eigen item');
        equal([B.label({ kind: 'prompt_used', item: 'a', detail: {} }, r), B.label({ kind: 'activity', item: 'tip_read:x', detail: { activity: 'tip_read' } }, r), B.label({ kind: 'item_awarded', item: 'oud', detail: { item: 'oud', name: 'Oud item' } }, r)], ['Prompt gebruikt', 'Tip uitgelezen', 'Oud item'], 'namen in het logboek');
        const facts = [
          fact('activity', 'tip_read:t1', '2026-10-05', { activity: 'tip_read' }),
          fact('activity', 'tip_read:t1', '2026-10-05', { activity: 'tip_read' }),
          fact('activity', 'tip_read:t2', '2026-10-05', { activity: 'tip_read' }),
          fact('activity', 'agent_opened:a1', '2026-10-05', { activity: 'agent_opened' }),
          fact('item_awarded', 'agent-gebouwd', '2026-10-06', { item: 'agent-gebouwd', name: 'Agent gebouwd', miles: 75 }),
          fact('item_awarded', 'demo-team-1', '2026-10-06', { item: 'demo-team', name: 'Demo', miles: 30 }),
          fact('item_awarded', 'weg', '2026-10-06', { item: 'weg', name: 'Bestaat niet meer', miles: 20 })
        ];
        const result = B.compute(facts, { rules: r, today: '2026-10-06' });
        equal([result.stats['activity:tip_read'], result.stats['activity:agent_opened'], result.stats['item:agent-gebouwd']], [2, 1, 1], 'tellen voor een checkride (ook een item dat uit staat)');
        equal(result.miles, 8 + 100 + 0 + 20, 'tip 2× 4, agent-item 100 (miles van nu), demo uit, verdwenen item: de miles van toen');
        equal(result.entries.filter((e) => e.kind === 'activity').length, 2, 'een automatisch item dat uit staat, geeft geen regel in het logboek');
        const capped = B.compute(Array.from({ length: 10 }, (u, i) => fact('activity', 'tip_read:x' + i, '2026-10-07', { activity: 'tip_read' })), { rules: r, today: '2026-10-07' });
        equal(capped.miles, 25, 'automatische items vallen onder het plafond per dag');
      } finally {
        ns.content.brevetRules = saved;
      }
    });
    await test('automatische items: alleen als ze aan staan, en de tip van de week alleen in zijn eigen week', () => {
      const C = ns.content;
      const r = B.rules({ activities: { weekly_tip: { miles: 10 }, tip_read: { miles: 2 } } });
      try {
        C.load({ phase: [], usecase: [], prompt: [], tip: [{ id: 'week', title: 'Tip', summary: 's', steps: ['a'], release: '2026-10-02' }, { id: 'gewoon', title: 'Tip 2', summary: 's', steps: ['a'] }], training: [], agent: [], setting: {} });
        equal(B.activitiesFor('view_tip', 'week', r, '2026-10-05').map((a) => a.activity), ['tip_read', 'weekly_tip'], 'binnen de week');
        equal(B.activitiesFor('view_tip', 'week', r, '2026-10-09').map((a) => a.activity), ['tip_read'], 'een week later niet meer');
        equal(B.activitiesFor('view_tip', 'gewoon', r, '2026-10-05').map((a) => a.item), ['tip_read:gewoon'], 'een gewone tip');
        equal(B.activitiesFor('open_agent', 'x', r, '2026-10-05'), [], 'uit: niets vastleggen');
        const asCheck = B.rules({ checks: { captain: { 'activity:agent_opened': 2 } } });
        equal(B.activitiesFor('open_agent', 'x', asCheck, '2026-10-05').map((a) => a.activity), ['agent_opened'], 'zonder miles, maar een eis in een checkride: wel vastleggen');
      } finally {
        C.load();
      }
    });
    await test('insturen hoogstens 3 keer per week; vliegritme bij 3 actieve dagen in een week', () => {
      const sent = ['r1', 'r2', 'r3', 'r4'].map((ref) => fact('idea_sent', ref, '2026-10-06'));
      equal(B.compute(sent, { today: '2026-10-06' }).miles, 30);
      const days = ['2026-10-05', '2026-10-07', '2026-10-09', '2026-10-13', '2026-10-14'].map((day) => fact('active_day', day, day));
      const result = B.compute(days, { today: '2026-10-14' });
      equal([result.miles, result.stats.weeks, result.lastActive], [15, 2, '2026-10-14'], 'één week met 3 dagen, twee weken actief');
    });
    await test('testervaring: per agent één keer miles, buiten het plafond per dag; telt niet als insturen', () => {
      const prompts = ['a', 'b', 'c', 'd', 'e'].map((id) => fact('prompt_used', id, '2026-10-06'));
      const tests = ['agent-1', 'agent-2', 'agent-1'].map((id) => fact('test_shared', id, '2026-10-06'));
      const result = B.compute(prompts.concat(tests), { today: '2026-10-06' });
      equal([result.stats.tests, result.miles], [2, 25 + 2 * 25], 'twee agents (de tweede keer bij dezelfde telt niet), en het plafond voor gebruik raakt hem niet');
      equal(B.compute(tests, { rules: B.rules({ miles: { test_shared: 40 } }), today: '2026-10-06' }).miles, 80, 'instelbaar bij de regels');
      ok(B.SELF_KINDS.includes('test_shared') && B.NOT_SENT.includes('testfeedback') && B.NOT_SENT.includes('invliegen'), 'zelf vast te leggen; een testervaring en een invliegverzoek tellen niet als insturen');
      equal(B.statLabel('tests', 3), 'agents getest (testervaring gedeeld)', 'als eis in een checkride');
    });
    await test('royalty\'s: collega\'s die jouw prompt gebruiken (elk één keer, nooit jijzelf), met een maandplafond', () => {
      const all = [
        { email: 'a@x.nl', kind: 'prompt_author', item: 'p1', at: noon('2026-09-01') },
        { email: 'a@x.nl', kind: 'prompt_used', item: 'p1', at: noon('2026-09-02') },
        { email: 'b@x.nl', kind: 'prompt_used', item: 'p1', at: noon('2026-09-03') },
        { email: 'b@x.nl', kind: 'prompt_used', item: 'p1', at: noon('2026-10-03') },
        { email: 'c@x.nl', kind: 'prompt_used', item: 'p1', at: noon('2026-10-04') },
        { email: 'c@x.nl', kind: 'prompt_used', item: 'p2', at: noon('2026-10-04') }
      ];
      equal(B.royaltiesFrom(all, 'a@x.nl').sort((x, y) => x.month.localeCompare(y.month)), [{ item: 'p1', month: '2026-09', users: 1 }, { item: 'p1', month: '2026-10', users: 1 }]);
      const result = B.compute([], { today: '2026-10-10', royalties: [{ item: 'p1', month: '2026-10', users: 30 }] });
      equal([result.miles, result.stats.colleagues, result.entries[0].capped], [100, 30, true]);
    });
    await test('regels uit Beheer: namen, drempels en miles; onzin valt terug op de standaard', () => {
      const r = B.rules({ copilotName: 'First Officer', copilotMiles: 300, milesPrompt: 7, captainMiles: 'veel', cadetPerks: ['', 'Eigen logboek'] });
      equal([r.levels[1].name, r.levels[1].miles, r.miles.prompt_used, r.levels[2].miles, r.levels[0].perks], ['First Officer', 300, 7, 1000, ['Eigen logboek']]);
      equal(B.compute([fact('prompt_used', 'a', '2026-10-01')], { rules: r, today: '2026-10-01' }).miles, 7);
    });
    await test('voordelen: standaard alleen bij Cadet (de rest is nog geheim); ingevuld in Beheer staan ze er', () => {
      equal(B.defaults().levels.map((level) => level.perks.length > 0), [true, false, false, false]);
      equal(B.rules({ captainPerks: ['Testpiloot'] }).levels.map((level) => level.perks.length > 0), [true, false, true, false]);
    });
    await test('regels in lagen: standaard, dan alle disciplines, dan de eigen discipline (leeg = de laag eronder)', () => {
      const saved = { settings: ns.content.settings, brevetRules: ns.content.brevetRules };
      try {
        ns.content.settings = {};
        ns.content.brevetRules = {
          basis: { levels: { copilot: { name: 'First Officer', miles: 300, perks: ['Voorrang op een licentie'] } }, miles: { prompt_used: 6, adopted: { idee: 200 } }, checks: { copilot: { prompts: 12 } } },
          own: { levels: { copilot: { miles: 200 } }, miles: { prompt_used: 8 }, caps: { usagePerDay: 40 }, checks: { copilot: { prompts: '' } } }
        };
        const r = B.rules();
        equal([r.levels[1].name, r.levels[1].miles, r.levels[1].perks, r.miles.prompt_used, r.miles.adopted.idee, r.caps.usagePerDay, r.checks.copilot[0].need],
          ['First Officer', 200, ['Voorrang op een licentie'], 8, 200, 40, 12]);
        const basisOnly = B.rules(null, { basisOnly: true });
        equal([basisOnly.levels[1].miles, basisOnly.miles.prompt_used, basisOnly.caps.usagePerDay], [300, 6, 25], 'zonder de eigen laag');
        equal(B.rules({ checks: { copilot: { prompts: 0 } } }).checks.copilot.map((check) => check.stat), ['demos', 'trainings', 'weeks'], 'een eis op 0: weggehaald uit de checkride');
        equal(B.defaults().checks.copilot[0].need, 10, 'de standaard verandert niet mee');
      } finally {
        ns.content.settings = saved.settings;
        ns.content.brevetRules = saved.brevetRules;
      }
    });
    await test('actief = de laatste 90 dagen; ISO-weken', () => {
      equal(B.compute(cadetFacts('2026-06-01'), { today: '2026-10-01' }).active, false);
      equal(B.compute(cadetFacts('2026-08-01'), { today: '2026-10-01' }).active, true);
      equal([B.weekOf('2026-01-01'), B.weekOf('2024-12-30'), B.weekOf('2026-11-02')], ['2026-W01', '2025-W01', '2026-W45']);
    });
    await test('nieuw in de brevetten: zonder feiten onderaan de ladder (geen brevet, 0 miles)', () => {
      const result = B.compute([], { today: '2026-11-11' });
      equal([result.level, result.miles, result.next.index], [-1, 0, 0]);
    });
    await test('account: de oude demo verdwijnt uit de browser; een sessie van buiten V&V telt niet', () => {
      const S = ns.ui.storage;
      const saved = S.get('account', null);
      const later = Date.now() + 3600000;
      try {
        S.set('brevet-demo', { version: 1, accounts: [{ email: 'fatima.el.amrani@demo.cockpit' }], facts: [] });
        S.set('brevet-demo-als', 'fatima.el.amrani@demo.cockpit');
        S.set('account', { token: 't', refresh: 'r', email: 'iemand@gmail.com', expiresAt: later });
        ns.account.init(ns.config);
        equal([S.get('brevet-demo', null), S.get('brevet-demo-als', null), S.get('account', null), ns.account.current()], [null, null, null, null]);
        S.set('account', { token: 't', refresh: 'r', email: 'jan.jansen@visser-visser.nl', expiresAt: later });
        ns.account.init(ns.config);
        equal(ns.account.current().email, 'jan.jansen@visser-visser.nl');
        equal([ns.brevetData.isDemo, ns.brevetData.seed, ns.account.become], [undefined, undefined, undefined], 'geen demo meer');
      } finally {
        if (saved) S.set('account', saved);
        else S.remove('account');
        ns.account.init(ns.config);
      }
    });
    await test('account: alleen V&V-adressen; het e-mailadres uit het token', () => {
      const part = window.btoa(JSON.stringify({ email: 'Jan.Jansen@Visser-Visser.nl' })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      equal(ns.account.emailOfToken('x.' + part + '.y'), 'jan.jansen@visser-visser.nl');
      equal([ns.account.allowed('jan@visser-visser.nl'), ns.account.allowed('jan@gmail.com'), ns.account.allowed('geen adres')], [true, false, false]);
    });
    /* ---- AI-specialist invliegen ---- */
    describe('AI-specialist invliegen (js/specialist.js)');
    await test('volgorde in Beheer: open eerst, dan urgentie, dan de vroegste datum, dan het nieuwste', () => {
      const item = (id, status, wanneer, datum, created) => ({ id, status, details: { wanneer, datum }, created_at: created });
      const sorted = ns.specialist.sort([
        item('klaar', 'gerealiseerd', 'week', '', '2026-11-01'),
        item('later', 'nieuw', 'geen-haast', '', '2026-11-03'),
        item('gepland', 'gepland', 'week', '', '2026-11-02'),
        item('week-laat', 'nieuw', 'week', '2026-11-20', '2026-11-03'),
        item('week-vroeg', 'nieuw', 'week', '2026-11-10', '2026-11-01'),
        item('week-zonder', 'nieuw', 'week', '', '2026-11-04')
      ]);
      equal(sorted.map((i) => i.id), ['week-vroeg', 'week-laat', 'week-zonder', 'later', 'gepland', 'klaar']);
    });
    await test('chat in Teams met het adres en een bericht; initialen van de specialist', () => {
      equal(ns.specialist.teamsLink('ai@voorbeeld.nl', 'Hoi & dag'), 'https://teams.microsoft.com/l/chat/0/0?users=ai%40voorbeeld.nl&message=Hoi%20%26%20dag');
      equal([ns.specialist.initials('Sanne de Vries'), ns.specialist.initials('Joost'), ns.specialist.initials('')], ['SV', 'J', 'AI']);
    });
    /* ---- Agents in testfase ---- */
    describe('Agents in testfase (js/agent-test.js)');
    await test('status: Testfase (een oude Pilot ook), met criteria, datum, groep en vaktechniek', () => {
      const saved = Object.assign({}, ns.content);
      try {
        ns.content.load({ phase: [], usecase: [], prompt: [], tip: [], training: [], setting: {}, agent: [
          { id: 'oud', title: 'Oude pilot', kind: 'Eigen agent', status: 'Pilot' },
          { id: 'nieuw', title: 'Nieuwe agent', kind: 'Eigen agent', status: 'Testfase', testCriteria: ['Klopt de samenvatting?', 'Scheelt het tijd?'], testUntil: '2026-12-01', testGroup: 'Team Noord', review: 'loopt' },
          { id: 'fout', title: 'Rare waarden', kind: 'Eigen agent', status: 'Testfase', testUntil: 'volgende week', review: 'misschien' },
          { id: 'klaar', title: 'Geaccepteerd', kind: 'Eigen agent', status: 'Beschikbaar' }
        ] });
        const A = ns.content.agentById;
        equal([A.get('oud').status, A.get('oud').testing], ['Testfase', true], 'Pilot wordt Testfase');
        equal([A.get('nieuw').testCriteria, A.get('nieuw').testUntil, A.get('nieuw').testGroup, A.get('nieuw').review], [['Klopt de samenvatting?', 'Scheelt het tijd?'], '2026-12-01', 'Team Noord', 'loopt']);
        equal([A.get('fout').testUntil, A.get('fout').review, A.get('fout').testCriteria], ['', '', []], 'een onbekende datum of beoordeling valt weg');
        equal(A.get('klaar').testing, false);
        ok(!ns.content.AGENT_STATUSES.includes('Pilot'), 'Pilot is geen keuze meer');
      } finally {
        Object.assign(ns.content, saved);
      }
    });
    await test('testervaring: details per criterium (n.v.t. = null), zonder criteria één algemene vraag', () => {
      const T = ns.agentTest;
      const agent = { id: 'a', title: 'Agent A', testCriteria: ['Klopt het?', 'Snel genoeg?'] };
      equal(T.details(agent, ['4', 'nvt'], 'ja'), { agent: 'a', use: 'ja', scores: [{ c: 'Klopt het?', s: 4 }, { c: 'Snel genoeg?', s: null }] });
      equal(T.details(agent, ['9', ''], 'zeker').use, 'misschien', 'een onbekend antwoord wordt misschien');
      equal(T.details(agent, ['9', ''], 'ja').scores.map((s) => s.s), [null, null], 'alleen 1 tot 5');
      equal(T.criteriaOf({ testCriteria: [] }), [T.GENERAL]);
      ok(JSON.stringify(T.details({ id: 'x'.repeat(60), testCriteria: Array(8).fill('y'.repeat(200)) }, Array(8).fill('5'), 'nee')).length < 2000, 'past in de database (2000 tekens)');
    });
    await test('testervaringen samenvatten: gemiddelde per criterium, op tekst en anders op plek; andere agents tellen niet', () => {
      const T = ns.agentTest;
      const agent = { id: 'a', testCriteria: ['Klopt het?', 'Snel genoeg (aangepast)?'] };
      const item = (id, use, scores) => ({ kind: 'testfeedback', details: { agent: id, use, scores } });
      const summary = T.summarize(agent, [
        item('a', 'ja', [{ c: 'Klopt het?', s: 4 }, { c: 'Snel genoeg?', s: 2 }]),
        item('a', 'nee', [{ c: 'Snel genoeg (aangepast)?', s: 5 }, { c: 'Klopt het?', s: 5 }]),
        item('a', 'ja', [{ c: 'Klopt het?', s: null }]),
        item('b', 'ja', [{ c: 'Klopt het?', s: 1 }]),
        { kind: 'idee', details: { agent: 'a' } }
      ]);
      equal([summary.count, summary.use], [3, { ja: 2, misschien: 0, nee: 1 }]);
      equal(summary.criteria, [{ label: 'Klopt het?', average: 4.5, n: 2 }, { label: 'Snel genoeg (aangepast)?', average: 3.5, n: 2 }]);
      equal(T.summarize(agent, null).criteria.map((c) => c.average), [null, null], 'nog niets: geen gemiddelde');
    });
    await test('op de kaart en de pagina: de band, en de knop "Deel je testervaring"', () => {
      const T = ns.agentTest;
      equal(T.ribbon().textContent, 'Testfase · nog niet geaccepteerd');
      const agent = { id: 'kaart-test', title: 'Agent', testCriteria: ['Klopt het?'], testUntil: '', testGroup: '', review: 'goedgekeurd' };
      const node = T.block(agent);
      ok(node.querySelector('.test-panel__actions .btn--primary').textContent.includes('testervaring'), 'de knop');
      equal([node.querySelector('.status--success').textContent, node.querySelectorAll('.test-panel__criteria li').length], ['Goedgekeurd door vaktechniek', 1]);
    });
    /* ---- Onderhoud: zoekvragen zonder resultaat en inhoud die aandacht vraagt ---- */
    describe('Onderhoud (js/search-gaps.js, js/admin-onderhoud.js)');
    await test('zoekterm opschonen: kleine letters, cijfers weg, geen e-mailadres, link of hele zin', () => {
      const S = ns.searchGaps;
      equal([S.clean('  Materialiteit  '), S.clean('VPB 2025 aangifte'), S.clean('"transcriptie"?')], ['materialiteit', 'vpb # aangifte', 'transcriptie']);
      equal([S.clean('123456782'), S.clean('NL91 ABNA 0417 1643 00'), S.clean('jan@bakker.nl'), S.clean('https://x.nl/a'), S.clean('ab')], ['', '', '', '', ''], 'BSN, IBAN, e-mailadres, link en te kort tellen niet');
      equal(S.clean('dit is een hele lange zin die iemand plakt in het zoekveld'), '', 'meer dan zes woorden: geplakte tekst');
      ok(S.clean('x'.repeat(61)) === '' && S.clean('é'.repeat(5)) === 'ééééé', 'hoogstens 60 tekens; letters met accent blijven');
    });
    await test('zoektermen in Beheer: meest gezocht eerst, met wat ze nu vinden', () => {
      const rows = [{ term: 'facturen', searches: 2, last_at: '2026-11-01T10:00:00Z' }, { term: 'notulen', searches: 5, last_at: '2026-10-01T10:00:00Z' }, { term: '', searches: 9 }];
      equal(ns.adminOnderhoud.terms(rows, (term) => (term === 'notulen' ? 3 : 0)), [
        { term: 'notulen', count: 5, last: '2026-10-01', found: 3 },
        { term: 'facturen', count: 2, last: '2026-11-01', found: 0 }
      ]);
    });
    await test('inhoud die aandacht vraagt: testfase verlopen, lage sterren, geen tijdwinst, open voorstellen, ongebruikt, verouderd, geen opname', () => {
      const map = (list) => new Map(list.map((item) => [item.id, item]));
      const agents = [
        { id: 'test-oud', title: 'Oude test', status: 'Testfase', testing: true, testUntil: '2026-10-01', testCriteria: [], link: 'https://x', access: '' },
        { id: 'geen-link', title: 'Zonder link', status: 'Beschikbaar', testing: false, testCriteria: [], link: '', access: '', added: '2026-11-01' }
      ];
      const usecases = [{ id: 'uc', title: 'Usecase', added: '2026-01-01' }];
      const prompts = [{ id: 'p', title: 'Prompt', added: '2026-01-01' }, { id: 'uc-1', title: 'Stap 1', usecase: usecases[0], added: '2026-01-01' }, { id: 'concept', title: 'Concept', draft: true, added: '2026-01-01' }];
      const trainings = [{ id: 't', title: 'Training', date: '2026-09-01', available: false, added: '2026-09-01' }];
      const content = { agents, usecases, prompts, tips: [], trainings, agentById: map(agents), usecaseById: map(usecases), promptById: map(prompts), tipById: new Map(), trainingById: map(trainings) };
      const filler = Array.from({ length: 120 }, (u, i) => ({ kind: 'view_tip', item_id: 'x' + i }));
      const events = filler.concat(
        Array.from({ length: 6 }, () => ({ kind: 'time_none', item_id: 'prompt:p' })),
        [{ kind: 'time_saved', item_id: 'prompt:p' }, { kind: 'view_usecase', item_id: 'uc' }]
      );
      const reviews = [1, 2, 3].map((rating) => ({ item_type: 'usecase', item_id: 'uc', rating }));
      const ideas = [{ kind: 'verbetering', status: 'nieuw', target: { type: 'prompt', id: 'p' } }, { kind: 'verbetering', status: 'gerealiseerd', target: { type: 'prompt', id: 'p' } }];
      const rows = [{ type: 'prompt', id: 'p', status: 'published', updated_at: '2025-06-01T10:00:00Z' }, { type: 'usecase', id: 'uc', status: 'published', updated_at: '2026-10-01T10:00:00Z' }];
      const list = ns.adminOnderhoud.issues({ content, events, reviews, ideas, rows, today: '2026-11-09' });
      const ids = list.map((issue) => issue.id);
      equal(ids.slice(0, 2), ['test-verlopen:agent:test-oud', 'sterren:usecase:uc'], 'het belangrijkste eerst');
      ['test-criteria:agent:test-oud', 'toegang:agent:geen-link', 'tijdwinst:prompt:p', 'voorstellen:prompt:p', 'ongebruikt:prompt:p', 'verouderd:prompt:p', 'opname:training:t'].forEach((id) => ok(ids.includes(id), id));
      ok(!ids.includes('ongebruikt:usecase:uc') && !ids.some((id) => id.endsWith(':uc-1') || id.endsWith(':concept')), 'bekeken, een stap van een usecase en een concept niet');
      ok(!ids.includes('ongebruikt:agent:geen-link'), 'iets nieuws (minder dan 60 dagen) niet');
      equal(ns.adminOnderhoud.issues({ content, events: events.slice(120), reviews: [], ideas: [], rows: [], today: '2026-11-09' }).filter((i) => i.check === 'ongebruikt'), [], 'zolang de tellers nauwelijks lopen: geen "niet bekeken"');
    });
    await test('kaart op de promptdatabase: een link naar de bouwer, met de meter als versiering', () => {
      const teaser = ns.views.builder.teaser();
      equal([teaser.tagName, teaser.getAttribute('href'), teaser.querySelector('.builder-teaser__meter').getAttribute('aria-hidden')], ['A', '#/promptbouwer', 'true']);
    });

    /* ---- Tijdwinst, Kickstart en beloftes ---- */
    describe('Tijdwinst, Kickstart en beloftes (js/tijdwinst.js, js/kickstart.js, js/promises.js)');
    const T = ns.tijdwinst;
    // Verzonnen inhoud: een usecase met tijdwinst (twee stappen), een losse prompt met en een zonder
    function withContent(run) {
      const c = ns.content;
      const saved = { promptById: c.promptById, usecaseById: c.usecaseById, prompts: c.prompts, usecases: c.usecases };
      const uc = { id: 'uc', title: 'Usecase', saves: 45, featured: true, hasDemo: false };
      const step1 = { id: 'uc-1', title: 'Stap 1', usecase: uc, step: 1, saves: 0 };
      const step2 = { id: 'uc-2', title: 'Stap 2', usecase: uc, step: 2, saves: 0 };
      const loose = { id: 'losse', title: 'Losse prompt', saves: 20 };
      const plain = { id: 'zonder', title: 'Zonder schatting', saves: 0 };
      try {
        c.prompts = [plain, step1, step2, loose];
        c.usecases = [uc];
        c.promptById = new Map(c.prompts.map((p) => [p.id, p]));
        c.usecaseById = new Map([[uc.id, uc]]);
        run({ uc, step1, loose, plain });
      } finally {
        Object.assign(c, saved);
      }
    }
    await test('tijdwinst: minuten en notatie', () => {
      equal([T.format(20), T.format(65), T.format(120), T.format(0)], ['20 min', '1 u 5 min', '2 uur', '0 min']);
      equal([T.minutes('30'), T.minutes(-5), T.minutes('veel'), T.minutes(900)], [30, 0, 0, 480]);
    });
    await test('tijdwinst: je teller per week (vanaf maandag), maand en jaar; een dag in de toekomst telt niet', () => {
      const log = [
        { key: 'prompt:a', minutes: 20, day: '2026-11-04' },
        { key: 'prompt:b', minutes: 30, day: '2026-11-02' },
        { key: 'prompt:c', minutes: 15, day: '2026-11-01' },
        { key: 'prompt:d', minutes: 60, day: '2026-10-20' },
        { key: 'prompt:e', minutes: 45, day: '2025-12-01' },
        { key: 'prompt:f', minutes: 10, day: '2026-11-05' }
      ];
      equal(T.totals(log, '2026-11-04'), { week: 50, month: 65, year: 125, all: 170, count: 5 });
      equal([T.mondayOf('2026-11-04'), T.mondayOf('2026-11-01'), T.mondayOf('2026-11-02')], ['2026-11-02', '2026-10-26', '2026-11-02']);
    });
    await test('tijdwinst: teller op de startpagina pas na een Ja, met week, maand en totaal', () => {
      const store = ns.ui.storage;
      const before = store.get('tijdwinst', null);
      try {
        store.set('tijdwinst', { log: [], asked: { day: '', keys: [] } });
        const empty = T.homeCounter();
        equal(empty.node.hidden, true, 'nog nooit Ja: geen rij met 0 min');
        empty.destroy();
        const day = ns.content.today ? ns.content.today() : new Date().toISOString().slice(0, 10);
        store.set('tijdwinst', { log: [{ key: 'prompt:a', minutes: 20, day }, { key: 'prompt:b', minutes: 45, day: '2020-01-06' }], asked: { day: '', keys: [] } });
        const shown = T.homeCounter();
        equal(shown.node.hidden, false, 'na een Ja zichtbaar');
        equal(Array.from(shown.node.querySelectorAll('.tw-home__value')).map((n) => n.textContent), ['20 min', '20 min', '1 u 5 min'], 'deze week, deze maand, totaal');
        shown.destroy();
      } finally {
        store.set('tijdwinst', before || { log: [], asked: { day: '', keys: [] } });
      }
    });
    await test('tijdwinst: per prompt één keer per dag vragen, hoogstens vijf vragen per dag', () => {
      const asked = { day: '2026-11-04', keys: ['prompt:a'] };
      equal([T.canAsk('prompt:a', asked, '2026-11-04'), T.canAsk('prompt:b', asked, '2026-11-04'), T.canAsk('prompt:a', asked, '2026-11-05')], [false, true, true]);
      const full = { day: '2026-11-04', keys: ['1', '2', '3', '4', '5'] };
      equal(T.canAsk('prompt:nieuw', full, '2026-11-04'), false, 'na vijf vragen niet meer');
      const state = { asked: { day: '2026-11-03', keys: ['x'] } };
      T.noteAsked(state, 'y', '2026-11-04');
      equal(state.asked, { day: '2026-11-04', keys: ['y'] }, 'een nieuwe dag begint opnieuw');
    });
    await test('tijdwinst: een prompt uit een usecase telt bij de usecase; zonder schatting geen vraag', () => withContent(() => {
      equal(T.itemOf('uc-1'), { key: 'usecase:uc', minutes: 45, title: 'Usecase', kind: 'usecase' });
      equal(T.itemOf('losse'), { key: 'prompt:losse', minutes: 20, title: 'Losse prompt', kind: 'prompt' });
      equal([T.itemOf('zonder'), T.itemOf('bestaat-niet')], [null, null]);
      equal([T.minutesOf('usecase:uc'), T.minutesOf('prompt:losse'), T.minutesOf('prompt:uc-1'), T.minutesOf('prompt:weg')], [45, 20, 0, 0]);
      equal(T.chip({ saves: 0 }), null, 'geen kaartlabel zonder schatting');
      equal([T.chip({ saves: 90 }).textContent, T.chip({ saves: 60 }).textContent], ['Scheelt ±1 u 30 min', 'Scheelt ±1 uur']);
    }));
    await test('tijdwinst van collega\'s: pas vanaf vijf uur op de startpagina, eerst deze maand', () => {
      ok(/deze maand al ±7 uur/.test(T.proofText({ month: 400, total: 900 })), 'deze maand');
      ok(/al ±10 uur/.test(T.proofText({ month: 100, total: 600 })), 'in totaal');
      equal([T.proofText({ month: 10, total: 100 }), T.proofText(null)], ['', '']);
    });
    await test('beloftes: standaard, eigen tekst en termijn, uit met een streepje of helemaal', () => {
      const P = ns.promises;
      equal(P.get('flyin', {}), { text: 'Reactie binnen 1–2 werkdagen', days: 2 });
      equal(P.get('prompt', { promisePrompt: 'Binnen een week een prompt op maat', promisePromptDays: 5 }), { text: 'Binnen een week een prompt op maat', days: 5 });
      equal([P.get('request', { promiseRequest: '-' }), P.get('flyin', { promisesOff: true }), P.get('prompt', { promisePromptDays: 'snel' }).days], [null, null, 1]);
      equal([P.kindOf({ kind: 'invliegen' }), P.kindOf({ kind: 'verzoek', title: 'Prompt voor: huurcontract samenvatten' }), P.kindOf({ kind: 'verzoek', title: 'Demo voor ons team' }), P.kindOf({ kind: 'idee' })], ['flyin', 'prompt', 'request', null]);
    });
    await test('beloftes: termijn in werkdagen (weekend telt niet), verlopen en gehouden', () => {
      const P = ns.promises;
      const at = (y, m, d, h) => new Date(y, m - 1, d, h || 0, 0, 0);
      equal(P.addWorkdays(at(2026, 11, 6, 10), 1).getTime(), at(2026, 11, 9, 10).getTime(), 'vrijdag + 1 = maandag');
      equal(P.addWorkdays(at(2026, 11, 7, 10), 1).getTime(), at(2026, 11, 10, 0).getTime(), 'zaterdag: vóór het eind van maandag');
      equal(P.addWorkdays(at(2026, 11, 4, 14), 2).getTime(), at(2026, 11, 6, 14).getTime(), 'woensdag + 2 = vrijdag');
      const item = { kind: 'invliegen', status: 'nieuw', created_at: at(2026, 11, 4, 14).toISOString() };
      const soon = P.deadline(item, at(2026, 11, 5, 14), {});
      equal([soon.kind, Math.round(soon.hoursLeft), soon.late, P.leftText(soon)], ['flyin', 24, false, 'Nog 1 dag']);
      equal(P.deadline(item, at(2026, 11, 7, 9), {}).late, true, 'zaterdag is te laat');
      equal(P.deadline(Object.assign({}, item, { status: 'in-behandeling' }), at(2026, 11, 7, 9), {}), null, 'gereageerd = gehouden');
      const prompt = { kind: 'verzoek', title: 'Prompt voor: notulen', status: 'in-behandeling', created_at: at(2026, 11, 4, 9).toISOString() };
      ok(P.deadline(prompt, at(2026, 11, 4, 12), {}), 'een prompt op maat is pas gehouden als hij er is');
      equal([P.leftText({ late: true }), P.leftText({ hoursLeft: 5.5 }), P.leftText({ hoursLeft: 50 })], ['Belofte verlopen', 'Nog 5 uur', 'Nog 2 dagen']);
    });
    await test('kickstart: stappen, voortgang en dag zoveel van de veertien', () => {
      const K = ns.kickstart;
      const set = { prompts: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], usecase: { id: 'uc' } };
      const half = K.progress({ started: '2026-11-01', prompts: ['a', 'b', 'x'], usecase: '', policy: false }, set, { tour: true, policy: false }, '2026-11-04');
      equal([half.steps.map((s) => s.id), half.done, half.day, half.complete, half.steps[2].have], [['tour', 'policy', 'prompts', 'usecase'], 1, 4, false, 2]);
      const full = K.progress({ started: '2026-11-01', prompts: ['a', 'b', 'c'], usecase: 'uc', policy: true }, set, { tour: true }, '2026-11-04');
      equal([full.done, full.complete], [4, true]);
      equal(K.progress({ prompts: [], policy: false }, { prompts: [{ id: 'a' }, { id: 'b' }], usecase: null }, { policy: true }, '2026-11-04').steps.map((s) => s.id + (s.need ? s.need : '')), ['tour', 'policy', 'prompts2'], 'twee startprompts, geen usecase');
      equal(K.progress({ prompts: [] }, set, {}, '2026-11-04').day, 0, 'nog niet gestart');
    });
    await test('kickstart: eigen startprompts uit Beheer, anders zelf gekozen (met tijdwinst eerst, één per usecase)', () => withContent(({ uc }) => {
      const K = ns.kickstart;
      const own = K.startSet({ kickstartPrompts: ['losse', 'weg', 'uc-1'], kickstartUsecase: ['uc'] });
      equal([own.prompts.map((p) => p.id), own.usecase.id], [['losse', 'uc-1'], 'uc']);
      const auto = K.startSet({});
      equal([auto.prompts.map((p) => p.id), auto.usecase === uc], [['uc-1', 'losse', 'zonder'], true]);
      equal([K.info({}).title, K.info({ kickstartTitle: 'Startweken', kickstartOff: true }).on], ['Kickstart voor assistenten', false]);
    }));
    await test('voorstellen voor de tijdwinst: eigen voorstel, anders per soort taak, anders de standaard', () => {
      const S = ns.adminSaves;
      equal(S.suggest('prompt', 'contract-doorlichten', {}), { minutes: 20, basis: 'eigen' });
      equal(S.suggest('prompt', 'iets-nieuws', { task: 'Plannen' }), { minutes: 10, basis: 'taak' });
      equal(S.suggest('prompt', 'iets-nieuws', { task: 'Onbekend' }), { minutes: 15, basis: 'standaard' });
      equal([S.suggest('usecase', 'risicoanalyse').minutes, S.suggest('usecase', 'nieuw').basis], [45, 'standaard']);
    });
    await test('voorstellen: iedere usecase en losse prompt van Audit (data/) heeft een eigen voorstel', async () => {
      const saved = { prompts: ns.prompts, usecases: ns.usecases };
      try {
        await ns.ui.loadScripts(['../data/prompts.js', '../data/usecases.js']);
        const missing = ns.prompts.filter((p) => !ns.adminSaves.SUGGESTIONS.prompt[p.id]).map((p) => p.id)
          .concat(ns.usecases.filter((u) => !ns.adminSaves.SUGGESTIONS.usecase[u.id]).map((u) => u.id));
        equal(missing, []);
        ok(Object.values(ns.adminSaves.SUGGESTIONS.prompt).concat(Object.values(ns.adminSaves.SUGGESTIONS.usecase)).every((n) => n >= 5 && n <= 60), 'voorzichtig: tussen 5 en 60 minuten');
      } finally {
        ns.prompts = saved.prompts;
        ns.usecases = saved.usecases;
      }
    });
    await test('livegangcheck: schattingen tellen alleen usecases en losse prompts; klaar vanaf 80%', () => {
      const L = ns.adminLaunch;
      const uc = { id: 'uc', saves: 30 };
      const content = { usecases: [uc, { id: 'uc2', saves: 0 }], prompts: [{ id: 'uc-1', usecase: uc, saves: 0 }, { id: 'p1', saves: 15 }, { id: 'p2', saves: 10 }, { id: 'p3', saves: 0, locked: true }] };
      equal(L.savesCount(content), { filled: 3, total: 4 });
      equal([L.savesState({ filled: 3, total: 4 }), L.savesState({ filled: 4, total: 5 }), L.savesState({ filled: 0, total: 0 })], ['todo', 'done', 'optional']);
      equal(L.STEPS.map((step) => step.id), ['step13', 'step14', 'step16', 'step17', 'step12']);
      equal(L.STEPS.find((step) => step.id === 'step12').missing, 'todo', 'de brevetten zijn echt: stap 12 is nodig');
    });
    await test('livegangcheck: inloggen met Microsoft en nieuwe accounts, uit de openbare instellingen', async () => {
      const net = fakeFetch([
        [200, { external: { azure: false, email: true }, disable_signup: true }],
        [200, { external: { azure: true, email: true }, disable_signup: false }],
        new TypeError('offline')
      ]);
      ns.central.init({ config: { centralUrl: 'https://voorbeeld.supabase.co', centralKey: 'sb_publishable_test', namespace: 'ai-test' } });
      try {
        const states = (rows) => rows.map((row) => row.id + ':' + row.state);
        equal(states(await ns.adminLaunch.loginChecks()), ['azure:todo', 'signup:todo']);
        equal(states(await ns.adminLaunch.loginChecks()), ['azure:done', 'signup:done']);
        equal(states(await ns.adminLaunch.loginChecks()), ['azure:unknown', 'signup:unknown']);
        ok(net.calls[0].url.endsWith('/auth/v1/settings'), 'de openbare instellingen');
      } finally {
        net.restore();
        ns.central.init({ config: {} });
      }
    });
    /* ---- Trainingen: voor wie, en naslagwerk met Copilot ---- */
    await test('rol: gekozen in Mijn gegevens, anders afgeleid uit je functie', () => {
      const P = ns.profile;
      equal(['Senior manager', 'Assistent-accountant', 'Senior auditor', 'Supervisor', 'Partner', 'Fiscalist', ''].map(P.roleOf), ['manager', 'assistent', 'senior', 'manager', 'partner', '', '']);
      const saved = ns.ui.storage.get('profiel', null);
      try {
        P.set({ functie: 'Junior auditor', rol: '' });
        equal(P.role(), 'assistent', 'afgeleid');
        P.set({ rol: 'manager' });
        equal([P.role(), P.get().rol], ['manager', 'manager'], 'gekozen gaat voor');
        P.set({ rol: 'directie' });
        equal(P.get().rol, '', 'een onbekende rol wordt niet bewaard');
      } finally {
        // Eerst alles leeg (ook het geheugen van profile.js), dan wat er stond terug
        P.clear();
        if (saved) P.set(saved);
      }
    });
    await test('training: voor wie alleen bekende rollen; leeg = voor iedereen', () => {
      // load() vervangt alle inhoud: daarna alles terugzetten zoals het was
      const saved = Object.assign({}, ns.content);
      try {
        ns.content.load({ phase: [], usecase: [], prompt: [], tip: [], agent: [], setting: {}, training: [
          { id: 't1', title: 'Voor managers', date: '2026-10-01', audience: ['manager', 'directie'] },
          { id: 't2', title: 'Voor iedereen', date: '2026-10-02' }
        ] });
        equal([ns.content.trainingById.get('t1').audience, ns.content.trainingById.get('t2').audience], [['manager'], []]);
      } finally {
        Object.assign(ns.content, saved);
      }
    });
    await test('naslagwerk uit Copilot: JSON uit het antwoord, alleen bekende velden, met waarschuwingen', () => {
      const N = ns.adminNaslag;
      const answer = 'Hier is het naslagwerk:\n```json\n' + JSON.stringify({
        title: 'Copilot voor managers',
        takeaways: [{ title: 'Review blijft nodig', text: 'Controleer de output.', warning: true }, { title: 'Geef context', text: 'Meer context, beter antwoord.', warning: false }],
        actions: [{ title: 'Stel instructies in', text: 'Scheelt herhalen.', slide: 4, howto: [{ title: 'Zo doe je het', steps: ['Open Copilot', 'Kies Instellingen'] }], prompts: [{ label: 'Sjabloon', text: 'Ik ben [FUNCTIE].' }, { label: 'Leeg', text: '' }] }, { text: 'zonder titel' }],
        chapters: [{ time: '02:15', title: 'Introductie' }, { time: 'begin', title: 'Fout' }],
        questions: ['Mag dit met klantdata?', ''],
        ideas: [{ title: 'Idee', text: 'Mail naar jan@voorbeeld.nl' }],
        onbekend: 'weg'
      }) + '\n```\nSucces!';
      const result = N.parse(answer);
      equal(Object.keys(result.data).sort(), ['actions', 'chapters', 'ideas', 'questions', 'takeaways', 'title']);
      equal(result.data.takeaways, [{ title: 'Review blijft nodig', text: 'Controleer de output.', warning: true }, { title: 'Geef context', text: 'Meer context, beter antwoord.' }]);
      equal(result.data.actions, [{ title: 'Stel instructies in', text: 'Scheelt herhalen.', slide: '4', howto: [{ title: 'Zo doe je het', steps: ['Open Copilot', 'Kies Instellingen'] }], prompts: [{ label: 'Sjabloon', text: 'Ik ben [FUNCTIE].' }] }]);
      equal([result.data.chapters, result.data.questions], [[{ time: '02:15', title: 'Introductie' }], ['Mag dit met klantdata?']]);
      equal(result.summary, { takeaways: 2, actions: 1, chapters: 1, ideas: 1, questions: 1 });
      ok(result.warnings.some((w) => /kernpunten/.test(w)) && result.warnings.some((w) => /hoofdstuk/.test(w)) && result.warnings.some((w) => /e-mailadres/.test(w)), 'waarschuwingen: te weinig kernpunten, hoofdstuk zonder tijd, e-mailadres');
      let message = '';
      try { N.parse('Sorry, dat kan ik niet.'); } catch (error) { message = error.message; }
      ok(/geen JSON/.test(message), 'zonder JSON een uitleg');
      try { N.parse('{ "title": "half'); } catch (error) { message = error.message; }
      ok(/geen JSON|geldige JSON/.test(message), 'kapotte JSON: een uitleg');
      ok(/takeaways/.test(N.PROMPT) && /Noem geen namen/.test(N.PROMPT), 'de prompt vraagt de velden en zegt: geen namen');
    });
    await test('kickstart afgerond: één keer AI-miles (instelbaar bij de regels)', () => {
      const facts = [fact('kickstart_done', '', '2026-11-04'), fact('kickstart_done', '', '2026-11-05')];
      equal(B.compute(facts, { today: '2026-11-05' }).miles, 50);
      equal(B.compute(facts, { today: '2026-11-05', rules: B.rules({ miles: { kickstart_done: 80 } }) }).miles, 80);
      ok(B.SELF_KINDS.includes('kickstart_done'), 'een deelnemer legt hem zelf vast');
    });

    /* ---- verbetervoorstel ---- */
    describe('Verbetervoorstel bij een prompt (js/improve.js)');
    const oldText = 'Schrijf een korte mail. Maximaal 150 woorden. Onderteken met [NAAM].';
    const newText = 'Schrijf een vriendelijke mail. Hooguit 150 woorden. Onderteken met [NAAM].\nSluit af met een vervolgstap.';
    await test('verschil per woord: alles overnemen geeft het voorstel, niets overnemen de oude tekst', () => {
      const parts = ns.improve.diff(oldText, newText);
      equal(parts.filter((p) => p.type === 'change').length, 3, 'drie wijzigingen');
      equal(ns.improve.merge(parts), newText, 'alles');
      parts.forEach((p) => { p.accepted = false; });
      equal(ns.improve.merge(parts), oldText, 'niets');
    });
    await test('deels overnemen: alleen de gekozen wijziging', () => {
      const parts = ns.improve.diff(oldText, newText);
      parts.filter((p) => p.type === 'change').forEach((p, i) => { p.accepted = i === 0; });
      equal(ns.improve.merge(parts), 'Schrijf een vriendelijke mail. Maximaal 150 woorden. Onderteken met [NAAM].');
    });
    await test('vingerafdruk: dezelfde tekst dezelfde, een andere tekst een andere', () => {
      equal(ns.improve.fingerprint(oldText), ns.improve.fingerprint(String(oldText)));
      ok(ns.improve.fingerprint(oldText) !== ns.improve.fingerprint(newText) && /^[0-9a-f]{8}$/.test(ns.improve.fingerprint(newText)), 'anders');
    });

    /* ---- rights ---- */
    describe('Rechten (js/rights.js, zelfde regels als de database)');
    const realRights = ns.central.rights;
    const as = (rights) => {
      ns.central.rights = () => rights;
    };
    await test('hoofdbeheerder mag alles', () => {
      as({ owner: true, roles: [] });
      ok(ns.rights.can('verwijderen', 'ai-audit', 'tip') && ns.rights.can('publiceren', 'ai-algemeen'), 'alles');
    });
    await test('redacteur voor alleen tips: bewerken en publiceren, niet verwijderen, niets anders', () => {
      as({ owner: false, roles: [{ namespace: 'ai-audit', role: 'redacteur', sections: ['tip'] }] });
      equal(['bewerken', 'publiceren', 'verwijderen'].map((action) => ns.rights.can(action, 'ai-audit', 'tip')), [true, true, false]);
      ok(!ns.rights.can('bewerken', 'ai-audit', 'prompt'), 'geen prompts');
      ok(!ns.rights.can('bewerken', 'ai-algemeen', 'tip'), 'niet in de gedeelde basis');
      equal(ns.rights.describe('ai-audit'), 'Redacteur · Tips');
    });
    await test('meerdere rollen tellen samen; meta mag niemand', () => {
      as({ owner: false, roles: [{ namespace: '*', role: 'bijdrager', sections: [] }, { namespace: 'ai-audit', role: 'beheerder', sections: ['tip'] }] });
      ok(ns.rights.can('publiceren', 'ai-audit', 'tip'), 'beheerder van tips');
      ok(!ns.rights.can('publiceren', 'ai-audit', 'prompt'), 'bijdrager publiceert niet');
      ok(ns.rights.can('bewerken', 'ai-accountancy', 'prompt'), 'bijdrager overal');
      ok(!ns.rights.can('bewerken', 'ai-audit', 'meta'), 'meta');
    });
    ns.central.rights = realRights;

    /* ---- central ---- */
    describe('Verzoeken naar Supabase (js/central.js, fetch nagebootst)');
    ns.central.init({ config: { centralUrl: 'https://voorbeeld.supabase.co/', centralKey: 'sb_publishable_test', namespace: 'ai-test' } });
    await test('lezen: elke waarde gecodeerd, geen sessie, geen Authorization bij een publishable sleutel', async () => {
      const net = fakeFetch([[200, [{ id: 1 }]]]);
      try {
        const result = await ns.central.listReviews('prompt', 'a b&c=d');
        equal(result, { status: 'ok', items: [{ id: 1 }] });
        const url = new URL(net.calls[0].url);
        equal(url.origin + url.pathname, 'https://voorbeeld.supabase.co/rest/v1/audit_reviews');
        equal(url.searchParams.get('item_id'), 'eq.a b&c=d', 'item_id');
        equal(url.searchParams.get('namespace'), 'eq.ai-test', 'naamruimte');
        ok(!net.calls[0].url.includes('+'), 'een spatie is %20, geen +');
        equal(net.calls[0].init.headers.Authorization, undefined, 'Authorization');
        equal(net.calls[0].init.credentials, 'omit', 'geen cookies');
      } finally {
        net.restore();
      }
    });
    await test('lezen: tabel ontbreekt, server weigert of geen verbinding geeft een status (geen fout)', async () => {
      const net = fakeFetch([[404, { code: 'PGRST205' }], [500, { code: 'XX000' }], new TypeError('offline')]);
      const warn = console.warn;
      console.warn = () => {}; // de melding bij 500 hoort erbij
      try {
        equal((await ns.central.listIdeas()).status, 'missing');
        equal((await ns.central.listIdeas()).status, 'failed');
        equal((await ns.central.listIdeas()).status, 'failed');
      } finally {
        console.warn = warn;
        net.restore();
      }
    });
    await test('stemmen: twee keer vanaf hetzelfde apparaat geeft "duplicate"', async () => {
      const net = fakeFetch([[201], [409, { code: '23505' }]]);
      try {
        equal(await ns.central.vote(5, 'apparaat'), 'ok');
        equal(await ns.central.vote(5, 'apparaat'), 'duplicate');
        equal(JSON.parse(net.calls[0].init.body), [{ idea_id: 5, voter: 'apparaat' }]);
      } finally {
        net.restore();
      }
    });
    await test('inzending: "target" alleen bij een verbetervoorstel (zonder stap 11 bestaat die kolom niet)', async () => {
      const net = fakeFetch([[201], [201]]);
      try {
        await ns.central.submitIdea({ ref: 'r1', kind: 'idee', title: 'Een idee', body: 'Toelichting bij het idee' });
        await ns.central.submitIdea({ ref: 'r2', kind: 'verbetering', title: 'Verbetering: x', body: 'Nieuwe tekst', allowPublic: false, target: { type: 'prompt', id: 'x', field: 'prompt', base: 'abc' } });
        const [first] = JSON.parse(net.calls[0].init.body);
        const [second] = JSON.parse(net.calls[1].init.body);
        ok(!('target' in first), 'gewone inzending zonder target');
        equal([second.kind, second.allow_public, second.target.id], ['verbetering', false, 'x']);
      } finally {
        net.restore();
      }
    });
    await test('zonder adres of sleutel staat de centrale opslag uit', async () => {
      ns.central.init({ config: {} });
      equal(await ns.central.listIdeas(), { status: 'off', items: [] });
      equal(await ns.central.vote(1, 'x'), 'off');
    });

    /* ---- editor ---- */
    describe('Werkversies (js/editor.js)');
    await test('changeOf: wat er bij publiceren gebeurt', () => {
      const of = (row) => ns.editor.changeOf(row);
      equal([
        of({ status: 'published' }),
        of({ status: 'published', draft: { status: 'trash' }, publish_at: '2026-11-01' }),
        of({ status: 'published', draft: {}, publish_at: '2026-11-01' }),
        of({ status: 'published', draft: {}, draft_kind: 'voorstel' }),
        of({ status: 'draft', draft: {} }),
        of({ status: 'published', draft: {} })
      ], ['', 'verwijderen', 'gepland', 'voorstel', 'nieuw', 'gewijzigd']);
    });
    await test('savedState: de werkversie gaat voor, met de gepubliceerde positie als die ontbreekt', () => {
      equal(ns.editor.savedState({ data: { title: 'Oud' }, position: 30, status: 'published', draft: { data: { title: 'Nieuw' } } }), { data: { title: 'Nieuw' }, position: 30, status: 'published' });
      equal(ns.editor.savedState({ data: { title: 'Weg' }, position: 5, status: 'trash' }).status, 'trash');
    });

    /* ---- admin-kit ---- */
    describe('Gereedschap van Beheer (js/admin-kit.js)');
    await test('slug: adres uit een titel, zonder streepje aan het eind', () => {
      equal(ns.adminKit.slug('Één & ander: test-tip!'), 'een-ander-test-tip');
      equal(ns.adminKit.slug('Notulen samenvatten', 8), 'notulen');
    });
    await test('fileName: veilige bestandsnaam met extensie', () => {
      equal(ns.adminKit.fileName('Rapport Q3 (definitief).PDF'), 'rapport-q3-definitief.pdf');
      equal(ns.adminKit.fileName('…'), 'bestand');
    });

    /* ---- admin-sheets ---- */
    describe('Spreadsheets lezen (js/admin-sheets.js, verzonnen bestand)');
    const sheets = ns.adminSheets;
    const fixture = window.AIAuditTest;
    const small = {
      people: [
        { id: 'p1', licence: 'Basic', basicTotal: 100, premiumTotal: 0, total: 100, recent: 10, activeWeeks: 4 },
        { id: 'p2', licence: 'Basic', basicTotal: 50, premiumTotal: 0, total: 50, recent: 0, activeWeeks: 1 },
        { id: 'p3', licence: 'Basic', basicTotal: 0, premiumTotal: 0, total: 0, recent: 0, activeWeeks: 0 },
        { id: 'p4', licence: 'Premium', basicTotal: 0, premiumTotal: 300, total: 300, recent: 40, activeWeeks: 8 },
        { id: 'p5', licence: 'Premium', basicTotal: 20, premiumTotal: 180, total: 200, recent: 20, activeWeeks: 3 },
        { id: 'p6', licence: undefined, basicTotal: 5, premiumTotal: 0, total: 5, recent: 5, activeWeeks: 1 }
      ],
      weekly: [1, 1, 1, 1, 2, 2, 1, 1].map((basic, w) => ({
        week: new Date(Date.UTC(2026, 0, 4 + w * 7)).toISOString().slice(0, 10),
        active: { basic, premium: 2 },
        volume: { basic: w < 4 ? 5 : 10, premium: w < 4 ? 20 : 30 }
      })),
      channels: [{ name: 'Copilot-app', volume: 8 }, { name: 'Teams', volume: 2 }]
    };
    const fileOf = (bytes, name) => new File([bytes], name || 'test.xlsx');
    await test('readXlsx: tabbladen (ook verborgen), gedeelde en losse teksten, opmaak per stukje, getallen', async () => {
      const book = await sheets.read(fileOf(await fixture.copilotWorkbook(small)));
      equal(book.sheets.map((sheet) => [sheet.name, sheet.hidden]), [['Analyse', false], ['Gebruikers', false], ['Chart Data', true]]);
      equal(book.sheets[0].rows[0][0], 'COPILOT-GEBRUIK (VERZONNEN TESTBESTAND)', 'losse tekst');
      equal(book.sheets[1].rows[0].slice(0, 2), ['PersonId', 'Huidige licentie'], 'tekst met opmaak');
      equal(book.sheets[1].rows[4][4], 300, 'getal');
    });
    await test('findTable: op de namen van de kolommen, ook met tabellen naast elkaar; tot de eerste lege rij', async () => {
      const book = await sheets.read(fileOf(await fixture.copilotWorkbook(small)));
      const weeks = sheets.findTable(book, ['week', 'Basic-prompts']);
      equal([weeks.sheet, weeks.rows.length, weeks.rows[0]['Basic-prompts']], ['Chart Data', 8, 5]);
      equal(sheets.findTable(book, ['Basic-kanaal', 'Prompts laatste 4 weken']).rows.length, 2, 'kortere tabel ernaast');
      equal(sheets.findTable(book, ['Bestaat niet']), null);
    });
    await test('excelDate en number: Excel-getal, ISO en dag-maand-jaar; onzin geeft niets', () => {
      equal([sheets.excelDate(46089), sheets.excelDate('2026-03-08'), sheets.excelDate('8-3-2026'), sheets.excelDate('31-2-2026'), sheets.excelDate('morgen')], ['2026-03-08', '2026-03-08', '2026-03-08', '', '']);
      equal([sheets.number(12), sheets.number(' 12,5 '), sheets.number('12.5')], [12, 12.5, 12.5]);
      ok(Number.isNaN(sheets.number('twaalf')), 'geen getal');
    });
    await test('readCsv: puntkomma, aanhalingstekens, puntkomma en regeleinde in een veld', () => {
      const book = sheets.readCsv('﻿Naam;Tekst;Aantal\r\n"A";"met ; en ""quote""";3\r\n"B";"twee\nregels";\r\n', 'x.csv');
      equal(book.sheets[0].rows, [['Naam', 'Tekst', 'Aantal'], ['A', 'met ; en "quote"', '3'], ['B', 'twee\nregels', undefined]]);
    });
    await test('geen Excel-bestand of een oud .xls: een duidelijke fout', async () => {
      const fails = async (file) => {
        try {
          await sheets.read(file);
          return '';
        } catch (error) {
          return error.message;
        }
      };
      ok((await fails(fileOf(new TextEncoder().encode('geen zip')))).includes('geen Excel'), 'geen zip');
      ok((await fails(fileOf(new Uint8Array(4), 'oud.xls'))).includes('.xlsx'), '.xls');
      const onlyText = await fixture.zip({ 'leesmij.txt': 'hallo' });
      ok((await fails(fileOf(onlyText))).includes('werkmap'), 'zip zonder werkmap');
    });

    /* ---- admin-copilot ---- */
    describe('Copilot-gebruik (js/admin-copilot.js)');
    const copilot = ns.adminCopilot;
    let snapshot = null;
    const REGISTRY = [{ id: 'audit', name: 'Audit' }, { id: 'accountancy', name: 'Accountancy' }, { id: 'belastingadvies', name: 'Belastingadvies' }, { id: 'salarisadministratie', name: 'Salarisadministratie' }];
    const readOne = async (bytes) => {
      const { parts } = await copilot.readExport(fileOf(bytes), REGISTRY);
      equal([parts.length, parts[0].sheet, parts[0].discipline], [1, null, null], 'één deel, voor de discipline waarin je zit');
      return parts[0].summary;
    };
    await test('readExport: totalen per licentie en week; rij zonder licentie overgeslagen', async () => {
      snapshot = await readOne(await fixture.copilotWorkbook(small));
      equal([snapshot.periodStart, snapshot.periodEnd, snapshot.weeks, snapshot.people, snapshot.skipped], ['2026-01-04', '2026-02-22', 8, 5, 1]);
      equal(snapshot.licences.basic, { people: 3, active4w: 1, volume4w: 10, volumeTotal: 150, frequency: { wekelijks: 0, regelmatig: 1, soms: 1, nooit: 1 } });
      equal(snapshot.licences.premium, { people: 2, active4w: 2, volume4w: 60, volumeTotal: 500, frequency: { wekelijks: 1, regelmatig: 1, soms: 0, nooit: 0 } });
      equal(snapshot.channels, [{ name: 'Copilot-app', volume4w: 8 }, { name: 'Teams', volume4w: 2 }]);
      equal(snapshot.top10Share, 1, 'top 10 bij minder dan 10 personen');
    });
    await test('readExport: niets per persoon in wat wordt opgeslagen', () => {
      const stored = JSON.stringify(snapshot);
      ok(!/p[1-6]"|PersonId/.test(stored), 'geen id of kolom per persoon');
      equal(Object.keys(snapshot).sort(), ['channels', 'licences', 'people', 'periodEnd', 'periodStart', 'skipped', 'source', 'top10Share', 'version', 'weekly', 'weeks']);
    });
    await test('measures: adoptie, per actieve gebruiker, actief per week en groei t.o.v. de 4 weken ervoor', () => {
      const m = copilot.measures(snapshot);
      equal([m.basic.adoption, m.basic.perActive, m.basic.wau, m.basic.growth], [1 / 3, 10, 1.5, 1]);
      equal([m.premium.adoption, m.premium.perActive, m.premium.wau, m.premium.growth], [1, 30, 2, 0.5]);
      equal([m.total.people, m.total.active, m.total.volume, m.total.growth], [5, 3, 70, 160 / 100 - 1]);
    });
    await test('readExport: onbekende licentie of onbekend bestand geeft uitleg', async () => {
      const wrong = { people: [{ id: 'x', licence: 'Gratis', basicTotal: 1, premiumTotal: 0, total: 1, recent: 1, activeWeeks: 1 }], weekly: small.weekly, channels: [] };
      const message = async (file) => {
        try {
          await copilot.readExport(file, REGISTRY);
          return '';
        } catch (error) {
          return error.message;
        }
      };
      ok((await message(fileOf(await fixture.copilotWorkbook(wrong)))).includes("onbekende licentie 'Gratis'"), 'licentie');
      ok((await message(fileOf(new TextEncoder().encode('Naam;Aantal\nA;1'), 'x.csv'))).includes('herken ik niet'), 'onbekend bestand');
    });
    await test('timeline: weken van alle imports op een rij; de nieuwste import telt bij een overlap', () => {
      const older = { weekly: [{ week: '2026-01-04', n: 1 }, { week: '2026-01-11', n: 1 }] };
      const newer = { weekly: [{ week: '2026-01-11', n: 2 }, { week: '2026-01-18', n: 2 }] };
      equal(copilot.timeline([older, newer]).map((week) => week.week + ':' + week.n), ['2026-01-04:1', '2026-01-11:2', '2026-01-18:2']);
    });
    await test('niceTicks (js/admin-chart.js): ronde stappen tot minstens het maximum', () => {
      equal(ns.adminChart.niceTicks(57), [0, 20, 40, 60]);
      equal(ns.adminChart.niceTicks(2021), [0, 500, 1000, 1500, 2000, 2500]);
      equal(ns.adminChart.niceTicks(0), [0]);
    });
    await test('verzonnen voorbeeld: altijd dezelfde cijfers, en goed te lezen', async () => {
      const sample = fixture.copilotSample({ seed: 3 });
      equal(sample, fixture.copilotSample({ seed: 3 }), 'zelfde seed');
      const read = await readOne(await fixture.copilotWorkbook(sample));
      equal([read.weeks, read.people, read.licences.premium.people], [27, 104, 24]);
    });
    await test('disciplineOf: tabblad op naam of id, ook met een andere uitgang; anders null', () => {
      const of = (name) => copilot.disciplineOf(name, REGISTRY);
      equal(['Audit', 'Accountants', 'Belastingadviseurs', 'Fiscaal', 'salarisadministratie 2026', 'Overzicht', 'Analyse', ''].map(of),
        ['audit', 'accountancy', 'belastingadvies', 'belastingadvies', 'salarisadministratie', null, null, null]);
    });
    await test('readExport: een tabblad per discipline wordt per tabblad gelezen, met de discipline erbij', async () => {
      const bytes = await fixture.copilotDisciplineWorkbook({
        Audit: fixture.copilotSample({ seed: 1, basic: 70, premium: 30 }),
        Accountants: fixture.copilotSample({ seed: 2, basic: 120, premium: 50 }),
        Belastingadviseurs: fixture.copilotSample({ seed: 3, basic: 60, premium: 20 }),
        Toelichting: null
      });
      const { parts } = await copilot.readExport(fileOf(bytes), REGISTRY);
      equal(parts.map((part) => [part.sheet, part.discipline, part.summary.people, part.summary.licences.premium.people, part.summary.weeks]),
        [['Audit', 'audit', 100, 30, 27], ['Accountants', 'accountancy', 170, 50, 27], ['Belastingadviseurs', 'belastingadvies', 80, 20, 27]], 'ieder tabblad eigen cijfers; tabblad zonder tabellen overgeslagen');
      ok(!/PersonId|00000000-0000/.test(JSON.stringify(parts)), 'niets per persoon');
    });
    await test('readExport: een tabblad zonder herkenbare discipline krijgt null; twee tabbladen voor één discipline geeft een fout', async () => {
      const sample = fixture.copilotSample({ seed: 4, basic: 10, premium: 5, weeks: 8 });
      const { parts } = await copilot.readExport(fileOf(await fixture.copilotDisciplineWorkbook({ Audit: sample, Blad2: sample })), REGISTRY);
      equal(parts.map((part) => part.discipline), ['audit', null]);
      let message = '';
      try {
        await copilot.readExport(fileOf(await fixture.copilotDisciplineWorkbook({ Audit: sample, 'Audit oud': sample })), REGISTRY);
      } catch (error) {
        message = error.message;
      }
      ok(message.includes("'Audit' en 'Audit oud'"), message || 'geen fout');
    });

    /* ---- de maandexport van IT (versie 2) ---- */
    let monthly = null;
    await test('maandexport: totalen uit Per team (niet uit de tekst op de Samenvatting), met periode en discipline', async () => {
      const { parts } = await copilot.readExport(fileOf(await fixture.copilotMonthlyWorkbook()), REGISTRY);
      equal([parts.length, parts[0].sheet, parts[0].discipline], [1, null, 'audit'], "'Audit & Assurance' hoort bij Audit");
      monthly = parts[0].summary;
      equal([monthly.version, monthly.source, monthly.periodStart, monthly.periodEnd, monthly.days, monthly.discipline], [2, 'maandrapport', '2026-09-07', '2026-10-04', 28, 'Audit & Assurance']);
      equal([monthly.people, monthly.active, monthly.prompts, monthly.daysPerActive], [33, 30, 4380, 10.48], "'1.210' is 1210; niet de 1460 en 105 van de Samenvatting");
      equal(monthly.intensity, { intensief: 18, regelmatig: 10, incidenteel: 2, nietActief: 3 });
      equal([monthly.apps.length, monthly.apps[2], monthly.teams.length, monthly.teams[2]], [6, { name: 'Teams', active: 28 }, 4,
        { name: 'Team C', people: 6, active: 5, prompts: 420, daysPerActive: 7.5, intensity: { intensief: 2, regelmatig: 2, incidenteel: 1, nietActief: 1 } }]);
      equal(Object.keys(monthly).sort(), ['active', 'apps', 'days', 'discipline', 'intensity', 'people', 'periodEnd', 'periodStart', 'prompts', 'daysPerActive', 'source', 'teams', 'version'].sort(), 'alleen groepscijfers');
    });
    await test('maandexport: zonder tabblad Intensiteit opgeteld uit de teams; periode met afkortingen of datums', async () => {
      const read = async (options) => (await copilot.readExport(fileOf(await fixture.copilotMonthlyWorkbook(options)), REGISTRY)).parts[0].summary;
      equal((await read({ withoutIntensity: true })).intensity, monthly.intensity);
      const short = await read({ period: '1 okt. 2026 t/m 31 okt. 2026' });
      equal([short.periodStart, short.periodEnd, short.days], ['2026-10-01', '2026-10-31', 31]);
      equal((await read({ period: '1-11-2026 t/m 30-11-2026' })).days, 30);
    });
    await test('maandexport: zonder periode, of met meer actief dan licenties, een uitleg', async () => {
      const message = async (options) => {
        try {
          await copilot.readExport(fileOf(await fixture.copilotMonthlyWorkbook(options)), REGISTRY);
          return '';
        } catch (error) {
          return error.message;
        }
      };
      ok((await message({ period: 'oktober' })).includes('de periode staat niet in het bestand'), 'periode');
      ok((await message({ teams: [{ name: 'Team X', people: 5, active: 6, prompts: 10, days: 2, mix: [0, 0, 0, 0] }] })).includes("bij 'Team X'"), 'actief > licenties');
    });
    await test('maandexport: kengetallen, herkennen en vergelijken alleen met dezelfde soort', () => {
      const m = copilot.measures(monthly);
      equal([m.basic, m.total.people, m.total.active, m.total.adoption, m.total.volume, m.total.perActive, m.total.wau, m.total.growth], [null, 33, 30, 30 / 33, 4380, 146, null, null]);
      equal([copilot.isUsage(monthly), copilot.isUsage(snapshot), copilot.isUsage({ version: 2, people: 1 }), copilot.isMonthly(monthly), copilot.isMonthly(snapshot)], [true, true, false, true, false]);
      equal([copilot.comparable(monthly, monthly), copilot.comparable(monthly, snapshot), copilot.comparable(snapshot, null)], [true, false, false]);
      equal(copilot.timeline([snapshot, monthly]).length, 8, 'de maandexport heeft geen weken');
    });
    await test('maandexport: wat valt op, en een nieuwe reeks na het analysebestand', () => {
      const text = copilot.monthlyInsights(monthly, null, null).join(' | ');
      ok(/30 van de 33 licentiehouders \(91\s?%\)/.test(text) && /3 licenties zijn/.test(text), text);
      ok(/van 84 prompts \(Team C\) tot 202 \(Overige teams \(samengevoegd\)\)/.test(text), text);
      ok(/Onder de 90% actief: Team C \(83\s?%\), Overige teams \(samengevoegd\) \(86\s?%\)/.test(text), text);
      ok(/meest gebruikt in Teams \(85\s?%\) en Outlook \(61\s?%\); het minst in PowerPoint \(9\s?%\)/.test(text), text);
      ok(/nieuwe reeks/.test(copilot.monthlyInsights(monthly, null, snapshot).join(' ')), 'na het analysebestand');
      const later = Object.assign({}, monthly, { periodEnd: '2026-11-01', active: 32, prompts: 5256 });
      ok(/\+2 actieve gebruikers, adoptie van 91\s?% naar 97\s?%, prompts \+20\s?%/.test(copilot.monthlyInsights(later, monthly, null).join(' ')), 'verschil met de vorige maandexport');
    });
    await test('maandexport: het cluster bij de teams, alleen bij Audit', () => {
      equal([copilot.teamInfo('Team Internationaal', 'audit').cluster, copilot.teamInfo(' team  2 ', 'audit').cluster], ['Audit internationaal', 'Goes'], 'hoofdletters en spaties tellen niet mee');
      equal([copilot.teamInfo('Team 2', 'accountancy'), copilot.teamInfo('Team 5', 'audit')], [null, null], 'andere discipline of onbekend team');
      const teams = [{ name: 'Team 2', people: 10, active: 8, prompts: 800, daysPerActive: 5, intensity: null }, { name: 'Team groene hart', people: 10, active: 10, prompts: 2000, daysPerActive: 9, intensity: null }];
      const withTeams = Object.assign({}, monthly, { teams, people: 20, active: 18, prompts: 2800 });
      const audit = copilot.monthlyInsights(withTeams, null, null, 'audit').join(' | ');
      ok(/van 100 prompts \(Team 2 · Goes\) tot 200 \(Team groene hart · Gouda\)/.test(audit) && /Onder de 90% actief: Team 2 · Goes \(80\s?%\)/.test(audit), audit);
      const other = copilot.monthlyInsights(withTeams, null, null, 'accountancy').join(' | ');
      ok(/\(Team 2\) tot 200 \(Team groene hart\)/.test(other), other);
    });
    await test('ontwikkeling: adoptie van licentiehouders over beide soorten export (Premium, dan de maandexport)', () => {
      const series = copilot.licenceSeries([snapshot, monthly]);
      equal(series.map((point) => [point.week, point.monthly, point.values.people, point.values.active, point.values.adoption]),
        [['2026-02-22', false, 2, 2, 100], ['2026-10-04', true, 33, 30, 90.9]]);
    });
    await test('ontwikkeling: rijen per maandexport, per team (streepje als het team ontbreekt) en per onderdeel', () => {
      const later = Object.assign({}, monthly, { periodStart: '2026-10-05', periodEnd: '2026-11-01', active: 32, prompts: 5256,
        intensity: { intensief: 20, regelmatig: 9, incidenteel: 3, nietActief: 1 },
        teams: monthly.teams.slice(1).concat({ name: 'Team Nieuw', people: 5, active: 5, prompts: 500, daysPerActive: 6, intensity: null }) });
      const rows = copilot.monthlyTrendRows([monthly, later]);
      const row = (label) => rows.find((item) => item.label === label);
      equal(row('Adoptie').values, [30 / 33, 32 / 33]);
      equal([row('Niet actief').values, row('Niet actief').lower], [[3 / 33, 1 / 33], true]);
      const teams = copilot.teamTrendRows([monthly, later], { format: null, kind: 'points', of: (team) => team.active / team.people }, 'audit');
      equal(teams.map((team) => [team.label, team.values.map((value) => (value == null ? null : Math.round(value * 100)))]),
        [[later.teams[0].name, [Math.round(monthly.teams[1].active / monthly.teams[1].people * 100), Math.round(later.teams[0].active / later.teams[0].people * 100)]]]
          .concat(later.teams.slice(1, -1).map((team) => [team.name, [Math.round(team.active / team.people * 100), Math.round(team.active / team.people * 100)]]))
          .concat([['Team Nieuw', [null, 100]], [monthly.teams[0].name, [Math.round(monthly.teams[0].active / monthly.teams[0].people * 100), null]]]));
      equal(copilot.appTrendRows([monthly, later])[0].label, 'Copilot Chat', 'meest gebruikt eerst');
      const table = copilot.trendTable({ title: 'T', periods: [monthly, later], rows });
      equal([...table.querySelectorAll('thead th')].map((th) => th.textContent), ['Kengetal', '4 okt.', '1 nov.', 'Verschil']);
      const adoption = [...table.querySelectorAll('tbody tr')].find((tr) => tr.firstElementChild.textContent === 'Adoptie');
      ok(/^\+6 %-punt$/.test(adoption.lastElementChild.textContent) && adoption.lastElementChild.classList.contains('copilot__diff--up'), adoption.lastElementChild.textContent);
      const idle = [...table.querySelectorAll('tbody tr')].find((tr) => tr.firstElementChild.textContent.startsWith('Niet actief'));
      ok(idle.lastElementChild.classList.contains('copilot__diff--up'), 'minder niet actief is goed');
    });
    await test('ontwikkeling: pas vanaf twee periodes; daarna grafieken en tabellen', () => {
      equal(copilot.developmentBlock([monthly], [], 'audit'), null);
      const later = Object.assign({}, monthly, { periodStart: '2026-10-05', periodEnd: '2026-11-01', active: 32, prompts: 5256 });
      const block = copilot.developmentBlock([snapshot, monthly, later], [], 'audit');
      equal([...block.querySelectorAll('.chart__title')].map((h) => h.textContent), ['Adoptie van licentiehouders', 'Licenties en actief', 'Prompts per actieve gebruiker', 'Actieve dagen per actieve gebruiker', 'Intensief en niet actief']);
      equal([...block.querySelectorAll('.copilot__trend .usage-table__title')].map((h) => h.textContent), ['Per maandexport', 'Per team door de tijd', 'Per onderdeel door de tijd']);
      ok(/analysebestand/.test(block.querySelector('.chart .chart__sub').textContent), 'uitleg bij de doorlopende lijn');
      const third = Object.assign({}, later, { periodEnd: '2026-11-29', active: 33 });
      ok(/Sinds de eerste maandexport \(t\/m 4 okt\. 2026\): adoptie van 91\s?% naar 100\s?%/.test(copilot.monthlyInsights(third, later, null, 'audit', monthly).join(' ')), 'ontwikkeling sinds de eerste');
    });
    await test('ontwikkeling: een gekozen reeks geeft het verschil sinds de eerste; te weinig periodes een melding', () => {
      const p = (end, active) => Object.assign({}, monthly, { periodEnd: end, active });
      const list = [p('2026-10-04', 27), p('2026-11-01', 30), p('2026-11-29', 33)];
      const table = copilot.trendTable({ title: 'T', periods: list, rows: copilot.monthlyTrendRows(list), fromFirst: true });
      equal([...table.querySelectorAll('thead th')].pop().textContent, 'Verschil sinds 4 okt.');
      const active = [...table.querySelectorAll('tbody tr')].find((tr) => tr.firstElementChild.textContent === 'Actief in de periode');
      equal(active.lastElementChild.textContent, '+6', 'van de eerste naar de laatste, niet +3');
      const controls = document.createElement('div');
      const one = copilot.developmentBlock(list.slice(2), [], 'audit', { controls, total: 3 });
      ok(one && one.contains(controls) && /Te weinig periodes/.test(one.textContent), 'melding met de keuze erbij');
      ok(/\(gekozen uit 3\)/.test(copilot.developmentBlock(list.slice(1), [], 'audit', { controls, total: 3 }).textContent), 'gekozen uit');
    });
    await test('wat valt op: een zelf gekozen vergelijking heet niet de vorige', () => {
      const later = Object.assign({}, monthly, { periodEnd: '2026-11-29', active: 32, prompts: 5256 });
      const text = copilot.monthlyInsights(later, monthly, null, 'audit', monthly, true).join(' ');
      ok(/Vergeleken met de maandexport \(t\/m 4 okt\. 2026\)/.test(text) && !/Sinds de/.test(text), text);
    });
    await test('maandexport in Doelkoers: adoptie en licenties benut per import, gebruik per week uit de prompts', () => {
      const G = ns.adminGoals;
      const data = G.dataFor([{ period_start: '2026-09-07', period_end: '2026-10-04', summary: monthly }], [], '2026-10-10');
      const of = (id) => G.pointsOf(G.metricOf(id), data).map((point) => [point.date, Math.round(point.value * 10) / 10]);
      equal([of('adoptie'), of('licenties'), of('wekelijks'), of('intensiteit')], [[['2026-10-04', 90.9]], [['2026-10-04', 90.9]], [], [['2026-10-04', 36.5]]]);
    });

    /* ---- portfolio ---- */
    describe('Portfolio: AI Value Matrix (js/admin-portfolio.js)');
    const P = ns.adminPortfolio;
    const scored = (A, B, C, D, extra) => Object.assign({ scores: { A, B, C, D }, risk: 'midden' }, extra);
    await test('outcome: de ijkpunten van de matrix komen in het goede kwadrant', () => {
      const of = (a) => { const r = P.outcome(a); return [r.value, r.feasibility, r.quadrant.id, r.borderline]; };
      equal(of(scored(3, 3, 5, 5)), [6, 10, 'direct', false], 'verwerking klantinterviews');
      equal(of(scored(5, 3, 2, 2)), [8, 4, 'strategisch', true], 'documentanalyse contracten en notulen');
      equal(of(scored(3, 2, 4, 4)), [5, 8, 'quickwin', true], 'conceptmemo bedrijfsbeschrijving');
      equal(of(scored(1, 0, 1, 1)), [1, 2, 'stoppen', false], 'stoppen');
    });
    await test('outcome: een knock-out gaat voor; zonder vier scores geen kwadrant', () => {
      const ko = P.outcome(scored(5, 5, 5, 5, { knockouts: ['K2', 'X9'] }));
      equal([ko.knockouts, ko.quadrant], [['K2'], null]);
      equal(P.outcome({ scores: { A: 3, B: 2, C: 6, D: 1 } }).complete, false, 'score 6 bestaat niet');
      equal(P.outcome(null), null);
    });
    await test('hoursScore: uren per jaar naar score B', () => {
      equal([0, 49, 50, 149, 150, 400, 799, 800, 1500, 1501].map(P.hoursScore), [0, 0, 1, 1, 2, 3, 3, 4, 4, 5]);
    });
    await test('ranked en registerRow: volgorde van de kwadranten, nummers en de registerregel', () => {
      const ideas = [
        { id: 1, title: 'Quick', kind: 'idee', status: 'nieuw', assessment: scored(3, 2, 4, 4) },
        { id: 2, title: 'Direct', kind: 'idee', status: 'nieuw', assessment: scored(3, 3, 5, 5, { hours: 300, decision: 'Uitvoeren', assessedAt: '2026-10-28T10:00:00Z' }) },
        { id: 3, title: 'Knock-out', kind: 'idee', status: 'nieuw', assessment: scored(3, 3, 5, 5, { knockouts: ['K1'] }) },
        { id: 4, title: 'Open', kind: 'verzoek', status: 'nieuw', assessment: null }
      ];
      equal(P.ranked(ideas).map((entry) => entry.number + ':' + entry.idea.title), ['1:Direct', '2:Quick']);
      const row = P.registerRow(ideas[1]);
      equal(row.length, P.REGISTER.length);
      equal(row.slice(5, 17), [3, 3, 5, 5, 6, 10, 'Direct uitvoeren', 'midden', '', 300, 'Uitvoeren', '2026-10-28']);
      equal(P.registerRow(ideas[2])[11], 'Knock-out K1');
      equal(ideas.filter(P.isCandidate).length, 4);
    });

    /* ---- overzicht ---- */
    describe('Overzicht (js/admin-overview.js)');
    const O = ns.adminOverview;
    await test('weekOf: de maandag van de week', () => {
      equal([O.weekOf(Date.parse('2026-10-28T09:00:00Z')), O.weekOf(Date.parse('2026-10-26T00:00:00Z')), O.weekOf(Date.parse('2026-11-01T23:00:00Z'))], ['2026-10-26', '2026-10-26', '2026-10-26']);
    });
    await test('countEvents: 30 dagen, de 30 dagen ervoor, per discipline en per volle week', () => {
      const now = Date.parse('2026-10-28T12:00:00Z');
      const at = (days) => new Date(now - days * 86400000).toISOString();
      const result = O.countEvents([
        { namespace: 'ai-audit', kind: 'view_usecase', occurred_at: at(1) },
        { namespace: 'ai-audit', kind: 'copy_prompt', occurred_at: at(3) },
        { namespace: 'ai-accountancy', kind: 'play_demo', occurred_at: at(9) },
        { namespace: 'ai-audit', kind: 'copy_tip', occurred_at: at(40) },
        { namespace: 'ai-audit', kind: 'onbekend', occurred_at: at(2) }
      ], now);
      equal([result.recent, result.before, result.perNamespace.get('ai-audit'), result.weeks.length], [{ viewed: 2, copied: 1 }, { viewed: 0, copied: 1 }, 2, 12]);
      // 25 oktober is een zondag: die hoort bij de week van maandag 19 oktober
      equal(result.weeks[11], { week: '2026-10-19', values: { viewed: 1, copied: 1 } }, 'de laatste volle week');
    });
    await test('countContent: usecases met demo, prompts met de stappen uit de usecases', () => {
      const counts = O.countContent([
        { namespace: 'ai-audit', type: 'usecase', video: 'assets/videos/x.mp4', prompts: [{}, {}] },
        { namespace: 'ai-audit', type: 'usecase', demo: null, prompts: [{}] },
        { namespace: 'ai-audit', type: 'prompt' },
        { namespace: 'ai-algemeen', type: 'tip' },
        { namespace: 'ai-audit', type: 'meta' }
      ]);
      equal(counts.get('ai-audit'), { usecases: 2, demos: 1, prompts: 4, tips: 0, trainings: 0 });
      equal(counts.get('ai-algemeen').tips, 1);
    });

    /* ---- voorbeeldinhoud ---- */
    describe('Voorbeeldinhoud Accountancy (data/voorbeelden/accountancy.js)');
    await test('de zes snacks met demo, 35 prompts, het naslagwerk en geen fouten in fasen of adressen', () => {
      const example = ns.examples.accountancy;
      ns.content.load({ phase: example.phases, usecase: example.usecases, prompt: example.prompts, tip: example.tips, training: example.trainings || [], agent: [], setting: {} });
      const training = ns.content.trainingById.get('van-ai-hype-naar-toepassing');
      equal([training.slides.length, training.takeaways.length, training.actions.length, training.actions.filter((a) => a.slide).length, training.hasNaslag], [19, 5, 6, 5, true], 'naslagwerk');
      equal([training.hasRecording, training.chapters.length, training.chapters[5].seconds], [true, 6, 267], 'videosamenvatting met hoofdstukken');
      equal([training.videoTitle, training.slidesFirst], ['De sessie in 5 minuten', true], 'koptekst en volgorde');
      ok(training.usecases.every((id) => ns.content.usecaseById.has(id)), 'de snacks bij de training bestaan');
      const usecases = ns.content.usecases;
      equal(usecases.length, 6, 'usecases');
      ok(usecases.every((u) => u.hasDemo), 'iedere usecase heeft een demo');
      const standalone = ns.content.prompts.filter((p) => !p.usecase);
      equal([standalone.length, standalone.filter((p) => p.promptBasic).length, standalone.filter((p) => p.followUps.length).length], [35, 17, 5]);
      // Alleen de gedeelde tips ontbreken hier (die komen uit de basis)
      equal(ns.content.issues.filter((issue) => !/tip/i.test(issue)), []);
    });

    /* ---- momenten bij het Copilot-gebruik ---- */
    describe('Momenten bij het Copilot-gebruik (js/admin-copilot.js, js/admin-chart.js)');
    const momentWeeks = ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09']
      .map((week, i) => ({ week, active: i < 7 ? { basic: 10, premium: 2 } : { basic: 4, premium: 20 }, volume: i < 7 ? { basic: 100, premium: 50 } : { basic: 40, premium: 400 } }));
    await test('voor en na: de laatste 4 volle weken ervoor en de weken erna; de week van het moment telt niet mee', () => {
      const { before, after } = ns.adminCopilot.aroundMoment(momentWeeks, '2026-10-28');
      equal([before.weeks, after.weeks, before.active.total, after.active.total, after.active.premium], [4, 2, 12, 24, 20]);
      const text = ns.adminCopilot.momentInsight(momentWeeks, { date: '2026-10-28', title: 'Iedereen een licentie' });
      ok(/tegen 12 in de 4 weken ervoor/.test(text) && /\+100\s?%/.test(text) && /Premium 2 → 20/.test(text), text);
      ok(/nog geen weken/.test(ns.adminCopilot.momentInsight(momentWeeks.slice(0, 8), { date: '2026-10-28', title: 'x' })), 'nog geen weken erna');
      ok(/te weinig weken/.test(ns.adminCopilot.momentInsight(momentWeeks, { date: '2026-09-08', title: 'x' })), 'te weinig weken ervoor');
    });
    await test('grafiek: alleen momenten binnen de weken, op datum genummerd, ook in de tabel', () => {
      const chart = ns.adminChart.lineChart({
        title: 'Test', series: [{ id: 'a', label: 'A' }],
        points: momentWeeks.map((week) => ({ week: week.week, values: { a: week.active.basic } })),
        markers: [{ date: '2026-10-28', label: 'Licentie' }, { date: '2025-01-01', label: 'Buiten' }, { date: '2026-09-10', label: 'Training' }]
      });
      equal([...chart.querySelectorAll('.chart__moments li')].map((li) => li.textContent.replace(/^\d/, (n) => n + ' ')), ['1 10 sep. 2026: Training', '2 28 okt. 2026: Licentie']);
      equal(chart.querySelectorAll('tbody tr')[7].lastElementChild.textContent, '28 okt. 2026: Licentie');
    });

    /* ---- doelkoers ---- */
    describe('Doelkoers (js/admin-goals.js)');
    const G = ns.adminGoals;
    const goal = { target: 70, deadline: '2027-07-01', start: '2026-07-01', baseline: 30 };
    await test('de koers: een rechte lijn van de beginwaarde naar het doel', () => {
      const r = G.progress(goal, [{ date: '2026-07-01', value: 30 }, { date: '2027-01-01', value: 50 }], '2027-01-10');
      ok(Math.abs(r.at('2027-01-01') - (30 + 40 * (184 / 365))) < 0.01, 'halverwege de koers');
      equal([r.at('2026-01-01'), r.at('2028-01-01')], [30, 70], 'voor het begin de beginwaarde, na het eind het doel');
    });
    await test('de stand: op koers, iets achter, achter, gehaald, niet gehaald, geen gegevens', () => {
      const at = (value, today) => G.progress(goal, [{ date: '2026-07-01', value: 30 }, { date: '2027-01-01', value }], today || '2027-01-10').status;
      equal([at(52), at(48), at(40), at(71), at(60, '2027-08-01')], ['op-koers', 'bijna', 'achter', 'gehaald', 'gemist']);
      equal(G.progress(goal, [], '2027-01-10').status, 'geen');
    });
    await test('het tempo: bij dit tempo haal je het doel rond …; zonder groei geen datum', () => {
      const up = G.progress(goal, [{ date: '2026-07-01', value: 30 }, { date: '2026-10-01', value: 40 }, { date: '2027-01-01', value: 50 }], '2027-01-10');
      ok(up.slope > 0 && up.projected > '2027-01-01' && up.projected < '2027-12-31', 'datum: ' + up.projected);
      ok(/Bij dit tempo haal je het doel rond/.test(G.sentence(G.metricOf('adoptie'), goal, up)), 'zin');
      const flat = G.progress(goal, [{ date: '2026-07-01', value: 30 }, { date: '2027-01-01', value: 30 }], '2027-01-10');
      equal(flat.projected, null);
      ok(/niet bij het doel/.test(G.sentence(G.metricOf('adoptie'), goal, flat)), 'geen groei');
    });
    await test('kengetallen uit de imports en de tellers: adoptie per import, kopieën per volle week', () => {
      const data = G.dataFor([
        { period_start: '2026-08-31', period_end: '2026-09-27', summary: snapshot },
        { period_start: '1900-01-02', period_end: '1900-01-02', source: 'doelen', summary: { version: 'doelen', goals: [] } }
      ], [
        { kind: 'copy_prompt', occurred_at: '2026-10-05T09:00:00Z' }, { kind: 'copy_prompt', occurred_at: '2026-10-06T09:00:00Z' },
        { kind: 'view_tip', occurred_at: '2026-10-06T09:00:00Z' }, { kind: 'copy_tip', occurred_at: '2026-10-14T09:00:00Z' }
      ], '2026-10-21');
      equal(data.snapshots.length, 1, 'de rij met doelen is geen import');
      const adoption = G.pointsOf(G.metricOf('adoptie'), data);
      equal(adoption.length, 1);
      ok(adoption[0].value > 0 && adoption[0].value <= 100, 'percentage');
      equal(G.pointsOf(G.metricOf('kopieen'), data).map((p) => [p.date, p.value]), [['2026-10-05', 2], ['2026-10-12', 1.5]], 'per week, lopend gemiddelde, zonder de lopende week');
    });

    /* ---- slot met pincode ---- */
    describe('Slot met pincode (js/lock.js)');
    // Met een proefcode, nooit de echte pincode: dit bestand is openbaar (de repository en /tests/ op de site)
    await test('de vingerafdruk van een pincode staat vast; spaties tellen niet', async () => {
      const print = 'bf32d344b23fa2378b42cbcb2c90ad8907b5248c1768aed73ea635e22e8f2b35';
      equal(await ns.lock.hash('0000'), print, 'proefcode');
      equal(await ns.lock.hash(' 0000 '), print, 'met spaties');
      ok((await ns.lock.hash('0001')) !== print, 'andere pincode');
    });
    await test('de config heeft een vingerafdruk (of geen slot), nooit de pincode zelf', () => {
      ok(/^([0-9a-f]{64})?$/.test(String(ns.config.lockPinHash || '')), 'lockPinHash');
    });

    /* ---- route van een idee ---- */
    describe('Route van een idee (js/view-ideas.js, data/disciplines.js)');
    const realCockpit = ns.cockpit;
    const inDiscipline = (id, config) => {
      ns.cockpit = { activeId: () => id };
      try {
        return ns.ideas.routeOf(config || {});
      } finally {
        ns.cockpit = realCockpit;
      }
    };
    await test('standaard per discipline: Audit via team AI of team dAtA, een andere discipline zonder', () => {
      const audit = inDiscipline('audit');
      const other = inDiscipline('belastingadvies');
      equal([audit.steps.length, other.steps.length], [8, 8]);
      ok(audit.steps.some((step) => /team dAtA/.test(step.who)), 'Audit noemt team dAtA');
      ok(!other.steps.some((step) => /dAtA/.test(step.who + step.text)) && !other.roles.some((role) => /dAtA/.test(role.name)), 'een andere discipline niet');
      equal(audit.intro, ns.ideaRoutes.standaard.intro, 'de inleiding komt uit de standaard');
    });
    await test('Beheer gaat voor, per onderdeel; lege velden, stappen zonder titel en een link zonder https tellen niet', () => {
      const route = inDiscipline('audit', { route: [{ title: 'Eigen stap', who: 'Wij' }, { who: 'zonder titel' }], routeRoles: [], routeIntro: '  ', routeLink: 'http://intranet/organogram' });
      equal(route.steps, [{ title: 'Eigen stap', who: 'Wij' }]);
      equal([route.roles.length, route.intro === ns.ideaRoutes.standaard.intro, route.link], [ns.ideaRoutes.audit.roles.length, true, '']);
      equal(inDiscipline('audit', { routeLink: 'https://serviceplein.example/organogram' }).link, 'https://serviceplein.example/organogram');
    });

    describe('Copilot-gebruik opslaan (js/central.js, fetch nagebootst)');
    const SESSION = 'ai-snackbar-audit:sessie';
    const before = window.sessionStorage.getItem(SESSION);
    window.sessionStorage.setItem(SESSION, JSON.stringify({ token: 'test-token', refresh: 'r', email: 'test@example.nl', expiresAt: Date.now() + 3600000, isAdmin: true, rights: { owner: true, roles: [] } }));
    ns.central.init({ config: { centralUrl: 'https://voorbeeld.supabase.co', centralKey: 'sb_publishable_test', namespace: 'ai-test' } });
    try {
      await test('opslaan: één rij per naamruimte en einddatum (vervangt), met de sessie van de beheerder', async () => {
        const net = fakeFetch([[201, [{ id: 7, period_end: '2026-02-22' }]]]);
        try {
          const row = await ns.central.saveCopilotUsage(snapshot);
          equal(row.id, 7);
          const url = new URL(net.calls[0].url);
          equal([url.pathname, url.searchParams.get('on_conflict')], ['/rest/v1/audit_copilot_usage', 'namespace,period_end']);
          equal(net.calls[0].init.headers.Prefer, 'resolution=merge-duplicates,return=representation');
          equal(net.calls[0].init.headers.Authorization, 'Bearer test-token');
          const body = JSON.parse(net.calls[0].init.body);
          equal([body.namespace, body.period_start, body.period_end, body.source], ['ai-test', '2026-01-04', '2026-02-22', 'analyse']);
        } finally {
          net.restore();
        }
      });
      await test('opslaan voor een andere discipline (een tabblad per discipline): die naamruimte', async () => {
        const net = fakeFetch([[201, [{ id: 8, period_end: '2026-02-22' }]]]);
        try {
          await ns.central.saveCopilotUsage(snapshot, 'ai-accountancy');
          equal(JSON.parse(net.calls[0].init.body).namespace, 'ai-accountancy');
        } finally {
          net.restore();
        }
      });
      await test('Overzicht: alle disciplines (namespace like ai-*) en de velden die het telt', async () => {
        const net = fakeFetch([[200, []], [200, []]]);
        try {
          await ns.central.adminListIdeas({ all: true });
          await ns.central.contentOverview();
          const ideas = new URL(net.calls[0].url).searchParams;
          const content = new URL(net.calls[1].url).searchParams;
          equal([ideas.get('namespace'), content.get('namespace'), content.get('status')], ['like.ai-*', 'like.ai-*', 'eq.published']);
          ok(content.get('select').includes('video:data->>video'), 'alleen de velden die het telt');
        } finally {
          net.restore();
        }
      });
      await test('lezen: zonder tabel (stap 9 nog niet uitgevoerd) null, geen fout', async () => {
        const net = fakeFetch([[404, { code: 'PGRST205' }], [200, [{ id: 1 }]]]);
        try {
          equal(await ns.central.listCopilotUsage(), null);
          equal(await ns.central.listCopilotUsage(), [{ id: 1 }]);
          equal(new URL(net.calls[1].url).searchParams.get('namespace'), 'eq.ai-test', 'alleen deze discipline');
        } finally {
          net.restore();
        }
      });
    } finally {
      if (before === null) window.sessionStorage.removeItem(SESSION);
      else window.sessionStorage.setItem(SESSION, before);
      ns.central.init({ config: {} });
    }

    render();
  }

  /* ---- Uitslag ------------------------------------------------------------------- */
  function render() {
    const failed = results.filter((result) => !result.ok);
    const summary = document.getElementById('summary');
    summary.textContent = failed.length ? `${failed.length} van ${results.length} tests mislukt` : `Alle ${results.length} tests geslaagd`;
    summary.className = 'tests__summary ' + (failed.length ? 'is-failed' : 'is-ok');
    document.title = (failed.length ? '✗ ' : '✓ ') + document.title;
    const list = document.getElementById('results');
    let last = '';
    results.forEach((result) => {
      if (result.group !== last) {
        last = result.group;
        const heading = document.createElement('li');
        heading.className = 'tests__group';
        heading.textContent = result.group;
        list.append(heading);
      }
      const item = document.createElement('li');
      item.className = 'tests__item' + (result.ok ? '' : ' tests__item--failed');
      item.textContent = (result.ok ? '✓ ' : '✗ ') + result.name;
      if (!result.ok) {
        const message = document.createElement('p');
        message.className = 'tests__message';
        message.textContent = result.message;
        item.append(message);
      }
      list.append(item);
    });
    // Voor wie de tests automatisch draait
    window.testResults = { passed: results.length - failed.length, failed: failed.length, results };
  }

  run();
})(window.AIAudit);
