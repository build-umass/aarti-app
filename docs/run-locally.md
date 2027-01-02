# Run locally

1. Install Packages:

- you can copy this script or you can install the packages in each of the apps

```
npm i && (cd apps/admin_client && npm i) && (cd apps/backend && npm i)
```

2. Update .env

- If you were on the team as of Spring 2025 semester you should have gotten the mongodb connection string sent to your school email. Copy it to .env.example and rename the file to just .env

- If you need the connection string you can contact Roman or club leadership.

## To run the backend

```bash
cd apps/backend
npm run build
npm run start
```

## To run the mobile app:

Install the Exact CLI and its TypeScript tools from the [start guide](https://exact.expo.dev/docs/start.md). You also need Xcode for iOS, or the Android SDK for Android.

```bash
cd apps/exact_client
exact dev web          # or: exact dev ios, exact dev android
```

The first iOS build downloads about 2.7 GB for the on-device model. See `apps/exact_client/README.md`.

## To run the admin client:

``` bash
cd apps/admin_client
npm run dev
```
