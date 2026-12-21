import { SearchForm } from "@/components/SearchForm";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Busca de perfis Steam</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          O nome da URL é a parte final de steamcommunity.com/id/<b>nome</b>.
        </p>
      </div>
      <SearchForm />
    </main>
  );
}
