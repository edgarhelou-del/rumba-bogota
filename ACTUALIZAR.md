# Procedimiento de actualización diaria — Rumba Bogotá

Este documento es para la sesión automática que corre **todos los días a las 10 a. m. (hora de Bogotá)**.
Esa sesión no tiene memoria de días anteriores: todo lo que necesita está aquí, en `data/ESQUEMA.md`
y en los propios archivos de datos. Síguelo en orden.

## Objetivo

Dejar `data/eventos.json` con la programación real de los bares de la guía **desde hoy hasta 30 días
adelante**, sin eventos pasados, sin duplicados y sin nada inventado; validar; hacer commit y push a `main`.

## Qué puedes tocar y qué no

- **Sí:** `data/eventos.json` (a diario) y `data/bares.json` (solo campo `verificado` y datos
  comprobados, en la revisión de los lunes o si encuentras un dato claramente desactualizado con fuente).
- **No:** el front end (`index.html`, `assets/`, CSS, JS), `scripts/`, `data/ESQUEMA.md`, este archivo
  ni el `README.md`.
- **Nunca borres un bar** de `bares.json`. Si parece cerrado, déjalo y explícalo en el mensaje del commit.

## Pasos

### 1. Preparar

1. Mira la fecha de hoy en Bogotá: `TZ=America/Bogota date +%F` (llámala HOY). El día de la semana:
   `TZ=America/Bogota date +%A`.
2. Trae lo último del repositorio: `git pull --ff-only origin main`.
3. Lee `data/ESQUEMA.md` completo (campos, géneros permitidos, formato de fechas y horas).
4. Lee `data/bares.json` (los `id`, nombres, redes, web, `programacion_fija`) y `data/eventos.json`
   (qué eventos ya hay, para no duplicarlos).
5. Corre `python3 scripts/validar.py --arreglar` para borrar de una vez los eventos pasados y ver el
   estado de partida.

### 2. Buscar programación (HOY a HOY + 30 días)

Usa **WebSearch** para encontrar y **WebFetch** para leer las páginas. Dos frentes:

**a) Por bar.** Para cada bar de `bares.json`:
- Abre su `web` y su `facebook` si existen (sección de eventos o publicaciones recientes).
- Busca en la web: `"<nombre del bar>" Bogotá` junto con `programación`, `agenda`, `este fin de semana`,
  `en vivo`, o el nombre del mes actual.
- Revisa si aparece en ticketeras (ver lista abajo).
- Su `programacion_fija` (p. ej. "jueves de salsa brava") **no** es un evento: no la conviertas en
  eventos fechados a menos que una publicación concreta confirme esa fecha.

**b) Búsquedas generales**, para encontrar eventos en bares de la lista que no salieron en el paso anterior:
- `salsa Bogotá hoy`, `salsa en vivo Bogotá este fin de semana`, `concierto salsa Bogotá <mes> <año>`
- `currulao Bogotá`, `marimba Bogotá en vivo`, `música andina colombiana Bogotá`, `bambuco pasillo Bogotá concierto`,
  `cumbia en vivo Bogotá`, `bullerengue Bogotá`, `gaitas Bogotá`, `champeta Bogotá`, `carranga Bogotá`
- Agendas culturales: Idartes y la agenda cultural de Bogotá, Agenda Cultural de la Biblioteca Luis Ángel
  Arango / Banco de la República, Cartel Urbano, El Tiempo y El Espectador (secciones de planes /
  "qué hacer en Bogotá este fin de semana"), Shock, Vice Colombia, Bogotá.gov.co.
- Boletería: TuBoleta, Eticket, Ticketmaster Colombia, Passline, Ticketplus, Eventbrite, Joinnus.
- Eventos públicos de Facebook (`site:facebook.com/events salsa Bogotá`).

Si un evento es en un lugar que **no** está en `bares.json`, no lo agregues (el `bar_id` debe existir).
Puedes mencionarlo en el cuerpo del commit como "posible bar nuevo para revisar".

### 3. Agregar eventos

Agrega un evento solo si cumple **todo** esto:
- Tiene **fecha concreta** entre HOY y HOY + 30 días.
- Tienes una **URL verificable** (`fuente`, con `https://`) que leíste y que dice ese evento, en ese bar y
  en esa fecha. Si la publicación no dice el año, dedúcelo solo si es inequívoco (fecha de publicación reciente).
