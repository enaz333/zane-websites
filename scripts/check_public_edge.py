"""Read-only visitor checks for the personal Cloudflare zone, outside Worker rollback."""
from http.client import HTTPConnection, HTTPSConnection, HTTPException
import socket
import ssl
import sys
import time
from urllib.parse import urlsplit

APEX = "zanegiordano.com"
QUERY = "?a=1&a=2&card=a%2Fb&x=a%2Bb"
HSTS = "max-age=300"


def check_response(url, status, headers, expected_status, location):
    """Validate one response without allowing a browser upgrade or following a redirect."""
    parsed = urlsplit(url)
    if status != expected_status:
        raise ValueError(f"{url} returned {status}, expected {expected_status}")
    expected = [location] if location else []
    if headers.get_all("Location", []) != expected:
        raise ValueError(f"{url} returned an unexpected Location, expected {expected}")
    expected = [HSTS] if parsed.scheme == "https" and parsed.hostname == APEX else []
    if headers.get_all("Strict-Transport-Security", []) != expected:
        raise ValueError(f"{url} returned an unexpected HSTS policy, expected {expected}")


def http_checks():
    for path, final_status in [("/" + QUERY, 200), ("/PhotoNotes" + QUERY, 200),
                               ("/PhotoNotes/missing/deep" + QUERY, 404)]:
        canonical = "https://" + APEX + path
        for origin, status, target in [
            ("http://" + APEX, 301, canonical),
            ("http://www." + APEX, 302, canonical),
            ("https://www." + APEX, 302, canonical),
            ("https://" + APEX, final_status, None),
        ]:
            url = origin + path
            parsed = urlsplit(url)
            connection = (HTTPSConnection if parsed.scheme == "https" else HTTPConnection)(
                parsed.hostname, timeout=8)
            try:
                connection.request("GET", path, headers={"User-Agent": "portfolio-edge-check/1"})
                with connection.getresponse() as response:
                    check_response(url, response.status, response.headers, status, target)
            finally:
                connection.close()


def tls_checks():
    for host in (APEX, "www." + APEX):
        for version in (ssl.TLSVersion.TLSv1_2, ssl.TLSVersion.TLSv1_3):
            context = ssl.create_default_context()
            context.minimum_version = context.maximum_version = version
            with socket.create_connection((host, 443), timeout=8) as sock:
                with context.wrap_socket(sock, server_hostname=host) as secure:
                    print(f"{host} verified {secure.version()}")


def legacy_tls_checks():
    for host in (APEX, "www." + APEX):
        for version in (ssl.TLSVersion.TLSv1, ssl.TLSVersion.TLSv1_1):
            # Offer the legacy protocol so a local OpenSSL default cannot masquerade
            # as an edge rejection. Keep certificate and hostname checks enabled.
            context = ssl.create_default_context()
            context.minimum_version = context.maximum_version = version
            context.set_ciphers("DEFAULT:@SECLEVEL=0")
            with socket.create_connection((host, 443), timeout=8) as sock:
                try:
                    with context.wrap_socket(sock, server_hostname=host):
                        raise ValueError(f"{host} still accepts {version.name}")
                except ssl.SSLError as error:
                    if error.reason != "TLSV1_ALERT_PROTOCOL_VERSION":
                        raise
            print(f"{host} rejected {version.name} with a peer protocol-version alert")


def main():
    failed = False
    for check in (http_checks, tls_checks, legacy_tls_checks):
        for attempt in range(3):
            try:
                check()
                print(f"{check.__name__} passed")
                break
            except (OSError, HTTPException, ValueError) as error:
                print(f"{check.__name__} attempt {attempt + 1}: {error}", file=sys.stderr)
                if attempt == 2:
                    failed = True
                else:
                    time.sleep(3)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
