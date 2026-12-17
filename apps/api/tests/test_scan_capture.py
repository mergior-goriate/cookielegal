from email.message import Message

import pytest

from app import scan_capture


def test_captures_cookie_metadata_and_third_party_references_without_values(monkeypatch) -> None:
    pages = []
    html = b"""
    <a href="/more?private=ignored">More</a>
    <script src="https://tracker.example.net/script.js?private=ignored"></script>
    <iframe src="https://tracker.example.net/widgets"></iframe>
    """

    class Response:
        status = 200

        def __init__(self, path: str) -> None:
            self.path = path
            self.headers = Message()
            self.headers["Content-Type"] = "text/html"
            if path == "/":
                self.headers["Set-Cookie"] = "test=private-value; Max-Age=3600; Secure; HttpOnly"

        def getheader(self, name: str, default: str = "") -> str:
            return self.headers.get(name, default)

        def getheaders(self) -> list[tuple[str, str]]:
            return list(self.headers.items())

        def read(self, _limit: int) -> bytes:
            return html if self.path == "/" else b""

    class Connection:
        def __init__(self, host: str, address: str) -> None:
            assert host == "example.com"
            assert address == "8.8.8.8"

        def request(self, method: str, path: str, *, headers: dict) -> None:
            assert method == "GET" and "Cookie" not in headers
            self.path = path
            pages.append(path)

        def getresponse(self) -> Response:
            return Response(self.path)

        def close(self) -> None:
            pass

    monkeypatch.setattr(scan_capture, "public_address", lambda _: "8.8.8.8")
    monkeypatch.setattr(scan_capture, "PinnedConnection", Connection)
    capture = scan_capture.capture("example.com")
    assert pages == ["/", "/more"]
    cookie = capture["findings"][0]
    assert cookie["name"] == "test" and cookie["evidence_json"]["max_age"] == "3600"
    assert cookie["evidence_json"]["secure"] and cookie["evidence_json"]["http_only"]
    assert "private-value" not in str(capture)
    assert "private=ignored" not in str(capture)
    assert {item["evidence_json"]["type"] for item in capture["findings"]} == {"cookie", "script", "iframe"}


def test_dns_resolution_denies_nonpublic_addresses(monkeypatch) -> None:
    class Record:
        def to_text(self) -> str:
            return "127.0.0.1"

    monkeypatch.setattr(scan_capture, "resolve", lambda *args, **kwargs: [Record()])
    with pytest.raises(ValueError, match="public IPv4"):
        scan_capture.public_address("example.com")


def test_only_documented_cookie_names_receive_a_category_suggestion() -> None:
    match = scan_capture.cookie_classification("_ga_ABC123")
    assert match["category"] == "analytics" and 0 < match["confidence"] < 1
    assert match["reference"].startswith("https://support.google.com/analytics/")
    assert scan_capture.cookie_classification("tracker") == {"category": "unclassified", "confidence": 0.0}
