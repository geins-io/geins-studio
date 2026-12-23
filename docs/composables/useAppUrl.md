# `useAppUrl`

The `useAppUrl` composable builds absolute links back to Studio, for links that leave the app, such as the password reset link Geins puts in its e-mail.

## Features

- **Configured base URL first**: `runtimeConfig.public.baseUrl` (`NUXT_PUBLIC_BASE_URL`, or `BASE_URL` / the Vercel branch URL at build time) wins when it is set, for a deploy that must link to one canonical host.
- **Request origin otherwise**: without a base URL the links use the address Studio was opened at, the browser's origin, or on the server the forwarded host (`X-Forwarded-Host`), as the API proxy and CSRF check read it. No deploy needs a base URL for its links to point at itself.

## Usage

Call it in `setup`, where the Nuxt context is available, and build the links later:

```ts
const { appUrl } = useAppUrl();

await userApi.password.beginRestore(
  email,
  appUrl('/auth/reset-password?token={token}'),
);
```

## Properties and Methods

### `origin`

```ts
origin: string;
```

The configured base URL without a trailing slash, or the origin of the current request.

### `appUrl`

```ts
appUrl(path: string): string;
```

`origin` followed by `path`. A missing leading slash is added.

## Type Definitions

```ts
function useAppUrl(): UseAppUrlReturnType;

interface UseAppUrlReturnType {
  origin: string;
  appUrl: (path: string) => string;
}
```
