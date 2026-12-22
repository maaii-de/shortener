# HTTP API Reference

The live copy of these examples is also served at `/docs` with your current host origin filled in.

- Base URL: `https://maaii.de` (or your local origin such as `http://localhost:3000`).
- Content type: `application/json`.
- Cache control: all API responses send `Cache-Control: no-store`.

## Authentication

External callers must send a Bearer API key in the `Authorization` header:

```http
Authorization: Bearer maaii_<token>
```

API keys are created and revoked in `/admin?tab=keys` and are available only to whitelisted Discord accounts. Every request checks that the key hash exists and that its owning Discord user ID is still whitelisted.

### Same-host rules

| Endpoint            | External request    | Same-host browser request                                              |
| ------------------- | ------------------- | ---------------------------------------------------------------------- |
| `POST /api/shorten` | Bearer key required | API key optional (checks `Origin`/`Referer` host and `Sec-Fetch-Site`) |
| `GET /api/links`    | Bearer key required | Bearer key or active whitelisted browser session cookie                |
| `DELETE /api/links` | Bearer key required | Bearer key or active whitelisted browser session cookie                |

If an `Authorization` header is present, it is always validated. An invalid or revoked key returns `401`/`403` and does not fall back to same-host access.

## Validation Rules

- URLs are trimmed and limited to `2048` characters.
- Bare domains such as `example.com/path` are normalized by prepending `https://`.
- Only `http:` and `https:` URLs are accepted; `javascript:`, `data:`, `ftp:`, and similar schemes are rejected with `400`.
- Hostnames must be `localhost` or contain a dot.
- Short codes are 6-character base62 strings (`0-9`, `A-Z`, `a-z`). Reserved route names (`admin`, `login`, `auth`, `api`, `docs`) are never generated.
- Incoming `code` parameters must match `/^[A-Za-z0-9]{1,32}$/`.

## Endpoints

### `POST /api/shorten`

Create a shortened link.

Request body:

```json
{
  "url": "https://example.com/article"
}
```

Example:

```bash
curl -X POST https://maaii.de/api/shorten \
  -H "Authorization: Bearer maaii_your_api_key" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/article"}'
```

Response (`201 Created`):

```json
{
  "code": "Ab12Cd",
  "url": "https://example.com/article",
  "clicks": 0,
  "createdAt": "2026-12-22T05:00:00.000Z",
  "shortUrl": "https://maaii.de/Ab12Cd"
}
```

Errors: `400` invalid JSON or URL, `401` missing/invalid key (or cross-host without key), `403` key owner is not whitelisted, `500` internal server error (database failure).

### `GET /api/links`

List the 50 newest links, or pass `?code=<code>` to fetch a single link and its click count.

List example:

```bash
curl https://maaii.de/api/links \
  -H "Authorization: Bearer maaii_your_api_key"
```

Response (`200 OK`):

```json
{
  "links": [
    {
      "code": "Ab12Cd",
      "url": "https://example.com/article",
      "clicks": 3,
      "createdAt": "2026-12-22T05:00:00.000Z",
      "shortUrl": "https://maaii.de/Ab12Cd"
    }
  ]
}
```

Single link example:

```bash
curl "https://maaii.de/api/links?code=Ab12Cd" \
  -H "Authorization: Bearer maaii_your_api_key"
```

Response (`200 OK`):

```json
{
  "code": "Ab12Cd",
  "url": "https://example.com/article",
  "clicks": 3,
  "createdAt": "2026-12-22T05:00:00.000Z",
  "shortUrl": "https://maaii.de/Ab12Cd"
}
```

Errors: `400` invalid `code`, `401` missing/invalid key or session, `403` key owner is not whitelisted, `404` link not found, `500` internal server error (database failure).

### `DELETE /api/links?code=<code>`

Delete a shortened link by code.

Example:

```bash
curl -X DELETE "https://maaii.de/api/links?code=Ab12Cd" \
  -H "Authorization: Bearer maaii_your_api_key"
```

Response (`200 OK`):

```json
{
  "deleted": "Ab12Cd"
}
```

Errors: `400` missing or invalid `code`, `401` missing/invalid key or session, `403` key owner is not whitelisted, `404` link not found, `500` internal server error (database failure).

### `GET /<code>`

Public redirect endpoint. Does not require authentication.

- Valid existing code: atomically increments `clicks` and returns `302 Found` with `Location: <destination>` and `Cache-Control: no-store`.
- Invalid code (for example `/favicon.ico`): returns `404 Not Found` without querying Postgres.
- Valid-shaped missing code: returns `404 Not Found` with the `Link not found` page.
