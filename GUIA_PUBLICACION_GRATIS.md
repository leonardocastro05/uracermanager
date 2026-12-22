# Guía de Publicación Gratuita (0 €) — uRacer Manager

Tu juego ya es una **aplicación web progresiva (PWA)** optimizada para **PC y móvil en horizontal**. Aquí tienes las 3 formas gratuitas de publicarlo y compartirlo sin pagar tiendas ni perder **Stripe**.

---

## Opción 1 · Jugar directo en el navegador e instalar como App (0 € — Recomendada)

No necesitas ninguna tienda ni archivo de descarga:

1. Publica tu app con una URL **HTTPS** (por ejemplo, el enlace público de tu despliegue).
2. Comparte ese enlace directamente con los jugadores.
3. En **PC**: se juega al instante a pantalla completa.
4. En **Android (Chrome/Edge)**: pueden pulsar el botón **Instalar App** en la cabecera o en **Ajustes** para añadir *uRacer* a su pantalla de inicio en horizontal fija.
5. En **iPhone / iPad (Safari)**: al pulsar **Instalar App** verán la guía rápida (*Compartir → Añadir a pantalla de inicio*).

Ventaja clave: **cada parche que subes llega al instante a todos** y conservas **Stripe** al 100 % sin comisiones de Google Play.

---

## Opción 2 · Publicar gratis en itch.io (0 €)

**itch.io** es gratuito y tiene mucha comunidad de juegos indie:

1. Crea una cuenta gratuita en `https://itch.io`.
2. Ve a **Dashboard → Upload new project**.
3. Rellena título (`uRacer Manager`), descripción corta y sube capturas horizontales (16:9).
4. En **Kind of project**, puedes elegir:
   - **External URL / Web**: enlazar directamente a tu URL HTTPS (ideal porque tu backend, WebSockets y MongoDB siguen activos en tu servidor), **o**
   - Subir un archivo **`.apk` descargable** (mira la Opción 3) en la misma página para que los usuarios de Android lo bajen si prefieren instalarlo.
5. Guarda y cambia visibilidad a **Public**.

---

## Opción 3 · Generar un archivo `.apk` descargable gratis (0 €)

Si algún jugador de Android prefiere instalar un **`.apk`** directamente sin usar Chrome:

1. Entra en `https://www.pwabuilder.com` (herramienta gratuita de Microsoft).
2. Pega la URL pública **HTTPS** de tu juego y pulsa **Start**.
3. Verifica que detecta correctamente el manifiesto PWA, los iconos (`192x192`, `512x512`, `maskable`) y el *service worker*.
4. Pulsa **Package for stores → Android → Generate Package** (puedes elegir el modo **APK directo** o **Trusted Web Activity**).
5. Descarga el `.zip`: dentro tendrás el archivo **`.apk`** y un archivo `assetlinks.json` con la huella **SHA-256** de tu firma.
6. *(Opcional para quitar la barra de navegador en el APK)*: añade en las variables de entorno de tu servidor:
   - `ANDROID_PACKAGE_NAME=com.uracer.manager` (el package ID que hayas elegido en PWABuilder)
   - `ANDROID_SHA256_FINGERPRINTS=AA:BB:CC:...` (la huella SHA-256 del `.zip`)
   El servidor ya expone automáticamente `/.well-known/assetlinks.json`.
7. Sube el `.apk` a **itch.io** o compártelo por descarga directa. Al instalarlo en Android, solo pedirá confirmar *"Instalar apps desconocidas"* (normal en cualquier APK fuera de Play Store).

> Nota de seguridad: guarda siempre tu archivo `.keystore` de firma en un lugar privado y nunca lo subas a repositorios públicos.

---

## Futuro opcional · Google Play Store (25 USD pago único)

Cuando el juego crezca y decidas dar el salto a Google Play Store:
- Reutilizarás el mismo proyecto de **PWABuilder** generando el paquete **`.aab`**.
- Pegarás la huella **SHA-256** de Play App Signing en `ANDROID_SHA256_FINGERPRINTS`.
- Solo en ese momento haría falta sustituir Stripe por **Google Play Billing** dentro de la app Android para funciones digitales desbloqueables como *Diseña tu historia*.
