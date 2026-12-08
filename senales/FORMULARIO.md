# Sugerencias del formulario (revisión cada hora)

Los visitantes envían sugerencias desde el botón "¿Falta algo?" del sitio, que incrusta el Formulario de Google
"Rumba Bogotá – Sugerencias" del dueño. Las respuestas caen en la hoja de cálculo:

- Hoja: "Rumba Bogotá – Sugerencias (respuestas)", id `1U4uObnNx0i5rNFx8vtyT9gPz3E-rUGdINcfMOk8sO20`
  (leer con el conector de Google Drive: read_file_content con ese fileId).
- Columnas: Marca temporal | Tipo | Nombre | Géneros | Fecha y hora | Lugar o barrio | Enlace | Comentario.

## Procedimiento de cada revisión
1. Lee la hoja y `senales/formulario_estado.json`. Toma solo las filas con marca temporal posterior a
   `ultima_marca_procesada`. Si no hay filas nuevas, termina sin commit y sin notificar.
2. Descarta spam o filas vacías (sin nombre). Cada fila válida es una **señal de usuario**: regístrala en
   `senales/candidatos.json` (plataforma "usuario", con la fila resumida en "nota") y pásala al agente
   **explorador** para verificarla con las reglas de su definición (fuente oficial o dos fuentes independientes).
   El enlace que mande el usuario cuenta como una señal fuerte si es la cuenta o publicación del propio lugar.
3. Lo confirmado pasa al **backend** (integra en data/), **base-datos** valida (`python3 scripts/validar.py --arreglar`)
   y el **director** publica con el mensaje "Sugerencias AAAA-MM-DD HH:MM".
4. Actualiza `ultima_marca_procesada` con la última marca revisada (aunque nada se haya confirmado) y haz commit.
5. Notifica solo si algo entró a la guía.
