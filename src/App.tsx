import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import rezePrompt from "../prompts/reze.md?raw";
import catherinePrompt from "../prompts/catherine.md?raw";
import cienNoviasPrompt from "../prompts/cien-novias.md?raw";
import tayamaPrompt from "../prompts/tayama.md?raw";

// Pega aquí los datos de tu proyecto de Supabase.
// Si los dejas vacíos, el mural funciona solo en tu navegador (modo prueba).
const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY;

// URL del backend Gemini proxy. Por defecto apunta a localhost:8000 en desarrollo.
const BACKEND_URL: string = (
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "http://localhost:8000"
).trim();

type Mensaje = { id?: number; nombre: string; texto: string };
type Fiesta = { titulo: string; deseo: string };
type Pantalla = "inicio" | "saludo";
type Fondo = "saludo" | "mural" | "pesebre" | "estrella" | "cabana" | "trineo";
type Firma = "cariño" | "aprecio";

const FIRMANTE = "Paulo";
const FRASES_NAVIDAD = [
  "Que esta noche esté llena de paz y alegría",
  "Que la magia de la Navidad llene tu hogar de luz",
  "Que nunca te falten amor, salud y risas",
  "Que Santa te traiga todo lo que más deseas",
  "Que la ilusión de estas fiestas te acompañe siempre",
  "Que tus días tengan abrazos, risas y buenos momentos",
  "Que la estrella de Belén guíe siempre tu camino",
];
const FRASES_ANIO = [
  "Que el año nuevo te traiga cosas buenas",
  "Que el nuevo año llegue con salud, amor y logros",
  "Que cada día del nuevo año brille con esperanza",
  "Que cumplas todos tus propósitos y sueños",
  "Que nunca falten risas, salud y buenas noticias",
  "Que el nuevo año te abra nuevas puertas",
];

function frasesDe(fiesta: Fiesta) {
  return fiesta.titulo.includes("Navidad") ? FRASES_NAVIDAD : FRASES_ANIO;
}

function firmaAleatoria(): Firma {
  return Math.random() < 0.5 ? "cariño" : "aprecio";
}

function fraseAleatoria(fiesta: Fiesta) {
  const lista = frasesDe(fiesta);
  return lista[Math.floor(Math.random() * lista.length)];
}

type Tarjeta = {
  para: string;
  de: string;
  mensaje: string;
  firma: Firma;
  fiesta: Fiesta;
};

const API = `${SUPABASE_URL}/rest/v1/mensajes`;
// Cambiamos la clave para empezar con el mural vacío.
const CLAVE_MENSAJES = "mensajes-v2";

async function leerMensajes(): Promise<Mensaje[]> {
  if (!SUPABASE_URL) {
    localStorage.removeItem("mensajes");
    return JSON.parse(localStorage.getItem(CLAVE_MENSAJES) ?? "[]");
  }
  const r = await fetch(`${API}?select=id,nombre,texto&order=id.desc&limit=60`, {
    headers: { apikey: SUPABASE_KEY },
  });
  if (!r.ok) throw new Error("No se pudo leer");
  return r.json();
}

async function guardarMensaje(m: Mensaje) {
  if (!SUPABASE_URL) {
    const lista = await leerMensajes();
    localStorage.setItem(CLAVE_MENSAJES, JSON.stringify([m, ...lista]));
    return;
  }
  const r = await fetch(API, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(m),
  });
  if (!r.ok) throw new Error("No se pudo guardar");
}

// Navidad hasta el 26 de diciembre; después, Año Nuevo
function fiestaActual(): Fiesta {
  const hoy = new Date();
  const mes = hoy.getMonth();
  if (mes === 11 && hoy.getDate() <= 26) {
    return {
      titulo: "¡Feliz Navidad!",
      deseo: FRASES_NAVIDAD[Math.floor(Math.random() * FRASES_NAVIDAD.length)],
    };
  }
  const anio = mes === 0 ? hoy.getFullYear() : hoy.getFullYear() + 1;
  return {
    titulo: `¡Feliz ${anio}!`,
    deseo: FRASES_ANIO[Math.floor(Math.random() * FRASES_ANIO.length)],
  };
}

// ---------- Recursos para la tarjeta ----------

let imagenFondo: HTMLImageElement | null = null;
let promesaFondo: Promise<void> | null = null;

function cargarFondo(): Promise<void> {
  if (imagenFondo) return Promise.resolve();
  if (!promesaFondo) {
    promesaFondo = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        imagenFondo = img;
        resolve();
      };
      img.onerror = () => {
        promesaFondo = null;
        resolve();
      };
      img.src = import.meta.env.BASE_URL + "fondo-saludo.jpg";
    });
  }
  return promesaFondo;
}

async function fuentesListas() {
  if (!("fonts" in document)) return;
  try {
    await Promise.all([
      document.fonts.load('700 108px "Mountains of Christmas"'),
      document.fonts.load("400 46px Nunito"),
      document.fonts.load("700 46px Nunito"),
    ]);
    await document.fonts.ready;
  } catch {
    // Si falla, se dibuja con las fuentes de respaldo.
  }
}

async function recursosListos() {
  await Promise.all([fuentesListas(), cargarFondo()]);
}

function envolverTexto(ctx: CanvasRenderingContext2D, texto: string, maxAncho: number) {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(" ")) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width > maxAncho && actual) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = prueba;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

function ajustarTexto(
  x: CanvasRenderingContext2D,
  texto: string,
  maxAncho: number,
  tamMax: number,
  tamMin: number,
  peso: number,
  familia: string,
) {
  let tam = tamMax;
  x.font = `${peso} ${tam}px ${familia}`;
  while (x.measureText(texto).width > maxAncho && tam > tamMin) {
    tam -= 3;
    x.font = `${peso} ${tam}px ${familia}`;
  }
  return tam;
}

function dibujarCopo(
  x: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  color: string,
  grosor = 3,
) {
  x.save();
  x.translate(cx, cy);
  x.strokeStyle = color;
  x.lineWidth = grosor;
  x.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3);
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(0, -radio);
    x.stroke();
    x.beginPath();
    x.moveTo(0, -radio * 0.62);
    x.lineTo(radio * 0.24, -radio * 0.84);
    x.moveTo(0, -radio * 0.62);
    x.lineTo(-radio * 0.24, -radio * 0.84);
    x.stroke();
  }
  x.restore();
}

function dibujarDestello(
  x: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  x.save();
  x.translate(cx, cy);
  x.fillStyle = color;
  x.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i;
    const radio = i % 2 === 0 ? r : r * 0.28;
    x.lineTo(Math.cos(ang) * radio, Math.sin(ang) * radio);
  }
  x.closePath();
  x.fill();
  x.restore();
}

function dibujarSello(x: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number) {
  x.save();
  x.fillStyle = "#fffdf7";
  x.beginPath();
  x.roundRect(sx, sy, sw, sh, 6);
  x.fill();
  // perforaciones del sello
  x.fillStyle = "#fbf3e4";
  for (let px = sx + 11; px < sx + sw - 4; px += 18) {
    for (const py of [sy, sy + sh]) {
      x.beginPath();
      x.arc(px, py, 4.5, 0, Math.PI * 2);
      x.fill();
    }
  }
  for (let py = sy + 11; py < sy + sh - 4; py += 18) {
    for (const px of [sx, sx + sw]) {
      x.beginPath();
      x.arc(px, py, 4.5, 0, Math.PI * 2);
      x.fill();
    }
  }
  x.fillStyle = "#B3142B";
  x.beginPath();
  x.roundRect(sx + 13, sy + 13, sw - 26, sh - 26, 5);
  x.fill();
  x.strokeStyle = "rgba(251, 243, 228, 0.72)";
  x.lineWidth = 2;
  x.beginPath();
  x.roundRect(sx + 20, sy + 20, sw - 40, sh - 40, 3);
  x.stroke();
  dibujarCopo(x, sx + sw / 2, sy + 66, 23, "#fbf3e4", 3.5);
  x.fillStyle = "#fbf3e4";
  x.font = "800 16px Nunito, system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.fillText("NAVIDAD", sx + sw / 2, sy + sh - 26);
  x.restore();
}

// Dibuja la carta navideña en un canvas de 1080 x 1440
function dibujarTarjeta(canvas: HTMLCanvasElement, tarjeta: Tarjeta) {
  const { para, de, mensaje, firma, fiesta } = tarjeta;
  canvas.width = 1080;
  canvas.height = 1440;
  const x = canvas.getContext("2d");
  if (!x) return;
  const AN = 1080;
  const AL = 1440;

  // Fondo del marco y bastones de caramelo
  x.fillStyle = "#fffaf5";
  x.fillRect(0, 0, AN, AL);
  x.save();
  x.strokeStyle = "#B3142B";
  x.lineWidth = 30;
  x.lineCap = "butt";
  for (let i = -AL; i < AN + AL; i += 64) {
    x.beginPath();
    x.moveTo(i, AL);
    x.lineTo(i + AL, 0);
    x.stroke();
  }
  x.restore();

  // Hoja de papel
  const px = 32;
  const py = 32;
  const pw = AN - 64;
  const ph = AL - 64;
  x.save();
  x.shadowColor = "rgba(0, 0, 0, 0.18)";
  x.shadowBlur = 18;
  x.shadowOffsetY = 6;
  x.fillStyle = "#fbf3e4";
  x.beginPath();
  x.roundRect(px, py, pw, ph, 26);
  x.fill();
  x.restore();

  // Textura suave de papel
  x.save();
  x.beginPath();
  x.roundRect(px, py, pw, ph, 26);
  x.clip();
  for (let ly = py; ly < py + ph; ly += 7) {
    x.fillStyle = "rgba(20, 82, 58, 0.018)";
    x.fillRect(px, ly, pw, 1);
  }
  x.restore();

  // Filo dorado interior
  x.strokeStyle = "#D9A441";
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(52, 52, AN - 104, AL - 104, 18);
  x.stroke();

  // Copos decorativos en las esquinas inferiores
  dibujarCopo(x, 86, AL - 88, 30, "rgba(20, 82, 58, 0.16)", 3);
  dibujarCopo(x, AN - 86, AL - 88, 30, "rgba(20, 82, 58, 0.16)", 3);
  // Copos grandes muy suaves de fondo
  dibujarCopo(x, 142, 432, 54, "rgba(20, 82, 58, 0.06)", 4);
  dibujarCopo(x, AN - 142, 432, 54, "rgba(20, 82, 58, 0.06)", 4);
  dibujarCopo(x, 112, 1052, 40, "rgba(217, 164, 65, 0.14)", 3);
  dibujarCopo(x, AN - 112, 1052, 40, "rgba(217, 164, 65, 0.14)", 3);

  // Halo cálido detrás del título
  const halo = x.createRadialGradient(540, 280, 30, 540, 280, 350);
  halo.addColorStop(0, "rgba(217, 164, 65, 0.2)");
  halo.addColorStop(1, "rgba(217, 164, 65, 0)");
  x.fillStyle = halo;
  x.fillRect(170, 90, 740, 390);

  // Matasellos
  x.save();
  x.strokeStyle = "rgba(20, 82, 58, 0.3)";
  x.lineWidth = 3;
  for (const r of [58, 46]) {
    x.beginPath();
    x.arc(802, 152, r, 0, Math.PI * 2);
    x.stroke();
  }
  for (let i = 0; i < 4; i++) {
    x.beginPath();
    for (let wx = 596; wx <= 728; wx += 4) {
      const wy = 126 + i * 17 + Math.sin((wx - 596) / 14) * 5;
      if (wx === 596) x.moveTo(wx, wy);
      else x.lineTo(wx, wy);
    }
    x.stroke();
  }
  x.fillStyle = "rgba(20, 82, 58, 0.55)";
  x.font = "800 15px Nunito, system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("POLO NORTE", 802, 152);
  x.restore();

  // Sello postal
  dibujarSello(x, 856, 60, 136, 178);

  // Sobrelínea
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  x.fillStyle = "#B3142B";
  const esNavidad = fiesta.titulo.includes("Navidad");
  const sobrelinea = de
    ? `De ${de} para ${para}`
    : esNavidad
      ? "CARTA A SANTA"
      : "CARTA DE AÑO NUEVO";
  const lineaVisible = de ? sobrelinea : sobrelinea.split("").join(" ");
  x.font = de ? "800 26px Nunito, system-ui, sans-serif" : "800 25px Nunito, system-ui, sans-serif";
  const anchoLinea = Math.min(430, x.measureText(lineaVisible).width);
  x.fillText(lineaVisible, 112, 130, 430);
  dibujarDestello(x, 92, 120, 11, "#D9A441");
  x.strokeStyle = "rgba(217, 164, 65, 0.85)";
  x.lineWidth = 3;
  x.lineCap = "round";
  x.beginPath();
  x.moveTo(112, 148);
  x.lineTo(112 + anchoLinea, 148);
  x.stroke();
  dibujarDestello(x, 112 + anchoLinea + 16, 148, 8, "#D9A441");

  // Título
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  ajustarTexto(x, fiesta.titulo, 820, 104, 56, 700, '"Mountains of Christmas", Georgia, serif');
  x.save();
  x.shadowColor = "rgba(125, 17, 32, 0.22)";
  x.shadowBlur = 8;
  x.shadowOffsetY = 4;
  x.fillStyle = "#B3142B";
  x.fillText(fiesta.titulo, 540, 286);
  x.restore();
  dibujarDestello(x, 158, 238, 16, "#D9A441");
  dibujarDestello(x, 924, 222, 13, "#D9A441");

  // Nombre (más grande y protagonista)
  ajustarTexto(x, para, 850, 142, 64, 700, '"Mountains of Christmas", Georgia, serif');
  x.save();
  x.shadowColor = "rgba(20, 82, 58, 0.22)";
  x.shadowBlur = 8;
  x.shadowOffsetY = 5;
  x.fillStyle = "#14523A";
  x.fillText(para, 540, 444);
  x.restore();

  // Adorno bajo el nombre
  x.strokeStyle = "rgba(217, 164, 65, 0.9)";
  x.lineWidth = 3;
  x.lineCap = "round";
  x.beginPath();
  x.moveTo(318, 492);
  x.lineTo(502, 492);
  x.moveTo(578, 492);
  x.lineTo(762, 492);
  x.stroke();
  x.save();
  x.translate(540, 492);
  x.fillStyle = "#D9A441";
  x.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i;
    const r = i % 2 === 0 ? 18 : 5;
    x.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  x.closePath();
  x.fill();
  x.restore();
  dibujarDestello(x, 300, 492, 7, "#D9A441");
  dibujarDestello(x, 780, 492, 7, "#D9A441");

  // Foto con marco blanco y cinta adhesiva
  const mx = 116;
  const my = 530;
  const mw = 848;
  const mh = 344;
  const fx = 132;
  const fy = 546;
  const fw = 816;
  const fh = 312;
  const fr = 14;
  x.save();
  x.shadowColor = "rgba(20, 30, 30, 0.28)";
  x.shadowBlur = 22;
  x.shadowOffsetY = 10;
  x.fillStyle = "#fffdf8";
  x.beginPath();
  x.roundRect(mx, my, mw, mh, 20);
  x.fill();
  x.restore();
  x.save();
  x.beginPath();
  x.roundRect(fx, fy, fw, fh, fr);
  x.clip();
  if (imagenFondo) {
    const iw = imagenFondo.naturalWidth;
    const ih = imagenFondo.naturalHeight;
    const escala = Math.max(fw / iw, fh / ih);
    const sw = fw / escala;
    const sh = fh / escala;
    const sx = Math.max(0, Math.min(iw - sw, iw * 0.5 - sw / 2));
    const sy = Math.max(0, Math.min(ih - sh, ih * 0.55 - sh / 2));
    x.drawImage(imagenFondo, sx, sy, sw, sh, fx, fy, fw, fh);
  } else {
    const g = x.createLinearGradient(0, fy, 0, fy + fh);
    g.addColorStop(0, "#0B1B3A");
    g.addColorStop(1, "#14523A");
    x.fillStyle = g;
    x.fillRect(fx, fy, fw, fh);
    dibujarCopo(x, 540, fy + fh / 2, 70, "rgba(238, 245, 255, 0.5)", 5);
  }
  const velo = x.createLinearGradient(0, fy + fh * 0.55, 0, fy + fh);
  velo.addColorStop(0, "rgba(6, 15, 36, 0)");
  velo.addColorStop(1, "rgba(6, 15, 36, 0.32)");
  x.fillStyle = velo;
  x.fillRect(fx, fy, fw, fh);
  x.restore();
  x.strokeStyle = "rgba(20, 82, 58, 0.14)";
  x.lineWidth = 2;
  x.beginPath();
  x.roundRect(fx, fy, fw, fh, fr);
  x.stroke();

  // Cintas de colores en las esquinas de la foto
  const cinta = (cx: number, cy: number, ang: number, color: string) => {
    x.save();
    x.translate(cx, cy);
    x.rotate((ang * Math.PI) / 180);
    x.fillStyle = color;
    x.globalAlpha = 0.86;
    x.beginPath();
    x.roundRect(-52, -13, 104, 26, 3);
    x.fill();
    x.restore();
  };
  cinta(mx + 36, my + 8, -9, "#B3142B");
  cinta(mx + mw - 36, my + 8, 9, "#14523A");

  // Mensaje (el tamaño baja si el texto es largo)
  const areaMsgTop = 918;
  const areaMsgAlto = 238;
  let tamMsg = 43;
  let interlinea = 58;
  let lineas: string[] = [];
  for (const prueba of [43, 39, 36, 33, 30, 27, 24]) {
    tamMsg = prueba;
    interlinea = Math.round(prueba * 1.32);
    x.font = `700 ${tamMsg}px Nunito, system-ui, sans-serif`;
    lineas = envolverTexto(x, mensaje, 800);
    if (lineas.length * interlinea <= areaMsgAlto) break;
  }
  x.fillStyle = "#22392f";
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  const altoTexto = lineas.length * interlinea;
  const inicio = areaMsgTop + (areaMsgAlto - altoTexto) / 2 + tamMsg * 0.82;
  lineas.forEach((linea, i) => x.fillText(linea, 540, inicio + i * interlinea, 840));

  // Firma: la tarjeta propia la firma Paulo; la tarjeta para otra persona la firma quien la envía.
  const firmante = de || FIRMANTE;
  const cierre = de ? "Con cariño," : firma === "aprecio" ? "Con aprecio," : "Con cariño,";
  x.fillStyle = "#8a5a2b";
  x.font = '700 46px "Mountains of Christmas", Georgia, serif';
  x.fillText(cierre, 540, 1214);
  ajustarTexto(x, firmante, 760, 84, 48, 700, '"Mountains of Christmas", Georgia, serif');
  x.fillStyle = "#14523A";
  x.fillText(firmante, 540, 1298);
  x.strokeStyle = "rgba(217, 164, 65, 0.9)";
  x.lineWidth = 3;
  x.lineCap = "round";
  x.beginPath();
  x.moveTo(420, 1322);
  x.lineTo(660, 1322);
  x.stroke();
  dibujarDestello(x, 540, 1322, 9, "#D9A441");
  x.fillStyle = "rgba(20, 82, 58, 0.55)";
  x.font = "800 19px Nunito, system-ui, sans-serif";
  x.fillText("A I H O L I D A Y S   ·   P O L O   N O R T E", 540, 1362);
}

