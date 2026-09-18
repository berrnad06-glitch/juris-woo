/**
 * App destinations used by the navbar and gate cards.
 */
export const WP_LINKS = {
  login: "/login",
  packages: "/pricing",
  addOn: "https://juriswoo.com/contact",
  signIn: "/login",
  home: "https://juriswoo.com",
} as const;

/**
 * Query param the WordPress site (juriswoo.com) appends to its login button's
 * link, e.g. https://www.juriswoo.my/login?from=wordpress. Lets the auth
 * pages here send the user back to the WordPress homepage instead of this
 * app's own landing page.
 */
const WORDPRESS_REF_PARAM = "from";
const WORDPRESS_REF_VALUE = "wp";
const WORDPRESS_REF_STORAGE_KEY = "jw_auth_from_wordpress";

/**
 * Detects the WordPress referral flag from the current URL and remembers it
 * (sessionStorage) so it still applies after navigating between auth pages
 * (login -> signup -> forgot-password, etc.) where the query string is gone.
 */
export function isFromWordpress(): boolean {
  if (typeof window === "undefined") return false;

  const params = new URLSearchParams(window.location.search);
  if (params.get(WORDPRESS_REF_PARAM) === WORDPRESS_REF_VALUE) {
    try {
      window.sessionStorage.setItem(WORDPRESS_REF_STORAGE_KEY, "1");
    } catch {
      // sessionStorage unavailable (e.g. private mode) — flag still applies for this page load
    }
    return true;
  }

  try {
    return window.sessionStorage.getItem(WORDPRESS_REF_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
