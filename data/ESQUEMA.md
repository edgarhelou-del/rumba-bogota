# Esquema de datos — Rumba Bogotá

Guía pública (en español) de bares de **salsa** y **música folclórica colombiana** en Bogotá.
Sitio estático en GitHub Pages: el front end lee dos archivos JSON. No hay servidor.

## Géneros permitidos (`generos`, `genero`)

| clave       | etiqueta en pantalla                         |
|-------------|----------------------------------------------|
| `salsa`     | Salsa (incluye salsa brava, son, timba, boogaloo) |
| `currulao`  | Currulao y Pacífico (marimba, chirimía)      |
| `andina`    | Andina colombiana (bambuco, pasillo, carranga) |
| `cumbia`    | Cumbia                                       |
| `caribe`    | Folclor caribe (porro, fandango, bullerengue, chandé, champeta, vallenato tradicional, gaitas) |

## `data/bares.json` — catálogo estable

Un arreglo de objetos:

```json
{
  "id": "slug-unico-del-bar",
  "nombre": "Nombre del bar",
  "tipo": "bar | escenario",
  "generos": ["salsa"],
  "descripcion": "1–2 frases propias: por qué vale la pena (ambiente, tipo de público, si es para bailar o escuchar).",
  "barrio": "Chapinero",
  "zona": "Chapinero | Centro | Teusaquillo | Usaquén | Norte | Sur | Occidente",
  "direccion": "Cra 7 # 45-10",
  "horario": "Jue–Sáb 8 p. m.–3 a. m.",
  "programacion_fija": [
    { "dia": "jueves", "descripcion": "Salsa brava con DJ" }
  ],
  "cover": "Cover $20.000 vie–sáb | Sin cover | null si no se sabe",
  "instagram": "https://www.instagram.com/usuario/ | null",
  "web": "https://... | null",
  "facebook": "https://... | null",
  "mapa": "https://www.google.com/maps/search/?api=1&query=Nombre+Bar+Bogota",
  "fuentes": ["https://url-donde-se-verifico"],
  "verificado": "2026-12-07"
}
```

`tipo`: "bar" para bares y discotecas; "escenario" para teatros, auditorios, centros culturales y
salas de concierto que programan estos géneros con fecha (Teatro Colón, Teatro Mayor, León de Greiff, etc.).

Reglas: `dia` siempre en minúscula y sin tilde salvo "miércoles" y "sábado" (usar exactamente:
`lunes, martes, miércoles, jueves, viernes, sábado, domingo`). Campos desconocidos = `null`, nunca inventados.

## `data/eventos.json` — programación (se actualiza a diario)

```json
{
  "actualizado": "2026-12-07T10:00:00-05:00",
  "eventos": [
    {
      "id": "bar-id-2026-12-12-titulo-corto",
      "bar_id": "slug-unico-del-bar",
      "fecha": "2026-12-12",
      "hora": "21:00 | null",
      "titulo": "Noche de salsa brava",
      "artista": "Orquesta X | null",
      "genero": "salsa",
      "precio": "$30.000 | Entrada libre | null",
      "fuente": "https://url-de-la-publicacion"
    }
  ]
}
```

Reglas: solo eventos con fecha concreta y fuente verificable. Se guardan eventos desde hoy
hasta 30 días adelante; los pasados se borran al actualizar. `bar_id` debe existir en `bares.json`.
