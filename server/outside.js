// Reads a calendar from an address typed in the back office, without letting that address reach our own network.
import { lookup as dnsLookup } from "node:dns/promises";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";

/** `code` is a short word the back office explains. Nothing about our network is in it. */
export class OutsideError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const refuse = (code) => { throw new OutsideError(code); };

const closed = new BlockList();
for (const range of ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4"])
  closed.addSubnet(range.split("/")[0], Number(range.split("/")[1]), "ipv4");
for (const range of ["2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20"]) closed.addSubnet(range.split("/")[0], Number(range.split("/")[1]), "ipv6");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6"); // everything outside is loopback, private, link-local, multicast or a disguised IPv4

/** True for addresses on the open internet only: no loopback, private, link-local, cloud metadata or reserved ranges. */
export function isPublicAddress(address) {
  const version = isIP(address);
  if (version === 4) return !closed.check(address, "ipv4");
  return version === 6 && publicV6.check(address, "ipv6") && !closed.check(address, "ipv6");
}

/** The shape every link must have, checked when it is saved and again at each redirect. */
export function checkLink(link) {
  const url = URL.canParse(link) ? new URL(link) : refuse("bad_link");
  if (url.protocol !== "https:" || url.username || url.password || url.port) refuse("bad_link");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) refuse("private_address");
  return url;
}

const UNPACK = { gzip: promisify(gunzip), "x-gzip": promisify(gunzip), deflate: promisify(inflate), br: promisify(brotliDecompress) };
const MAX_REDIRECTS = 3;

/**
 * Downloads a text. Each hop: resolve the name once, refuse it if any of its addresses is not public, then connect to those
 * exact addresses, so the name cannot point somewhere else between the check and the connection.
 * The last options exist for the tests.
 */
export async function readOutside(link, { maxBytes = 5e6, timeout = 20000, resolve = (host) => dnsLookup(host, { all: true }), request = https.request, isAllowed = isPublicAddress } = {}) {
  const signal = AbortSignal.timeout(timeout);
  const late = new Promise((_, reject) => signal.addEventListener("abort", () => reject(new OutsideError("timeout")), { once: true }));
  late.catch(() => {});
  try {
    let url = checkLink(link);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await Promise.race([resolve(host), late]);
      if (!addresses.length) refuse("unreachable");
      if (!addresses.every((a) => isAllowed(a.address))) refuse("private_address");
      const response = await new Promise((done, failed) => {
        const lookup = (_host, options, answer) => (options.all ? answer(null, addresses) : answer(null, addresses[0].address, addresses[0].family));
        request(url, { lookup, signal, agent: false, headers: { "User-Agent": "calendar-sync", Accept: "text/calendar, text/plain;q=0.5", "Accept-Encoding": "gzip" } }, done).on("error", failed).end();
      });
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.destroy();
        url = checkLink(URL.canParse(response.headers.location, url) ? new URL(response.headers.location, url).href : refuse("bad_link"));
        continue;
      }
      if (response.statusCode !== 200) { response.destroy(); refuse(`http_${response.statusCode}`); }
      const parts = [];
      let size = 0;
      for await (const part of response) {
        size += part.length;
        if (size > maxBytes) { response.destroy(); refuse("too_large"); }
        parts.push(part);
      }
      const unpack = UNPACK[response.headers["content-encoding"]];
      const body = Buffer.concat(parts);
      return (unpack ? await unpack(body, { maxOutputLength: maxBytes }).catch((e) => refuse(e.code === "ERR_BUFFER_TOO_LARGE" ? "too_large" : "unreachable")) : body).toString("utf8");
    }
    return refuse("redirects");
  } catch (error) {
    if (error instanceof OutsideError) throw error;
    throw new OutsideError(signal.aborted ? "timeout" : "unreachable");
  }
}
