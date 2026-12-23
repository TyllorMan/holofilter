"use client";
import NextImage from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import logo from "@/public/logo-10dimensoes.png";
import type { Engine, Settings } from "@/lib/engine";
import { usesFace, expressionsFor, STYLES } from "@/lib/filters";

const INITIAL: Settings = { expression: "none", style: "natural", intensity: 0.5, gap: 0.33, mirror: true, removeBg: true };

const cameraError = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "A câmera foi bloqueada. Libere o acesso no navegador e tente de novo, ou use uma foto.";
  if (name === "NotFoundError") return "Nenhuma câmera encontrada. Conecte uma ou use uma foto.";
  if (name === "NotReadableError") return "A câmera está em uso por outro programa. Feche-o e tente de novo.";
  return "Não foi possível abrir a câmera. Ela só funciona em localhost ou HTTPS.";
};

export default function HoloFilter() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const engine = useRef<Engine | null>(null);
  const [settings, setSettings] = useState(INITIAL);
  const [ready, setReady] = useState(false);
  const [source, setSource] = useState<"none" | "camera" | "photo">("none");
  const [face, setFace] = useState(false);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(true);
  const set = useCallback((p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p })), []);

  useEffect(() => {
    let alive = true;
    const el = video.current;
    import("@/lib/engine")
      .then(({ Engine }) => Engine.create(stage.current!, INITIAL, setFace))
      .then((e) => { if (!alive) return e.dispose(); engine.current = e; setReady(true); })
      .catch((e) => { console.warn(e); if (alive) setError("Não foi possível carregar os modelos de rosto. Verifique a internet e recarregue a página."); });
    return () => {
      alive = false;
      engine.current?.dispose(); engine.current = null;
      (el?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => { if (engine.current) engine.current.settings = settings; }, [settings, ready]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key.toLowerCase() === "h") setPanel((p) => !p);
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (step) setSettings((s) => {
        const options = expressionsFor(s.style);
        const i = options.findIndex((x) => x.id === s.expression);
        return { ...s, expression: options[(i + step + options.length) % options.length].id };
      });
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const stopCamera = () => {
    const v = video.current!;
    (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    v.srcObject = null;
  };
  const startCamera = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false });
      stopCamera();
      video.current!.srcObject = stream;
      await video.current!.play();
      engine.current?.setSource(video.current); setSource("camera");
    } catch (e) { setError(cameraError(e)); }
  };
  const loadPhoto = async (file?: File) => {
    if (!file) return;
    setError("");
    const img = new Image(), url = URL.createObjectURL(file);
    img.src = url;
    try { await img.decode(); stopCamera(); engine.current?.setSource(img); setSource("photo"); }
    catch { setError("Não foi possível abrir essa imagem. Use JPG, PNG ou WebP."); }
    finally { URL.revokeObjectURL(url); }
  };
  const fullscreen = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    setPanel(false);
    // O iPhone não permite tela cheia em páginas; nele só ocultamos os controles.
    try { await root.current?.requestFullscreen?.(); } catch { /* segue sem tela cheia */ }
  };

  const options = expressionsFor(settings.style);
  const status = !ready ? (error ? "" : "Carregando modelos…") : source === "none" ? "Pronto para começar" : face ? "Rosto detectado" : "Procurando rosto…";

  return (
    <main ref={root} className={panel ? "app" : "app clean"}>
      <video ref={video} playsInline muted hidden />
      <section className="stage">
        <canvas ref={stage} aria-label="Quatro projeções do rosto em cruz" />
        {source === "none" && (
          <div className="start">
            <h1>HoloFilter</h1>
            <p>A imagem é processada só neste navegador.</p>
            <button className="primary" disabled={!ready} onClick={startCamera}>{ready ? "Ligar câmera" : "Carregando…"}</button>
            <label className="file">Usar uma foto<input type="file" accept="image/*" disabled={!ready} onChange={(e) => { loadPhoto(e.target.files?.[0]); e.target.value = ""; }} /></label>
          </div>
        )}
        {!panel && <button className="show" onClick={() => setPanel(true)}>Mostrar controles</button>}
      </section>
      {panel && (
        <aside>
          <p className="status" role="status">{status}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <h2>Visual</h2>
          <div className="chips">
            {STYLES.map((s) => (
              <button key={s.id} aria-pressed={settings.style === s.id} onClick={() => set({
                style: s.id,
                expression: expressionsFor(s.id).some((e) => e.id === settings.expression) ? settings.expression : "none",
              })}>{s.label}</button>
            ))}
          </div>
          <h2>Expressão</h2>
          <div className="grid">
            {options.map((e) => (
              <button key={e.id} aria-pressed={settings.expression === e.id} onClick={() => set({ expression: e.id })}>
                {!usesFace(settings.style) && <span aria-hidden>{e.icon}</span>}
                {e.label}
              </button>
            ))}
          </div>
          <h2>Ajustes</h2>
          <label className="range">Intensidade<input type="range" min={0} max={1} step={0.01} value={settings.intensity} onChange={(e) => set({ intensity: +e.target.value })} /></label>
          <label className="range">Espaço central<input type="range" min={0.1} max={0.6} step={0.01} value={settings.gap} onChange={(e) => set({ gap: +e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={settings.mirror} onChange={(e) => set({ mirror: e.target.checked })} />Espelhar imagem</label>
          <label className="check"><input type="checkbox" checked={settings.removeBg} onChange={(e) => set({ removeBg: e.target.checked })} />Remover fundo</label>
          <div className="chips">
            {source !== "camera" && <button disabled={!ready} onClick={startCamera}>Ligar câmera</button>}
            {source !== "none" && <button onClick={() => { stopCamera(); engine.current?.setSource(null); setSource("none"); setFace(false); }}>Parar</button>}
            <button onClick={fullscreen}>Tela cheia</button>
            <button onClick={() => setPanel(false)}>Ocultar controles</button>
          </div>
          <footer>
            <NextImage src={logo} alt="10 Dimensões 2026" width={64} height={64} unoptimized />
            <strong>HoloFilter</strong>
          </footer>
        </aside>
      )}
    </main>
  );
}
