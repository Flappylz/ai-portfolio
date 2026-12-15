// Fictional rental desk. The three exercises share the same effective policy.
export const policy = Object.freeze({
  cutoffHours: 24,
  maxChanges: 1,
  opensAt: '10:00',
  closesAt: '20:00',
  version: '2.1'
});

// All outcomes still require an operator. "ready" only permits a proposal.
export function assessChange({ hours, changes, inStock }) {
  if (!Number.isFinite(hours) || hours < policy.cutoffHours) return 'tooLate';
  if (!Number.isInteger(changes) || changes < 0 || changes >= policy.maxChanges) return 'used';
  return inStock === true ? 'ready' : 'out';
}
