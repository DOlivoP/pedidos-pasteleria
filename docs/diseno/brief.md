# Brief del rediseño

Diciembre de 2026. Es el punto de partida para rehacer la interfaz desde cero. Las fases siguientes (sistema de diseño, bocetos e implementación) se revisan contra este documento.

## Para quién es

La admin o alguien del equipo de una pastelería pequeña o mediana, de cualquier tipo: pasteles por encargo, repostería, galletas, panadería con pedidos especiales. Para los pedidos usa el celular, casi siempre de pie, con prisa y a veces con las manos ocupadas o sucias de harina. Toma pedidos por WhatsApp, por teléfono o en el mostrador, y necesita saber qué se entrega hoy, qué falta preparar y cuánto le deben. La admin además se sienta en la computadora a revisar cómo va el negocio.

No hay usuarios reales con quienes probar por ahora. Las decisiones salen de los supuestos de la sección final, y se revisan cuando haya una pastelería a quien preguntarle.

## Qué tiene que sentirse

Fácil de usar primero. Encima de eso, una herramienta profesional de datos de pastelería: números claros, tendencias, totales del día y del mes, porque el servidor MCP ya permite que un asistente de IA consulte esos datos y la app debe estar a la altura. Y un toque coqueto de pastelería en el color, en las formas redondeadas y en pequeños detalles, sin volverse infantil.

Es un solo estilo visual para toda la app. Lo que cambia entre pastelerías es la paleta, no el estilo.

## Paletas en lugar de color libre

Antes cada pastelería elegía cualquier color principal y la app calculaba los tonos con `color-mix`. Desde la decisión 29 hay cuatro paletas predefinidas, todas en tonos pastel y crema: Fresa con crema, Pistache, Mora y Caramelo.

- Cada paleta define todo: fondo, tarjetas, texto, botones, bordes, gráficas y estados de pago. Cambiar de paleta es como cambiar entre modo claro y oscuro, con más opciones.
- Todas cumplen contraste AA porque están diseñadas y medidas de antemano. Así se cierra el problema de un color de marca demasiado claro (decisión 8).
- La pastelería elige una paleta en Ajustes. El logo y el nombre siguen siendo suyos.
- Los colores de estado (pagado, anticipo, sin pagar) son iguales en todas las paletas, para que conserven su significado. Siempre van con ícono y texto, nunca solo con color.

## Dos formas de usarla

Es una sola app web (PWA) con dos diseños. El rol decide qué partes se ven y el tamaño de pantalla decide cómo se ven.

- **Panel web, en computadora.** Para la admin. Estadísticas, pedidos en tabla con filtros, calendario grande, catálogo de productos, precios, equipo y paleta.
- **App en celular.** Para el equipo y para la admin. Lo de hoy y lo que viene, crear y editar pedidos, registrar pagos y marcar entregado. La admin además tiene la pestaña Resumen, con las mismas estadísticas que en computadora.

El equipo solo ve la parte de pedidos. La admin ve todo en los dos tamaños.

Las pantallas se diseñan para cada tamaño, no se estiran. Los pedidos, por ejemplo, son una tabla en computadora y tarjetas en el celular, con los mismos datos debajo.

No se separa en dos apps porque las dos partes comparten servicios, tipos, sesión, paletas y API, y con un solo despliegue el gasto sigue en cero. En computadora la PWA se abre como página normal o se instala como ventana.

## Alcance

Se rehace el flujo, no solo lo visual: qué ve primero quien abre la app, cómo se navega, cómo se crea un pedido y dónde viven los cobros y las estadísticas. La capa de servicios y la API se mantienen mientras no haga falta cambiarlas.

Antes de agregar cosas nuevas se mejoró lo que ya existía, así que el orden cambió. Estas pantallas ya tienen boceto en celular y en computadora:

1. El formulario de pedido.
2. Pedidos y el detalle del pedido.
3. Calendario.
4. Productos y su catálogo.
5. Solicitudes y el link para clientes.
6. Ajustes, Personalizar y Tu link.
7. Entrar y la configuración inicial.
8. Resumen, las estadísticas de la admin.

Falta la portada de muestra del portafolio.

## El mapa de la app

La navegación de abajo tiene cuatro secciones para el equipo: Pedidos, Calendario, Solicitudes y Ajustes. La admin tiene una quinta, Resumen, entre Solicitudes y Ajustes.

