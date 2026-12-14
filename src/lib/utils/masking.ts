/**
 * Server-side data masking helpers for banking compliance.
 * Contact info and card PANs are masked before DTO serialization unless explicitly unmasked
 * by an authorized role and recorded in audit_logs.
 */

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const cleaned = phone.trim();
  if (cleaned.length <= 6) return '***';
  const prefix = cleaned.slice(0, 4);
  const suffix = cleaned.slice(-4);
  return `${prefix}-****-${suffix}`;
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '—';
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskCif(cif: string | null | undefined): string {
  if (!cif) return '—';
  return cif; // CIF is an internal non-PII customer identifier used operationally
}

export function maskCardPan(pan: string | null | undefined): string {
  if (!pan) return '—';
  if (pan.includes('XXXX') || pan.includes('****')) return pan;
  const digits = pan.replace(/\D/g, '');
  if (digits.length < 8) return '****-****';
  return `${digits.slice(0, 4)}-XXXX-XXXX-${digits.slice(-4)}`;
}
