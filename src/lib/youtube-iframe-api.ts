// Tipos só do que usamos da YouTube IFrame Player API.
// Referência: https://developers.google.com/youtube/iframe_api_reference

export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getPlayerState(): number;
  getCurrentTime(): number;
  destroy(): void;
}

interface YouTubeApi {
  Player: new (
    iframe: HTMLIFrameElement,
    options: {
      events: {
        onReady?: () => void;
        onStateChange?: () => void;
        onError?: () => void;
        onAutoplayBlocked?: () => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: Partial<YouTubeApi>;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const PLAYER_STATE = { playing: 1, buffering: 3 } as const;

let apiPromise: Promise<YouTubeApi> | undefined;

/** Carrega o script da API uma única vez por página. */
export function loadYouTubeApi(): Promise<YouTubeApi> {
  apiPromise ??= new Promise<YouTubeApi>((resolve, reject) => {
    // Em dev, o HMR pode reavaliar este módulo com a API já carregada.
    if (window.YT?.Player) return resolve(window.YT as YouTubeApi);

    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      apiPromise = undefined; // permite tentar de novo na próxima montagem
      reject(new Error("Falha ao carregar a YouTube IFrame API"));
    };
    // O script chama esta função global quando window.YT está completo.
    window.onYouTubeIframeAPIReady = () => resolve(window.YT as YouTubeApi);
    document.head.append(script);
  });
  return apiPromise;
}
