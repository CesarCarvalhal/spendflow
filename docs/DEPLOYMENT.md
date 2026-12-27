# SpendFlow · Publicar la demo

La demo pública usa tres servicios con plan gratuito. Los archivos [vercel.json](../vercel.json) y [render.yaml](../render.yaml) ya llevan la configuración; aquí está lo que hay que hacer a mano.

| Pieza | Servicio | Límite del plan gratuito |
| --- | --- | --- |
| Web | Vercel | Uso personal, no comercial |
| API | Render, con [Dockerfile](../apps/api/Dockerfile) | Se duerme tras 15 minutos sin visitas y tarda cerca de un minuto en despertar |
| PostgreSQL | Neon | 1 GB; se suspende tras 5 minutos sin uso |

El navegador solo habla con Vercel, que reenvía `/api` a Render. Así la cookie de sesión es del mismo sitio y no hace falta CORS.

**Los adjuntos se pierden** cada vez que Render duerme o reinicia la API, porque el disco del plan gratuito es temporal. La descarga responde entonces «no encontrado». Es asumible en una demo que dura 24 horas, y no con empresas reales.

## 1. Base de datos en Neon

1. Crea un proyecto con PostgreSQL 18, en una región europea cercana a Fráncfort.
2. En su editor de SQL, crea el usuario de la API con una contraseña larga y aleatoria:

   ```sql
   CREATE ROLE spendflow_app LOGIN PASSWORD '…';
   ```

   **No lo crees desde el panel de usuarios de Neon**: esos usuarios se saltan el aislamiento entre empresas. Si ocurre, la API lo detecta y no se da por lista.
3. Copia la cadena de conexión **directa** del propietario, la que no lleva `-pooler`, y aplica las migraciones desde tu equipo. `Read-Host` evita que la contraseña quede en el historial:

   ```powershell
   $env:MIGRATION_DATABASE_URL = Read-Host 'Conexión del propietario'
   pnpm db:migrate
   Remove-Item Env:MIGRATION_DATABASE_URL
   ```

Repite el paso 3 cuando haya migraciones nuevas, **antes** de publicar el código que las usa: el plan gratuito de Render no puede ejecutarlas.

## 2. API en Render

1. **New → Blueprint** y elige el repositorio.
2. Rellena las dos variables que pide:
   - `DATABASE_URL`: la misma cadena directa, con el usuario `spendflow_app` y su contraseña.
   - `APP_URL`: la dirección de la web en Vercel, sin barra final.
3. Comprueba que `https://spendflow-api-gm37.onrender.com/health/ready` responde `{"status":"ok"}`. Si Render le da otra dirección, cámbiala en `vercel.json`.

## 3. Web en Vercel

Importa el repositorio y deja la carpeta raíz como está: `vercel.json` indica cómo compilar. No necesita variables.

Si Vercel asigna una dirección distinta de la que pusiste en `APP_URL`, corrígela en Render: hasta entonces la web carga, pero no deja entrar.

## 4. Comprobar la IP de los visitantes

Los límites de uso van por IP, y `TRUST_PROXY` dice cuántos intermediarios hay delante. Es `4`, comprobado en la demo publicada el 27-12-2026. Repítelo si cambia el alojamiento: la cabecera `X-RateLimit-Remaining` debe bajar de uno en uno, también con una IP inventada.

```powershell
curl.exe -s -o NUL -D - -H "X-Forwarded-For: 203.0.113.7" https://spendflow-five.vercel.app/api/v1/config
```

- Si la cuenta salta o vuelve a empezar sin inventar nada, sube `TRUST_PROXY`: se está contando a los intermediarios.
- Si solo vuelve a empezar al inventar una IP, bájalo: cualquiera podría saltarse el límite.

Quien llame a Render directamente, sin pasar por Vercel, sí puede inventarse la IP. En la demo solo le sirve para crear más empresas ficticias.

## Volver atrás

Vercel y Render permiten volver a un despliegue anterior desde su panel. Las migraciones no se deshacen: cada una debe funcionar también con el código anterior.

## Copias de seguridad

La demo no las necesita. Con empresas reales hay que guardar la base de datos y la carpeta de adjuntos, y ensayar la restauración:

```sh
pg_dump -Fc "$MIGRATION_DATABASE_URL" -f spendflow.dump
pg_restore --exit-on-error --single-transaction -d "<base de datos nueva y vacía>" spendflow.dump
```

Usa el propietario: el usuario de la API solo ve una empresa cada vez. `spendflow_app` debe existir antes de restaurar, porque la copia incluye sus permisos pero no el usuario. Ensayado en local el 27-12-2026: mismas filas, políticas, índices y permisos.

## Antes de usarlo con empresas reales

- Decidir con asesoría legal cuánto se conservan los datos personales y cómo se borran. **[D-12]**
- Un disco persistente para los adjuntos y un plan que no se duerma.
- Una instalación aparte de la demo: la API se niega a mezclar las dos.
- Copias de seguridad programadas y avisos cuando algo falla.
