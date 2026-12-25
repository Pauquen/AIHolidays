# FRONTEND.md: cómo construirlo bien

## Estructura
Todo en `src/App.tsx` (componentes + CSS), para explicarlo fácil:
`App`, `Cielo`, `Arbol`, `Bienvenida`, `Saludo`, `Tarjeta`, `Mural`, `Nota`.
Vaciar `src/index.css` para que los estilos de Vite no interfieran.

## Estado
`useState` para nombre, pantalla (`'inicio' | 'saludo' | 'mural'`) y mensajes. Sin router ni librerías de estado.

## Responsive
- Diseñar primero para 360 px; usar `clamp()`, `min()` y grid `auto-fill`.
- Altura con `100dvh`. Nada de scroll horizontal.

## Animación
- Animar solo `transform` y `opacity`.
- Unos 50 copos en celular. Posiciones fijas, sin `Math.random()` durante el render.

## Tarjeta (canvas)
- Esperar `document.fonts.ready` antes de dibujar, o sale con otra fuente.
- Una sola función dibuja la vista previa y la descarga.
- Usar `toBlob` y probar en Android y iPhone.

## Mural
- Estados claros: cargando, vacío, error y enviando.
- Consultar cada 15 s y limpiar el intervalo al salir.
- React ya escapa el texto: nunca usar `dangerouslySetInnerHTML`.
- Supabase: RLS activado, solo leer e insertar. Nunca la clave secreta.
- Los límites se validan también en la base de datos.

## Accesibilidad
- Cada campo con su etiqueta, foco visible y contraste suficiente.
- Adornos con `aria-hidden`.
- Respetar `prefers-reduced-motion`.

## Antes de publicar
`npm run lint`, `npm run build` y prueba en un celular real.
