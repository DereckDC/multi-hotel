# Roomia PMS - Hotel Property Management System

**Roomia PMS** es una plataforma integral de gestión hotelera y propiedades (Property Management System - PMS) diseñada para optimizar las operaciones de hotelería moderna. Combina un potente motor de reservas públicas, un panel administrativo multi-propiedad, un módulo de recepción de alta velocidad con lectura y generación de códigos QR, emisión automática de facturas en PDF, analíticas operativas y un sistema de chat en tiempo real con aislamiento estricto de privacidad para huéspedes y recepcionistas.

---

## 🌟 Características Principales

### 1. Gestión Multi-Hotel y Habitaciones
- **Soporte Multi-Propiedad:** Administre múltiples sucursales, hoteles o departamentos de forma centralizada o aislada.
- **Configuración de Habitaciones:** Definición de tipologías (Suite, Doble, Simple, etc.), capacidad, tarifas base, políticas de cancelación, inventario de comodidades y galerías multimedia interactivas.
- **Variaciones de Precios Dinámicas:** Reglas estacionales, suplementos por fechas especiales y modificaciones tarifarias automáticas.

### 2. Motor de Reservas & Portal del Huésped
- **Experiencia de Reserva Fluida:** Calendario interactivo de disponibilidad en tiempo real, selección de fechas, cálculo automático de noches y desgloses impositivos (IVA/Tasas).
- **Confirmación con Código QR:** Generación instantánea de credenciales digitales con código QR para agilizar la llegada del huésped.
- **Comprobantes y Descargas:** Descarga directa de comprobantes de reserva y facturas tributarias en formato PDF de alta fidelidad.

### 3. Recepción y Operaciones (Front-Desk)
- **Check-in / Check-out Express con QR:** Escáner integrado para cámaras web y dispositivos móviles para validar llegadas y salidas en segundos.
- **Check-in Manual y Walk-In:** Registro ágil de huéspedes no registrados previamente con captura de documento de identidad y métodos de pago.
- **Gestión de Incidencias & Mantenimiento:** Módulo especializado para reporte, priorización y resolución de averías o tareas de limpieza de habitaciones.

### 4. Chat de Soporte en Tiempo Real con Aislamiento Estricto
- **Arquitectura WebSocket:** Comunicación instantánea y bidireccional entre huéspedes y el personal del hotel impulsada por Socket.io.
- **Privacidad y Aislamiento Total:** Cada huésped interactúa exclusivamente con el personal de la propiedad en un hilo privado. Los huéspedes jamás tienen visibilidad de mensajes ni respuestas de otros usuarios.
- **Consola de Atención para Recepción:** Los agentes pueden alternar entre diferentes conversaciones activas con notificación de mensajes no leídos y confirmación de lectura en tiempo real.

### 5. Facturación, Finanzas e Informes
- **Generación de Facturas PDF (jsPDF):** Exportación de comprobantes oficiales con desglose de ítems, subtotal, impuestos aplicables (IVA 15%/12%) y datos del cliente.
- **Libro de Transacciones:** Registro unificado de ingresos por reservas, consumos adicionales y pagos registrados.
- **Cuadro de Mando y Analíticas (Recharts):** Gráficos visuales de ocupación hotelera, ingresos mensuales, ADR (Tarifa Promedio Diaria) y métricas de desempeño operativo.

### 6. Aplicación Híbrida Móvil (Capacitor)
- **Soporte Nativo Android:** Empaquetado y sincronización con Capacitor para despliegue directo en dispositivos Android físicos y tabletas de recepción.

---

## 🛠️ Stack Tecnológico

