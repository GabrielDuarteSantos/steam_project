import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  BackgroundVideo,
  type BackgroundVideoProps,
} from "@/components/BackgroundVideo";
import {
  getPlayerSummary,
  resolveSteamId,
  SteamError,
  type PlayerSummary,
  type SteamErrorCode,
} from "@/lib/steam";

// A posição na lista é o número que a Steam envia em "personastate".
const STATUS_LABELS = [
  "Offline",
  "Online",
  "Ocupado",
  "Ausente",
  "Soneca",
  "Querendo trocar",
  "Querendo jogar",
];

/** Vídeo do YouTube tocado de fundo em perfis específicos (SteamID64 -> vídeo). */
const BACKGROUND_VIDEOS: Record<string, BackgroundVideoProps | undefined> = {
  "76561198247322576": { videoId: "1Y6TSFtHK4g", revealAt: 8, restartAt: 97 },
};

// [id] no nome da pasta vira params.id: em /user/fulano, id é "fulano".
export default function UserPage({ params }: PageProps<"/user/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <Link href="/" className="text-blue-600 hover:underline dark:text-blue-400">
        ← Voltar à busca
      </Link>
      {/* O Suspense mostra o "Carregando" enquanto o Profile espera a Steam. */}
      <Suspense fallback={<p>Carregando perfil...</p>}>
        <Profile params={params} />
      </Suspense>
    </main>
  );
}

type LoadResult =
  | { player: PlayerSummary | null }
  | { errorCode: SteamErrorCode };

/** Busca o perfil e transforma os erros conhecidos em um resultado comum. */
async function loadPlayer(id: string): Promise<LoadResult> {
  try {
    const steamId = await resolveSteamId(id);
    return { player: steamId ? await getPlayerSummary(steamId) : null };
  } catch (error) {
    if (error instanceof SteamError) return { errorCode: error.code };
    throw error; // erro inesperado (bug nosso): não esconder
  }
}

// Server Component: roda no servidor, por isso pode ser async e usar a chave.
async function Profile({ params }: Pick<PageProps<"/user/[id]">, "params">) {
  const { id } = await params;
  const result = await loadPlayer(id);

  if ("errorCode" in result) return <SteamErrorMessage code={result.errorCode} />;
  if (!result.player) {
    return (
      <Message title="Usuário não encontrado">
        <p>Confira se o ID ou o nome da URL está correto e tente de novo.</p>
      </Message>
    );
  }

  // Usa o steamid já resolvido, e não o da URL, para valer também para vanity.
  const video = BACKGROUND_VIDEOS[result.player.steamid];

  return (
    <>
      {video && <BackgroundVideo {...video} />}
      <PlayerCard player={result.player} />
    </>
  );
}

function PlayerCard({ player }: { player: PlayerSummary }) {
  const isPublic = player.communityvisibilitystate === 3;

  return (
    <article className="flex flex-col gap-6 rounded-xl border border-zinc-300 p-6 dark:border-zinc-700">
      <div className="flex items-center gap-4">
        <Image
          src={player.avatarfull}
          alt={`Avatar de ${player.personaname}`}
          width={96}
          height={96}
          className="rounded-lg"
        />
        <h1 className="min-w-0 text-2xl font-bold break-words">
          {player.personaname}
        </h1>
      </div>

      {isPublic ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="font-medium">Status</dt>
          <dd>{STATUS_LABELS[player.personastate] ?? "Desconhecido"}</dd>
          <dt className="font-medium">País</dt>
          <dd>{formatCountry(player.loccountrycode)}</dd>
          <dt className="font-medium">Conta criada em</dt>
          <dd>{formatDate(player.timecreated)}</dd>
        </dl>
      ) : (
        // Em perfis privados a Steam só envia o básico (nome, avatar e link).
        <p className="rounded-lg bg-amber-100 p-4 text-amber-950">
          Este perfil é privado. Status, país e data de criação não estão
          disponíveis.
        </p>
      )}

      <a
        href={player.profileurl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 hover:underline dark:text-blue-400"
      >
        Ver perfil na Steam ↗
      </a>
    </article>
  );
}

function SteamErrorMessage({ code }: { code: SteamErrorCode }) {
  if (code === "missing-key") {
    return (
      <Message title="Falta configurar a chave da Steam">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Crie sua chave em{" "}
            <a
              href="https://steamcommunity.com/dev/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline dark:text-blue-400"
            >
              steamcommunity.com/dev/apikey
            </a>
            .
          </li>
          <li>
            Na pasta do projeto, copie o arquivo <code>.env.example</code> com o
            nome <code>.env.local</code>.
          </li>
          <li>
            Preencha a linha <code>STEAM_API_KEY=</code> com a sua chave.
          </li>
          <li>
            Pare o servidor (Ctrl+C) e rode <code>npm run dev</code> de novo.
          </li>
        </ol>
      </Message>
    );
  }

  if (code === "invalid-key") {
    return (
      <Message title="A Steam recusou a chave">
        <p>
          Confira o valor de <code>STEAM_API_KEY</code> no arquivo{" "}
          <code>.env.local</code> e reinicie o servidor.
        </p>
      </Message>
    );
  }

  return (
    <Message title="Não foi possível falar com a Steam">
      <p>O serviço pode estar fora do ar. Tente de novo em alguns minutos.</p>
    </Message>
  );
}

/** Caixa de aviso usada em todos os casos em que não há perfil para mostrar. */
function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-300 p-6 dark:border-zinc-700">
      <h1 className="text-xl font-bold">{title}</h1>
      {children}
    </section>
  );
}

/** "BR" vira "Brasil". */
function formatCountry(code?: string): string {
  if (!code) return "Não informado";
  try {
    return new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(code) ?? code;
  } catch {
    // O .of() lança um erro se o código for inválido; mostramos o código mesmo.
    return code;
  }
}

function formatDate(seconds?: number): string {
  if (!seconds) return "Não informada";
  // A Steam envia segundos, mas o Date do JavaScript espera milissegundos.
  return new Date(seconds * 1000).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
}
