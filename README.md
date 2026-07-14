# 🏠 Home-app

Organizador del hogar para varias personas. Comparte un **código de hogar** y todos
ven (y editan) lo mismo: tareas, lista de compras y finanzas, con **dashboards**.

## Módulos
- **✅ Tareas** — qué hay que hacer, con prioridad, responsable y fecha límite.
- **🛒 Compras** — qué falta comprar, con cantidad, categoría y precio estimado.
- **💰 Finanzas** — registro de gastos y ganancias por categoría y persona.
- **📊 Dashboard** — balance, ingresos vs gastos por mes, gastos por categoría,
  aportación por persona y estado de tareas.

Cada elemento guarda **quién lo creó**, así que puedes ver todo junto o activar
"Ver solo lo mío". La sesión se comparte mediante un código de 6 caracteres.

## Cómo ejecutar
Requiere [Node.js](https://nodejs.org) 18 o superior.

```bash
npm install
npm start
```

Luego abre **http://localhost:3000**.

- La **primera persona** entra en "Crear hogar" y obtiene un código.
- Las **demás** entran en "Unirme" con ese código y su nombre.

Para usarlo desde otro dispositivo en la misma red Wi-Fi, entra desde ese
dispositivo a `http://IP-DE-TU-PC:3000`.

## Datos
- **En tu PC:** todo se guarda en `data.json` (se crea solo). Para empezar de cero, borra ese archivo.
- **En producción (Render):** se usa MongoDB si defines la variable `MONGODB_URI`.

## Desplegar gratis en Render

### 1) Base de datos gratis (MongoDB Atlas)
1. Crea cuenta en https://www.mongodb.com/atlas y un clúster **M0 (Free)**.
2. En **Database Access** crea un usuario con contraseña.
3. En **Network Access** agrega la IP `0.0.0.0/0` (permitir desde cualquier lugar).
4. En **Connect → Drivers** copia la cadena de conexión, algo como:
   `mongodb+srv://usuario:contraseña@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority`

### 2) Subir el código a GitHub
```bash
git remote add origin https://github.com/TU_USUARIO/home-app.git
git branch -M main
git push -u origin main
```

### 3) Crear el servicio en Render
1. Entra a https://render.com → **New → Web Service** y conecta tu repo de GitHub.
2. Render detecta `render.yaml` solo. Si lo pide manual: Build `npm install`, Start `npm start`, plan **Free**.
3. En **Environment** agrega la variable `MONGODB_URI` con la cadena del paso 1.
4. **Create Web Service**. Al terminar tendrás una URL pública `https://home-app-xxxx.onrender.com` para compartir.

> Nota del plan gratis: si nadie la usa por ~15 min, la app se "duerme" y la primera
> visita después tarda ~30 s en despertar. Los **datos NO se pierden** porque viven en MongoDB.

## Estructura
```
server.js        API REST (Express)
db.js            Almacenamiento en JSON
public/          Interfaz web (HTML, CSS, JS + Chart.js)
```