- **Pedidos** junta lo que antes eran Hoy y Búsqueda. Arriba está el buscador, y debajo las pestañas Hoy, Próximos y Por cobrar. El botón de nuevo pedido está siempre a la vista.
- **El detalle del pedido** muestra primero el estado y cuánto falta para la entrega. Tiene botones para llamar y escribir por WhatsApp, registra pagos en una hoja que sube desde abajo y deja marcar el pedido como entregado con un botón fijo.
- **Calendario** usa el mismo calendario que el formulario. Cada día muestra cuántos pedidos tiene, y el botón de nuevo pedido lleva la fecha del día elegido.
- **Productos** junta la lista de precios, el catálogo y los modelos. Cada producto tiene grupos de opciones y su propio catálogo de fotos.
- **Solicitudes** se vuelven pedido con el mismo formulario, ya lleno. El detalle avisa si ese día ya hay muchas entregas.
- **El link para clientes** usa los mismos productos y opciones que la app. Arriba tiene un botón para escribirle a la pastelería por WhatsApp.
- **Resumen** responde seis preguntas: cuánto se vendió, cuánto dinero entró, qué se vende más, de dónde llegan los pedidos, quién compra y cuánto anotó y cobró cada persona del equipo. Arriba se elige el periodo: día, semana, mes o año. Son las mismas cuentas que hará la herramienta de estadísticas del MCP, así que la respuesta de la IA se puede comparar con la pantalla.
- **Ajustes** es una lista corta: la pastelería (nombre, logo y paleta), Productos, Tu link, Equipo y Conectar con IA.
- **La configuración inicial** tiene tres pasos: nombre, paleta y qué vende. Cada producto que se marca se crea con opciones y precios de ejemplo.

Reglas que valen para todas las pantallas:

- Los textos de ayuda se cierran con una equis y vuelven con el botón de información del encabezado. Quien usa la app todos los días no necesita leerlos siempre.
- Los estados vacíos sí son fijos, porque desaparecen solos cuando hay datos.
- Un pedido es Por entregar o Entregado. No hay un estado intermedio "Listo".
- La app no registra la forma de pago. Un cliente puede dejar el anticipo por transferencia y pagar el resto en efectivo, y eso se resuelve en el mostrador.
- Ningún texto se corta ni se parte en dos renglones donde no debe. Los botones miden al menos 44 px. Cada boceto se mide antes de darlo por bueno.

## En computadora

La navegación pasa a una barra lateral fija, con el botón de nuevo pedido arriba. Desde 1280 px la barra es ancha, con íconos y nombres. Entre 1024 y 1279 px es angosta, de 88 px, y solo lleva íconos. Con menos de 1024 px se usa el diseño del celular.

- Pedidos es una tabla. Al elegir un pedido, su detalle se abre en un panel a la derecha sin perder la lista.
- Solicitudes y Productos van en dos columnas: la lista a la izquierda y lo elegido a la derecha.
- El calendario pone un punto por pedido en cada día, hasta cuatro, y después un +. Los días con seis pedidos o más van en ámbar. Así el número del día no se confunde con la cantidad de pedidos.
- Resumen es un tablero con todas las tarjetas a la vista. El periodo se elige con botones que siempre se ven, en lugar de un menú.
- El link para clientes y la pantalla de entrar no llevan barra lateral.

Los bocetos están en el lienzo "Rediseño de la app" de claude.ai, primero todas las pantallas en celular y después en computadora.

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

Con los bocetos de Productos, el modelo quedó así:

- Un producto tiene nombre, categoría, foto, descripción y si se muestra en el link.
- Sus opciones van en grupos (Tamaño, Sabor del pan, Relleno, Decoración). Cada grupo dice si es obligatorio y si se elige una opción o varias.
- Un grupo puede definir el precio: cada opción lleva el precio completo, como el tamaño. En los demás grupos, cada opción suma una cantidad, que puede ser cero.
- Cada producto tiene su catálogo de modelos: fotos de trabajos que ya se hicieron, con las opciones que llevan. El precio de un modelo no se guarda: se calcula con sus opciones, así que cambia solo cuando cambian los precios del producto.
- En el link, el cliente elige un modelo y ve cómo es. Si quiere, lo edita, y el precio se recalcula.

La otra opción era conservar pastel y cupcakes y rediseñar solo la pantalla. Era más rápida, pero el formulario seguiría pensado para un solo tipo de pastelería.

## Supuestos

- La mayoría de los pedidos llevan uno o dos productos.
- La pastelera conoce de memoria sus productos y precios; la app le ahorra hacer cuentas, no le enseña a vender.
- Casi todos los clientes dejan anticipo y pagan el resto al recoger.
- Se usa con una mano y con letra del tamaño que tenga configurado el celular.
- La admin revisa sobre todo el mes en curso, pero a veces quiere ver el día, la semana o el año.
- La ganancia queda fuera porque la app no conoce los costos. La carga de los próximos días ya está en Calendario.
