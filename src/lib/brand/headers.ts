/** Request headers set by src/proxy.ts. Never trusted from the browser: the proxy drops them first. */
export const GYM_HEADER = "x-lf-gym"; // gym whose brand to show (sub-domain or public link)
export const HOST_GYM_HEADER = "x-lf-host-gym"; // set only on a gym's own sub-domain
