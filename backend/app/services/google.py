"""Checks the ID token that Google's sign-in button gives the website.

Google's tokeninfo endpoint checks the signature and expiry; we then check that the token was made
for our client ID, by Google, for a verified email. No extra libraries are needed.
"""
import logging
import time

import httpx

log = logging.getLogger("eduniti.google")
TOKENINFO = "https://oauth2.googleapis.com/tokeninfo"
ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


class GoogleError(Exception):
    """The token could not be checked (Google unreachable)."""


def check_claims(claims: dict, client_id: str) -> dict | None:
    """The person's Google id, email and name if the token is valid for this app, else None."""
    try:
        if claims.get("aud") != client_id or claims.get("iss") not in ISSUERS:
            return None
        if str(claims.get("email_verified")).lower() != "true" or not claims.get("email") or not claims.get("sub"):
            return None
        if int(claims.get("exp", 0)) < time.time():
            return None
    except (TypeError, ValueError):
        return None
    email = str(claims["email"]).strip().lower()
    name = " ".join(str(claims.get("name") or claims.get("given_name") or email.split("@")[0]).split())[:60]
    return {"sub": str(claims["sub"])[:64], "email": email, "name": name or "Student"}


def verify_with_google(credential: str, client_id: str) -> dict | None:
    try:
        r = httpx.get(TOKENINFO, params={"id_token": credential}, timeout=10)
    except httpx.HTTPError as e:
        log.warning("Could not reach Google to check a sign-in: %s", e)
        raise GoogleError from e
    if r.status_code != 200:
        return None  # invalid or expired token
    return check_claims(r.json(), client_id)
