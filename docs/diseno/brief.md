# Brief del rediseño

Diciembre de 2026. Es el punto de partida para rehacer la interfaz desde cero. Las fases siguientes (sistema de diseño, bocetos e implementación) se revisan contra este documento.

## Para quién es

La admin o alguien del equipo de una pastelería pequeña o mediana, de cualquier tipo: pasteles por encargo, repostería, galletas, panadería con pedidos especiales. Para los pedidos usa el celular, casi siempre de pie, con prisa y a veces con las manos ocupadas o sucias de harina. Toma pedidos por WhatsApp, por teléfono o en el mostrador, y necesita saber qué se entrega hoy, qué falta preparar y cuánto le deben. La admin además se sienta en la computadora a revisar cómo va el negocio.

No hay usuarios reales con quienes probar por ahora. Las decisiones salen de los supuestos de la sección final, y se revisan cuando haya una pastelería a quien preguntarle.

## Qué tiene que sentirse

Fácil de usar primero. Encima de eso, una herramienta profesional de datos de pastelería: números claros, tendencias, totales del día y del mes, porque el servidor MCP ya permite que un asistente de IA consulte esos datos y la app debe estar a la altura. Y un toque coqueto de pastelería en el color, en las formas redondeadas y en pequeños detalles, sin volverse infantil.

Es un solo estilo visual para toda la app. Lo que cambia entre pastelerías es la paleta, no el estilo.

## Paletas en lugar de color libre

Hoy cada pastelería elige cualquier color principal y la app calcula los tonos con `color-mix`. Eso se reemplaza por un juego de paletas predefinidas, todas en tonos pastel y crema.

- Cada paleta define todo: fondo, tarjetas, texto, botones, bordes, gráficas y estados de pago. Cambiar de paleta es como cambiar entre modo claro y oscuro, con más opciones.
- Todas cumplen contraste AA porque están diseñadas y medidas de antemano. Así se cierra el problema de un color de marca demasiado claro (decisión 8).
- La pastelería elige una paleta en Ajustes. El logo y el nombre siguen siendo suyos.
- Los colores de estado (pagado, anticipo, sin pagar) se ajustan a cada paleta, pero conservan su significado y siempre van con ícono y texto, nunca solo con color.

## Dos formas de usarla

Es una sola app web (PWA) con dos diseños. El rol decide qué partes se ven y el tamaño de pantalla decide cómo se ven.

- **Panel web, en computadora.** Para la admin. Estadísticas (ventas del día y del mes, lo que falta por cobrar, los productos que más salen), pedidos en tabla con filtros, calendario grande, catálogo de productos, precios, equipo y paleta.
- **App de pedidos, en celular.** Para el equipo y también para la admin, que toma pedidos. Lo de hoy y lo que viene, crear y editar pedidos, registrar pagos y marcar entregado.

El equipo solo tiene la parte de pedidos. La admin tiene las dos.

Las pantallas se diseñan para cada tamaño, no se estiran. Los pedidos, por ejemplo, son una tabla en computadora y tarjetas en el celular, con los mismos datos debajo.

No se separa en dos apps porque las dos partes comparten servicios, tipos, sesión, paletas y API, y con un solo despliegue el gasto sigue en cero. En computadora la PWA se abre como página normal o se instala como ventana.

## Alcance

Se rehace el flujo, no solo lo visual: qué ve primero quien abre la app, cómo se navega, cómo se crea un pedido y dónde viven los cobros y las estadísticas. La capa de servicios y la API se mantienen mientras no haga falta cambiarlas.

Orden de los bocetos:

1. El formulario de pedido, en celular.
2. El panel de estadísticas, en computadora.
3. Hoy y el detalle del pedido, en celular.
4. La lista de pedidos y el catálogo de productos, en computadora.
5. La portada de muestra del portafolio y el resto.

## El formulario de pedido, desde cero

El formulario actual viene de la app de una pastelería concreta: solo sabe de pasteles (personas, forma, pisos) y cupcakes. El nuevo tiene que servir a cualquier pastelería, y no se basa en el anterior.

Principios:

- Un pedido es una lista de productos, como un carrito: "2 pasteles, 1 docena de galletas". Cada producto tiene sus propias opciones (tamaño, sabor, relleno, decoración) y su precio.
- Los productos y sus opciones los define cada pastelería en su catálogo. El formulario solo los muestra.
- Lo obligatorio es poco: quién lo pide, qué lleva y para cuándo. Lo demás (anticipo, notas, fotos de referencia, dirección) se agrega si hace falta.
- El total y lo que falta por cobrar se ven todo el tiempo, junto al botón de guardar, fijo abajo.
- Se puede guardar en menos de un minuto para un pedido sencillo.

### El modelo de productos

Cada pastelería define sus propios productos. Hoy `Cake` y `Cupcake` están fijos en los tipos del frontend, en las tablas de PostgreSQL, en la API y en las herramientas del MCP. Eso se reemplaza por una tabla de productos con sus opciones y precios, y un pedido con renglones que apuntan a esos productos.

El cambio toca la base (migración de Flyway), la API, el MCP y los datos de muestra. Los bocetos del formulario se hacen ya con este modelo, y el cambio de backend va en su propia fase, después de los bocetos.

La otra opción era conservar pastel y cupcakes y rediseñar solo la pantalla. Era más rápida, pero el formulario seguiría pensado para un solo tipo de pastelería.

## Supuestos

- La mayoría de los pedidos llevan uno o dos productos.
- La pastelera conoce de memoria sus productos y precios; la app le ahorra hacer cuentas, no le enseña a vender.
- Casi todos los clientes dejan anticipo y pagan el resto al recoger.
- Se usa con una mano y con letra del tamaño que tenga configurado el celular.
- Las estadísticas que importan son las del día y del mes: cuánto se vendió, cuánto falta por cobrar y qué productos salen más.
