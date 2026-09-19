# JurisWoo
 

   
JurisWoo is a legal-document generation platform for SMEs: an AI-assisted
drafting wizard, subscription-based document quotas, and a lawyer review
workflow before anything is delivered to a client.

## Stack   

- [TanStack Start](https://tanstack.com/start) (React + file-based routing)
- TypeScript
- Tailwind CSS
- react-i18next (FR / EN / ES / AR)

## Portals

The app has three separate front-ends sharing one document store:

- `/` — public marketing site, pricing, and the client signup/wizard flow
- `/dashboard` — client portal (submit documents, track status, billing)
- `/lawyer` — lawyer portal (review, edit, approve/reject/escalate assigned documents)
- `/admin` — admin portal (assign documents to lawyers, manage lawyer accounts, oversight)

Auth in this phase is a frontend-only stub (see `src/shared/context/AuthContext.tsx`)
— there is no backend yet. Demo credentials are shown on the `/login` page.

## Development

You need Node.js and a package manager (npm or bun).

```sh
git clone <this-repository-url>
cd juriswoo
npm i
npm run dev
```

## Scripts


- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — run ESLint
- `npm run format` — run Prettier
