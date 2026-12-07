# Rumba Bogotá

Guía web de bares de **salsa** y **música folclórica colombiana** (currulao y Pacífico, andina,
cumbia, folclor caribe) en Bogotá, con la programación de los próximos 30 días.

Es un sitio estático publicado en GitHub Pages: no hay servidor ni base de datos. El navegador lee
dos archivos JSON.

## Cómo se actualiza

Una tarea programada corre todos los días a las 10 a. m. (hora de Bogotá). Una sesión de Claude busca
en la web la programación de cada bar y en agendas culturales y ticketeras, agrega solo eventos con
fuente verificable, borra los pasados, valida los datos y hace commit y push a `main`. Los lunes además
revisa que los bares sigan abiertos. El procedimiento completo está en [`ACTUALIZAR.md`](ACTUALIZAR.md).

## Estructura

```
data/ESQUEMA.md      Esquema de los datos (campos, géneros, reglas)
data/bares.json      Catálogo de bares (cambia poco)
data/eventos.json    Programación de hoy a 30 días (se actualiza a diario)
scripts/validar.py   Validador y limpiador de los JSON
ACTUALIZAR.md        Procedimiento de la actualización diaria
index.html, assets/  Front end
```

## Validar localmente

Requiere Python 3 (solo biblioteca estándar).

```
python3 scripts/validar.py                 # solo revisa
python3 scripts/validar.py --arreglar      # borra pasados y duplicados, ordena y reescribe
python3 scripts/validar.py --hoy 2026-12-20 --dir otra/carpeta
```

Sale con código 0 si todo está bien y 1 si hay errores, e imprime un resumen (bares por género,
eventos de hoy, de los próximos 7 días y total).

## Ver el sitio en local

Desde la raíz del repositorio:

```
python3 -m http.server 8000
```

y abrir <http://localhost:8000>. (Abrir `index.html` directamente con `file://` no funciona porque el
navegador bloquea la lectura de los JSON.)
