const storagePrefix = "dsg-enquiry-submission:";
const unavailableStorage = new Set<string>();
const utmPattern = /^[\w.\- ]+$/;

function storageKey(formKey: string) {
  return `${storagePrefix}${formKey}`;
}

export function currentSubmissionId(formKey: string) {
  if (typeof window === "undefined") return undefined;
  const key = storageKey(formKey);
  if (unavailableStorage.has(key)) return undefined;
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(existing)) return existing;
    const next = window.crypto?.randomUUID?.();
    if (next) window.sessionStorage.setItem(key, next);
    return next;
  } catch {
    return undefined;
  }
}

export function rotateSubmissionId(formKey: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(storageKey(formKey));
  } catch {
    // Ignore a key we could not clear after acceptance or conflict.
    unavailableStorage.add(storageKey(formKey));
  }
}

function campaignValue(params: URLSearchParams, name: string) {
  const value = (params.get(name) || "").trim().slice(0, 120);
  if (!value || !utmPattern.test(value)) return undefined;
  return value;
}

export function websiteAttribution(formKey: string) {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.startsWith("/") ? window.location.pathname.slice(0, 200) : undefined;
  return {
    submission_id: currentSubmissionId(formKey),
    landing_path: path,
    utm_source: campaignValue(params, "utm_source"),
    utm_medium: campaignValue(params, "utm_medium"),
    utm_campaign: campaignValue(params, "utm_campaign"),
    utm_term: campaignValue(params, "utm_term"),
    utm_content: campaignValue(params, "utm_content"),
  };
}
