/** Labels and tones shared by MTCIT > Policies and Registrations. */
export const POLICY_STATUS: Record<string, { label: string; cls: string; icon: string }> = {
  COMPLIANT: { label: 'Compliant', cls: 'b-ok', icon: 'check_circle' },
  PARTIAL: { label: 'Partial', cls: 'b-warn', icon: 'timelapse' },
  NOT_YET: { label: 'Not yet', cls: 'b-info', icon: 'schedule' },
  NOT_MET: { label: 'Not met', cls: 'b-bad', icon: 'error' },
  EXTERNAL: { label: 'External action', cls: 'b-purple', icon: 'account_balance' },
};
export const POLICY_ORDER = ['COMPLIANT', 'PARTIAL', 'NOT_YET', 'NOT_MET', 'EXTERNAL'];

export const REG_STATUS: Record<string, { label: string; cls: string }> = {
  NOT_STARTED: { label: 'Not started', cls: 'b-muted' },
  PREPARING: { label: 'Preparing', cls: 'b-info' },
  APPLIED: { label: 'Applied', cls: 'b-warn' },
  APPROVED: { label: 'Approved', cls: 'b-ok' },
  REJECTED: { label: 'Rejected', cls: 'b-bad' },
  EXPIRED: { label: 'Expired', cls: 'b-bad' },
};
export const REG_ORDER = ['NOT_STARTED', 'PREPARING', 'APPLIED', 'APPROVED', 'REJECTED'];

/** yyyy-mm-dd for <input type="date"> from an ISO date. */
export const dateInput = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const isoOrNull = (v: string) => (v ? new Date(`${v}T00:00:00`).toISOString() : null);
