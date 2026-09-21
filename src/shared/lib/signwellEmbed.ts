// Shared SignWell embedded-signing SDK loader. Used by the Admin<->Partner
// Mandate signing UI (admin and lawyer sides); the Client Mandate flow in
// CompanyIncorporationWizard.tsx has its own inline copy of this same
// loader from an earlier phase — not consolidated here to avoid touching
// that already-tested flow.
const SIGNWELL_SDK_URL = 'https://static.signwell.com/assets/embedded.js';

declare global {
  interface Window {
    SignWellEmbed?: new (config: {
      url: string;
      containerId: string;
      events?: {
        completed?: (e: unknown) => void;
        closed?: (e: unknown) => void;
        error?: (e: unknown) => void;
      };
    }) => { open: () => void };
  }
}

export function loadSignWellSdk(): Promise<void> {
  if (window.SignWellEmbed) return Promise.resolve();
  const existing = document.querySelector(`script[src="${SIGNWELL_SDK_URL}"]`);
  if (existing) {
    return new Promise((resolve) => existing.addEventListener('load', () => resolve()));
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SIGNWELL_SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load the SignWell signing widget.'));
    document.body.appendChild(script);
  });
}
