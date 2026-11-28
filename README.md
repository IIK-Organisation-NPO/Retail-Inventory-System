# Retail Inventory System

SpazaNet is a Vite/React frontend with an Express API and MySQL database. Netlify hosts the frontend; the API and database must be hosted separately.

## Run locally

1. Copy `Backend/.env.example` to `Backend/.env` and set your local MySQL credentials and a private JWT secret.
2. Run `database.sql` against your MySQL server using MySQL Workbench's SQL editor, or enter the MySQL command-line client first and use `SOURCE path/to/database.sql;`. `SOURCE` is a MySQL-client command, not a PowerShell command.
3. Install and start the API:

   ```powershell
   cd Backend
   npm install
   npm start
   ```

4. In a second terminal, start the frontend from the repository root:

   ```powershell
   npm install
   npm run dev
   ```

The development API origin defaults to `http://localhost:5000`. To override it, copy `.env.example` to `.env` and set `VITE_API_BASE_URL`.

## Deploy

1. Create a managed MySQL database and import `database.sql`. If the provider has already created the database, make sure the schema's `CREATE DATABASE` and `USE` statements target that database.
2. Deploy the API on Render using the repository's `render.yaml` Blueprint. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_SSL` to the managed database's values. Keep `JWT_SECRET` private; Render can generate one for the API service.
3. Deploy the repository root to Netlify. Set the Netlify environment variable `VITE_API_BASE_URL` to the deployed API origin (for example, `https://your-api.onrender.com`) and redeploy.
4. Set the API's `CORS_ORIGINS` to the exact Netlify site origin, such as `https://your-site.netlify.app`. Add the production custom domain too if one is configured.
5. Confirm the API responds with `{"status":"ok"}` at `/api/health`.

Do not put database credentials or `JWT_SECRET` in Netlify/Vite variables. Only the public API origin belongs in `VITE_API_BASE_URL`.

## Offline behavior

- The PWA precaches the built app shell and static assets. Store/product images are cached after they are viewed while online.
- Successful JSON API reads are stored in IndexedDB for the signed-in account on that device and expire after seven days.
- Sales and stock movements can be recorded offline. They are queued locally and sent when connectivity returns. A queued sale is marked provisional until the server confirms it.
- The API deduplicates replayed sales and stock movements by a client request ID. Stock-out and adjustment conflicts are rejected and shown as needing attention rather than silently overwriting current stock.
- Other writes (including account, store, staff, and product management) still require an internet connection.
- Signing out clears cached API reads and cached images. Unsent transactions are retained per account until that same account signs in and they can sync, so they are not lost. Do not sign out on a shared device while a transaction is waiting to sync.

The first online visit to each page/data set/image is needed before it can be used offline. Offline reads are limited to data previously loaded on that device. Offline records are stored in the browser's IndexedDB and are not encrypted by the app; use a trusted, device-locked device.

## Database updates

`database.sql` is safe to re-run for the included compatibility migrations. Run it against the deployed MySQL database before deploying API changes that use new columns, especially the `ClientRequestID` idempotency columns.
