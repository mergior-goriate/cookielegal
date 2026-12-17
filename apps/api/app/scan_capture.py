"""Capture cookies and HTML references from a verified HTTPS website."""

import http.client
import json
import re
import socket
import ssl
import sys
from collections import deque
from html.parser import HTMLParser
from http.cookies import CookieError, SimpleCookie
from ipaddress import ip_address
from typing import Any
from urllib.parse import urljoin, urlsplit, urlunsplit

from dns.resolver import resolve

MAX_PAGES = 8
MAX_FINDINGS = 400
MAX_HTML = 512 * 1024
_tls = ssl.create_default_context()


def public_address(host: str) -> str:
    addresses = [ip_address(record.to_text()) for record in resolve(host, "A", lifetime=3, search=False)]
    if not addresses or any(not address.is_global or address.is_multicast for address in addresses):
        raise ValueError("Website DNS does not resolve exclusively to public IPv4 addresses")
    return str(addresses[0])


class PinnedConnection(http.client.HTTPSConnection):
    def __init__(self, host: str, address: str) -> None:
        super().__init__(host, port=443, timeout=4, context=_tls)
        self.address = address

    def connect(self) -> None:
        raw_socket = socket.create_connection((self.address, 443), timeout=self.timeout)
        try:
            self.sock = _tls.wrap_socket(raw_socket, server_hostname=self.host)
        except (OSError, ValueError):
            raw_socket.close()
            raise


def https_url(raw: str, base: str) -> str | None:
    try:
        parsed = urlsplit(urljoin(base, raw))
        if (
            parsed.scheme != "https" or not parsed.hostname or parsed.port not in (None, 443)
            or parsed.username is not None or parsed.password is not None or "\\" in raw
        ):
            return None
        url = urlunsplit(("https", parsed.hostname, parsed.path or "/", "", ""))
        return url if len(url) <= 2048 and url.isascii() else None
    except ValueError:
        return None


class References(HTMLParser):
    def __init__(self, base: str) -> None:
        super().__init__()
        self.base = base
        self.links: set[str] = set()
        self.resources: set[tuple[str, str]] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "a" and len(self.links) < MAX_FINDINGS:
            link = https_url(attributes.get("href") or "", self.base)
            if link:
                self.links.add(link)
        elif tag in {"script", "iframe", "img"} and len(self.resources) < MAX_FINDINGS:
            source = attributes.get("src") or attributes.get("data-cookielegal-src")
            if source and (resource := https_url(source, self.base)):
                self.resources.add((tag, resource))


def cookie_classification(name: str) -> dict[str, Any]:
    if name == "_ga" or re.fullmatch(r"_ga_[A-Za-z0-9]{5,32}", name):
        return {
            "category": "analytics",
            "confidence": 0.65,
            "classification_source": "documented-name",
            "reference": "https://support.google.com/analytics/answer/11397207",
        }
    return {"category": "unclassified", "confidence": 0.0}


def capture(host: str) -> dict[str, Any]:
    root = f"https://{host}/"
    if https_url(root, root) != root:
        raise ValueError("A canonical HTTPS host is required")
    address = public_address(host)
    pending = deque([root])
    seen: set[str] = set()
    pages: list[dict[str, Any]] = []
    findings: list[dict[str, Any]] = []
    while pending and len(seen) < MAX_PAGES:
        page = pending.popleft()
        if page in seen:
            continue
        seen.add(page)
        connection = PinnedConnection(host, address)
        try:
            connection.request("GET", urlsplit(page).path, headers={
                "User-Agent": "CookieLegalSiteInventory/0.1", "Accept": "text/html",
                "Accept-Encoding": "identity", "Connection": "close",
            })
            response = connection.getresponse()
            pages.append({"url": page, "status_code": response.status})
            for header, value in response.getheaders():
                if header.lower() != "set-cookie" or len(findings) >= MAX_FINDINGS:
                    continue
                jar = SimpleCookie()
                try:
                    jar.load(value)
                except CookieError:
                    continue
                for cookie in list(jar.values())[:MAX_FINDINGS - len(findings)]:
                    classification = cookie_classification(cookie.key)
                    findings.append({
                        "page_url": page, "name": cookie.key[:255], "domain": (cookie["domain"] or host)[:253],
                        "category": classification.pop("category"),
                        "confidence": classification.pop("confidence"),
                        "evidence_json": {
                            **classification,
                            "type": "cookie", "source": "Set-Cookie", "path": cookie["path"][:2048],
                            "max_age": cookie["max-age"][:64], "expires": cookie["expires"][:128],
                            "secure": bool(cookie["secure"]), "http_only": bool(cookie["httponly"]),
                            "same_site": cookie["samesite"],
                        },
                    })
            if 300 <= response.status < 400:
                destination = https_url(response.getheader("Location") or "", page)
                if destination and urlsplit(destination).hostname == host:
                    pending.appendleft(destination)
            elif 200 <= response.status < 300 and "text/html" in response.getheader("Content-Type", "").lower():
                references = References(page)
                references.feed(response.read(MAX_HTML).decode("utf-8", errors="replace"))
                for link in sorted(references.links):
                    if urlsplit(link).hostname == host and link not in seen and len(pending) < 100:
                        pending.append(link)
                for tag, resource in sorted(references.resources):
                    domain = urlsplit(resource).hostname
                    if domain != host and len(findings) < MAX_FINDINGS:
                        findings.append({
                            "page_url": page, "name": (urlsplit(resource).path.rsplit("/", 1)[-1] or tag)[:255],
                            "domain": domain,
                            "evidence_json": {"type": tag, "source": resource, "third_party": True},
                        })
        finally:
            connection.close()
    return {"pages": pages, "findings": findings}


if __name__ == "__main__":
    print(json.dumps(capture(sys.argv[1])))
