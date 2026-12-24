// Sons synthétisés en Web Audio (pioche, foreuse, tintements) : aucun fichier, désactivables.

let ctx: AudioContext | null = null;
let enabled = localStorage.getItem("rockfilon.sound") !== "off";

export const isSoundOn = () => enabled;
export function setSound(on: boolean) {
  enabled = on;
  localStorage.setItem("rockfilon.sound", on ? "on" : "off");
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, endFreq = freq) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  o.frequency.exponentialRampToValueAtTime(endFreq, c.currentTime + start + dur);
  g.gain.setValueAtTime(gain, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur);
}

function noise(dur: number, gain: number, start = 0) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(g).connect(c.destination);
  src.start(c.currentTime + start);
}

// Arpèges de révélation : plus le minerai est rare, plus la phrase monte et dure.
const REVEAL: Record<number, number[]> = {
  1: [196],
  2: [392, 523],
  3: [523, 659, 784],
  4: [659, 784, 988, 1319],
  5: [784, 988, 1175, 1568, 2093],
  6: [523, 659, 784, 1047, 1319, 1568, 2093],
};

export type Sound = "tick" | "go" | "dig" | "line" | "strike" | "miss" | "out" | "click";

export function play(kind: Sound | `reveal${1 | 2 | 3 | 4 | 5 | 6}`, step = 0) {
  if (!enabled) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  switch (kind) {
    case "tick": // décompte et dernières secondes
      tone(1200, 0, 0.05, "square", 0.04);
      break;
    case "go":
      tone(880, 0, 0.12, "square", 0.05, 1320);
      break;
    case "click":
      tone(600, 0, 0.04, "square", 0.03);
      break;
    case "dig": // un coup de foreuse dans la roche
      noise(0.07, 0.12);
      tone(90 + Math.random() * 30, 0, 0.07, "square", 0.05, 50);
      break;
    case "line": // on franchit un palier : la note monte avec lui
      tone(440 * 2 ** (step / 5), 0, 0.12, "triangle", 0.07);
      break;
    case "strike": // on touche le filon
      noise(0.18, 0.3);
      tone(160, 0, 0.16, "square", 0.08, 55);
      break;
    case "miss": // la pioche rebondit sur la roche nue
      noise(0.06, 0.18);
      tone(1400, 0, 0.18, "triangle", 0.06, 900);
      tone(220, 0, 0.22, "triangle", 0.1, 80);
      break;
    case "out": // la lampe s'éteint
      tone(330, 0, 0.5, "sine", 0.08, 110);
      break;
    default: {
      const tier = Number(kind.slice(6));
      REVEAL[tier].forEach((f, i) => tone(f, 0.05 + i * 0.07, tier === 6 ? 0.6 : 0.3, tier >= 5 ? "triangle" : "sine", 0.06));
      if (tier === 6) REVEAL[6].forEach((f, i) => tone(f * 2, 0.6 + i * 0.05, 0.4, "sine", 0.03));
    }
  }
}
