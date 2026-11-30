# AYLLU

**Criamos juntos, aunque estemos lejos.**

AYLLU es una plataforma de acompañamiento en la crianza para abuelos y abuelas que cuidan a sus nietos mientras los padres trabajan en otra región del Perú. Permite registrar lo que pasa con el menor (también por voz), que el padre o la madre responda en su propio horario y que los acuerdos de la familia queden por escrito.

Proyecto final del curso **HCI for UX Design (1ASI0784)**, Universidad Peruana de Ciencias Aplicadas, ciclo 2026-20.

- **Sitio publicado:** https://shebuko123-blip.github.io/ayllu/
- **Prototipo en Figma:** [agregar enlace]

## Equipo

| Integrante | Código | Carrera |
|---|---|---|
| Aquije Guerra, Jessica Pierina | u202516772 | Ing. de Sistemas de Información |
| Flores Retamozo, Ammy Estrella | u202510390 | Ing. de Sistemas de Información |
| Lopez Grandez, Sebastián Rodrigo | u202517556 | Ing. de Sistemas de Información |

## Estructura

```
assets/   imágenes, íconos, fuentes y videos
css/      styles.css (tokens de diseño arriba del todo)
js/       main.js (rutas, estado y preferencias)
pages/    index.html (landing) y app.html (demo funcional)
```

Tecnologías: HTML, CSS y JavaScript, sin frameworks ni servidor. Los datos de la demo se guardan en el navegador (`localStorage`).

## Cómo probar la demo

La demo trae precargada a la **familia Collantes**: Rosa (abuela), Jorge (papá, trabaja lejos), Ana (familiar de apoyo) y Mía (8 años). No hace falta crear una cuenta.

1. Abra la landing y pulse **Probar AYLLU**. Entrará como Rosa.
2. Para cambiar de persona, abra el menú con su nombre (arriba a la derecha) y elija otra en **Ver como**.
3. Para ver la "conexión" entre los dos, abra AYLLU en **dos pestañas**: Rosa en una y Jorge en la otra (cada pestaña recuerda su propia persona). Lo que Rosa registre o Jorge responda aparece en la otra pestaña sin recargar.
4. Para empezar de cero, use **Restaurar familia de ejemplo** en el menú de la persona.

Para crear un espacio propio, use **Crear mi espacio familiar** en la landing.

## Navegadores

- Funciona en Chrome, Edge, Firefox y Safari, en escritorio y en el celular.
- **Notas de voz:** grabar funciona en todos los navegadores actuales; el micrófono solo se activa en HTTPS o `localhost`.
- **Pasar la voz a texto** (transcripción) solo funciona en **Chrome y Edge**. En otros navegadores la nota se guarda igual y se ofrece escribirla.
- **Escuchar en voz alta** usa la voz en español del sistema; si el equipo no tiene una, el navegador usa la que tenga disponible.

## Cómo verlo en local

Abra la carpeta con un servidor local (por ejemplo, la extensión Live Server de VS Code). El micrófono de las notas de voz solo funciona en `localhost` o HTTPS, no al abrir el archivo con doble clic.

## Créditos de imágenes

Fotografías de [Unsplash](https://unsplash.com), usadas bajo la [Licencia de Unsplash](https://unsplash.com/license):

- `hero-abuela-nieta.jpg`: [Abuela abrazando a una niña](https://unsplash.com/photos/elderly-woman-hugging-young-child-L4nwL3195U0)
- `abuela-nieta-mesa.jpg`: [Niña y abuela en la terraza](https://unsplash.com/photos/child-and-elderly-woman-on-porch-s1SEWSKsuXM), de Rachel Spina
- `abuelo-tareas.jpg`: [Abuelo ayudando con la tarea](https://unsplash.com/photos/grandfather-helps-grandson-with-homework-at-table-lGGuf8LSxa4), de Vitaly Gariev
- `rosa.jpg`: [Señora mayor sonriendo](https://unsplash.com/photos/an-older-woman-smiles-at-the-camera-yp8R_PT0wHU)
- `jorge.jpg`: [Hombre en videollamada desde casa](https://unsplash.com/photos/portrait-of-young-business-man-on-a-work-video-call-while-staying-at-home-home-office-new-normal-lifestyle-hpy1F_81BDQ)
- `abuelo-tablet.jpg`: [Señor mayor usando una tablet](https://unsplash.com/photos/elderly-man-with-headphones-uses-a-tablet-on-couch-XBZudTgyh44)

Las personas de las fotos no son participantes de la investigación. Los nombres usados en la demo (Rosa, Jorge, Mía, Ana) son ficticios.
