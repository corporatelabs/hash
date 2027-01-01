# Changelog

## [1.0.2](https://github.com/corporatelabs/hash/compare/hash-v1.0.1...hash-v1.0.2) (2027-01-01)


### Bug Fixes

* apply Debian security updates in the runtime image ([6a90cd0](https://github.com/corporatelabs/hash/commit/6a90cd03ff933ce1f4f5190188ad897d9df44590))
* reject non-v1 KDF parameters on every store read ([5dc4d5c](https://github.com/corporatelabs/hash/commit/5dc4d5c909492296295a6b38fb0731d90b519194))
* reject non-v1 KDF parameters on every store read ([24d0ee3](https://github.com/corporatelabs/hash/commit/24d0ee3fa7440aceaf355857e1f9666763468514))

## [1.0.1](https://github.com/corporatelabs/hash/compare/hash-v1.0.0...hash-v1.0.1) (2026-11-21)


### Bug Fixes

* keep the release publish job on contents read ([#14](https://github.com/corporatelabs/hash/issues/14)) ([66c612f](https://github.com/corporatelabs/hash/commit/66c612f50582edbb5fa9558ec250d998875083fb))

## [1.0.0] - 2026-11-20

### Added

- Browser encryption with Argon2id, HKDF, and AES-256-GCM. The URL fragment is a 256-bit secret and is not sent to the server.
- One HTTP API. The container (SQLite, optional Redis) is the way to run it. A Cloudflare Worker with Durable Objects is optional.
- One-time burn and expiry, with atomic delete on SQLite, Redis, and Durable Objects.
- Tests, a pinned crypto vector, and a container image that refuses to boot in production without a real rate-limit pepper.

This version is the source of truth. Container tags and GitHub Releases are cut only after publishing is enabled. See [RELEASING.md](RELEASING.md).
