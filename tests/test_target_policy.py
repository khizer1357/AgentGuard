import pytest

from fastapi import HTTPException
from pydantic import HttpUrl

from agentguard.target_policy import (
    validate_api_target,
    validate_browser_target
)


@pytest.fixture(autouse=True)
def reset_target_policy(monkeypatch):
    monkeypatch.delenv("ALLOWED_API_HOSTS", raising=False)
    monkeypatch.delenv("ALLOWED_BROWSER_URLS", raising=False)


def test_allowed_api():
    url = HttpUrl(
        "https://jsonplaceholder.typicode.com/posts/1"
    )

    validate_api_target(url)


def test_allowed_browser():
    url = HttpUrl(
        "https://demo.playwright.dev/todomvc/"
    )

    validate_browser_target(url)


def test_unauthorized_api():
    url = HttpUrl("https://example.com/api")

    with pytest.raises(HTTPException) as error:
        validate_api_target(url)

    assert error.value.status_code == 400


def test_unauthorized_browser():
    url = HttpUrl("https://example.com/")

    with pytest.raises(HTTPException) as error:
        validate_browser_target(url)

    assert error.value.status_code == 400


def test_http_rejected():
    url = HttpUrl(
        "http://jsonplaceholder.typicode.com/posts/1"
    )

    with pytest.raises(HTTPException) as error:
        validate_api_target(url)

    assert error.value.status_code == 400


def test_nonstandard_port_rejected():
    url = HttpUrl(
        "https://jsonplaceholder.typicode.com:8080/posts/1"
    )

    with pytest.raises(HTTPException) as error:
        validate_api_target(url)

    assert error.value.status_code == 400


def test_url_credentials_rejected():
    url = HttpUrl(
        "https://user:password@jsonplaceholder.typicode.com/posts/1"
    )

    with pytest.raises(HTTPException) as error:
        validate_api_target(url)

    assert error.value.status_code == 400


def test_custom_api_configuration(monkeypatch):
    monkeypatch.setenv(
        "ALLOWED_API_HOSTS",
        "jsonplaceholder.typicode.com,api.example.com"
    )

    validate_api_target(
        HttpUrl("https://api.example.com/products")
    )


def test_custom_browser_configuration(monkeypatch):
    monkeypatch.setenv(
        "ALLOWED_BROWSER_URLS",
        "https://demo.playwright.dev/todomvc/,https://example.com/"
    )

    validate_browser_target(
        HttpUrl("https://example.com/")
    )


def test_empty_allowlist_rejects_all(monkeypatch):
    monkeypatch.setenv("ALLOWED_API_HOSTS", "")

    url = HttpUrl(
        "https://jsonplaceholder.typicode.com/posts/1"
    )

    with pytest.raises(HTTPException) as error:
        validate_api_target(url)

    assert error.value.status_code == 400