### Frontend
- **Framework:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Empaquetador y Build Tool:** [Vite 6](https://vitejs.dev/)
- **Estilos y Diseño:** [Tailwind CSS v4](https://tailwindcss.com/)
- **Iconografía:** [Lucide React](https://lucide.dev/)
- **Animaciones:** [Motion](https://motion.dev/)
- **Visualización de Datos:** [Recharts](https://recharts.org/)
- **Mapas:** [@vis.gl/react-google-maps](https://visgl.github.io/react-google-maps/)
- **Documentos & Códigos QR:** [jsPDF](https://github.com/parallax/jsPDF), [qrcode](https://www.npmjs.com/package/qrcode) y [html5-qrcode](https://scanapp.org/)

### Backend y Tiempo Real
- **Servidor:** [Express](https://expressjs.com/) sobre [Node.js](https://nodejs.org/) ejecutado con `tsx` / `esbuild`
- **WebSockets:** [Socket.io](https://socket.io/) (comunicación full-duplex de eventos en tiempo real)
- **Mailing:** [Nodemailer](https://nodemailer.com/) con transporte SMTP transaccional
- **Base de Datos & Auth:** [PostgreSQL](https://www.postgresql.org/) con [Supabase](https://supabase.com/)
- **Seguridad en BD:** Políticas de seguridad a nivel de fila (Row Level Security - RLS) y funciones PL/pgSQL

### Mobile
- **Runtime Nativo:** [Capacitor 8](https://capacitorjs.com/) (Android Core y CLI)

---

## 🗄️ Arquitectura de la Base de Datos

El sistema cuenta con esquemas SQL robustos y normalizados en PostgreSQL:

| Tabla | Propósito |
| :--- | :--- |
| `hotels` | Catálogo de establecimientos, geolocalización, políticas y horarios. |
| `rooms` | Unidades habitacionales, tipologías, precios y estados (`disponible`, `ocupada`, `mantenimiento`). |
| `reservations` | Registro de reservas, fechas in/out, código QR, huéspedes y estado de pago. |
| `users` | Usuarios del sistema y roles de acceso (`admin`, `recepcion`, `cliente`). |
| `messages` | Mensajería de soporte con metadatos de aislamiento y marcas de lectura. |
| `transactions` | Registro financiero de cobros y pagos asociados a reservas o servicios. |
| `property_details` | Información complementaria, contratos y términos de servicio. |
| `reviews` | Calificaciones y testimonios de huéspedes validados. |
| `room_price_variations`| Reglas y suplementos de precios por temporada o eventos. |

---

## 🚀 Instalación y Puesta en Marcha

### Prerrequisitos
- Node.js (v18 o superior)
- Gestor de paquetes npm o pnpm
- Proyecto o instancia activa de PostgreSQL / Supabase

### 1. Clonar el repositorio
```bash
git clone https://github.com/tu-usuario/roomia-pms.git
cd roomia-pms
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
Crea un archivo `.env` en la raíz del proyecto basándote en `.env.example`:

```env
# URL de la aplicación
APP_URL=http://localhost:3000

# Base de datos Supabase
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anonima-publica

# Google Maps API (Opcional para mapas interactivos)
GOOGLE_MAPS_PLATFORM_KEY=tu-api-key-de-google-maps

# Configuración SMTP para correos transaccionales (Opcional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tu-correo@gmail.com
SMTP_PASS=tu-contraseña-de-aplicacion
SMTP_FROM="Roomia PMS <tu-correo@gmail.com>"
```

### 4. Inicializar la base de datos
Toda la base de datos está en un único archivo: [`supabase/schema.sql`](supabase/schema.sql). Crea tablas, funciones, triggers, políticas RLS, permisos, Realtime, Storage, secretos de Vault y tareas de pg_cron, sin datos.

1. Reemplaza `TU-PROYECTO` por la referencia de tu proyecto de Supabase (aparece 2 veces).
2. Pégalo completo en el SQL Editor de Supabase y ejecútalo.
3. Sigue la sección 11 del archivo para registrar el superadministrador.

Cualquier cambio en la base de datos se aplica también en ese archivo; no se crean otros SQL.

### 5. Iniciar en modo desarrollo
```bash
npm run dev
```
La aplicación estará disponible en `http://localhost:3000`.

---

## 📦 Compilación y Producción

### Generar la build web
```bash
npm run build
```
Este comando compila el frontend mediante Vite y empaqueta el servidor backend `server.ts` a un bundle Node.js optimizado en `dist/server.cjs`.

### Ejecutar en producción
```bash
npm start
```

---

## 🔗 Sincronización de calendarios (iCal · Airbnb y Booking)

Cada habitación (o casa/departamento completo) se puede conectar con Airbnb, Booking.com u otra plataforma desde **Panel admin → Habitaciones / Propiedades → "Calendarios"**:

1. **Importar:** el propietario pega el enlace iCal de la plataforma. Roomia lo lee cada 15 minutos y bloquea esas fechas.
2. **Exportar:** Roomia publica un enlace por plataforma (con las reservas de Roomia y los bloqueos de las *otras* plataformas) que el propietario pega en Airbnb/Booking.

Solo viajan **fechas ocupadas**: nunca nombres, precios ni pagos. La fecha de salida es exclusiva (el día de salida queda libre).

### Piezas

| Pieza | Dónde |
| :--- | :--- |
| Tablas, RLS por hotel, triggers, funciones y programación cada 15 min (`pg_cron` + `pg_net`) | `supabase/schema.sql` |
| Función Edge `ical` (exportación pública, sincronización manual y masiva) | `supabase/functions/ical/` |
| Parser/generador iCal (puro, con pruebas) | `supabase/functions/ical/ical.ts`, `tests/` (`npm test`) |
| Interfaz | `src/components/IcalSyncModal.tsx`, `src/services/ical.ts` |

### Puesta en marcha en otro proyecto de Supabase

1. Ejecutar `supabase/schema.sql` (ver “Inicializar la base de datos”).
2. Desplegar la función: `supabase functions deploy ical --no-verify-jwt` (debe ser pública: Airbnb/Booking no envían sesión; cada ruta valida su propia credencial).
3. La tarea `roomia-ical-sync` ya queda creada por `supabase/schema.sql`.

### Operación

- **Estado y errores:** en el modal de cada unidad (última sincronización, último error, cuándo leyó la plataforma el calendario de Roomia). Los conflictos con reservas de Roomia quedan en la **Bitácora** (acción "Conflicto iCal").
- **Si una plataforma falla:** se conservan los bloqueos anteriores y se reintenta (cada 10 min; con 5 fallos seguidos, cada 2 h; con 20, cada 12 h).
- **Enlace filtrado o comprometido:** "Regenerar enlace de Roomia" invalida el anterior al instante. El enlace de importación de la plataforma se cambia desde su propio panel.
- **Parar la sincronización automática:** `SELECT cron.unschedule('roomia-ical-sync');`
- **Límites de iCal:** las plataformas leen el calendario de Roomia cada varias horas (no se puede acelerar), así que siempre existe una ventana de riesgo de doble reserva; los conflictos se detectan y registran en la siguiente sincronización.

---

## 📱 Compilación para Android (Capacitor)

1. Sincronizar los assets web compilados con el proyecto Android:
```bash
npm run build:android
```

2. Abrir en Android Studio para generar el archivo APK / AAB:
```bash
npm run cap:open
```

---

## 🔒 Seguridad y Buenas Prácticas
- **Autenticación y Roles:** Control de acceso granular para Perfiles de Cliente, Recepcionista y Administrador General.
- **Aislamiento en Canales de Chat:** Identificación estricta de remitente y destinatario para prevenir fuga de información y visualización cruzada de chats.
- **Validación Criptográfica de QR:** Verificación de autenticidad en check-in para prevenir duplicados o reservas fraudulentas.
- **CORS Seguro:** Configuración para clientes web y entornos WebView en aplicaciones Android.

---

## 📄 Licencia

Este proyecto se distribuye bajo los términos de la Licencia MIT.

## PayPhone en el entorno de prueba compartido

Club y ERP preparan el importe en sus servidores y abren https://www.roomiapms.site/pago/planes en la misma pestaña. La referencia es privada. El servidor de PMS consulta solo órdenes de prueba pendientes durante diez minutos y usa sus propias credenciales para generar enlaces. Aplica un desglose de IVA del 15 % solo para simular el importe. PayPhone vuelve a https://www.roomiapms.site/pago/respuesta y la app de origen verifica la operación con el servidor de PMS usando la sesión del titular. La prueba de Club no da visibilidad pública. La prueba de ERP no amplía la suscripción.

Antes de pasar RoomiaPMS a producción en PayPhone, establecer ROOMIA_SHARED_TEST=off en Supabase PMS, Supabase ERP y Vercel Club. El selector de PayPhone es externo. No se detecta automáticamente. La ruta compartida solo admite pruebas. Si se configura una aplicación independiente, usar credenciales de ese dominio y validar sus retornos por separado.