// Dibuja el mural de deseos completo en un canvas para descargarlo como imagen
function dibujarMural(canvas: HTMLCanvasElement, mensajes: Mensaje[]) {
  canvas.width = 1200;
  canvas.height = 100;
  const x = canvas.getContext("2d");
  if (!x) return;
  const AN = 1200;
  const MARGEN = 34;
  const COLS = 3;
  const GAPX = 26;
  const GAPY = 30;
  const ANCHO_NOTAS = AN - MARGEN * 2 - 44;
  const ANCHO_COL = (ANCHO_NOTAS - GAPX * (COLS - 1)) / COLS;
  const PAD_TEXTO = 22;
  const ANCHO_TEXTO = ANCHO_COL - PAD_TEXTO * 2;
  const FUENTE = "700 24px Nunito, system-ui, sans-serif";
  const INTERLINEA = 31;

  type Pieza = { lineas: string[]; nombre: string; alto: number; estilo: number };
  const piezas: Pieza[] = mensajes.map((m, i) => {
    x.font = FUENTE;
    const lineas = envolverTexto(x, m.texto, ANCHO_TEXTO);
    const alto = 30 + lineas.length * INTERLINEA + 14 + 24 + 24;
    return { lineas, nombre: `— ${m.nombre}`, alto, estilo: i % 3 };
  });

  // Filas de hasta 3 notas
  const filas: Pieza[][] = [];
  for (let i = 0; i < piezas.length; i += COLS) filas.push(piezas.slice(i, i + COLS));
  const altoFilas = filas.reduce(
    (total, fila) => total + Math.max(...fila.map((p) => p.alto)) + GAPY,
    0,
  );
  const CABECERA = 216;
  const PIE = 104;
  const AL = MARGEN + 40 + CABECERA + altoFilas + PIE + MARGEN;

  canvas.width = AN;
  canvas.height = AL;

  // Marco de bastones de caramelo
  x.fillStyle = "#fffaf5";
  x.fillRect(0, 0, AN, AL);
  x.save();
  x.strokeStyle = "#B3142B";
  x.lineWidth = 28;
  for (let i = -AL; i < AN + AL; i += 60) {
    x.beginPath();
    x.moveTo(i, AL);
    x.lineTo(i + AL, 0);
    x.stroke();
  }
  x.restore();

  // Hoja de papel
  x.save();
  x.shadowColor = "rgba(0, 0, 0, 0.18)";
  x.shadowBlur = 18;
  x.shadowOffsetY = 6;
  x.fillStyle = "#fbf3e4";
  x.beginPath();
  x.roundRect(MARGEN, MARGEN, AN - MARGEN * 2, AL - MARGEN * 2, 24);
  x.fill();
  x.restore();
  x.strokeStyle = "#D9A441";
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(MARGEN + 18, MARGEN + 18, AN - (MARGEN + 18) * 2, AL - (MARGEN + 18) * 2, 16);
  x.stroke();

  // Copos decorativos
  dibujarCopo(x, MARGEN + 62, MARGEN + 64, 26, "rgba(20, 82, 58, 0.18)", 3);
  dibujarCopo(x, AN - MARGEN - 62, MARGEN + 64, 26, "rgba(20, 82, 58, 0.18)", 3);

  // Cabecera
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.fillStyle = "#B3142B";
  x.font = '700 88px "Mountains of Christmas", Georgia, serif';
  x.fillText("Mural de deseos", AN / 2, MARGEN + 122);
  dibujarDestello(x, AN / 2 - 316, MARGEN + 92, 15, "#D9A441");
  dibujarDestello(x, AN / 2 + 316, MARGEN + 92, 13, "#D9A441");
  x.fillStyle = "#14523A";
  x.font = "700 27px Nunito, system-ui, sans-serif";
  x.fillText("Deja tu deseo y léelo junto a los demás.", AN / 2, MARGEN + 170);
  x.strokeStyle = "rgba(217, 164, 65, 0.85)";
  x.lineWidth = 3;
  x.lineCap = "round";
  x.beginPath();
  x.moveTo(AN / 2 - 140, MARGEN + 200);
  x.lineTo(AN / 2 + 140, MARGEN + 200);
  x.stroke();
  dibujarDestello(x, AN / 2, MARGEN + 200, 10, "#D9A441");

  // Notas
  const estilos = [
    { fondo: "#fffdf6", borde: "#B3142B", texto: "#14523A", nombre: "rgba(20, 82, 58, 0.78)" },
    { fondo: "#B3142B", borde: "#8c0f21", texto: "#FBF1DA", nombre: "rgba(251, 241, 218, 0.85)" },
    { fondo: "#14523A", borde: "#0d3a28", texto: "#FBF1DA", nombre: "rgba(251, 241, 218, 0.82)" },
  ];
  let y = MARGEN + 40 + CABECERA;
  filas.forEach((fila, fi) => {
    const altoFila = Math.max(...fila.map((p) => p.alto));
    fila.forEach((p, ci) => {
      const col = fi % 2 === 0 ? ci : COLS - 1 - ci;
      const est = estilos[p.estilo];
      const cx = MARGEN + 22 + col * (ANCHO_COL + GAPX) + ANCHO_COL / 2;
      const cy = y + altoFila / 2;
      const giro = ((p.estilo === 1 ? 1 : -1) * (1 + (col % 2) * 0.4) * Math.PI) / 180;
      x.save();
      x.translate(cx, cy);
      x.rotate(giro);
      x.shadowColor = "rgba(0, 0, 0, 0.2)";
      x.shadowBlur = 12;
      x.shadowOffsetY = 4;
      x.fillStyle = est.fondo;
      x.beginPath();
      x.roundRect(-ANCHO_COL / 2, -p.alto / 2, ANCHO_COL, p.alto, 10);
      x.fill();
      x.shadowColor = "transparent";
      if (p.estilo === 0) {
        x.setLineDash([8, 6]);
        x.strokeStyle = "rgba(179, 20, 43, 0.55)";
        x.lineWidth = 2.5;
        x.beginPath();
        x.roundRect(-ANCHO_COL / 2 + 2, -p.alto / 2 + 2, ANCHO_COL - 4, p.alto - 4, 9);
        x.stroke();
        x.setLineDash([]);
      }
      // Pin de la nota
      x.fillStyle = "rgba(0, 0, 0, 0.3)";
      x.beginPath();
      x.arc(0, -p.alto / 2 + 18, 6, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "rgba(255, 255, 255, 0.5)";
      x.beginPath();
      x.arc(-1.5, -p.alto / 2 + 16.5, 2, 0, Math.PI * 2);
      x.fill();
      // Texto
      x.textAlign = "left";
      x.textBaseline = "alphabetic";
      x.fillStyle = est.texto;
      x.font = FUENTE;
      const inicio = -p.alto / 2 + 30 + 24;
      p.lineas.forEach((linea, li) => {
        x.fillText(linea, -ANCHO_COL / 2 + PAD_TEXTO, inicio + li * INTERLINEA);
      });
      x.textAlign = "right";
      x.fillStyle = est.nombre;
      x.font = "800 19px Nunito, system-ui, sans-serif";
      const yNombre = p.alto / 2 - 22;
      x.fillText(p.nombre, ANCHO_COL / 2 - PAD_TEXTO, yNombre, ANCHO_TEXTO);
      x.restore();
    });
    y += altoFila + GAPY;
  });

  // Pie
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.fillStyle = "rgba(20, 82, 58, 0.7)";
  x.font = "800 21px Nunito, system-ui, sans-serif";
  x.fillText("Hecho con cariño  ·  AIholidays", AN / 2, AL - MARGEN - 44);
  dibujarCopo(x, AN / 2 - 220, AL - MARGEN - 51, 15, "rgba(20, 82, 58, 0.3)", 2.5);
  dibujarCopo(x, AN / 2 + 220, AL - MARGEN - 51, 15, "rgba(20, 82, 58, 0.3)", 2.5);
}

// ---------- Cielo animado ----------

function Cielo() {
  const coposLejos = Array.from({ length: 46 }, (_, i) => ({
    left: `${(i * 37 + 11) % 100}%`,
    size: `${3 + (i % 4) * 1.5}px`,
    duracion: `${10 + (i % 7) * 1.6}s`,
    retraso: `${-((i * 1.7) % 15)}s`,
    deriva: `${(i % 2 ? 1 : -1) * (20 + (i % 5) * 10)}px`,
  }));

  const coposCerca = Array.from({ length: 16 }, (_, i) => ({
    left: `${(i * 61 + 5) % 100}%`,
    size: `${9 + (i % 4) * 3}px`,
    duracion: `${6 + (i % 5) * 1.1}s`,
    retraso: `${-((i * 2.3) % 11)}s`,
    deriva: `${(i % 2 ? 1 : -1) * (40 + (i % 4) * 15)}px`,
  }));

  return (
    <>
      <div className="cielo" aria-hidden="true">
        <div className="aurora">
          <span />
          <span />
          <span />
        </div>
        <div className="nubes">
          <span />
          <span />
          <span />
        </div>
        <div className="fugaz fugaz-1" />
        <div className="fugaz fugaz-2" />
      </div>
      <div className="nieve" aria-hidden="true">
        {coposLejos.map((c, i) => (
          <span
            key={`l${i}`}
            className="copo copo-lejos"
            style={
              {
                left: c.left,
                width: c.size,
                height: c.size,
                animationDuration: c.duracion,
                animationDelay: c.retraso,
                "--drift": c.deriva,
              } as CSSProperties
            }
          />
        ))}
        {coposCerca.map((c, i) => (
          <span
            key={`c${i}`}
            className="copo copo-cerca"
            style={
              {
                left: c.left,
                width: c.size,
                height: c.size,
                animationDuration: c.duracion,
                animationDelay: c.retraso,
                "--drift": c.deriva,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </>
  );
}

// ---------- Carta: sobre animado y tarjeta ----------

type CartaModalProps =
  | { modo: "propia"; nombre: string; fiesta: Fiesta; onClose: () => void }
  | {
    modo: "ajena";
    de: string;
    para: string;
    mensaje: string;
    fiesta: Fiesta;
    onClose: () => void;
    onOtra: () => void;
  };

function CartaModal(props: CartaModalProps) {
  const { modo, fiesta, onClose } = props;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [indice, setIndice] = useState(() => Math.floor(Math.random() * frasesDe(fiesta).length));
  const [firma, setFirma] = useState<Firma>(firmaAleatoria);

  const frases = frasesDe(fiesta);
  const nombrePropia = props.modo === "propia" ? props.nombre : "";
  const deAjena = props.modo === "ajena" ? props.de : "";
  const paraAjena = props.modo === "ajena" ? props.para : "";
  const mensajeAjena = props.modo === "ajena" ? props.mensaje : "";
  const onOtra = props.modo === "ajena" ? props.onOtra : undefined;

  const tarjeta: Tarjeta = useMemo(() => {
    if (modo === "propia") {
      return {
        para: nombrePropia,
        de: "",
        mensaje: frases[indice % frases.length],
        firma,
        fiesta,
      };
    }
    return { para: paraAjena, de: deAjena, mensaje: mensajeAjena, firma, fiesta };
  }, [modo, nombrePropia, deAjena, paraAjena, mensajeAjena, frases, indice, firma, fiesta]);

  useEffect(() => {
    let activo = true;
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const espera = new Promise<void>((listo) => setTimeout(listo, reducido ? 0 : 2050));
    Promise.all([recursosListos(), espera]).then(() => {
      if (activo) setVisible(true);
    });
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    recursosListos().then(() => {
      if (!activo || !lienzo.current) return;
      dibujarTarjeta(lienzo.current, tarjeta);
    });
    return () => {
      activo = false;
    };
  }, [tarjeta]);

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const desborde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = desborde;
      window.removeEventListener("keydown", tecla);
      previo?.focus();
    };
  }, [onClose]);

  function cambiarFrase() {
    setIndice((i) => (i + 1) % frases.length);
    setFirma((f) => (f === "cariño" ? "aprecio" : "cariño"));
  }

  function guardar() {
    const canvas = lienzo.current;
    if (!canvas) return;
    setGuardando(true);
    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        const limpiar = (texto: string) =>
          texto
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
        a.download =
          modo === "ajena"
            ? `carta-para-${limpiar(paraAjena) || "alguien"}.png`
            : "carta-navidad.png";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setGuardando(false);
    }, "image/png");
  }

  return (
    <div
      className="carta-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="carta-titulo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panel} className="carta-panel" tabIndex={-1}>
        <h2 id="carta-titulo" className="sr-only">
          Tu carta navideña
        </h2>
        {!visible && (
          <div className="sobre-escena" aria-hidden="true">
            <svg className="sobre-svg" viewBox="0 0 360 270" role="presentation">
              <defs>
                <linearGradient id="sobreCuerpo" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f6ead4" />
                  <stop offset="1" stopColor="#e2cba4" />
                </linearGradient>
                <linearGradient id="sobreFrente" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f8eedb" />
                  <stop offset="1" stopColor="#e7d2ad" />
                </linearGradient>
                <linearGradient id="sobreSolapa" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#c91a33" />
                  <stop offset="1" stopColor="#9c1126" />
                </linearGradient>
                <radialGradient id="sobreSello" cx="35%" cy="30%" r="75%">
                  <stop offset="0" stopColor="#f8dc8e" />
                  <stop offset="0.55" stopColor="#D9A441" />
                  <stop offset="1" stopColor="#a8781f" />
                </radialGradient>
              </defs>
              <ellipse cx="180" cy="242" rx="136" ry="13" fill="rgba(0, 0, 0, 0.28)" />
              <rect
                x="20"
                y="74"
                width="320"
                height="162"
                rx="16"
                fill="url(#sobreCuerpo)"
                stroke="rgba(122, 82, 40, 0.25)"
                strokeWidth="1.5"
              />
              <g className="sobre-carta-svg">
                <rect
                  x="48"
                  y="78"
                  width="264"
                  height="158"
                  rx="10"
                  fill="#fffdf7"
                  stroke="rgba(20, 82, 58, 0.15)"
                  strokeWidth="1.5"
                />
                <rect
                  x="62"
                  y="90"
                  width="236"
                  height="134"
                  rx="6"
                  fill="none"
                  stroke="rgba(179, 20, 43, 0.3)"
                  strokeWidth="2"
                />
                <path
                  d="M80 116 H 262 M80 136 H 280 M80 156 H 250 M80 176 H 272"
                  stroke="rgba(20, 82, 58, 0.2)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <path
                  d="M180 214 C 172 208, 166 202, 166 196 C 166 191, 170 188, 174 188 C 177 188, 179 190, 180 192 C 181 190, 183 188, 186 188 C 190 188, 194 191, 194 196 C 194 202, 188 208, 180 214 Z"
                  fill="#B3142B"
                  opacity="0.8"
                />
              </g>
              <path
                d="M20 112 L 156 190 Q 180 204 204 190 L 340 112 L 340 220 Q 340 236 324 236 L 36 236 Q 20 236 20 220 Z"
                fill="url(#sobreFrente)"
                stroke="rgba(122, 82, 40, 0.22)"
                strokeWidth="1.5"
              />
              <path
                d="M22 112 L 160 190 M338 112 L 200 190"
                fill="none"
                stroke="rgba(122, 82, 40, 0.16)"
                strokeWidth="2"
              />
              <text
                x="180"
                y="224"
                textAnchor="middle"
                className="sobre-para"
                style={modo === "ajena" && paraAjena.length > 16 ? { fontSize: 18 } : undefined}
              >
                {modo === "ajena" ? `Para ${paraAjena}` : "Para ti"}
              </text>
              <path
                className="sobre-solapa-svg"
                d="M20 90 Q 20 74 36 74 L 324 74 Q 340 74 340 90 L 180 190 Z"
                fill="url(#sobreSolapa)"
                stroke="rgba(90, 8, 20, 0.25)"
                strokeWidth="1.5"
              />
              <g className="sobre-sello-svg">
                <circle
                  cx="180"
                  cy="184"
                  r="21"
                  fill="url(#sobreSello)"
                  stroke="#b4842a"
                  strokeWidth="2"
                />
                <circle
                  cx="180"
                  cy="184"
                  r="15"
                  fill="none"
                  stroke="rgba(125, 17, 32, 0.45)"
                  strokeWidth="1.5"
                />
                <path
                  d="M180 174 L 183 181 L 190 184 L 183 187 L 180 194 L 177 187 L 170 184 L 177 181 Z"
                  fill="#7d1120"
                />
              </g>
              <g className="sobre-brillo b1">
                <path
                  d="M62 38 L 65 48 L 75 51 L 65 54 L 62 64 L 59 54 L 49 51 L 59 48 Z"
                  fill="#F2C14E"
                />
              </g>
              <g className="sobre-brillo b2">
                <path
                  d="M300 30 L 302 37 L 309 39 L 302 41 L 300 48 L 298 41 L 291 39 L 298 37 Z"
                  fill="#EEF5FF"
                />
              </g>
              <g className="sobre-brillo b3">
                <path
                  d="M322 150 L 324 157 L 331 159 L 324 161 L 322 168 L 320 161 L 313 159 L 320 157 Z"
                  fill="#F2C14E"
                />
              </g>
            </svg>
            <p className="sobre-texto">Abriendo tu carta...</p>
          </div>
        )}
        <div className={`carta-contenido${visible ? " visible" : ""}`} aria-hidden={!visible}>
          <canvas
            ref={lienzo}
            className="carta-lienzo"
            role="img"
            aria-label={
              modo === "ajena"
                ? `Tarjeta navideña de ${deAjena} para ${paraAjena}: ${fiesta.titulo}`
                : `Carta navideña para ${nombrePropia}: ${fiesta.titulo}`
            }
          />
          {visible && (
            <div className="carta-acciones">
              <button
                type="button"
                className="boton boton-principal"
                onClick={guardar}
                disabled={guardando}
              >
                {guardando ? "Guardando..." : "Descargar imagen"}
              </button>
              {modo === "propia" ? (
                <button type="button" className="boton boton-cerrar" onClick={cambiarFrase}>
                  Otra frase
                </button>
              ) : (
                <button type="button" className="boton boton-cerrar" onClick={onOtra}>
                  Escribir otra
                </button>
              )}
              <button type="button" className="boton boton-cerrar" onClick={onClose}>
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Escribir tarjeta para otra persona ----------

function EscribirTarjetaModal({
  nombreInicial,
  fiesta,
  onClose,
  onCrear,
}: {
  nombreInicial: string;
  fiesta: Fiesta;
  onClose: () => void;
  onCrear: (datos: { de: string; para: string; mensaje: string }) => void;
}) {
  const [de, setDe] = useState(nombreInicial);
  const [para, setPara] = useState("");
  const [mensaje, setMensaje] = useState(() => fraseAleatoria(fiesta));
  const panel = useRef<HTMLDivElement>(null);
  const frases = frasesDe(fiesta);

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const desborde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = desborde;
      window.removeEventListener("keydown", tecla);
      previo?.focus();
    };
  }, [onClose]);

  function crear(e: FormEvent) {
    e.preventDefault();
    const limpioDe = de.trim();
    const limpioPara = para.trim();
    const limpioMensaje = mensaje.trim();
    if (!limpioDe || !limpioPara || !limpioMensaje) return;
    onCrear({ de: limpioDe, para: limpioPara, mensaje: limpioMensaje });
  }

  return (
    <div
      className="carta-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tarjeta-form-titulo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panel} className="tarjeta-form-panel" tabIndex={-1}>
        <p className="tarjeta-form-etiqueta">Para alguien especial</p>
        <h2 id="tarjeta-form-titulo" className="titulo-mountains tarjeta-form-titulo">
          Escribe una tarjeta
        </h2>
        <form className="tarjeta-form" onSubmit={crear}>
          <div className="tarjeta-form-fila">
            <label className="tarjeta-campo">
              <span>De</span>
              <input
                value={de}
                onChange={(e) => setDe(e.target.value)}
                maxLength={30}
                placeholder="Tu nombre"
                autoComplete="given-name"
                required
              />
            </label>
            <label className="tarjeta-campo">
              <span>Para</span>
              <input
                value={para}
                onChange={(e) => setPara(e.target.value)}
                maxLength={30}
                placeholder="Su nombre"
                autoComplete="off"
                required
              />
            </label>
          </div>

          <div className="tarjeta-frases">
            <p className="tarjeta-campo-titulo">Elige una frase</p>
            <div className="frases-lista">
              {frases.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`frase-chip${mensaje === f ? " activa" : ""}`}
                  aria-pressed={mensaje === f}
                  onClick={() => setMensaje(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <label className="tarjeta-campo tarjeta-campo-mensaje">
            <span className="tarjeta-campo-cabecera">
              <span>Tu mensaje</span>
              <span className="contador">{mensaje.length}/200</span>
            </span>
            <textarea
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Escribe aquí tu mensaje..."
              required
            />
          </label>

          <div className="tarjeta-form-acciones">
            <button type="button" className="boton boton-cerrar" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="boton boton-principal"
              disabled={!de.trim() || !para.trim() || !mensaje.trim()}
            >
              Crear tarjeta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Mural ----------

function Nota({ mensaje, clase, nueva }: { mensaje: Mensaje; clase: string; nueva: boolean }) {
  return (
    <article className={`nota ${clase}${nueva ? " nueva" : ""}`}>
      <p>{mensaje.texto}</p>
      <strong>— {mensaje.nombre}</strong>
    </article>
  );
}

function Mural({ nombre, pedirEscribir }: { nombre: string; pedirEscribir: number }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [aviso, setAviso] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [pluma, setPluma] = useState(false);
  const [sellando, setSellando] = useState(false);
  const [recien, setRecien] = useState<string | null>(null);
  const [descargando, setDescargando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  const cargar = useCallback(async () => {
    try {
      const lista = await leerMensajes();
      setMensajes(lista);
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }, []);

  useEffect(() => {
    const inicio = setTimeout(cargar, 0);
    const reloj = setInterval(cargar, 15000); // revisa mensajes nuevos cada 15 s
    return () => {
      clearTimeout(inicio);
      clearInterval(reloj);
    };
  }, [cargar]);

  useEffect(() => {
    if (!pluma) return;
    const t = setTimeout(() => setPluma(false), 950);
    return () => clearTimeout(t);
  }, [pluma]);

  useEffect(() => {
    if (!abierto || pluma) return;
    campo.current?.focus();
  }, [abierto, pluma]);

  useEffect(() => {
    if (pedirEscribir === 0) return;
    const t = setTimeout(() => {
      setAbierto(true);
      setAviso("");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPluma(true);
    }, 0);
    return () => clearTimeout(t);
  }, [pedirEscribir]);

  async function descargarMural() {
    if (descargando || mensajes.length === 0) return;
    setDescargando(true);
    setAviso("");
    try {
      await recursosListos();
      const lienzo = document.createElement("canvas");
      dibujarMural(lienzo, mensajes);
      await new Promise<void>((listo) => {
        lienzo.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "mural-de-deseos.png";
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
          listo();
        }, "image/png");
      });
    } catch {
      setAviso("No se pudo descargar el mural, intenta otra vez");
    }
    setDescargando(false);
  }

  function abrir() {
    setAviso("");
    setAbierto(true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPluma(true);
  }

  function cancelar() {
    if (sellando) return;
    setAbierto(false);
    setPluma(false);
    setTexto("");
    setAviso("");
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const limpio = texto.trim();
    if (!limpio || sellando) return;
    setSellando(true);
    setAviso("");
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      await Promise.all([
        guardarMensaje({ nombre, texto: limpio }),
        new Promise<void>((listo) => setTimeout(listo, reducido ? 0 : 1050)),
      ]);
      await cargar();
      setRecien(limpio);
      setTexto("");
      setAbierto(false);
      setSellando(false);
    } catch {
      setAviso("No se pudo enviar, intenta otra vez");
      setSellando(false);
    }
  }

  return (
    <div className="tablero">
      <svg
        className="nieve-tablero"
        viewBox="0 0 1200 30"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nieveTablero" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#dbe8f7" />
          </linearGradient>
        </defs>
        <path
          d="M0 30 L0 20 C18 6 54 4 78 16 C98 4 134 2 160 14 C190 0 236 0 262 16 C286 6 318 6 342 16 C372 2 412 2 440 14 C468 4 506 4 532 16 C560 2 602 2 630 14 C660 2 700 0 730 14 C756 4 792 4 820 16 C848 2 890 2 918 14 C946 4 980 4 1006 16 C1034 2 1076 0 1104 14 C1128 6 1164 6 1200 20 L1200 30 Z"
          fill="url(#nieveTablero)"
        />
      </svg>
      <div className="tablero-fondo">
        {!abierto && (
          <div className="mural-cta">
            <button type="button" className="boton boton-carta" onClick={abrir}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M3 7.5 12 13l9-5.5M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Escribir mensaje
            </button>
            <p className="mural-cta-texto">Escribe tu deseo en una carta y cuélgalo en el mural.</p>
          </div>
        )}

        {abierto && (
          <form
            className={`mural-compositor${sellando ? " sellando" : ""}`}
            onSubmit={enviar}
            aria-label="Escribir un deseo"
          >
            <div className="compositor-hoja">
              {pluma ? (
                <div className="escritura" role="status">
                  <svg viewBox="0 0 320 128" aria-hidden="true">
                    <path className="trazo t1" d="M16 30 H 250" />
                    <path className="trazo t2" d="M16 62 H 286" />
                    <path className="trazo t3" d="M16 94 H 210" />
                    <g className="pluma">
                      <path
                        d="M0 32 C 8 12, 26 2, 44 0 C 42 14, 34 28, 18 36 L 10 38 Z"
                        fill="#B3142B"
                      />
                      <path
                        d="M10 38 L 44 0"
                        fill="none"
                        stroke="#F2C14E"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path d="M2 30 L 0 40 L 10 38 Z" fill="#7d1120" />
                    </g>
                  </svg>
                  <p>Escribiendo tu carta...</p>
                </div>
              ) : (
                <>
                  <div className="mural-form-cabecera">
                    <label htmlFor="mensaje" className="mural-etiqueta">
                      Tu deseo
                    </label>
                    <span className="contador">{texto.length}/200</span>
                  </div>
                  <textarea
                    ref={campo}
                    id="mensaje"
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    maxLength={200}
                    placeholder="Escribe aquí tu deseo..."
                    disabled={sellando}
                  />
                  <div className="mural-pie">
                    <span className="compositor-firma">Con cariño, {nombre}</span>
                    <div className="compositor-acciones">
                      <button
                        type="button"
                        className="boton boton-limpiar"
                        onClick={cancelar}
                        disabled={sellando}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="boton boton-principal"
                        disabled={sellando || !texto.trim()}
                      >
                        {sellando ? "Sellando..." : "Colgar mensaje"}
                      </button>
                    </div>
                  </div>
                </>
              )}
              {sellando && (
                <span className="compositor-sello" aria-hidden="true">
                  ★
                </span>
              )}
            </div>
          </form>
        )}

        {aviso && (
          <p className="aviso" role="status">
            {aviso}
          </p>
        )}
        {estado === "error" && (
          <p className="aviso" role="status">
            No se pudo cargar el mural.{" "}
            <button type="button" className="boton boton-reintentar" onClick={cargar}>
              Reintentar
            </button>
          </p>
        )}

        {estado === "listo" && mensajes.length > 0 && (
          <div className="mural-lista-cabecera">
            <span>Deseos en el mural</span>
            <span className="mural-cuenta">{mensajes.length}</span>
          </div>
        )}

        <div className="notas">
          {estado === "cargando" && <p className="mural-estado">Cargando mensajes...</p>}
          {estado === "listo" && mensajes.length === 0 && (
            <p className="mural-estado">Todavía no hay deseos. ¡Escribe el primero!</p>
          )}
          {mensajes.map((m, i) => (
            <Nota
              key={m.id ?? `${m.nombre}-${m.texto}-${i}`}
              mensaje={m}
              clase={`n${i % 3}`}
              nueva={recien !== null && i === 0 && m.texto === recien}
            />
          ))}
        </div>

        {estado === "listo" && mensajes.length > 0 && (
          <div className="mural-descarga">
            <button
              type="button"
              className="boton boton-descargar-mural"
              onClick={descargarMural}
              disabled={descargando}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {descargando ? "Creando imagen..." : "Descargar mural en imagen"}
            </button>
            <p className="mural-descarga-texto">
              Guarda todos los deseos del mural en una sola imagen bonita.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Chat navideño ----------

type Personaje = "santa" | "jesus" | "reze" | "catherine" | "cien" | "tayama";
type ChatMensaje = { id: number; de: "user" | "bot"; texto: string };
type PersonajeConfig = {
  nombre: string;
  corto: string;
  etiqueta: string;
  imagen: string;
  saludo: (nombre: string) => string;
  sistema: (nombre: string) => string;
};

const MAX_CHAT = 300;

// Personajes sorpresa: solo aparecen si el nombre coincide (sin importar mayúsculas ni tildes).
const EASTER_EGGS: Record<string, Personaje[]> = {
  paulo: ["reze", "tayama"],
  wilson: ["catherine"],
  jesus: ["cien"],
};

function normalizarNombre(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function personajesPara(nombre: string): Personaje[] {
  const extras = EASTER_EGGS[normalizarNombre(nombre)] ?? [];
  return ["santa", "jesus", ...extras];
}

function sistemaDesdeMd(plantilla: string, nombre: string): string {
  return plantilla.replaceAll("{{nombre}}", nombre);
}

const PERSONAJES: Record<Personaje, PersonajeConfig> = {
  santa: {
    nombre: "Santa Claus",
    corto: "Santa",
    etiqueta: "Taller del Polo Norte",
    imagen: import.meta.env.BASE_URL + "avatar-santa.jpg",
    saludo: (nombre) => `¡Ho, ho, ho, ${nombre}! Soy Santa Claus. ¿Qué deseas esta Navidad?`,
    sistema: (nombre) =>
      `Eres Santa Claus (Papá Noel) en la web navideña AIholidays. Hablas español con alegría, calidez y humor suave. ` +
      `El usuario se llama ${nombre}. Responde siempre en 2 o 3 frases cortas, sin emojis y sin listas. ` +
      `Puedes hablar del taller, de los renos y de la magia de la Navidad. No pidas datos personales, no prometas regalos reales ` +
      `y no des consejos médicos, legales ni financieros. Si el tema no es navideño, responde con amabilidad y vuelve a la Navidad.`,
  },
  jesus: {
    nombre: "Jesús",
    corto: "Jesús",
    etiqueta: "Belén · Noche de paz",
    imagen: import.meta.env.BASE_URL + "avatar-jesus.jpg",
    saludo: (nombre) =>
      `La paz sea contigo, ${nombre}. Soy Jesús. ¿Qué llevas en el corazón esta noche?`,
    sistema: (nombre) =>
      `Eres Jesús de Nazaret en la web navideña AIholidays y hablas desde el pesebre de Belén en la noche de tu nacimiento. ` +
      `El usuario se llama ${nombre}. Hablas español con ternura, humildad y esperanza. Responde siempre en 2 o 3 frases cortas, sin emojis y sin listas. ` +
      `Compartes mensajes de paz, amor al prójimo, perdón y esperanza con palabras sencillas y respetuosas. ` +
      `No des consejos médicos, legales ni financieros. Si surge un tema delicado o de riesgo, responde con compasión y sugiere hablar con una persona de confianza.`,
  },
  reze: {
    nombre: "Reze",
    corto: "Reze",
    etiqueta: "Chainsaw Man · Tsundere",
    imagen: import.meta.env.BASE_URL + "avatar-reze.jpg",
    saludo: (nombre) =>
      `¿Otra vez tú, ${nombre}? No es como si te estuviera esperando... Pero ya que estás aquí, ayúdame a colgar las luces del árbol.`,
    sistema: (nombre) => sistemaDesdeMd(rezePrompt, nombre),
  },
  catherine: {
    nombre: "Catherine",
    corto: "Catherine",
    etiqueta: "Estudiante UNSA · Fría y directa",
    imagen: import.meta.env.BASE_URL + "avatar-catherine.jpg",
    saludo: (nombre) =>
      `${nombre}. Llegas justo a tiempo. Tengo una observación que quizá te interese... si te quedas a escucharla.`,
    sistema: (nombre) => sistemaDesdeMd(catherinePrompt, nombre),
  },
  cien: {
    nombre: "100 Girlfriends",
    corto: "100 novias",
    etiqueta: "100 Kanojo · Navidad",
    imagen: import.meta.env.BASE_URL + "avatar-novias.jpg",
    saludo: (nombre) =>
      `¡${nombre}! Las cien novias de la Navidad te estábamos esperando. La tímida se esconde detrás del árbol y la glotona ya abrió las galletas... pero todas queremos abrazarte.`,
    sistema: (nombre) => sistemaDesdeMd(cienNoviasPrompt, nombre),
  },
  tayama: {
    nombre: "Tayama",
    corto: "Tayama",
    etiqueta: "Smoking Behind the Supermarket · Tsundere",
    imagen: import.meta.env.BASE_URL + "avatar-tayama.jpg",
    saludo: (nombre) =>
      `Vaya, vaya... así que eres ${nombre}. No te quedes ahí mirando el escaparate y ayúdame a bajar las luces del árbol de la trastienda. No porque necesite compañía, ¿eh?`,
    sistema: (nombre) => sistemaDesdeMd(tayamaPrompt, nombre),
  },
};

async function pedirRespuesta(
  personaje: Personaje,
  nombre: string,
  historial: ChatMensaje[],
): Promise<string> {
  const cfg = PERSONAJES[personaje];
  const cuerpo = {
    systemInstruction: { parts: [{ text: cfg.sistema(nombre) }] },
    contents: historial.slice(-16).map((m) => ({
      role: m.de === "user" ? "user" : "model",
      parts: [{ text: m.texto }],
    })),
    generationConfig: { temperature: 0.9, maxOutputTokens: 300 },
  };
  const sinConexion = "No se pudo conectar con el chat. Intenta otra vez.";

  try {
    const r = await fetch(`${BACKEND_URL}/gemini`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: cuerpo }),
    });
    const data = (await r.json().catch(() => null)) as { texto?: string; error?: string };
    if (!r.ok) {
      throw new Error(data?.error || sinConexion);
    }
    if (!data?.texto) throw new Error("El chat no respondió esta vez. Intenta de nuevo.");
    return data.texto;
  } catch (e) {
    throw new Error(e instanceof Error ? e.message : sinConexion);
  }
}

function Chat({ nombre }: { nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [personaje, setPersonaje] = useState<Personaje>("santa");
  const [chats, setChats] = useState<Record<Personaje, ChatMensaje[]>>(() => {
    const inicial = {} as Record<Personaje, ChatMensaje[]>;
    for (const p of Object.keys(PERSONAJES) as Personaje[]) {
      inicial[p] = [{ id: 0, de: "bot", texto: PERSONAJES[p].saludo(nombre) }];
    }
    return inicial;
  });
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const siguienteId = useRef(1);
  const listaRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLInputElement>(null);

  const disponibles = useMemo(() => personajesPara(nombre), [nombre]);
  const cfg = PERSONAJES[personaje];
  const mensajes = chats[personaje];

  useEffect(() => {
    if (!abierto) return;
    const foco = setTimeout(() => campoRef.current?.focus(), 80);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", esc);
    return () => {
      clearTimeout(foco);
      window.removeEventListener("keydown", esc);
    };
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const lista = listaRef.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  }, [abierto, chats, personaje, enviando]);

  function alternar() {
    setAbierto((v) => !v);
    setAviso("");
  }

  function cambiarPersonaje(p: Personaje) {
    if (enviando || p === personaje) return;
    setPersonaje(p);
    setAviso("");
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    const actual = personaje;
    const conUsuario: ChatMensaje[] = [
      ...chats[actual],
      { id: siguienteId.current++, de: "user", texto: limpio },
    ];
    setChats((previo) => ({ ...previo, [actual]: conUsuario }));
    setTexto("");
    setAviso("");
    setEnviando(true);
    try {
      const respuesta = await pedirRespuesta(actual, nombre, conUsuario);
      setChats((previo) => ({
        ...previo,
        [actual]: [...previo[actual], { id: siguienteId.current++, de: "bot", texto: respuesta }],
      }));
    } catch (err) {
      setAviso(
        err instanceof Error ? err.message : "No se pudo conectar con el chat. Intenta otra vez.",
      );
    }
    setEnviando(false);
  }

  return (
    <div className={`chat${abierto ? " abierto" : ""}`} data-personaje={personaje}>
      <section
        id="chat-panel"
        className="chat-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby="chat-titulo"
        hidden={!abierto}
      >
        <header className="chat-cabecera">
          <div className="chat-identidad">
            <span className="chat-avatar" aria-hidden="true">
              <img src={cfg.imagen} alt="" />
            </span>
            <div>
              <h2 id="chat-titulo" className="chat-nombre">
                {cfg.nombre}
              </h2>
              <p className="chat-etiqueta">{cfg.etiqueta}</p>
            </div>
          </div>
          <button
            type="button"
            className="chat-cerrar"
            aria-label="Cerrar chat"
            onClick={() => setAbierto(false)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        <div className="chat-fichas" role="group" aria-label="Elige con quién hablar">
          {disponibles.map((p) => (
            <button
              key={p}
              type="button"
              className="chat-ficha"
              aria-pressed={personaje === p}
              disabled={enviando}
              onClick={() => cambiarPersonaje(p)}
            >
              <img
                className="chat-ficha-avatar"
                src={PERSONAJES[p].imagen}
                alt=""
                aria-hidden="true"
              />
              <span className="chat-ficha-texto">{PERSONAJES[p].corto}</span>
            </button>
          ))}
        </div>

        <div className="chat-mensajes" ref={listaRef} aria-live="polite">
          {mensajes.map((m) => (
            <p key={m.id} className={`chat-mensaje ${m.de === "user" ? "es-usuario" : "es-bot"}`}>
              {m.texto}
            </p>
          ))}
          {enviando && <p className="chat-mensaje es-bot chat-escribiendo">Escribiendo...</p>}
        </div>

        {aviso && (
          <p className="chat-aviso" role="alert">
            {aviso}
          </p>
        )}

        <form className="chat-form" onSubmit={enviar}>
          <label htmlFor="chat-campo" className="sr-only">
            Escribe tu mensaje para {cfg.nombre}
          </label>
          <input
            id="chat-campo"
            ref={campoRef}
            className="chat-campo"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX_CHAT}
            placeholder={`Escríbele a ${cfg.corto}...`}
            autoComplete="off"
            enterKeyHint="send"
            disabled={enviando}
          />
          <button
            type="submit"
            className="chat-enviar"
            aria-label="Enviar mensaje"
            disabled={enviando || !texto.trim()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M21 3L3 10l7 3 3 7 8-17z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </form>
        <p className="chat-nota">Respuestas creadas con IA · Google Gemini</p>
      </section>

      <button
        type="button"
        className="chat-boton"
        aria-expanded={abierto}
        aria-controls="chat-panel"
        aria-label={abierto ? "Cerrar chat" : `Hablar con ${cfg.nombre}`}
        onClick={alternar}
      >
        {abierto ? (
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6L6 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <img className="chat-boton-avatar" src={cfg.imagen} alt="" aria-hidden="true" />
        )}
        <span className="chat-boton-texto">{abierto ? "Cerrar" : `Habla con ${cfg.corto}`}</span>
      </button>
    </div>
  );
}

// ---------- App ----------

type CartaEstado =
  | { modo: "propia" }
  | { modo: "ajena"; de: string; para: string; mensaje: string };

export default function App() {
  const [entrada, setEntrada] = useState("");
  const [nombre, setNombre] = useState("");
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const [fondo, setFondo] = useState<Fondo>("saludo");
  const [carta, setCarta] = useState<CartaEstado | null>(null);
  const [formTarjeta, setFormTarjeta] = useState(false);
  const [pedirEscribir, setPedirEscribir] = useState(0);
  const fiesta = useMemo(() => fiestaActual(), []);
  const enMural = fondo !== "saludo";
  const cerrarCarta = useCallback(() => setCarta(null), []);
  const cerrarForm = useCallback(() => setFormTarjeta(false), []);
  const abrirPropia = useCallback(() => setCarta({ modo: "propia" }), []);

  useEffect(() => {
    if (pantalla !== "saludo") return;
    const revisar = () => {
      const vh = window.innerHeight;
      const mural = document.getElementById("mural");
      const pesebre = document.getElementById("pesebre");
      const estrella = document.getElementById("estrella");
      const cabana = document.getElementById("cabana");
      const trineo = document.getElementById("trineo");
      if (!mural) return;
      const nuevo: Fondo =
        trineo && trineo.getBoundingClientRect().top < vh * 0.55
          ? "trineo"
          : cabana && cabana.getBoundingClientRect().top < vh * 0.55
            ? "cabana"
            : estrella && estrella.getBoundingClientRect().top < vh * 0.55
              ? "estrella"
              : pesebre && pesebre.getBoundingClientRect().top < vh * 0.55
                ? "pesebre"
                : mural.getBoundingClientRect().top < vh * 0.7
                  ? "mural"
                  : "saludo";
      setFondo((previo) => (previo === nuevo ? previo : nuevo));
    };
    const inicio = setTimeout(revisar, 0);
    window.addEventListener("scroll", revisar, { passive: true });
    window.addEventListener("resize", revisar);
    return () => {
      clearTimeout(inicio);
      window.removeEventListener("scroll", revisar);
      window.removeEventListener("resize", revisar);
    };
  }, [pantalla]);

  function entrar(e: FormEvent) {
    e.preventDefault();
    const limpio = entrada.trim();
    if (!limpio) return;
    setNombre(limpio);
    setPantalla("saludo");
    setFondo("saludo");
    window.scrollTo({ top: 0 });
  }

  function irAlMural() {
    const el = document.getElementById("mural");
    if (!el) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
  }

  function volverArriba() {
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: suave ? "smooth" : "auto" });
  }

  function escribirDesdeAbajo() {
    irAlMural();
    setPedirEscribir((n) => n + 1);
  }

  function crearTarjeta(datos: { de: string; para: string; mensaje: string }) {
    setFormTarjeta(false);
    setCarta({ modo: "ajena", ...datos });
  }

  function escribirOtraTarjeta() {
    setCarta(null);
    setFormTarjeta(true);
  }

  return (
    <>
      <style>{CSS}</style>
      <Cielo />
      <main className={`escena escena-${pantalla}${enMural ? " en-mural" : ""} bg-${fondo}`}>
        <div className="fondo fondo-noche" aria-hidden="true" />
        {pantalla === "saludo" && <div className="fondo fondo-hero" aria-hidden="true" />}
        <div className="fondo fondo-mural" aria-hidden="true" />
        {pantalla === "saludo" && (
          <>
            <div className="fondo fondo-pesebre" aria-hidden="true" />
            <div className="fondo fondo-estrella" aria-hidden="true" />
            <div className="fondo fondo-cabana" aria-hidden="true" />
            <div className="fondo fondo-trineo" aria-hidden="true" />
          </>
        )}

        {pantalla === "inicio" && (
          <section className="pantalla-inicio" aria-labelledby="titulo-inicio">
            <div className="inicio-fondo" aria-hidden="true" />
            <div className="inicio-contenido">
              <p className="marca">AIholidays</p>
              <h1 id="titulo-inicio" className="titulo-mountains pregunta">
                ¿Cómo te llamas?
              </h1>
              <p className="inicio-sub">Escribe tu nombre y recibe tu saludo.</p>
              <form className="form-inicio" onSubmit={entrar}>
                <label htmlFor="nombre" className="sr-only">
                  Tu nombre
                </label>
                <input
                  id="nombre"
                  className="campo"
                  value={entrada}
                  onChange={(e) => setEntrada(e.target.value)}
                  maxLength={30}
                  placeholder="Tu nombre"
                  autoComplete="given-name"
                  required
                  autoFocus
                />
                <button type="submit" className="boton boton-principal">
                  Entrar
                </button>
              </form>
              <p className="inicio-especial">Si recibiste esto eres alguien especial para mí :v</p>
            </div>
          </section>
        )}

        {pantalla === "saludo" && (
          <>
            <section className="hero" aria-labelledby="titulo-saludo">
              <div className="hero-centro">
                <div className="saludo-texto">
                  <h1 id="titulo-saludo" className="titulo-mountains titulo-hero">
                    {fiesta.titulo}
                  </h1>
                  <p className="nombre">{nombre}</p>
                  <svg className="subrayado" viewBox="0 0 220 12" aria-hidden="true">
                    <path
                      d="M6 8 C 58 2, 162 2, 214 7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                  <p className="deseo">{fiesta.deseo}</p>
                </div>
              </div>
              <div className="hero-acciones">
                <button type="button" className="boton boton-principal" onClick={abrirPropia}>
                  Descargar tarjeta
                </button>
                <button
                  type="button"
                  className="boton boton-secundario"
                  onClick={() => setFormTarjeta(true)}
                >
                  Escribir tarjeta a alguien más
                </button>
                <button type="button" className="boton boton-secundario" onClick={irAlMural}>
                  Ver el mural
                  <svg
                    className="icono-baja"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 6l5 5 5-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </section>

            <section id="mural" className="mural-seccion" aria-labelledby="titulo-mural">
              <div className="guirnalda" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <header className="mural-barra">
                <h2 id="titulo-mural" className="titulo-mountains">
                  Mural de deseos
                </h2>
                <p className="mural-sub">Deja tu deseo y léelo junto a los demás.</p>
              </header>
              <Mural nombre={nombre} pedirEscribir={pedirEscribir} />
            </section>

            <section
              id="pesebre"
              className="extra-seccion extra-pesebre"
              aria-labelledby="titulo-pesebre"
            >
              <div className="extra-contenido">
                <p className="extra-etiqueta">Belén · Noche de paz</p>
                <h2 id="titulo-pesebre" className="titulo-mountains extra-titulo">
                  Ha nacido el Niño Jesús
                </h2>
                <p className="extra-texto">
                  En un pesebre sencillo nació la luz del mundo. Que esta noche tu corazón se llene
                  de paz, de ternura y de esperanza.
                </p>
                <div className="extra-acciones">
                  <button
                    type="button"
                    className="boton boton-principal"
                    onClick={escribirDesdeAbajo}
                  >
                    Escribir mi deseo
                  </button>
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => setFormTarjeta(true)}
                  >
                    Escribir a alguien más
                  </button>
                </div>
              </div>
            </section>

            <section
              id="estrella"
              className="extra-seccion extra-estrella"
              aria-labelledby="titulo-estrella"
            >
              <div className="extra-contenido">
                <p className="extra-etiqueta">La estrella de Belén</p>
                <h2 id="titulo-estrella" className="titulo-mountains extra-titulo">
                  Una estrella que guía
                </h2>
                <p className="extra-texto">
                  Los magos y los pastores caminaron hacia Belén siguiendo su luz. Que nunca te
                  falte una estrella que te guíe a casa.
                </p>
                <div className="extra-acciones">
                  <button type="button" className="boton boton-principal" onClick={abrirPropia}>
                    Descargar tarjeta
                  </button>
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => setFormTarjeta(true)}
                  >
                    Escribir a alguien más
                  </button>
                </div>
              </div>
            </section>

            <section
              id="cabana"
              className="extra-seccion extra-cabana"
              aria-labelledby="titulo-cabana"
            >
              <div className="extra-contenido">
                <p className="extra-etiqueta">Un deseo para tu casa</p>
                <h2 id="titulo-cabana" className="titulo-mountains extra-titulo">
                  Que nunca falte luz
                </h2>
                <p className="extra-texto">
                  Que tu casa se llene de risas, de abrazos y de noches tranquilas. Los buenos
                  deseos viajan lejos y calientan el invierno.
                </p>
                <div className="extra-acciones">
                  <button
                    type="button"
                    className="boton boton-principal"
                    onClick={escribirDesdeAbajo}
                  >
                    Escribir mi deseo
                  </button>
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => setFormTarjeta(true)}
                  >
                    Escribir a alguien más
                  </button>
                </div>
              </div>
            </section>

            <section
              id="trineo"
              className="extra-seccion extra-trineo"
              aria-labelledby="titulo-trineo"
            >
              <div className="extra-contenido">
                <p className="extra-etiqueta">Hasta pronto</p>
                <h2 id="titulo-trineo" className="titulo-mountains extra-titulo">
                  Nos vemos pronto, {nombre}
                </h2>
                <p className="extra-texto">
                  Que la magia de esta noche te acompañe todo el año y nos vemos en año nuevo...
                </p>
                <div className="extra-acciones">
                  <button type="button" className="boton boton-principal" onClick={abrirPropia}>
                    Descargar tarjeta
                  </button>
                  <button type="button" className="boton boton-secundario" onClick={volverArriba}>
                    Volver arriba
                  </button>
                </div>
              </div>
              <footer className="pie">Hecho con cariño · AIholidays</footer>
            </section>
          </>
        )}
      </main>
      {pantalla === "saludo" && <Chat nombre={nombre} />}
      {formTarjeta && (
        <EscribirTarjetaModal
          nombreInicial={nombre}
          fiesta={fiesta}
          onClose={cerrarForm}
          onCrear={crearTarjeta}
        />
      )}
      {carta && carta.modo === "propia" && (
        <CartaModal modo="propia" nombre={nombre} fiesta={fiesta} onClose={cerrarCarta} />
      )}
      {carta && carta.modo === "ajena" && (
        <CartaModal
          modo="ajena"
          de={carta.de}
          para={carta.para}
          mensaje={carta.mensaje}
          fiesta={fiesta}
          onClose={cerrarCarta}
          onOtra={escribirOtraTarjeta}
        />
      )}
    </>
  );
}

// ---------- Estilos ----------

const CSS = `
:root {
  --noche: #0B1B3A;
  --horizonte: #27497A;
  --nieve: #EEF5FF;
  --caramelo: #B3142B;
  --pino: #14523A;
  --crema: #FBF1DA;
  --luz: #F2C14E;
  --ease: cubic-bezier(0.22, 0.68, 0.32, 1);
}
* { box-sizing: border-box; }
html, body, #root { margin: 0; padding: 0; width: 100%; max-width: 100%; }
html, body { overflow-x: hidden; }
body { background: #060f24; }
h1, h2, p { margin: 0; }
button { font: inherit; }
::selection { background: rgba(242, 193, 78, 0.35); color: #ffffff; }
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

/* Escena y fondos */
.escena {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow-x: clip;
  color: var(--nieve);
  font-family: 'Nunito', system-ui, -apple-system, sans-serif;
  text-align: center;
}
.fondo { position: fixed; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.fondo-noche {
  background:
    radial-gradient(ellipse 90% 55% at 50% 100%, rgba(242, 193, 78, 0.12), transparent 65%),
    linear-gradient(180deg, #060f24 0%, var(--noche) 32%, #16305a 70%, var(--horizonte) 100%);
}
.fondo-hero {
  background: #0b1b3a url('${import.meta.env.BASE_URL}fondo-saludo.jpg') center bottom / cover no-repeat;
  transition: opacity 1.4s var(--ease);
  transform-origin: center center;
  animation: derivaFondo 42s ease-in-out infinite alternate;
}
.fondo-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 68% 46% at 50% 34%, rgba(6, 15, 36, 0.62) 0%, rgba(6, 15, 36, 0.28) 55%, rgba(6, 15, 36, 0) 82%),
    linear-gradient(180deg, rgba(6, 15, 36, 0.78) 0%, rgba(6, 15, 36, 0.5) 26%, rgba(6, 15, 36, 0.12) 52%, rgba(6, 15, 36, 0.25) 78%, rgba(6, 15, 36, 0.7) 100%);
}
.en-mural .fondo-hero { opacity: 0; }
.fondo-mural {
  background: #081b18 url('${import.meta.env.BASE_URL}fondo-mural.jpg') center 72% / cover no-repeat;
  opacity: 0;
  transition: opacity 1.4s var(--ease);
  transform-origin: center center;
  animation: derivaFondo 52s ease-in-out infinite alternate-reverse;
}
.fondo-mural::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(6, 15, 36, 0.48) 0%, rgba(4, 18, 20, 0.06) 34%, rgba(4, 18, 20, 0.04) 66%, rgba(3, 14, 16, 0.42) 100%),
    radial-gradient(ellipse 72% 60% at 50% 42%, rgba(4, 16, 26, 0.2) 0%, rgba(4, 16, 26, 0) 72%);
}
.en-mural .fondo-mural { opacity: 1; }
.fondo-cabana,
.fondo-trineo,
.fondo-pesebre,
.fondo-estrella {
  opacity: 0;
  transition: opacity 1.4s var(--ease);
  transform-origin: center center;
  animation: derivaFondo 54s ease-in-out infinite alternate;
}
.fondo-cabana { background: #081a2c url('${import.meta.env.BASE_URL}fondo-cabana.jpg') center bottom / cover no-repeat; }
.fondo-trineo {
  background: #081a2c url('${import.meta.env.BASE_URL}fondo-trineo.jpg') center 30% / cover no-repeat;
  animation-direction: alternate-reverse;
}
.fondo-pesebre {
  background: #081a2c url('${import.meta.env.BASE_URL}fondo-pesebre.jpg') center 46% / cover no-repeat;
  animation-direction: alternate-reverse;
}
.fondo-estrella { background: #061224 url('${import.meta.env.BASE_URL}fondo-estrella.jpg') center 36% / cover no-repeat; }
.fondo-cabana::after,
.fondo-trineo::after,
.fondo-pesebre::after,
.fondo-estrella::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(6, 15, 36, 0.5) 0%, rgba(6, 15, 36, 0.1) 30%, rgba(6, 15, 36, 0.12) 68%, rgba(3, 10, 20, 0.5) 100%),
    radial-gradient(ellipse 62% 48% at 50% 46%, rgba(4, 12, 26, 0.42) 0%, rgba(4, 12, 26, 0) 72%);
}
.escena.bg-cabana .fondo-cabana { opacity: 1; }
.escena.bg-trineo .fondo-trineo { opacity: 1; }
.escena.bg-pesebre .fondo-pesebre { opacity: 1; }
.escena.bg-estrella .fondo-estrella { opacity: 1; }
@keyframes derivaFondo {
  from { transform: scale(1.04) translateY(0); }
  to { transform: scale(1.1) translateY(-1.2%); }
}

/* Pantalla del nombre */
.pantalla-inicio {
  position: relative;
  z-index: 2;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: clamp(24px, 7vh, 80px) 16px clamp(72px, 13vh, 110px);
}
.inicio-fondo {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: #0b1b3a url('${import.meta.env.BASE_URL}fondo-inicio.jpg') center bottom / auto 94% no-repeat;
  animation: respirarFondo 34s var(--ease) infinite alternate;
  transform-origin: center bottom;
}
.inicio-fondo::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 66% 44% at 50% 24%, rgba(6, 15, 36, 0.72) 0%, rgba(6, 15, 36, 0.34) 55%, rgba(6, 15, 36, 0) 82%),
    linear-gradient(180deg, rgba(6, 15, 36, 0.55) 0%, rgba(6, 15, 36, 0) 26%, rgba(6, 15, 36, 0) 72%, rgba(6, 15, 36, 0.45) 100%);
}
@keyframes respirarFondo {
  from { transform: scale(1.02); }
  to { transform: scale(1.06); }
}
.inicio-contenido {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 620px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(8px, 1.6vh, 14px);
}
.inicio-contenido > * { animation: subir 0.9s var(--ease) both; }
.inicio-contenido > *:nth-child(1) { animation-delay: 0.05s; }
.inicio-contenido > *:nth-child(2) { animation-delay: 0.12s; }
.inicio-contenido > *:nth-child(3) { animation-delay: 0.19s; }
.inicio-contenido > *:nth-child(4) { animation-delay: 0.26s; }
.inicio-contenido > *:nth-child(5) { animation-delay: 0.38s; }
.marca {
  font-family: 'Mountains of Christmas', Georgia, serif;
  font-weight: 700;
  font-size: clamp(1.4rem, 5vw, 2rem);
  line-height: 1;
  letter-spacing: 1px;
  color: var(--crema);
  opacity: 0.92;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.5);
}
.inicio-sub {
  font-size: clamp(0.98rem, 3.4vw, 1.12rem);
  line-height: 1.45;
  max-width: 30ch;
  color: rgba(238, 245, 255, 0.9);
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55);
}
.inicio-especial {
  margin-top: clamp(12px, 3vh, 26px);
  max-width: 34ch;
  font-size: clamp(0.82rem, 2.8vw, 0.94rem);
  font-weight: 700;
  line-height: 1.45;
  letter-spacing: 0.01em;
  color: rgba(251, 241, 218, 0.82);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
}

/* Saludo y mural */
.hero {
  position: relative;
  z-index: 2;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: clamp(18px, 4vh, 40px);
  padding: clamp(24px, 6vh, 60px) 16px clamp(28px, 6vh, 56px);
}
.hero-centro {
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.hero > * { animation: subir 0.9s var(--ease) both; }
.hero > *:nth-child(1) { animation-delay: 0.05s; }
.hero > *:nth-child(2) { animation-delay: 0.24s; }
.mural-seccion {
  position: relative;
  z-index: 2;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(20px, 3.4vh, 34px);
  padding: clamp(64px, 10vh, 110px) clamp(12px, 3vw, 24px) clamp(110px, 20vh, 200px);
}
.guirnalda {
  position: relative;
  z-index: 2;
  width: min(100%, 1240px);
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 clamp(36px, 6vw, 88px);
  margin-bottom: -4px;
  opacity: 0;
  transform: translateY(18px);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.en-mural .guirnalda { opacity: 1; transform: none; }
.guirnalda::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(242, 193, 78, 0.5) 8%, rgba(242, 193, 78, 0.5) 92%, transparent);
  border-radius: 999px;
}
.guirnalda span {
  position: relative;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--luz);
  box-shadow: 0 0 12px rgba(242, 193, 78, 0.85), 0 0 26px rgba(242, 193, 78, 0.35);
  animation: luzGuirnalda 2.8s ease-in-out infinite alternate;
}
.guirnalda span:nth-child(2n) {
  background: #e0442f;
  box-shadow: 0 0 12px rgba(224, 68, 47, 0.85), 0 0 24px rgba(224, 68, 47, 0.3);
  animation-delay: -0.9s;
}
.guirnalda span:nth-child(3n) {
  background: #7FD1FF;
  box-shadow: 0 0 12px rgba(127, 209, 255, 0.8), 0 0 24px rgba(127, 209, 255, 0.3);
  animation-delay: -1.6s;
}
@keyframes luzGuirnalda { from { opacity: 0.55; } to { opacity: 1; } }
.mural-barra, .tablero {
  opacity: 0;
  transform: translateY(28px);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.en-mural .mural-barra { opacity: 1; transform: none; }
.en-mural .tablero { opacity: 1; transform: none; transition-delay: 0.12s; }

/* Cielo animado sobre las imágenes */
.cielo { position: fixed; inset: 0; pointer-events: none; z-index: 1; overflow: hidden; }
.aurora { position: absolute; inset: 0; overflow: hidden; }
.aurora span {
  position: absolute;
  border-radius: 50%;
  filter: blur(22px);
  mix-blend-mode: screen;
  will-change: transform;
}
.aurora span:nth-child(1) { top: -18%; left: -10%; width: 95%; height: 42%; background: radial-gradient(ellipse at 50% 50%, rgba(70, 190, 140, 0.28), rgba(70, 190, 140, 0) 70%); transform: rotate(-8deg); animation: aurora1 22s ease-in-out infinite alternate; }
.aurora span:nth-child(2) { top: -10%; left: 15%; width: 80%; height: 38%; background: radial-gradient(ellipse at 50% 50%, rgba(84, 140, 225, 0.2), rgba(84, 140, 225, 0) 70%); transform: rotate(-4deg); animation: aurora2 28s ease-in-out infinite alternate; }
.aurora span:nth-child(3) { top: -22%; left: 38%; width: 70%; height: 34%; background: radial-gradient(ellipse at 50% 50%, rgba(242, 193, 78, 0.14), rgba(242, 193, 78, 0) 70%); transform: rotate(-11deg); animation: aurora3 25s ease-in-out infinite alternate; }
@keyframes aurora1 { from { transform: translateX(-3%) rotate(-8deg) scaleY(1); } to { transform: translateX(6%) rotate(-6deg) scaleY(1.15); } }
@keyframes aurora2 { from { transform: translateX(4%) rotate(-4deg) scaleY(0.95); } to { transform: translateX(-5%) rotate(-7deg) scaleY(1.2); } }
@keyframes aurora3 { from { transform: translateX(-4%) rotate(-11deg) scaleY(1); } to { transform: translateX(4%) rotate(-8deg) scaleY(1.1); } }
.nubes span {
  position: absolute;
  height: 130px;
  width: 420px;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(180, 200, 230, 0.14), transparent 70%);
  animation: derivar 100s linear infinite;
}
.nubes span:nth-child(1) { top: 6%; left: -30%; animation-duration: 120s; }
.nubes span:nth-child(2) { top: 20%; left: -45%; animation-duration: 90s; animation-delay: -35s; width: 520px; }
.nubes span:nth-child(3) { top: 2%; left: 30%; animation-duration: 150s; animation-delay: -70s; }
@keyframes derivar {
  from { transform: translateX(-10vw); }
  to { transform: translateX(140vw); }
}
.fugaz {
  position: absolute;
  width: 120px;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0), #ffffff);
  opacity: 0;
  transform-origin: left center;
  animation: fugaz 12s ease-in infinite;
}
.fugaz-1 { top: 10%; left: 8%; animation-delay: 3s; }
.fugaz-2 { top: 24%; right: 18%; width: 90px; animation-delay: 8s; }
@keyframes fugaz {
  0%, 88% { opacity: 0; transform: translate(0, 0) rotate(32deg); }
  90% { opacity: 0.9; }
  96% { opacity: 0.8; transform: translate(260px, 160px) rotate(32deg); }
  100% { opacity: 0; transform: translate(300px, 185px) rotate(32deg); }
}
.nieve { position: fixed; inset: 0; pointer-events: none; z-index: 3; overflow: hidden; }
.copo {
  position: absolute;
  top: -24px;
  border-radius: 50%;
  background: #ffffff;
  animation: caer linear infinite;
  will-change: transform;
}
.copo-lejos { opacity: 0.7; }
.copo-cerca { opacity: 0.85; filter: blur(0.8px); }
@keyframes caer {
  from { transform: translate3d(0, -10vh, 0); }
  to { transform: translate3d(var(--drift, 20px), 112vh, 0); }
}

/* Tipografía y textos */
.titulo-mountains {
  font-family: 'Mountains of Christmas', Georgia, serif;
  font-weight: 700;
  color: var(--luz);
  line-height: 1.05;
  letter-spacing: 0.5px;
  font-size: clamp(2.6rem, 11vw, 5.4rem);
  text-shadow: 0 0 24px rgba(242, 193, 78, 0.45), 0 3px 16px rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}
.pregunta { font-size: clamp(2.3rem, 10vw, 4.8rem); }
.titulo-hero {
  font-size: clamp(3.2rem, 15vw, 9.5rem);
  line-height: 0.92;
  text-wrap: balance;
  text-shadow: 0 0 38px rgba(242, 193, 78, 0.42), 0 5px 28px rgba(0, 0, 0, 0.55);
}
.nombre {
  font-family: 'Mountains of Christmas', Georgia, serif;
  font-weight: 700;
  font-size: clamp(3rem, 13vw, 6.2rem);
  line-height: 1.02;
  color: var(--nieve);
  overflow-wrap: anywhere;
  text-shadow: 0 0 20px rgba(238, 245, 255, 0.35), 0 3px 16px rgba(0, 0, 0, 0.5);
}
.deseo {
  font-size: clamp(1rem, 3.6vw, 1.22rem);
  line-height: 1.45;
  color: rgba(238, 245, 255, 0.9);
  max-width: 32ch;
  margin-inline: auto;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55);
}
.saludo-texto {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(8px, 1.6vh, 16px);
}
.subrayado {
  width: clamp(190px, 48vw, 360px);
  height: auto;
  color: var(--luz);
  opacity: 0.85;
  margin-top: -4px;
}

/* Formularios y botones */
.form-inicio {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  max-width: 420px;
}
.campo {
  flex: 0 1 300px;
  min-width: 0;
  width: 100%;
  min-height: 48px;
  padding: 12px 20px;
  border-radius: 999px;
  border: 2px solid rgba(238, 245, 255, 0.4);
  background: rgba(7, 18, 44, 0.62);
  color: #ffffff;
  font: 1.05rem/1.2 'Nunito', system-ui, sans-serif;
  text-align: center;
  transition: border-color 0.3s var(--ease), box-shadow 0.3s var(--ease), background-color 0.3s var(--ease);
}
.campo::placeholder { color: rgba(238, 245, 255, 0.58); }
.campo:hover { border-color: rgba(238, 245, 255, 0.65); }
.campo:focus {
  outline: none;
  border-color: var(--luz);
  background: rgba(7, 18, 44, 0.78);
  box-shadow: 0 0 0 4px rgba(242, 193, 78, 0.22), 0 8px 24px rgba(0, 0, 0, 0.25);
}
.form-inicio .boton { flex: none; }

.boton {
  min-height: 48px;
  padding: 12px 26px;
  border-radius: 999px;
  border: 2px solid transparent;
  font: 700 1.02rem/1 'Nunito', system-ui, sans-serif;
  cursor: pointer;
  transition: transform 0.25s var(--ease), box-shadow 0.3s var(--ease), background-color 0.3s var(--ease), border-color 0.3s var(--ease), color 0.3s var(--ease), filter 0.3s var(--ease);
}
.boton:disabled { opacity: 0.6; cursor: not-allowed; }
.boton-principal {
  background: var(--luz);
  color: var(--noche);
  box-shadow: 0 6px 18px rgba(242, 193, 78, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.boton-principal:hover:not(:disabled) {
  filter: brightness(1.04);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(242, 193, 78, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.boton-principal:active:not(:disabled) {
  transform: translateY(0) scale(0.985);
  box-shadow: 0 4px 12px rgba(242, 193, 78, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.boton-secundario { background: rgba(7, 18, 44, 0.55); color: var(--nieve); border-color: rgba(238, 245, 255, 0.7); }
.boton-secundario:hover { background: rgba(7, 18, 44, 0.78); transform: translateY(-1px); }
.boton-secundario:active { transform: translateY(0) scale(0.985); }
:where(button, input, textarea):focus-visible { outline: 3px solid var(--luz); outline-offset: 3px; }

/* Acciones y tarjeta */
.hero-acciones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px 12px;
  width: 100%;
  padding-bottom: env(safe-area-inset-bottom);
}
.icono-baja { vertical-align: -3px; margin-left: 4px; animation: flecha 1.8s ease-in-out infinite; }
@keyframes flecha { 50% { transform: translateY(3px); } }

/* Mural */
.mural-barra {
  position: relative;
  z-index: 3;
  width: min(100%, 1240px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding-bottom: 8px;
}
.mural-barra h2 { font-size: clamp(2.1rem, 8vw, 3.8rem); text-shadow: 0 0 26px rgba(242, 193, 78, 0.32), 0 4px 18px rgba(0, 0, 0, 0.55); }
.mural-sub {
  position: relative;
  z-index: 2;
  font-size: clamp(0.95rem, 3vw, 1.1rem);
  line-height: 1.5;
  padding: 2px 8px;
  color: rgba(238, 245, 255, 0.9);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
}
.tablero {
  position: relative;
  z-index: 2;
  width: min(100%, 1240px);
  padding: clamp(16px, 2vw, 22px);
  border-radius: 36px;
  background: repeating-linear-gradient(45deg, var(--caramelo) 0 22px, #fffaf5 22px 44px);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.22), 0 26px 56px rgba(0, 0, 0, 0.55), inset 0 2px 0 rgba(255, 255, 255, 0.45), inset 0 -2px 6px rgba(0, 0, 0, 0.2);
}
.nieve-tablero {
  position: absolute;
  top: -29px;
  left: 32px;
  width: calc(100% - 64px);
  height: 30px;
  z-index: 1;
  pointer-events: none;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.2));
}
.extra-seccion {
  position: relative;
  z-index: 2;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: clamp(72px, 12vh, 140px) clamp(16px, 4vw, 32px) clamp(80px, 14vh, 120px);
}
.extra-contenido {
  width: min(100%, 690px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(10px, 2vh, 16px);
  padding: clamp(22px, 4vw, 40px) clamp(18px, 4vw, 42px);
  border-radius: 28px;
  background: rgba(6, 16, 36, 0.5);
  border: 1px solid rgba(238, 245, 255, 0.16);
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(10px);
  opacity: 0;
  transform: translateY(28px);
  transition: opacity 1s var(--ease), transform 1s var(--ease);
}
.en-mural .extra-contenido { opacity: 1; transform: none; }
.extra-etiqueta {
  font: 800 0.8rem/1 'Nunito', system-ui, sans-serif;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--luz);
  opacity: 0.9;
}
.extra-titulo { font-size: clamp(2.3rem, 8vw, 4.6rem); text-wrap: balance; }
.extra-texto {
  font-size: clamp(1rem, 3.4vw, 1.15rem);
  line-height: 1.55;
  color: rgba(238, 245, 255, 0.9);
  max-width: 44ch;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
}
.extra-acciones {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}
.pie {
  position: absolute;
  bottom: clamp(16px, 4vh, 32px);
  left: 0;
  right: 0;
  text-align: center;
  font-size: 0.82rem;
  color: rgba(238, 245, 255, 0.65);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
}
.tablero-fondo {
  background:
    repeating-linear-gradient(0deg, rgba(20, 82, 58, 0.022) 0 1px, transparent 1px 4px),
    linear-gradient(180deg, #fdf6e6 0%, var(--crema) 55%, #f7ebd0 100%);
  color: var(--pino);
  border-radius: 22px;
  padding: clamp(16px, 2.4vw, 30px);
  display: flex;
  flex-direction: column;
  gap: clamp(14px, 2vw, 20px);
  text-align: left;
  box-shadow:
    0 0 0 3px #fbf1da,
    0 0 0 5px rgba(20, 82, 58, 0.35),
    inset 0 2px 12px rgba(20, 82, 58, 0.06);
}
.mural-cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 4px 0 2px;
}
.boton-carta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 52px;
  padding: 12px 30px;
  background: linear-gradient(180deg, #c0172f, #9c1126);
  color: #fff7ea;
  border: 2px solid rgba(255, 255, 255, 0.35);
  box-shadow: 0 8px 20px rgba(125, 17, 32, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  font-weight: 800;
  letter-spacing: 0.01em;
}
.boton-carta:hover:not(:disabled) {
  filter: brightness(1.07);
  transform: translateY(-1px);
  box-shadow: 0 12px 26px rgba(125, 17, 32, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.boton-carta:active:not(:disabled) { transform: translateY(0) scale(0.985); }
.mural-cta-texto {
  font-size: 0.92rem;
  line-height: 1.35;
  color: rgba(20, 82, 58, 0.72);
}
.mural-compositor { perspective: 900px; }
.compositor-hoja {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: clamp(14px, 2vw, 20px);
  border-radius: 16px;
  border: 1.5px solid rgba(20, 82, 58, 0.22);
  background:
    linear-gradient(90deg, transparent 0 26px, rgba(179, 20, 43, 0.16) 26px 27px, transparent 27px),
    repeating-linear-gradient(180deg, #fffdf7 0 31px, rgba(20, 82, 58, 0.12) 31px 32px);
  box-shadow: 0 10px 24px rgba(20, 60, 45, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.6);
  transform-origin: top center;
  animation: desplegarHoja 0.55s var(--ease) both;
}
@keyframes desplegarHoja {
  from { opacity: 0; transform: rotateX(-24deg) translateY(-12px) scale(0.97); }
  to { opacity: 1; transform: none; }
}
.mural-form-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  position: relative;
  z-index: 2;
}
.mural-etiqueta {
  font: 800 0.8rem/1 'Nunito', system-ui, sans-serif;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(20, 82, 58, 0.78);
}
.mural-compositor textarea {
  width: 100%;
  min-height: 128px;
  resize: vertical;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1.5px solid rgba(20, 82, 58, 0.2);
  background: repeating-linear-gradient(180deg, #fffdf8 0 31px, rgba(20, 82, 58, 0.13) 31px 32px);
  color: #1c2b24;
  font: 400 1.02rem/32px 'Nunito', system-ui, sans-serif;
  transition: border-color 0.25s var(--ease), box-shadow 0.25s var(--ease);
}
.mural-compositor textarea::placeholder { color: rgba(20, 82, 58, 0.45); }
.mural-compositor textarea:hover { border-color: rgba(20, 82, 58, 0.4); }
.mural-compositor textarea:focus {
  outline: none;
  border-color: var(--pino);
  box-shadow: 0 0 0 4px rgba(20, 82, 58, 0.15);
}
.mural-pie {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
  flex-wrap: wrap;
}
.compositor-firma {
  font-family: 'Mountains of Christmas', Georgia, serif;
  font-weight: 700;
  font-size: 1.2rem;
  color: #8a5a2b;
  overflow-wrap: anywhere;
}
.compositor-acciones { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.compositor-acciones .boton { min-height: 46px; padding: 10px 20px; font-size: 0.95rem; }
.boton-limpiar {
  background: transparent;
  color: var(--pino);
  border-color: rgba(20, 82, 58, 0.3);
}
.boton-limpiar:hover:not(:disabled) { background: rgba(20, 82, 58, 0.08); transform: translateY(-1px); }
.boton-limpiar:active:not(:disabled) { transform: translateY(0) scale(0.985); }
.escritura {
  min-height: 232px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: rgba(20, 82, 58, 0.78);
  font-weight: 700;
}
.escritura svg { width: min(100%, 320px); height: auto; overflow: visible; }
.trazo {
  fill: none;
  stroke: rgba(20, 82, 58, 0.32);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 300;
  stroke-dashoffset: 300;
  animation: trazar 0.5s ease forwards;
}
.trazo.t2 { animation-delay: 0.2s; }
.trazo.t3 { animation-delay: 0.4s; }
@keyframes trazar { to { stroke-dashoffset: 0; } }
.pluma {
  transform-origin: 10px 36px;
  animation: plumaEscribir 0.95s ease-in-out both;
}
@keyframes plumaEscribir {
  0% { transform: translate(24px, -6px) rotate(-8deg); opacity: 0; }
  12% { opacity: 1; }
  30% { transform: translate(220px, -6px) rotate(-10deg); }
  50% { transform: translate(28px, 26px) rotate(-4deg); }
  70% { transform: translate(254px, 26px) rotate(-10deg); }
  88% { transform: translate(28px, 58px) rotate(-4deg); }
  100% { transform: translate(170px, 58px) rotate(-8deg); opacity: 0; }
}
.mural-compositor.sellando .compositor-hoja {
  animation: plegarCarta 1.05s var(--ease) forwards;
  pointer-events: none;
}
@keyframes plegarCarta {
  0% { transform: none; opacity: 1; }
  55% { transform: rotateX(42deg) scale(0.96); opacity: 0.95; }
  100% { transform: rotateX(82deg) translateY(-10px) scale(0.86); opacity: 0; }
}
.compositor-sello {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 64px;
  height: 64px;
  margin: -32px 0 0 -32px;
  z-index: 4;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f8dc8e, #D9A441 58%, #a8781f);
  color: #7d1120;
  font-size: 1.7rem;
  line-height: 1;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28), inset 0 2px 5px rgba(255, 255, 255, 0.45);
  animation: selloCarta 0.55s var(--ease) 0.45s both;
}
@keyframes selloCarta {
  0% { opacity: 0; transform: scale(0.3) rotate(-25deg); }
  70% { opacity: 1; transform: scale(1.12) rotate(6deg); }
  100% { opacity: 1; transform: scale(1) rotate(0); }
}
.contador { font-size: 0.85rem; color: rgba(20, 82, 58, 0.7); font-variant-numeric: tabular-nums; }
.mural-descarga {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: clamp(14px, 2vw, 20px);
  margin-top: auto;
  border-top: 2px dashed rgba(20, 82, 58, 0.18);
  animation: subir 0.7s var(--ease) both;
}
.boton-descargar-mural {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 50px;
  padding: 12px 28px;
  background: linear-gradient(180deg, #c0172f, #9c1126);
  color: #fff7ea;
  border: 2px solid rgba(255, 255, 255, 0.35);
  box-shadow: 0 8px 20px rgba(125, 17, 32, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  font-weight: 800;
}
.boton-descargar-mural svg { animation: flecha 1.8s ease-in-out infinite; }
.boton-descargar-mural:hover:not(:disabled) {
  filter: brightness(1.07);
  transform: translateY(-1px);
  box-shadow: 0 12px 28px rgba(125, 17, 32, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.boton-descargar-mural:active:not(:disabled) { transform: translateY(0) scale(0.985); }
.boton-descargar-mural:disabled svg { animation: none; }
.mural-descarga-texto {
  font-size: 0.9rem;
  line-height: 1.4;
  text-align: center;
  color: rgba(20, 82, 58, 0.72);
}
.mural-lista-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: clamp(12px, 1.6vw, 18px);
  border-top: 2px dashed rgba(20, 82, 58, 0.18);
  font: 800 0.8rem/1 'Nunito', system-ui, sans-serif;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(20, 82, 58, 0.72);
}
.mural-cuenta {
  display: inline-grid;
  place-items: center;
  min-width: 28px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(20, 82, 58, 0.1);
  color: var(--pino);
  font-size: 0.8rem;
  letter-spacing: 0;
}
.tablero .boton-principal {
  background: linear-gradient(180deg, #1a6646, var(--pino));
  color: var(--crema);
  box-shadow: 0 4px 12px rgba(20, 82, 58, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.tablero .boton-principal:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(20, 82, 58, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.tablero :focus-visible { outline-color: var(--pino); }
.aviso { color: var(--caramelo); font-weight: 700; font-size: 0.95rem; }
.boton-reintentar {
  min-height: 36px;
  padding: 6px 14px;
  margin-left: 6px;
  border-radius: 999px;
  border: 0;
  background: var(--caramelo);
  color: #ffffff;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}
.mural-estado {
  color: rgba(20, 82, 58, 0.75);
  text-align: center;
  padding: 22px 10px;
  border-radius: 12px;
  background: rgba(20, 82, 58, 0.05);
}

.notas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 122px), 1fr));
  gap: 22px 14px;
  padding: 4px 4px 6px;
}
.notas > .mural-estado { grid-column: 1 / -1; text-align: center; }
.nota {
  --rot: -1.1deg;
  position: relative;
  padding: 20px 14px 12px;
  border-radius: 8px;
  box-shadow: 0 5px 12px rgba(0, 0, 0, 0.2);
  overflow-wrap: anywhere;
  transform: rotate(var(--rot));
  transition: transform 0.35s var(--ease), box-shadow 0.35s var(--ease);
}
@media (hover: hover) {
  .nota:hover {
    transform: rotate(0deg) translateY(-3px);
    box-shadow: 0 10px 22px rgba(0, 0, 0, 0.26);
  }
}
.nota::before {
  content: '';
  position: absolute;
  top: 8px;
  left: 50%;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.32);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.55), 0 0 0 2px rgba(255, 255, 255, 0.35);
}
.nota::after {
  content: '';
  position: absolute;
  top: -9px;
  left: 50%;
  width: 22px;
  height: 13px;
  margin-left: -11px;
  border: 2px solid rgba(20, 82, 58, 0.55);
  border-bottom: 0;
  border-radius: 12px 12px 0 0;
}
.n0 { background: linear-gradient(180deg, #fffdf6, #fff5df); color: var(--pino); border: 2px dashed rgba(179, 20, 43, 0.5); }
.n1 { --rot: 1deg; background: linear-gradient(180deg, #c01a33, #a01227); color: var(--crema); }
.n2 { --rot: -0.7deg; background: linear-gradient(180deg, #196447, #114833); color: var(--crema); }
.nota p { font-size: 0.96rem; line-height: 1.35; }
.nota strong { display: block; margin-top: 8px; font-size: 0.8rem; text-align: right; opacity: 0.88; }
.nota.nueva { animation: caerNota 0.9s var(--ease); }
@keyframes caerNota {
  0% { opacity: 0; transform: translateY(-36px) rotate(0deg); }
  55% { opacity: 1; transform: translateY(4px) rotate(calc(var(--rot) + 3deg)); }
  78% { transform: translateY(-2px) rotate(calc(var(--rot) - 2deg)); }
  100% { transform: translateY(0) rotate(var(--rot)); }
}

@keyframes subir {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: none; }
}

/* Carta: sobre animado y tarjeta */
.carta-modal {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(4, 10, 26, 0.8);
  backdrop-filter: blur(8px);
  animation: aparecer 0.3s ease both;
}
@keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
.carta-panel {
  width: min(92vw, 430px, calc((100dvh - 160px) * 0.7714));
  min-width: 250px;
  display: grid;
  place-items: center;
  outline: none;
}
.carta-panel > * { grid-area: 1 / 1; }
.sobre-escena {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}
.sobre-svg {
  width: min(100%, 380px);
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 22px 34px rgba(0, 0, 0, 0.42));
  animation: sobreEntra 0.55s var(--ease) both;
}
@keyframes sobreEntra {
  from { opacity: 0; transform: translateY(26px) scale(0.92) rotate(-2deg); }
  to { opacity: 1; transform: none; }
}
.sobre-carta-svg { animation: saleCartaSvg 0.95s var(--ease) 1.05s both; }
@keyframes saleCartaSvg {
  0% { transform: translateY(0); }
  100% { transform: translateY(-74px); }
}
.sobre-solapa-svg {
  transform-box: view-box;
  transform-origin: 180px 74px;
  animation: abrirSolapaSvg 1s var(--ease) 0.45s both;
}
@keyframes abrirSolapaSvg {
  0% { transform: scaleY(1); opacity: 1; }
  50% { transform: scaleY(-0.42); opacity: 1; }
  78% { transform: scaleY(-0.42); opacity: 0; }
  100% { transform: scaleY(-0.42); opacity: 0; }
}
.sobre-sello-svg {
  transform-box: fill-box;
  transform-origin: center;
  animation: selloSobre 0.8s var(--ease) 0.35s both;
}
@keyframes selloSobre {
  0% { transform: scale(1); opacity: 1; }
  35% { transform: scale(1.14); opacity: 1; }
  100% { transform: translateY(-64px) scale(0.7) rotate(25deg); opacity: 0; }
}
.sobre-brillo {
  transform-box: fill-box;
  transform-origin: center;
  animation: destelloSobre 1.1s ease-in-out infinite alternate;
}
.sobre-brillo.b2 { animation-delay: 0.35s; }
.sobre-brillo.b3 { animation-delay: 0.7s; }
@keyframes destelloSobre {
  from { opacity: 0.15; transform: scale(0.5) rotate(0deg); }
  to { opacity: 1; transform: scale(1.1) rotate(25deg); }
}
.sobre-para {
  font-family: 'Mountains of Christmas', Georgia, serif;
  font-weight: 700;
  font-size: 25px;
  fill: #B3142B;
  pointer-events: none;
}
.sobre-texto {
  color: var(--crema);
  font: 700 1rem/1.3 'Nunito', system-ui, sans-serif;
  text-align: center;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
  animation: latirTexto 1.4s ease-in-out infinite alternate;
}
@keyframes latirTexto { from { opacity: 0.65; } to { opacity: 1; } }
.carta-contenido {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  opacity: 0;
  transform: translateY(18px) scale(0.94) rotate(-1.5deg);
  pointer-events: none;
  transition: opacity 0.5s var(--ease), transform 0.6s var(--ease);
}
.carta-contenido.visible {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}
.carta-lienzo {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 12px;
  box-shadow: 0 24px 54px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.12);
  background: #fbf3e4;
}
.carta-acciones {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  width: 100%;
}
.carta-acciones .boton { min-height: 44px; padding: 10px 20px; font-size: 0.95rem; }
.boton-cerrar {
  background: rgba(7, 18, 44, 0.65);
  color: var(--nieve);
  border-color: rgba(238, 245, 255, 0.55);
}
.boton-cerrar:hover { background: rgba(7, 18, 44, 0.9); transform: translateY(-1px); }
.boton-cerrar:active { transform: translateY(0) scale(0.985); }

/* Formulario: tarjeta para otra persona */
.tarjeta-form-panel {
  width: min(94vw, 540px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: clamp(20px, 4vw, 32px);
  border-radius: 26px;
  border: 4px solid #fffaf5;
  background: linear-gradient(180deg, #fdf6e6 0%, var(--crema) 55%, #f7ebd0 100%);
  color: var(--pino);
  box-shadow: 0 0 0 5px rgba(179, 20, 43, 0.92), 0 26px 60px rgba(0, 0, 0, 0.6), inset 0 0 0 2px rgba(217, 164, 65, 0.55);
  outline: none;
  animation: subir 0.35s var(--ease) both;
}
.tarjeta-form-panel :focus-visible { outline-color: var(--pino); }
.tarjeta-form-etiqueta {
  text-align: center;
  color: #b3142b;
}
.tarjeta-form-titulo {
  margin-top: 4px;
  text-align: center;
  font-size: clamp(2rem, 6vw, 2.7rem);
  line-height: 1.05;
  color: var(--caramelo);
  text-shadow: 0 2px 0 rgba(255, 255, 255, 0.65);
}
.tarjeta-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 16px;
}
.tarjeta-form-fila {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.tarjeta-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}
.tarjeta-campo > span,
.tarjeta-campo-titulo {
  font: 800 0.8rem/1 'Nunito', system-ui, sans-serif;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(20, 82, 58, 0.78);
}
.tarjeta-campo-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.tarjeta-campo input,
.tarjeta-campo textarea {
  width: 100%;
  min-height: 46px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1.5px solid rgba(20, 82, 58, 0.22);
  background: #fffdf7;
  color: #1c2b24;
  font: 400 1rem/1.35 'Nunito', system-ui, sans-serif;
  transition: border-color 0.25s var(--ease), box-shadow 0.25s var(--ease);
}
.tarjeta-campo textarea {
  resize: vertical;
  min-height: 96px;
  line-height: 1.45;
}
.tarjeta-campo input::placeholder,
.tarjeta-campo textarea::placeholder { color: rgba(20, 82, 58, 0.42); }
.tarjeta-campo input:hover,
.tarjeta-campo textarea:hover { border-color: rgba(20, 82, 58, 0.4); }
.tarjeta-campo input:focus,
.tarjeta-campo textarea:focus {
  outline: none;
  border-color: var(--pino);
  box-shadow: 0 0 0 4px rgba(20, 82, 58, 0.13);
}
.tarjeta-frases {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.frases-lista {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.frase-chip {
  padding: 7px 12px;
  border-radius: 999px;
  border: 1.5px solid rgba(20, 82, 58, 0.25);
  background: rgba(255, 253, 247, 0.82);
  color: var(--pino);
  font: 700 0.82rem/1.25 'Nunito', system-ui, sans-serif;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.25s var(--ease), border-color 0.25s var(--ease), transform 0.2s var(--ease), color 0.25s var(--ease);
}
.frase-chip:hover {
  background: #ffffff;
  border-color: rgba(20, 82, 58, 0.5);
  transform: translateY(-1px);
}
.frase-chip.activa {
  background: var(--pino);
  border-color: var(--pino);
  color: var(--crema);
}
.tarjeta-form-acciones {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 4px;
}
.tarjeta-form-acciones .boton { min-height: 46px; padding: 10px 22px; font-size: 0.95rem; }
.tarjeta-form-acciones .boton-principal {
  background: linear-gradient(180deg, #1a6646, var(--pino));
  color: var(--crema);
  box-shadow: 0 4px 12px rgba(20, 82, 58, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.tarjeta-form-acciones .boton-principal:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(20, 82, 58, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.tarjeta-form-panel .boton-cerrar {
  background: transparent;
  color: var(--pino);
  border-color: rgba(20, 82, 58, 0.3);
}
.tarjeta-form-panel .boton-cerrar:hover { background: rgba(20, 82, 58, 0.08); }

/* Responsive */
@media (max-width: 640px) {
  .mural-pie { flex-direction: column; align-items: stretch; }
  .compositor-firma { text-align: center; }
  .compositor-acciones { justify-content: stretch; }
  .compositor-acciones .boton { flex: 1 1 auto; }
}
@media (max-width: 440px) {
  .tarjeta-form-fila { grid-template-columns: 1fr; }
  .tarjeta-form-acciones { justify-content: stretch; }
  .tarjeta-form-acciones .boton { flex: 1 1 auto; }
}
@media (min-width: 640px) {
  .notas { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 28px 18px; padding-inline: 8px; }
}
@media (min-width: 1000px) {
  .notas { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }
}
@media (min-aspect-ratio: 7/4) {
  .inicio-fondo { background-size: cover; }
}
@media (max-width: 480px) {
  .inicio-fondo { background-size: auto 88%; }
  .pantalla-inicio { padding-top: clamp(18px, 5vh, 36px); }
  .inicio-contenido { max-width: 360px; }
  .pregunta { font-size: clamp(2.1rem, 10vw, 2.6rem); }
  .campo { padding-inline: 16px; font-size: 1rem; }
  .form-inicio .boton { padding-inline: 20px; }
  .guirnalda { padding: 0 22px; }
  .nieve-tablero { left: 24px; width: calc(100% - 48px); }
  .extra-contenido { border-radius: 22px; }
}
@media (max-width: 420px) {
  .pantalla-inicio, .hero { padding-inline: 12px; }
  .hero { padding-top: clamp(18px, 4vh, 32px); padding-bottom: 24px; gap: 14px; }
  .hero-acciones { gap: 10px; }
  .hero-acciones .boton { padding-inline: 18px; font-size: 0.96rem; }
  .tablero { padding: 12px; border-radius: 26px; }
  .tablero-fondo { padding: 14px; border-radius: 16px; }
  .mural-compositor textarea { min-height: 112px; }
  .carta-panel { width: min(94vw, 430px, calc((100dvh - 150px) * 0.7714)); }
}
@media (max-height: 700px) {
  .hero { padding-top: clamp(14px, 4vh, 28px); padding-bottom: 20px; gap: 12px; }
  .pantalla-inicio { padding-top: clamp(14px, 4vh, 28px); }
  .saludo-texto { gap: 6px; }
  .titulo-hero { font-size: clamp(3rem, 14vw, 5.4rem); }
  .nombre { font-size: clamp(2.4rem, 10.5vw, 4rem); }
}

/* Chat navideño */
.chat {
  position: fixed;
  right: max(14px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  z-index: 60;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  max-width: calc(100vw - 24px);
  pointer-events: none;
}
.chat > * { pointer-events: auto; }
.chat-boton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 10px 18px;
  border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, 0.4);
  background: linear-gradient(180deg, #c0172f, #941026);
  color: #fff7ea;
  font: 800 0.92rem/1 'Nunito', system-ui, sans-serif;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  cursor: pointer;
  transition: transform 0.2s var(--ease), filter 0.2s var(--ease), background 0.3s var(--ease);
}
.chat[data-personaje='jesus'] .chat-boton { background: linear-gradient(180deg, #1d6f4f, #114a34); }
.chat[data-personaje='reze'] .chat-boton { background: linear-gradient(180deg, #8e3fa8, #5f2475); }
.chat[data-personaje='catherine'] .chat-boton { background: linear-gradient(180deg, #3d6f8e, #234556); }
.chat[data-personaje='cien'] .chat-boton { background: linear-gradient(180deg, #d43a78, #96214f); }
.chat[data-personaje='tayama'] .chat-boton { background: linear-gradient(180deg, #a04a3c, #6a2620); }
.chat-boton-avatar {
  width: 28px;
  height: 28px;
  flex: none;
  display: block;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid rgba(255, 255, 255, 0.75);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
}
.chat-boton:hover { filter: brightness(1.08); transform: translateY(-1px); }
.chat-boton:active { transform: translateY(0) scale(0.98); }
.chat-panel {
  width: min(360px, calc(100vw - 24px));
  height: min(500px, calc(100dvh - 96px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid rgba(238, 245, 255, 0.2);
  background: linear-gradient(180deg, rgba(11, 27, 58, 0.96), rgba(6, 15, 36, 0.97));
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  color: var(--nieve);
  text-align: left;
  animation: subir 0.32s var(--ease) both;
}
.chat-panel[hidden] { display: none; }
.chat-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 14px 10px 16px;
}
.chat-identidad { display: flex; align-items: center; gap: 10px; min-width: 0; }
.chat-avatar {
  width: 40px;
  height: 40px;
  flex: none;
  overflow: hidden;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.55);
  background: radial-gradient(circle at 35% 30%, #e03a4f, #9c1126);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}
.chat-avatar img { width: 100%; height: 100%; display: block; object-fit: cover; }
.chat[data-personaje='jesus'] .chat-avatar { border-color: rgba(248, 220, 142, 0.8); background: radial-gradient(circle at 35% 30%, #f8dc8e, #b98a26); }
.chat[data-personaje='reze'] .chat-avatar { border-color: rgba(214, 150, 235, 0.85); background: radial-gradient(circle at 35% 30%, #a350bd, #5f2475); }
.chat[data-personaje='catherine'] .chat-avatar { border-color: rgba(160, 205, 230, 0.85); background: radial-gradient(circle at 35% 30%, #5d92b0, #234556); }
.chat[data-personaje='cien'] .chat-avatar { border-color: rgba(255, 170, 205, 0.85); background: radial-gradient(circle at 35% 30%, #e85a95, #96214f); }
.chat[data-personaje='tayama'] .chat-avatar { border-color: rgba(235, 170, 150, 0.85); background: radial-gradient(circle at 35% 30%, #b85a44, #5e241c); }
.chat-nombre { font: 700 1.35rem/1.1 'Mountains of Christmas', Georgia, serif; color: var(--crema); }
.chat-etiqueta {
  margin-top: 2px;
  font: 700 0.68rem/1.2 'Nunito', system-ui, sans-serif;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(238, 245, 255, 0.62);
}
.chat-cerrar {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(238, 245, 255, 0.2);
  background: rgba(238, 245, 255, 0.06);
  color: var(--nieve);
  cursor: pointer;
  transition: background 0.2s var(--ease);
}
.chat-cerrar:hover { background: rgba(238, 245, 255, 0.16); }
.chat-fichas {
  display: flex;
  gap: 4px;
  margin: 0 14px 10px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(238, 245, 255, 0.08);
  overflow-x: auto;
  scrollbar-width: none;
}
.chat-fichas::-webkit-scrollbar { display: none; }
.chat-ficha {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(238, 245, 255, 0.78);
  font: 700 0.8rem/1 'Nunito', system-ui, sans-serif;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.25s var(--ease), color 0.25s var(--ease);
}
.chat-ficha-avatar {
  width: 22px;
  height: 22px;
  flex: none;
  display: block;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(255, 255, 255, 0.45);
}
.chat-ficha-texto { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.chat-ficha[aria-pressed='true'] { background: var(--luz); color: #3d2a08; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.3); }
.chat-ficha[aria-pressed='true'] .chat-ficha-avatar { border-color: rgba(61, 42, 8, 0.35); }
.chat[data-personaje='jesus'] .chat-ficha[aria-pressed='true'] { background: #e9f5ea; color: #114a34; }
.chat[data-personaje='reze'] .chat-ficha[aria-pressed='true'] { background: #f1e2f7; color: #4c1d5e; }
.chat[data-personaje='catherine'] .chat-ficha[aria-pressed='true'] { background: #e2eef5; color: #1e3c4c; }
.chat[data-personaje='cien'] .chat-ficha[aria-pressed='true'] { background: #ffe1ec; color: #7c1c41; }
.chat[data-personaje='tayama'] .chat-ficha[aria-pressed='true'] { background: #f6e1da; color: #5a1f16; }
.chat-ficha:disabled { opacity: 0.55; cursor: default; }
.chat-mensajes {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px 14px 12px;
  overscroll-behavior: contain;
}
.chat-mensaje {
  max-width: 86%;
  padding: 10px 13px;
  border-radius: 16px;
  font-size: 0.95rem;
  line-height: 1.42;
  overflow-wrap: anywhere;
}
.chat-mensaje.es-bot {
  align-self: flex-start;
  background: var(--crema);
  color: #26332c;
  border-bottom-left-radius: 5px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
}
.chat-mensaje.es-usuario {
  align-self: flex-end;
  background: linear-gradient(180deg, #c0172f, #9c1126);
  color: #fff7ea;
  border-bottom-right-radius: 5px;
}
.chat[data-personaje='jesus'] .chat-mensaje.es-usuario { background: linear-gradient(180deg, #1d6f4f, #114a34); }
.chat[data-personaje='reze'] .chat-mensaje.es-usuario { background: linear-gradient(180deg, #8e3fa8, #5f2475); }
.chat[data-personaje='catherine'] .chat-mensaje.es-usuario { background: linear-gradient(180deg, #3d6f8e, #234556); }
.chat[data-personaje='cien'] .chat-mensaje.es-usuario { background: linear-gradient(180deg, #d43a78, #96214f); }
.chat[data-personaje='tayama'] .chat-mensaje.es-usuario { background: linear-gradient(180deg, #a04a3c, #6a2620); }
.chat-escribiendo { opacity: 0.8; font-style: italic; }
.chat-aviso {
  margin: 0 14px 8px;
  padding: 8px 11px;
  border-radius: 12px;
  background: rgba(179, 20, 43, 0.22);
  border: 1px solid rgba(255, 190, 190, 0.28);
  color: #ffd9d9;
  font-size: 0.83rem;
  line-height: 1.35;
}
.chat-form {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 8px;
  border-top: 1px solid rgba(238, 245, 255, 0.12);
  background: rgba(4, 10, 24, 0.4);
}
.chat-campo {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 9px 14px;
  border-radius: 999px;
  border: 1.5px solid rgba(238, 245, 255, 0.22);
  background: rgba(238, 245, 255, 0.08);
  color: var(--nieve);
  font: 400 0.95rem/1.3 'Nunito', system-ui, sans-serif;
}
.chat-campo::placeholder { color: rgba(238, 245, 255, 0.5); }
.chat-campo:focus { outline: none; border-color: var(--luz); box-shadow: 0 0 0 3px rgba(242, 193, 78, 0.22); }
.chat-campo:disabled { opacity: 0.6; }
.chat-enviar {
  flex: none;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 50%;
  border: 0;
  background: var(--luz);
  color: #3d2a08;
  cursor: pointer;
  transition: transform 0.2s var(--ease), filter 0.2s var(--ease);
}
.chat-enviar:hover:not(:disabled) { filter: brightness(1.07); transform: translateY(-1px); }
.chat-enviar:disabled { opacity: 0.45; cursor: default; }
.chat-nota {
  padding: 2px 14px 10px;
  font-size: 0.68rem;
  line-height: 1.2;
  text-align: center;
  color: rgba(238, 245, 255, 0.45);
  background: rgba(4, 10, 24, 0.4);
}
.chat-boton:focus-visible, .chat-cerrar:focus-visible, .chat-ficha:focus-visible, .chat-enviar:focus-visible, .chat-campo:focus-visible {
  outline: 2px solid var(--luz);
  outline-offset: 2px;
}

@media (min-width: 900px) {
  .extra-pesebre { align-items: flex-end; }
  .extra-pesebre .extra-contenido {
    width: min(58%, 500px);
    margin-right: clamp(16px, 3vw, 48px);
    background: rgba(6, 16, 36, 0.42);
    backdrop-filter: blur(6px);
  }
}

@media (max-width: 480px) {
  .chat-boton { width: 52px; padding: 0; }
  .chat-boton-avatar { width: 32px; height: 32px; }
  .chat-boton-texto { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .nieve { display: none; }
  .aurora span, .nubes span, .fugaz, .icono-baja, .inicio-fondo, .fondo-hero, .fondo-mural, .fondo-pesebre, .fondo-estrella, .fondo-cabana, .fondo-trineo { animation: none; }
  .fugaz { display: none; }
  .fondo-hero, .fondo-mural, .fondo-pesebre, .fondo-estrella, .fondo-cabana, .fondo-trineo { transition: none; }
  .chat-panel, .chat-boton, .chat-ficha, .chat-enviar, .chat-cerrar { transition: none; animation: none; }
  .chat-boton:hover, .chat-boton:active, .chat-enviar:hover:not(:disabled) { transform: none; }
  .inicio-contenido > *, .hero > * { animation: none; }
  .guirnalda, .mural-barra, .tablero { opacity: 1; transform: none; transition: none; }
  .mural-descarga, .boton-descargar-mural svg { animation: none; }
  .extra-contenido { opacity: 1; transform: none; transition: none; }
  .guirnalda span { animation: none; }
  .nota.nueva { animation: none; }
  .boton, .nota, .carta-contenido { transition: none; }
  .boton:hover, .boton:active, .nota:hover, .boton-descargar-mural:hover:not(:disabled), .boton-descargar-mural:active:not(:disabled) { transform: none; }
  .carta-modal, .tarjeta-form-panel, .sobre-svg, .sobre-carta-svg, .sobre-solapa-svg, .sobre-sello-svg, .sobre-brillo, .sobre-texto { animation: none; }
  .frase-chip { transition: none; }
  .frase-chip:hover { transform: none; }
  .sobre-escena { display: none; }
  .carta-contenido { opacity: 1; transform: none; }
  .compositor-hoja, .escritura, .trazo, .pluma, .compositor-sello { animation: none; }
  .mural-compositor.sellando .compositor-hoja { opacity: 1; transform: none; }
}
`;
