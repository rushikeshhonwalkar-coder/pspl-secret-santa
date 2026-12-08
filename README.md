# Secret Santa (Vercel-ready)
One project: React frontend (Vite) + Express API as a Vercel serverless function (api/index.js).
Deploy: push to GitHub -> Vercel "Add New Project" -> import -> add env vars MONGO_URI and JWT_SECRET -> Deploy.
Atlas: allow 0.0.0.0/0 under Network Access. Password-reset links are printed in Vercel's function logs until you add an email sender (see sendReset in api/index.js).
Local: `npm i -g vercel`, copy .env.example to .env, run `vercel dev`.
