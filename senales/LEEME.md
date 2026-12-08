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
