// Aggregate intent only. Do not transmit the URL, workspace or visitor identifiers.
document.addEventListener('click', event => {
  const href = event.target.closest?.('a')?.getAttribute('href');
  const kind = ['#signup','/#signup'].includes(href) ? 'trial_click'
    : href === '/support#demo' ? 'demo_click' : null;
  if (!kind || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  fetch('/events/' + kind, {method:'POST', credentials:'omit', referrerPolicy:'no-referrer',
    keepalive:true}).catch(() => {});
});
