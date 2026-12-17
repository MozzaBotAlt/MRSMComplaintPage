# MRSM Online Complaint Portal

Dark, installable complaint reporting PWA for MRSM institutions, independently
provided by MozzaBot. The interface can be switched between English and Bahasa
Melayu, and the language choice persists in the browser.

## Routes

- `/` — choose an MRSM institution.
- `/{institution}/` — public institution portal and newest issues.
- `/{institution}/complaints/` — public complaint feed and filters.
- `/{institution}/report/` — public complaint submission form.
- `/staff/` — protected staff resolution workspace.
- `/admin/` — protected institution, credential, private-report, and audit
  console.

Reporter full names and roles are public. Reporter credentials are returned
only through the authenticated admin endpoint. Complaints remain permanent;
there is no delete route.

## Backend

The frontend calls `https://gapim.onrender.com/mrsmcomplaints/api/`. GAPIM owns
the data and Cloudinary integration; the browser never connects directly to
Neon.

Backend source lives outside this repository in:

```text
../GAPIM/GAPIM/backend/mrsmcomplaints/
```

Required GAPIM environment variables:

- `DATABASE_URL` — existing Neon Postgres connection.
- `JWT_SECRET` or `MRSM_COMPLAINT_JWT_SECRET` — at least 32 characters.
- `CLOUDINARY_URL`, or `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
  `CLOUDINARY_API_SECRET`.
- `MRSM_COMPLAINT_FRONTEND_ORIGINS` — optional comma-separated additional
  origins; `https://sk-mrsm.vercel.app` is built in.

Run `node mrsmcomplaints/scripts/provision-admin.mjs` from GAPIM's `backend`
folder once, execute the printed SQL, and save the one-time admin code securely.
Use the admin page to create institutions and rotate the shared staff code.

## Local preview

Any static HTTP server can serve this repository. For rewrite-compatible local
testing, use Vercel CLI if available:

```sh
npx vercel dev
```

Set `window.MRSM_COMPLAINT_API_BASE` in `assets/config.js` to a local GAPIM
origin only for development; do not commit private credentials or database
values.