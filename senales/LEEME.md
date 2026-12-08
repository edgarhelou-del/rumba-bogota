# Señales y candidatos

`candidatos.json` es la libreta del agente **explorador**: lugares y eventos detectados en redes, prensa,
buscadores o reportes de usuarios que aún no están (o no estaban) en la guía. El sitio no lee este archivo.

```json
{
  "id": "slug",
  "clase": "lugar | evento",
  "nombre": "Matik-Matik",
  "hipotesis": "Bar en Chapinero con música colombiana y latinoamericana en vivo",
  "generos_probables": ["cumbia", "caribe"],
  "senales": [{ "url": "https://...", "plataforma": "instagram|tiktok|facebook|prensa|maps|usuario|otro", "fecha": "2026-11-20", "nota": "qué dice" }],
  "evidencia": ["https://url-oficial-o-segunda-fuente"],
  "confianza": "baja | media | alta",
  "estado": "pendiente | confirmado | integrado | descartado",
  "detectado": "2026-12-08",
  "revisado": "2026-12-08",
  "motivo": "por qué se descartó o qué falta"
}
```

Flujo: explorador (pendiente → confirmado) → backend (confirmado → integrado) → base-datos valida → director publica.

## Reportes directos (`reportes.json`)

Sugerencias que llegan del dueño o de usuarios (issues con la etiqueta "sugerencia" o mensajes directos).
Regla: un reporte del dueño es evidencia suficiente para publicar; se intenta verificar igual y se anota
el resultado. Un reporte de un usuario anónimo es una señal: pasa por el explorador como cualquier candidato.
Los eventos publicados por reporte usan como `fuente` la URL de este archivo en GitHub, y el sitio muestra
"Reportado por la comunidad".
