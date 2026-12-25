# DESIGN.md: "Nochebuena nevada"

## Concepto
Una plaza de noche, nevando. El árbol es la luz principal y el mural es un tablero hecho de bastones de caramelo.
Lo memorable: **el árbol que se enciende cuando escribes tu nombre**. Todo lo demás, tranquilo.

## Colores
| Token | Hex | Uso |
|---|---|---|
| --noche | #0B1B3A | cielo, arriba |
| --horizonte | #27497A | cielo, abajo |
| --nieve | #EEF5FF | suelo y texto sobre noche |
| --caramelo | #B3142B | bastones, notas, acentos |
| --pino | #14523A | árbol, botones del mural |
| --crema | #FBF1DA | fondo del tablero |
| --luz | #F2C14E | estrella, título, botón principal |

## Tipografía (Google Fonts)
- **Mountains of Christmas 700:** solo títulos grandes y el nombre.
- **Nunito 400/700:** textos, botones y mensajes (16 px como mínimo).
- Escala: 16, 20, 28, 40 y título `clamp(3rem, 12vw, 6rem)`.

## Composición
```
Bienvenida / saludo          Mural
   ¡Feliz Navidad!        ╔═ bastones ═══════╗
        Paulo             ║ Mural de deseos  ║
        árbol             ║ [ escribe ]      ║
  [Descargar] [Mural]     ║ nota  nota  nota ║
~~~~~~~ nieve ~~~~~~~     ╚══════════════════╝
```
- Saludo centrado y sin caja: el texto va directo sobre el cielo.
- Árbol al centro, apoyado en la nieve, no escondido en una esquina.
- En el mural el árbol queda detrás, tenue.

## Piezas
- **Fondo:** 3 capas (estrellas fijas, colinas de nieve, copos cayendo).
- **Árbol:** SVG con ramas en 3 tonos de verde, guirnalda, esferas y estrella con halo.
- **Marco:** franjas diagonales rojo y blanco, esquinas redondeadas, nieve acumulada arriba.
- **Notas:** etiquetas de regalo con agujero y cordel, en crema, rojo o pino, giradas máximo 2 grados.
- **Botones:** píldora, alto mínimo 48 px. Principal en --luz, secundario con borde --nieve.

## Movimiento
- Nieve suave y continua.
- Al entrar: las luces se encienden de abajo hacia arriba (1,5 s) y luego la estrella.
- Al colgar un mensaje: la nota cae y se balancea una vez.
- Con `prefers-reduced-motion`: sin nieve cayendo ni balanceos.

## Evitar
Emojis como decoración, todo dentro de cajas iguales, sombras por todos lados y más de dos fuentes.
