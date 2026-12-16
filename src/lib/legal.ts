function destination(value: string | undefined, fallback: string) {
  try {
    const url = new URL(value?.trim() || fallback);
    if (url.protocol === "https:") return url.href;
  } catch {
    // Default to the built-in page when no external document is configured.
  }
  return fallback;
}

export const privacyUrl = destination(process.env.NEXT_PUBLIC_PRIVACY_URL, "/datenschutz");
export const imprintUrl = destination(process.env.NEXT_PUBLIC_IMPRESSUM_URL, "/impressum");
