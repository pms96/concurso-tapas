# Concurso de tapas

Votación en directo desde el móvil, con la mesa y el podio en 3D. Funciones de Node en Vercel, Postgres en Neon y acceso con Google. Sin framework ni paso de compilación.

## Publicarla

**1. Subir a Vercel.** Desde esta carpeta:

```bash
npm install
npx vercel --prod
```

Apunta la dirección que te da, por ejemplo `https://mis-tapas.vercel.app`.

**2. Crear la base de datos.** En el proyecto de Vercel, abre Storage y añade **Neon**. Elige Fráncfort, que es la región de las funciones (`vercel.json`). La integración crea `DATABASE_URL`. Las tablas se crean solas en la primera visita.

**3. Activar Google.** En [Google Cloud Console](https://console.cloud.google.com/):

- Crea un proyecto y configura la pantalla de consentimiento como **externa**.
- Crea un ID de cliente de OAuth de tipo **aplicación web**.
- En «URI de redireccionamiento autorizados» pon tu dirección seguida de `/api/google`, por ejemplo `https://mis-tapas.vercel.app/api/google`. Tiene que coincidir exactamente.
- **Publica la app** (pásala a producción). En modo de prueba solo entran los correos que añadas a mano.

**4. Guardar las claves y volver a desplegar.**

```bash
npx vercel env add GOOGLE_CLIENT_ID production
npx vercel env add GOOGLE_CLIENT_SECRET production
npx vercel --prod
```

Usa siempre la dirección de producción. Google rechaza las de vista previa porque no están autorizadas.

> Si faltan las claves de Google, la app deja entrar solo con el nombre. Es útil para probar, pero no la uses así en la cena.

## Probarla en local

Copia `.env.example` como `.env.local`, rellena `DATABASE_URL` y ejecuta `npm run dev`. Para probar Google en local, autoriza también `http://localhost:3000/api/google`.

## La noche del concurso

1. Entra con Google, crea el concurso y pon el máximo de personas.
2. Envía la invitación por WhatsApp o enseña el QR.
3. Acepta a cada persona una sola vez.
4. Abre la votación. Nadie ve las notas, tampoco tú.
5. Ciérrala y revela el podio desde tu móvil.

## Reglas que aplica el servidor

- Una cuenta de Google participa una sola vez en cada concurso, y nadie vota sin que lo acepten.
- El máximo no se puede superar, ni votar la tapa propia, ni votar fuera de plazo.
- Las notas no salen del servidor hasta que se revelan.
- Después de revelar un puesto no se puede reabrir la votación. Con la votación cerrada no se puede quitar a nadie.

Sabor cuenta doble. Gana la nota media más alta y, si hay empate, la de más sabor.

Quien tenga acceso a la base de datos puede consultar los votos.

## Archivos

- `api/index.js`: concurso, votos y resultados
- `api/google.js`: acceso con Google
- `lib/`: base de datos y sesiones
- `public/app.js`: pantallas
- `public/escena.js`: escena 3D
- `dev.js`: servidor local

Incluye [three.js](https://threejs.org) y [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), ambos con licencia MIT.
