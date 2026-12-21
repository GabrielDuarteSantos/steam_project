"use client"; // o Next exige que error.tsx seja um Client Component

import Link from "next/link";

// O Next mostra esta tela quando acontece um erro inesperado em /user/[id].
// retry() busca os dados e desenha a página de novo. Existe também o reset(),
// mas ele só redesenha, sem buscar os dados outra vez.
export default function UserError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-xl font-bold">Algo deu errado</h1>
      <p>Não conseguimos mostrar este perfil. Tente de novo em instantes.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700"
      >
        Tentar de novo
      </button>
      <Link href="/" className="text-blue-600 hover:underline dark:text-blue-400">
        ← Voltar à busca
      </Link>
    </main>
  );
}
