# AIholidays: la idea

Una web festiva para entrar, ver un saludo con tu nombre, llevarte una tarjeta y dejar un deseo que todos puedan leer.

## Para quién
Amigos y familia que abren un enlace, casi siempre desde el celular. Debe entenderse sin explicaciones.

## Recorrido
1. **Bienvenida:** noche nevada, árbol con luces y "¿Cómo te llamas?".
2. **Saludo:** el árbol se enciende y aparece "¡Feliz Navidad, {nombre}!".
3. **Tarjeta:** vista previa y botón para descargarla en PNG (1080 x 1350).
4. **Mural:** tablero enmarcado con bastones de caramelo donde todos cuelgan mensajes.

## Reglas
- Hasta el 26 de diciembre saluda por Navidad; desde el 27, por Año Nuevo (del año que entra).
- Nombre: máximo 30 caracteres. Mensaje: máximo 200.
- Sin login. El dueño borra mensajes ofensivos desde Supabase.

## Tecnología
React + TypeScript + Vite, Supabase por `fetch` y Vercel. Sin librerías extra.

## Lista para publicar cuando
- Se ve bien en un celular de 360 px.
- La tarjeta descargada coincide con la vista previa.
- Un mensaje enviado desde un celular aparece en otro.

## Fuera de alcance (por ahora)
Cuentas, fotos, reacciones y chat.
