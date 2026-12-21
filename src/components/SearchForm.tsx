"use client"; // roda no navegador, pois usa estado e eventos

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { isValidSteamInput } from "@/lib/steam-id";

export function SearchForm() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); // impede o navegador de recarregar a página

    const value = input.trim();
    if (!isValidSteamInput(value)) {
      setError(
        "Digite um SteamID64 (17 números) ou um nome de URL (2 a 32 letras, números, _ ou -).",
      );
      return;
    }

    setError("");
    router.push(`/user/${value}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-3">
      <label htmlFor="steam-id" className="font-medium">
        SteamID64 ou nome da URL personalizada
      </label>
      <div className="flex gap-2">
        <input
          id="steam-id"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ex.: 76561197960287930"
          autoComplete="off"
          aria-invalid={error !== ""}
          aria-describedby="steam-id-error"
          className="min-w-0 flex-1 rounded-lg border border-zinc-400 bg-transparent px-4 py-2"
        />
        <button
          type="submit"
          className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700"
        >
          Buscar
        </button>
      </div>
      <p
        id="steam-id-error"
        role="alert"
        className="text-sm text-red-600 dark:text-red-400"
      >
        {error}
      </p>
    </form>
  );
}
