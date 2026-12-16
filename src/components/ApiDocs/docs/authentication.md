# Authentication and keys
### Send your key with every request, and keep it off the client.

## Sending the key

Put the key in the `Authorization` header, after `Bearer` and one space:

```
Authorization: Bearer glkb_dev_0123456789abcdef...
```

The key goes in the header only. A key in the JSON body or the URL is ignored, and the call is refused as unauthenticated.

All endpoints live under one base URL:

```
{{API_BASE_URL}}
```

## Keys

A key is `glkb_dev_` followed by 48 hexadecimal characters. The prefix is the same on every GLKB deployment.

Manage keys on the [API page](/api-page). You must be signed in to GLKB there; a key cannot create or manage other keys.

| Action | What it does |
| --- | --- |
| Create key | Makes a new key and shows it in full, once. Copy it then. |
| Disable / enable | A disabled key is refused with `403` until you enable it again. |
| Rename | Changes only the label you see on the API page. |
| Delete | Turns the key off for good. A deleted key is refused with `403`. |

Every key of an account spends the same dollar balance. Use one key per application or environment, so you can turn one off without stopping the others and see what each one spends.

## When a key is refused

| Status | Body | Meaning |
| --- | --- | --- |
| `401` | `{"detail": "Not authenticated"}` | No `Authorization` header, or not a `Bearer` one. |
| `401` | `{"detail": "Invalid API key"}` | No such key. Check for a truncated copy or stray whitespace. |
| `403` | `{"detail": "API key is not active"}` | The key is disabled or deleted. |

The key is checked before anything else, so a refused key is never charged.

## Keeping keys safe

- **Call GLKB from your server, never from a browser or a mobile app.** Anything shipped to a client can be read, and anyone with the key can spend your balance.
- **Keep keys out of source control.** Read them from an environment variable or a secret manager.
- **If a key leaks, disable it at once** on the API page, then create a new one.
- **Watch the API page.** It shows each key's last use and this month's spend.
