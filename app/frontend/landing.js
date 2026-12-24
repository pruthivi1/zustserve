(() => {
  const home = document.getElementById('rd-home');
  if (!home) return;

  const menuToggle = home.querySelector('#menuToggle');
  const navLinks = home.querySelector('#navLinks');
  if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(open));
    });
    navLinks.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Hero interactive workspace tabs
  const windowTabs = home.querySelectorAll('.window-tab');
  windowTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.panel;
      windowTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      home.querySelectorAll('.panel-view').forEach((panel) => {
        panel.classList.toggle('active', panel.id === 'panel-' + target);
      });
    });
  });

  // Pipeline stage data
  const stageData = {
    find: {
      title: 'Capture every opportunity in one place',
      desc: 'Bring prospects in from built-in Lead Finder (including offline Bengaluru, Karnataka, and India data), website email extraction, CSV uploads, your public enquiry form, or your IndiaMART queue.',
      bullets: [
        'Public enquiry form link (/enquire/…) feeds straight into your workspace',
        'Smart duplicate prevention across email and +91 phone numbers',
        'Multiple independent sales jobs allowed per buyer account',
      ],
    },
    qualify: {
      title: 'Know who is worth contacting before sending',
      desc: 'Score leads against your ideal role and market keywords out of 100 points, then verify addresses for syntax, DNS/MX records, disposable domains, and suppression status.',
      bullets: [
        'Prospect fit scoring: role, market, valid email, and opening line',
        'Instant syntax, MX, disposable, and suppression screening',
        'Clean separation between unverified leads and ready-to-contact lists',
      ],
    },
    outreach: {
      title: 'Review drafts with calm, human-in-the-loop control',
      desc: 'Prepare 3-step email sequences with merge tags and optional AI first drafts. Approved messages wait 30 seconds in Outbox so you can cancel during that window.',
      bullets: [
        'Daily sending caps, weekday rules, and contact timezone windows',
        'Gmail and Microsoft 365 reply polling stops sequences on reply',
        'Company hold pauses colleague follow-ups once someone responds',
      ],
    },
    quote: {
      title: 'Send accurate quotes and lock in meetings fast',
      desc: 'Build itemized quotes with full revision history, share 3-slot calendar booking links with automatic calendar invitations, and record clear win or loss reasons for every job.',
      bullets: [
        'Itemized quotes with revisions and clean INR totals',
        'Conflict-free 3-slot booking links stop follow-ups automatically',
        'Track loss reasons so your team learns where deals stall',
      ],
    },
    orders: {
      title: 'Follow deliveries, payments, and repeat business',
      desc: 'Convert won quotes into tracked orders with delivery dates, amount received, and balance due. Schedule reorder reminders so completed sales generate your next enquiry.',
      bullets: [
        'Live balance-due visibility across active customer orders',
        'One-click reorder reminders keep original order history intact',
        'Daily owner sales report delivered straight to your inbox',
      ],
    },
  };

  const checkSvg =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
  const flowSteps = home.querySelectorAll('.flow-step');
  const stageTitle = home.querySelector('#stageTitle');
  const stageDesc = home.querySelector('#stageDesc');
  const stageBullets = home.querySelector('#stageBullets');

  flowSteps.forEach((step) => {
    step.addEventListener('click', () => {
      const item = stageData[step.dataset.stage];
      if (!item || !stageTitle || !stageDesc || !stageBullets) return;
      flowSteps.forEach((s) => s.setAttribute('aria-selected', String(s === step)));
      stageTitle.textContent = item.title;
      stageDesc.textContent = item.desc;
      stageBullets.innerHTML = item.bullets.map((b) => '<li>' + checkSvg + b + '</li>').join('');
    });
  });

  // Use case tabs
  const ucTabs = home.querySelectorAll('.usecase-tab');
  ucTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.uc;
      ucTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      home.querySelectorAll('.usecase-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === 'uc-' + target);
      });
    });
  });
})();
