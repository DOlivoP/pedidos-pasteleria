# Integración continua con GitHub Actions

Esta guía explica cómo GitHub revisa cada cambio del proyecto por su cuenta. Todo vive en un archivo, `.github/workflows/ci.yml`, más `frontend/.nvmrc` con la versión de Node.

## Qué problema resuelve

Antes de cada commit corríamos `./mvnw test`, `npm test`, eslint y el build a mano. Funciona mientras nadie se olvide, y siempre en la misma computadora, con su `.env`, su `node_modules` y lo que haya quedado en `target/`. Integración continua (CI) quiere decir que una máquina limpia repite esa revisión en cada cambio, sin que nadie se acuerde.

Pasó al preparar esta fase. Sumando los reportes de `target/surefire-reports` salían 112 pruebas, pero Maven corría 108: un reporte viejo de `ContactTest`, una clase que borramos en la Fase 15, seguía ahí. En una máquina limpia no existe ese archivo.

## Las piezas

- **Workflow**: un archivo YAML en `.github/workflows/`. GitHub lee todos los de esa carpeta.
- **Evento** (`on:`): qué lo dispara. Aquí, un push a `main` o cualquier pull request.
- **Job**: un grupo de pasos que corre en su propia máquina. Tenemos dos, `backend` y `frontend`, que corren al mismo tiempo.
- **Runner** (`runs-on:`): la máquina. `ubuntu-latest` es una máquina virtual de GitHub que se crea para el job y se tira al terminar. Ya trae Docker, Git y otras herramientas.
- **Step**: un paso. Puede ser un comando (`run:`) o una acción (`uses:`).
- **Acción**: un paso que alguien ya escribió y publicó en un repositorio, como `actions/checkout@v7`. El `@v7` dice qué versión usar.

## El recorrido de un push

1. Haces `git push` a `main`.
2. GitHub ve `ci.yml`, crea dos máquinas Ubuntu y arranca los dos jobs.
3. En cada una, `actions/checkout` descarga el código del commit.
4. El job del backend instala Java 21 con `actions/setup-java` y corre `./mvnw -B verify`. Las pruebas de integración arrancan PostgreSQL y SeaweedFS con Testcontainers, igual que en tu computadora.
5. El job del frontend instala Node con `actions/setup-node` y corre `npm ci`, el lint, las pruebas y el build.
6. Si algún comando termina con un código distinto de 0, el paso falla, el job se marca en rojo y GitHub te avisa por correo. Si todo pasa, aparece una palomita verde junto al commit.

## El archivo, por partes

### Cuándo corre

```yaml
on:
  push:
    branches: [main]
  pull_request:
```

En un pull request, GitHub corre el CI sobre el resultado de juntar tu rama con `main`. Así ves si el cambio rompe algo antes de hacer merge.

### Permisos

```yaml
permissions:
  contents: read
```

Cada job recibe un token, `GITHUB_TOKEN`, para hablar con GitHub. Por defecto puede tener permisos de escritura. Como el CI solo lee el código, se lo bajamos a lectura: si una acción hiciera algo raro, no podría crear tags ni cambiar el repositorio.

### Cancelar corridas viejas

```yaml
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
```

`${{ github.ref }}` es la rama (`refs/heads/main`). Todas las corridas de una rama comparten grupo, y una nueva cancela la anterior. Si subes tres commits en un minuto, solo se revisa el último.

### Carpeta de trabajo

```yaml
defaults:
  run:
    working-directory: backend
```

Cada `run:` del job empieza en `backend/`, como si hicieras `cd backend` antes. No aplica a los `uses:`, por eso `cache-dependency-path` lleva la ruta completa `frontend/package-lock.json`.

### Caché de dependencias

```yaml
- uses: actions/setup-java@v6
  with:
    distribution: temurin
    java-version: '21'
    cache: maven
```

Sin caché, cada corrida descargaría de nuevo Spring, Hibernate y todo lo demás. Con `cache: maven`, la acción guarda `~/.m2` al terminar y lo recupera en la siguiente corrida. La llave de la caché es un hash del `pom.xml`: si agregas una dependencia, el hash cambia y la caché se rehace. `cache: npm` hace lo mismo con `package-lock.json`.

`'21'` va entre comillas porque en YAML un número sin comillas se lee como número, y una versión como `'21.0'` perdería el `.0`.

### Los comandos

- `./mvnw -B verify`: `verify` es una fase de Maven que incluye compilar, correr las pruebas y empaquetar. `-B` (batch mode) quita los colores y las barras de progreso.
- `npm ci`: instala exactamente lo que dice `package-lock.json`. Borra `node_modules` antes y falla si el lock no coincide con `package.json`. `npm install`, en cambio, puede subir versiones dentro de los rangos y reescribir el lock.
- `npm run build`: corre `tsc -b` (revisión de tipos) y luego Vite.

### La versión de Node

`frontend/.nvmrc` dice `24`. `setup-node` lo lee con `node-version-file`, y herramientas como nvm o fnm lo leen en tu computadora. Así la versión vive en un solo lugar.

## Lo que cuesta

En un repositorio público, los runners normales de GitHub son gratis. Este repositorio es privado: el plan Free incluye $12 USD de cómputo al mes, y un minuto de Linux cuesta $0.006, así que son unos 2,000 minutos. Una corrida de este CI usa de 3 a 5 minutos. Para no llevarte sorpresas, en Settings > Billing de tu cuenta de GitHub puedes revisar el consumo y el presupuesto.

## Cuando algo falla

1. En la pestaña Actions del repositorio, abre la corrida en rojo.
2. Entra al job que falló y abre el paso marcado con una X. Ahí está el mismo log que verías en tu terminal.
3. Corre ese comando en tu computadora. Si ahí pasa y en el CI no, la diferencia casi siempre es algo que tu computadora tiene y la máquina limpia no: un archivo en `.env`, una dependencia instalada a mano, un archivo que no se subió a Git o un permiso de ejecución (`mvnw` necesita el modo `100755` en Git).

## Conceptos que aparecieron

- **Integración continua**: revisar cada cambio de forma automática, en una máquina limpia, antes de que llegue a la rama principal.
- **YAML**: formato de configuración donde la indentación marca la estructura. Un espacio de más cambia el significado.
- **Fases de Maven**: `validate`, `compile`, `test`, `package`, `verify`, `install`. Pedir una corre todas las anteriores.
- **Lockfile**: `package-lock.json` guarda la versión exacta de cada dependencia para que todas las instalaciones sean iguales.
- **Principio de mínimo privilegio**: darle a cada pieza solo los permisos que necesita, como el `contents: read` del token.
- **Caché por hash**: guardar un resultado con una llave que cambia cuando cambia lo que lo produjo.