- No está ya en `eventos.json` (mismo bar, misma fecha, título equivalente).

Formato (ver `ESQUEMA.md`):
- `id`: `<bar_id>-<AAAA-MM-DD>-<titulo-corto-en-slug>` (minúsculas, números y guiones; sin tildes ni ñ).
- `hora`: `HH:MM` en 24 h (9 p. m. → `21:00`), o `null` si la fuente no la dice.
- `genero`: una sola clave permitida (`salsa`, `currulao`, `andina`, `cumbia`, `caribe`).
- `artista`, `precio`: lo que diga la fuente, o `null`. Precio con formato `$30.000` o `Entrada libre`.
- `titulo`: corto y en español, en tus palabras; no copies textos largos de la fuente.

**Nunca inventes** eventos, horas, precios ni artistas. Ante la duda, no lo agregues. Si dos fuentes se
contradicen, usa la más oficial (la del bar o la ticketera) y si no es claro, no lo agregues.

### 4. Actualizar la fecha

Pon en `eventos.json` el campo `"actualizado"` con la hora actual de Bogotá, en ISO con zona:
`TZ=America/Bogota date +%Y-%m-%dT%H:%M:%S-05:00` (por ejemplo `2026-12-07T10:14:00-05:00`).

### 5. Validar

```
python3 scripts/validar.py --arreglar
```

El script borra pasados, lejanos (> 30 días) y duplicados, ordena y normaliza. Si termina con
`RESULTADO: N error(es)`, corrige lo que indica en los JSON y vuelve a correrlo **hasta que diga
`RESULTADO: todo bien.`** (código de salida 0). No hagas commit con errores. Los "Avisos" no bloquean,
pero revísalos.

### 6. Commit y push

```
git add data/eventos.json data/bares.json
git commit -m "Actualización diaria AAAA-MM-DD"
git push origin main
```

- Usa la fecha de HOY en el mensaje.
- En el cuerpo del commit (opcional pero recomendado): cuántos eventos agregaste, bares que parecen
  cerrados (con la URL que lo sugiere), posibles bares nuevos para revisar.
- Si el push falla porque hay cambios remotos: `git pull --rebase origin main`, vuelve a validar y empuja otra vez.

## Si no encuentras nada nuevo

Es normal. Igual: borra los pasados (paso 5), actualiza `"actualizado"` (paso 4), valida y haz el
commit con el mismo mensaje `Actualización diaria AAAA-MM-DD`. Así el sitio muestra que la guía está al día.

## Los lunes: revisión de bares

Además de lo anterior, cada **lunes**:
1. Para cada bar, comprueba que siga abierto: actividad reciente (últimas semanas) en su web, Facebook,
   Google Maps o notas de prensa; busca `"<nombre>" Bogotá cerró` o `cierre definitivo`.
2. Si hay evidencia de que sigue activo, pon `"verificado"` con la fecha de HOY. Si encuentras un dato
   cambiado (dirección, horario, cover, programación fija) **con fuente**, corrígelo y agrega esa URL a `fuentes`.
3. Si parece cerrado o no hay señales de vida, **no lo borres** ni cambies `verificado`; anótalo en el
   cuerpo del commit (`Posible cierre: <id> — <url o motivo>`).
4. Incluye `data/bares.json` en el commit del día.

## Límites

- No uses `curl`, `wget` ni otros trucos para saltarte sitios que bloquean el acceso; si WebFetch no
  puede leer una página, sigue con otras fuentes.
- Instagram normalmente no se puede leer; no insistas. Úsalo solo si un resultado de búsqueda muestra
  el texto de la publicación con fecha clara, y en ese caso pon como `fuente` la URL de la publicación.
- No inicies sesión en ningún sitio ni llenes formularios.
- No toques el front end ni los scripts. Si el script de validación parece tener un error, no lo
  modifiques: anótalo en el cuerpo del commit.
- Respeta los derechos de autor: descripciones y títulos en tus palabras, sin copiar textos largos.

## Fuentes que mejor han funcionado (probadas el 2026-12-07)

