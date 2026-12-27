/**
 * What a page may load. Scripts need the nonce of this one answer, and scripts they load themselves are trusted with them
 * ('strict-dynamic'). Styles stay open, because style attributes and two libraries need it.
 */
export function contentPolicy({ files, nonce, development }: { files: string; nonce?: string; development?: boolean }) {
  return [
    "default-src 'self'",
    `script-src 'self'${nonce ? ` 'nonce-${nonce}' 'strict-dynamic'` : ""}${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${files}`,
    "font-src 'self'",
    `connect-src 'self' ${files}${development ? " ws:" : ""}`,
    `frame-src 'self' ${files}`,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
export const NONCE_HEADER = "x-nonce";
