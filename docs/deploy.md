# Guía de despliegue — nestjs-apikey-module

## Requisitos previos

- Node.js >= 20.0.0
- Cuenta en [npmjs.com](https://www.npmjs.com)
- `npm` >= 10

---

## 1. Primera vez — configuración de npm

```bash
# Crear cuenta en npmjs.com si no tienes una, luego:
npm login

# Verificar que el login fue exitoso
npm whoami
```

---

## 2. Antes de cada publicación

### 2.1 Instalar dependencias

```bash
npm install
```

### 2.2 Verificar que el build compila sin errores

```bash
npm run build
```

El comando genera la carpeta `dist/` con los archivos `.js` y `.d.ts`.
Si hay errores de TypeScript, corregirlos antes de continuar.

### 2.3 Verificar qué archivos se van a publicar

```bash
npm pack --dry-run
```

Debe mostrar únicamente archivos dentro de `dist/` más `package.json`.
Si aparece algo que no debería (código fuente, `.env`, etc.), agregarlo al `.npmignore`.

---

## 3. Publicar

### Primera publicación (paquete público)

```bash
npm publish
```

> Si el nombre `nestjs-apikey-module` ya está tomado en npm, cambiar a un
> scoped package en `package.json`:
> ```json
> "name": "@tu-usuario-npm/nestjs-apikey-module"
> ```
> Y publicar con:
> ```bash
> npm publish --access public
> ```

### Verificar que se publicó correctamente

```bash
npm show nestjs-apikey-module
```

---

## 4. Publicar una nueva versión

### 4.1 Actualizar la versión según el tipo de cambio

| Tipo de cambio | Comando | Ejemplo |
|----------------|---------|---------|
| Bug fix | `npm version patch` | 0.0.1 → 0.0.2 |
| Feature nueva (retrocompatible) | `npm version minor` | 0.0.1 → 0.1.0 |
| Breaking change | `npm version major` | 0.0.1 → 1.0.0 |

```bash
# Ejemplo: publicar un patch
npm version patch
npm run build
npm publish
```

`npm version` actualiza automáticamente el `package.json` y crea un commit de git con el tag de la versión.

### 4.2 Flujo completo recomendado

```bash
npm version patch        # o minor / major
npm run build            # compilar
npm pack --dry-run       # verificar contenido
npm publish              # publicar
git push && git push --tags  # subir el tag al repositorio
```

---

## 5. Despublicar (emergencias)

Solo disponible dentro de las **72 horas** posteriores a la publicación:

```bash
# Despublicar una versión específica
npm unpublish nestjs-apikey-module@0.0.1

# Despublicar el paquete completo (uso extremo)
npm unpublish nestjs-apikey-module --force
```

> Después de 72 horas npm no permite despublicar. En ese caso usar `npm deprecate`:
> ```bash
> npm deprecate nestjs-apikey-module@0.0.1 "Versión con bug crítico, usar 0.0.2"
> ```

---

## 6. Probar la librería localmente antes de publicar

### Con yalc (recomendado)

```bash
# Instalar yalc una sola vez
npm install -g yalc

# En este proyecto
npm run build
yalc publish

# En el proyecto consumidor (ej: iris-backend)
yalc add nestjs-apikey-module
npm install

# Después de cada cambio en la librería
npm run build && yalc push
```

### Con npm link

```bash
# En este proyecto
npm run build
npm link

# En el proyecto consumidor
npm link nestjs-apikey-module

# Para desvincularlo
npm unlink nestjs-apikey-module   # en el consumidor
npm unlink                         # en la librería
```

---

## 7. Scripts disponibles

| Script | Descripción |
|--------|-------------|
| `npm run build` | Compila TypeScript → `dist/` |
| `npm test` | Ejecuta los tests |
| `npm run test:watch` | Tests en modo watch |
| `npm run test:cov` | Tests con reporte de cobertura |
