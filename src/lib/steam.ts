// Tudo que conversa com a Steam Web API fica neste arquivo.

// Esta linha faz o build falhar se alguém importar este arquivo em um
// componente do navegador. É uma proteção para a chave nunca vazar.
import "server-only";
import { isSteamId64, isValidSteamInput } from "./steam-id";

const STEAM_API_URL = "https://api.steampowered.com";

/** Os campos do perfil que usamos. O "?" marca campos que a Steam pode omitir. */
export type PlayerSummary = {
  steamid: string;
  personaname: string;
  profileurl: string;
  avatarfull: string;
  /** 0 = offline, 1 = online, 2 = ocupado... */
  personastate: number;
  /** 3 = perfil público; qualquer outro valor = não visível para nós. */
  communityvisibilitystate: number;
  /** Data de criação, em segundos desde 1970. */
  timecreated?: number;
  /** Código do país com 2 letras, ex.: "BR". */
  loccountrycode?: string;
};

// Os tipos só descrevem o que esperamos: o TypeScript não confere o que a Steam
// realmente enviou. Por isso "response" é opcional e checamos antes de usar.
type VanityResponse = {
  response?: { success: number; steamid?: string };
};

type PlayerSummariesResponse = {
  response?: { players?: PlayerSummary[] };
};

export type SteamErrorCode = "missing-key" | "invalid-key" | "api-error";

/** Erro com um código, para a página saber qual mensagem mostrar. */
export class SteamError extends Error {
  constructor(public code: SteamErrorCode) {
    super(`Erro da Steam: ${code}`);
    this.name = "SteamError";
  }
}

/** Faz a chamada à Steam. O <T> é o formato de resposta que esperamos. */
async function callSteam<T extends object>(
  path: string,
  params: Record<string, string>,
): Promise<T> {
  // Sem o prefixo NEXT_PUBLIC_, a variável só existe no servidor.
  const key = process.env.STEAM_API_KEY;
  if (!key) throw new SteamError("missing-key");

  // URLSearchParams monta "?key=...&steamids=..." já escapando os valores.
  const query = new URLSearchParams({ key, ...params });

  let response: Response;
  try {
    response = await fetch(`${STEAM_API_URL}${path}?${query}`, {
      signal: AbortSignal.timeout(10_000), // desiste após 10 segundos
    });
  } catch {
    // Sem internet, Steam fora do ar ou tempo esgotado.
    throw new SteamError("api-error");
  }

  // A Steam responde 401 ou 403 quando a chave está errada.
  if (response.status === 401 || response.status === 403) {
    throw new SteamError("invalid-key");
  }
  if (!response.ok) throw new SteamError("api-error");

  // Se a resposta não for um JSON válido, data fica null.
  const data: T | null = await response.json().catch(() => null);
  if (!data) throw new SteamError("api-error");
  return data;
}

/**
 * Converte o que o usuário digitou em um SteamID64.
 * Retorna null se o nome não existir.
 */
export async function resolveSteamId(input: string): Promise<string | null> {
  const value = input.trim();
  if (!isValidSteamInput(value)) return null;

  // 17 dígitos: já é um SteamID64, não precisa converter.
  if (isSteamId64(value)) return value;

  const data = await callSteam<VanityResponse>(
    "/ISteamUser/ResolveVanityURL/v1/",
    { vanityurl: value },
  );
  // success 1 = encontrado; 42 = nenhum resultado; outro valor = falha.
  if (data.response?.success === 42) return null;
  if (data.response?.success === 1 && data.response.steamid) {
    return data.response.steamid;
  }
  throw new SteamError("api-error");
}

/** Busca os dados do perfil. Retorna null se o usuário não existir. */
export async function getPlayerSummary(
  steamId: string,
): Promise<PlayerSummary | null> {
  const data = await callSteam<PlayerSummariesResponse>(
    "/ISteamUser/GetPlayerSummaries/v2/",
    { steamids: steamId },
  );
  const players = data.response?.players;
  if (!Array.isArray(players)) throw new SteamError("api-error");

  // A API devolve uma lista; como pedimos um só ID, pegamos o primeiro item.
  return players[0] ?? null;
}
