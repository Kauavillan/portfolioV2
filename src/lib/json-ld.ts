/**
 * Serialises for an inline `<script type="application/ld+json">`. `<` becomes
 * its Unicode escape so no string - now or after a content edit - can close the
 * tag (`</script>`) or open a comment; the JSON stays equivalent.
 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
