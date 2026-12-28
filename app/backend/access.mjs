const day = 86400000;

// A launch date is an Indian calendar date. Compute the offer at registration,
// never at process startup or on subsequent login.
export function trialPolicy(date, fallback) {
  if (!date) return () => fallback;
  const start = Date.parse(date + 'T00:00:00+05:30');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start) ||
      new Date(start + 19800000).toISOString().slice(0,10) !== date)
    throw Error('LAUNCH_DATE_IST must be a valid YYYY-MM-DD date');
  return at => at < start ? fallback : at < start + 30 * day ? 30 : 14;
}

export function workspaceTrial(at, days) {
  return days ? {trialEndsAt: at + days * day, trialLength: days} : {};
}

export function access(workspace, paid, at = Date.now()) {
  const trialActive = !paid && !workspace.demo && Number(workspace.trialEndsAt) > at;
  const pro = Boolean(paid || workspace.demo || trialActive);
  // Preserve legacy workspaces without a trial timestamp.
  const readOnly = !pro && workspace.trialEndsAt != null;
  return {trialActive, pro, readOnly};
}

const allowed = new Set([
  'state','login','signup','salesExport','businessExport','billing',
  'endOtherSessions','changePassword','requestDeletion','cancelDeletion',
  'cancelInvite','removeMember','connectorRevoke','unlinkInbox','mailboxRemove',
  'formDisable','autoPause','autoCancel','revokeBooking','block','recall'
]);
export const allowedAfterExpiry = action => allowed.has(action);
