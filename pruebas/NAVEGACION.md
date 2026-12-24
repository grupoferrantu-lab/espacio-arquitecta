# Mapa de navegación · ESPACIOaRQUITECTA

El diagrama muestra los accesos del sitio. Las rutas usan el fragmento de la URL.

```mermaid
flowchart TD
    MENU["Menú principal"] --> I["Inicio"] & C["Quienes somos"] & D["Arquitectas y Obras"] & V["Podcast"] & L["ESPACIOaRQUITECTA LAB"] & S["Ser parte"]
    I --> V & P["Sus Obras"] & C
    I -->|Ellas| D
    D --> PF["Ficha profesional"] & S
    D -->|Formulario de contacto| CT
    PF --> W["Obras de la arquitecta"] & CP["Contacto profesional"]
    P & W --> PUB["Detalle de obra"]
    V --> EP["Detalle de episodio"] & SP["Spotify"] & CT["Contacto general"]
    EP -->|Arquitectas participantes| PF
    PF -->|Participaciones en el podcast| EP
    L --> A["Agenda"] & M["Mentorías"] & E["Encuentros"]
    A --> AC["Detalle de actividad"] --> IN["Inscripción"]
    E --> ART["Artículo de Encuentros"]
    ART --> PARTICIPACION["Reacciones y comentarios de prueba"]
    S --> EO["Enviar obra"] & ME["Membresías"] & CT
    ME --> A & CM["Contacto de membresía"] & CO["Contacto comercial"]
    FOOT["Pie de página"] --> IG["Instagram"] & SP & LI["LinkedIn"]
```

| Recorrido | Rutas |
| --- | --- |
| Portada y comunidad | `#/inicio`, `#/comunidad` |
| Directorio y perfil | `#/directorio`, `#/perfil/:id` |
| Obras | `#/proyectos`, `#/proyectos/:id` para las obras de una arquitecta |
| Podcast | `#/voces`, `#/voces/:id` para el detalle de episodio |
| Detalles de obras | `#/publicacion/:id` |
| LAB, mentorías y artículos de Encuentros | `#/servicios`, `#/servicios/mentoria`, `#/servicios/encuentros`, `#/encuentros/:id` |
| Agenda e inscripción | `#/agenda`, `#/actividad/:id`. `#/inscripcion/:id` también abre el detalle. |
| Enviar obra y membresías | `#/participa/obra`, `#/membresias` |
| Contacto | `#/contacto`, `#/contacto/:id`, `#/contacto/membresia`, `#/contacto/publicidad` |

Contacto y Enviar obra registran solicitudes en el Gestor de Solicitudes tras verificar Cloudflare Turnstile. El contacto iniciado desde un perfil llega al equipo de Espacio Arquitecta. Membresía y Publicidad preseleccionan su motivo. Enviar obra carga los tipos desde el gestor y el equipo solicita las fotografías después de recibir el envío. En `/pruebas/` se deben usar datos ficticios porque las solicitudes se almacenan. La postulación al directorio y la participación editorial conservan su alcance demostrativo.

El directorio muestra hasta seis perfiles por página. La búsqueda por nombre, ciudad o especialidad y los filtros de ciudad y especialidad se aplican a todo el directorio. Al cambiar o limpiar los filtros, el listado vuelve a la primera página.

Agenda consulta la lista completa de Apps Script con `?tipo=agenda` al abrirla por primera vez y reutiliza los datos durante la navegación. Abre en Próximas actividades, incluidas las que están en curso, en orden de inicio. Realizadas se ordena de la más reciente a la más antigua. Todas incluye también las canceladas y postergadas. Cada vista pagina sus resultados de seis en seis.

Cada fila de Agenda muestra el día y mes de inicio, el título, el tipo, la modalidad y el resumen cuando existe. La ficha usa el estado temporal de la API, muestra la información disponible y enlaza los perfiles publicados del directorio. Las actividades próximas o en curso ofrecen inscripción si existe una URL y descarga de calendario si tienen fecha suficiente. El archivo de calendario interpreta los horarios en la zona de Chile continental. Desde la ficha se puede compartir el enlace y volver a la vista y página seleccionadas durante la navegación.

Los listados de Podcast y Obras permiten combinar filtros de arquitecta y tema. El episodio visible en Podcast enlaza a Spotify. Los artículos de Encuentros vuelven a su listado en el LAB. El artículo `#/encuentros/mujeres-arquitectas` tiene ocultos los controles de reacciones y comentarios. Al final permite compartir por WhatsApp, Facebook, LinkedIn o el menú del dispositivo y copiar el enlace. En localhost se comparte la copia publicada en https://pruebas.espacioarquitecta.cl/.

## Publicidad del pie de página

El pie consulta el Gestor una vez al cargar el sitio con `tipo=publicidad`. Muestra los banners de FOOTER en el orden recibido. La vigencia incluye ambos días en America/Santiago y las fechas vacías dejan abierto ese límite. Hasta 720 px se usa la imagen móvil si está disponible. Los destinos HTTP o HTTPS se abren en otra pestaña. La invitación comercial permanece visible aunque no haya banners.
