"use client"; // o player do YouTube só existe no navegador

import { useEffect, useRef, useState } from "react";
import {
  loadYouTubeApi,
  PLAYER_STATE,
  type YouTubePlayer,
} from "@/lib/youtube-iframe-api";

const VOLUME = 5;
const BLOCKED_CHECK_MS = 3000;
const TICK_MS = 200;
// Tempo tocando até a imagem poder aparecer: ao dar o play, o YouTube mostra
// por um instante a própria interface no centro do vídeo.
const SETTLE_MS = 1000;
// Buffering mais curto que isto não esconde a imagem, para ela não piscar.
const BUFFERING_GRACE_MS = 1000;
const SEEK_TIMEOUT_MS = 2000;

export type BackgroundVideoProps = {
  videoId: string;
  /** Segundo do vídeo em que a imagem aparece; antes disso, só o som. */
  revealAt: number;
  /** Segundo do vídeo em que ele volta ao início. */
  restartAt: number;
};

type Status = { muted: boolean; paused: boolean };
type Controls = { toggleSound: () => void; togglePlayback: () => void };

export function BackgroundVideo({
  videoId,
  revealAt,
  restartAt,
}: BackgroundVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<Controls>(undefined);
  // Escolhas do usuário; sobrevivem ao Activity e valem ao voltar para a rota.
  const mutedByUserRef = useRef(false);
  const pausedByUserRef = useRef<boolean>(undefined);
  // null = player ainda não está pronto (ou falhou), então não há botões.
  const [status, setStatus] = useState<Status | null>(null);
  const [visible, setVisible] = useState(false);

  // Ao navegar, o Next esconde a rota com <Activity> em vez de desmontá-la; o
  // cleanup roda mesmo assim, e o effect roda de novo quando a rota reaparece.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // O iframe é criado fora do React porque o player.destroy() mexe no DOM.
    const iframe = createIframe(videoId);
    container.append(iframe);

    const listeners = new AbortController();
    let player: YouTubePlayer | undefined;
    let blockedCheck: number | undefined;
    let ticker: number | undefined;
    let playingSince: number | undefined;
    let bufferingSince: number | undefined;
    let restartedAt = -Infinity;
    let muted = true;
    let paused =
      pausedByUserRef.current ??
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let waitingForInteraction = false;
    let retried = false; // só uma nova tentativa automática com som
    let disposed = false;

    function dispose() {
      if (disposed) return;
      disposed = true;
      listeners.abort();
      clearTimeout(blockedCheck);
      clearInterval(ticker);
      controlsRef.current = undefined;
      player?.destroy();
      iframe.remove();
      setStatus(null);
      setVisible(false);
    }

    /** Acompanha o tempo real do vídeo: recomeça no fim e decide a imagem. */
    function tick() {
      if (disposed || !player) return;
      const now = performance.now();
      const time = player.getCurrentTime();
      const state = player.getPlayerState();

      if (state === PLAYER_STATE.playing) {
        playingSince ??= now;
        bufferingSince = undefined;
      } else {
        playingSince = undefined;
        bufferingSince =
          state === PLAYER_STATE.buffering ? (bufferingSince ?? now) : undefined;
      }

      const outsideRange = time < revealAt || time >= restartAt;
      const stopped = playingSince === undefined && bufferingSince === undefined;
      const stalled =
        bufferingSince !== undefined && now - bufferingSince > BUFFERING_GRACE_MS;

      if (outsideRange || stopped || stalled || paused) {
        setVisible(false);
      } else if (playingSince !== undefined && now - playingSince > SETTLE_MS) {
        setVisible(true);
      }

      // getCurrentTime demora a refletir o seek; sem o prazo, ele se repetiria.
      if (
        time >= restartAt &&
        playingSince !== undefined &&
        now - restartedAt > SEEK_TIMEOUT_MS
      ) {
        restartedAt = now;
        player.seekTo(0, true);
      }
    }

    /** Aplica o som escolhido e dá o play, a menos que esteja pausado. */
    function start(withSound: boolean) {
      clearTimeout(blockedCheck);
      waitingForInteraction = false;
      muted = !withSound;
      setStatus({ muted, paused });

      if (withSound) {
        player?.setVolume(VOLUME); // antes do unMute, para não começar alto
        player?.unMute();
      } else {
        player?.mute();
      }
      if (paused) return;

      player?.playVideo();
      if (withSound) {
        // Reserva para o navegador que bloqueia sem disparar onAutoplayBlocked.
        blockedCheck = window.setTimeout(() => {
          const state = player?.getPlayerState();
          if (state !== PLAYER_STATE.playing && state !== PLAYER_STATE.buffering) {
            handleBlocked();
          }
        }, BLOCKED_CHECK_MS);
      }
    }

    function handleBlocked() {
      if (disposed || muted || paused) return;
      const canRetry = !retried;
      // Se o usuário interagiu enquanto o bloqueio era detectado, tenta já.
      if (canRetry && navigator.userActivation?.hasBeenActive) {
        retried = true;
        start(true);
        return;
      }
      start(false);
      waitingForInteraction = canRetry;
    }

    function handleInteraction(event: Event) {
      if (!waitingForInteraction || paused) return;
      // Os botões já decidem o som; agir aqui o inverteria em seguida.
      if (buttonsRef.current?.contains(event.target as Node)) return;
      // Nem todo evento libera o som (ex.: Esc, ou o pointerdown no toque).
      if (navigator.userActivation?.hasBeenActive === false) return;
      retried = true;
      start(true);
    }
    // No toque, é o pointerup que conta como interação para o navegador.
    for (const type of ["pointerdown", "pointerup", "keydown"]) {
      window.addEventListener(type, handleInteraction, {
        signal: listeners.signal,
        capture: true,
      });
    }

    loadYouTubeApi()
      .then((YT) => {
        if (disposed) return;
        player = new YT.Player(iframe, {
          events: {
            onReady: () => {
              if (disposed) return;
              controlsRef.current = {
                toggleSound: () => {
                  mutedByUserRef.current = !muted;
                  start(muted);
                },
                togglePlayback: () => {
                  paused = !paused;
                  pausedByUserRef.current = paused;
                  if (paused) {
                    clearTimeout(blockedCheck);
                    setVisible(false); // antes de a interface de pausa surgir
                    player?.pauseVideo();
                    setStatus({ muted, paused });
                  } else {
                    start(!mutedByUserRef.current);
                  }
                },
              };
              start(!mutedByUserRef.current);
              ticker = window.setInterval(tick, TICK_MS);
            },
            onStateChange: tick, // reage à pausa sem esperar o intervalo
            onAutoplayBlocked: handleBlocked,
            onError: dispose, // melhor sem fundo do que com a tela de erro
          },
        });
      })
      .catch(dispose); // o vídeo é decorativo: sem API, a página segue normal

    return dispose;
  }, [videoId, revealAt, restartAt]);

  return (
    <>
      {/* O z-index negativo não some atrás do body: como o <html> não tem
          background, o do body é pintado no canvas, abaixo de tudo. */}
      <div
        ref={containerRef}
        aria-hidden="true"
        inert
        // Só a entrada tem fade: na saída, ele deixaria ver a interface do YouTube.
        className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden [container-type:size] ${
          visible ? "opacity-20 transition-opacity duration-700" : "opacity-0"
        }`}
      />
      {status && (
        <div ref={buttonsRef} className="fixed right-4 bottom-4 flex gap-2">
          <ControlButton
            label={status.paused ? "Reproduzir vídeo" : "Pausar vídeo"}
            icon={status.paused ? "▶" : "⏸"}
            onClick={() => controlsRef.current?.togglePlayback()}
          />
          <ControlButton
            label={status.muted ? "Ativar som do vídeo" : "Silenciar vídeo"}
            icon={status.muted ? "🔇" : "🔊"}
            onClick={() => controlsRef.current?.toggleSound()}
          />
        </div>
      )}
    </>
  );
}

function ControlButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-10 cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-background hover:bg-zinc-200 dark:hover:bg-zinc-800"
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

function createIframe(videoId: string): HTMLIFrameElement {
  // Sem autoplay=1: o play vem do onReady, depois de o volume ser ajustado.
  const params = new URLSearchParams({
    enablejsapi: "1",
    origin: window.location.origin,
    loop: "1", // reserva, caso o recomeço em restartAt falhe
    playlist: videoId, // o loop de um vídeo só exige a playlist com ele mesmo
    controls: "0",
    disablekb: "1",
    playsinline: "1",
    iv_load_policy: "3",
    rel: "0",
  });

  const iframe = document.createElement("iframe");
  iframe.src = `https://www.youtube.com/embed/${videoId}?${params}`;
  iframe.title = "Vídeo de fundo";
  iframe.allow = "autoplay; encrypted-media";
  iframe.referrerPolicy = "strict-origin-when-cross-origin"; // exigido pelo YouTube
  iframe.tabIndex = -1;
  // "cover" em 16:9: o maior entre preencher a largura e preencher a altura.
  // Os 400px extras de altura viram faixas fora da tela (o YouTube centraliza o
  // vídeo), e é nelas que ficam o título e o logo.
  iframe.className =
    "absolute top-1/2 left-1/2 h-[calc(max(100cqh,56.25cqw)+400px)] w-[max(100cqw,177.78cqh)] max-w-none -translate-1/2 border-0";
  return iframe;
}
