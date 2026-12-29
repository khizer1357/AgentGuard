import os

from fastapi import HTTPException
from pydantic import HttpUrl


def load_allowed_targets(variable, default):
    raw_value = os.getenv(variable, default)

    return {
        item.strip()
        for item in raw_value.split(",")
        if item.strip()
    }


def validate_common_url(url: HttpUrl):
    if url.scheme != "https":
        raise HTTPException(
            status_code=400,
            detail="Only HTTPS connections are allowed"
        )

    if url.username is not None or url.password is not None:
        raise HTTPException(
            status_code=400,
            detail="Credentials in URLs are not allowed"
        )

    if url.port not in (None, 443):
        raise HTTPException(
            status_code=400,
            detail="Only the standard HTTPS port is allowed"
        )


def validate_api_target(url: HttpUrl):
    validate_common_url(url)

    allowed_hosts = load_allowed_targets(
        "ALLOWED_API_HOSTS",
        "jsonplaceholder.typicode.com"
    )

    if url.host not in allowed_hosts:
        raise HTTPException(
            status_code=400,
            detail="API target is not authorized"
        )


def validate_browser_target(url: HttpUrl):
    validate_common_url(url)

    allowed_urls = load_allowed_targets(
        "ALLOWED_BROWSER_URLS",
        "https://demo.playwright.dev/todomvc/"
    )

    if str(url) not in allowed_urls:
        raise HTTPException(
            status_code=400,
            detail="Browser target is not authorized"
        )