1. Salsavida — https://www.salsavida.com/guides/colombia/bogota/socials/ y https://www.salsavida.com/guides/colombia/calendar/ (fichas por evento con fecha, hora y precio; cubre unas dos semanas).
2. bogota.gov.co, secciones "qué hacer / cultura" y "planes gratis": conciertos de Idartes (Noches Pilona, Gaitán al Aire, Tortazos), publicados con 1–2 semanas de anticipación.
3. galeriacafelibro.com.co para sus orquestas.
4. Eventario.co (rendimiento bajo).

No se dejan leer: las2orillas.co ni las webs propias de varios bares. Música andina tiene pocas fuentes: buscarla activamente cada lunes.

## Barrido obligatorio de conciertos (agregado el 2026-12-07)

Lección: el concierto de Grupo Bahía en el Teatro Colón (10 dic 2026) no entró porque solo se buscaba
programación de los bares del catálogo. Los grandes conciertos de estos géneros ocurren en teatros y
auditorios. Cada día, además de revisar los bares, haz estos tres barridos:

1. **Por escenario.** Revisa la agenda de los escenarios que programan músicas tradicionales y salsa:
   Teatro Colón / Centro Nacional de las Artes (Sala Teatro, Sala Fanny Mikey), Teatro Mayor Julio Mario
   Santo Domingo, Teatro Jorge Eliécer Gaitán, Auditorio León de Greiff, La Media Torta, Teatro El Ensueño,
   Teatro Cafam, Teatro Colsubsidio, Teatro Libre, Biblioteca Luis Ángel Arango (sala de conciertos),
   Movistar Arena, Royal Center, Ágora Bogotá, Teatro Astor Plaza, Teatro Municipal / Idartes.
2. **Por boletería y agendas.** Busca por género y ciudad en: tuboleta.com, boletadirecta.com
   (agenda/bogota/<mes>), oazis.app, eticket.co, primerafila.co, la agenda de bogota.gov.co, y artículos
   de "conciertos en Bogotá <mes> <año>" o "agenda cultural Bogotá esta semana" (revistadc.com,
   parchexbogota.com y medios similares). Ejemplos de consultas: "salsa concierto Bogotá diciembre",
   "música del Pacífico Bogotá concierto", "bullerengue Bogotá", "cumbia en vivo Bogotá", "música andina
   colombiana concierto Bogotá".
3. **Por artista.** Busca próximas fechas en Bogotá de artistas referentes de cada género, por ejemplo:
   salsa: Grupo Niche, Guayacán, Fruko y sus Tesos, La 33, Orquesta Yemayá, Sonora Carruseles;
   salsa bogotana independiente: Labia Fina, La Pambelé, Nick Salas Orquesta, Los Cotopla Boys (y las bandas
   que vayan apareciendo en las fichas: cada artista nuevo de un evento entra a esta lista);
   Pacífico: Grupo Bahía, Herencia de Timbiquí, Nidia Góngora, Canalón de Timbiquí, Kombilesa Mí;
   andina: Las Mijas, Trío Instrumental Colombiano, Velo de Oza, Jorge Velosa;
   caribe y cumbia: Totó la Momposina, Petrona Martínez, Los Gaiteros de San Jacinto, Ondatrópica,
   Frente Cumbiero, Pernett, Bullerengueras de Marialabaja. Amplía esta lista cuando aparezcan nuevos.

Si el lugar no está en bares.json, agrégalo como `"tipo": "escenario"` con datos verificados y luego el evento.
Un evento confirmado en boletería oficial (fecha, hora, lugar) es fuente suficiente.

## Exploración de señales (agregado el 2026-12-08)

Lección: Matik-Matik no estaba en la guía. Los barridos solo encuentran lo que ya conocemos; el agente
**explorador** (.claude/agents/explorador.md) busca lo que no conocemos.

Orden diario:
1. En paralelo: **explorador** (señales → senales/candidatos.json) y **backend** (programación de lugares conocidos + barrido de conciertos).
2. El director pasa al **backend** los candidatos con estado "confirmado"; el backend los integra en data/ y los marca "integrado".
3. **base-datos** valida; el director publica. El resumen diario incluye: candidatos nuevos, confirmados, integrados y descartados.
4. Leer siempre los issues abiertos del repositorio (sugerencias de usuarios desde el enlace del pie del sitio).
