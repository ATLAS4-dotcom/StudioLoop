// One route for now (PORT-SPEC §1). The app itself is the client component in App.tsx.
// Development only: ?screen=, ?jump= and ?state= pick the starting state (PORT-SPEC §2, src/lib/devStart.ts).
// searchParams is read only in development, so the production build keeps / static.
// The read sits inside <Suspense> because Cache Components rejects runtime data outside a Suspense boundary.

import { Suspense } from 'react';
import { App } from './App';
import { devStart } from '@/lib/devStart';

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

async function Start({ searchParams }: { searchParams: SearchParams }) {
  const init = process.env.NODE_ENV === 'development' ? devStart(await searchParams) : undefined;
  return <App init={init} />;
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={null}>
      <Start searchParams={searchParams} />
    </Suspense>
  );
}
