# Configuración inicial: una bandera en la base, un endpoint idempotente y componentes reusados

## Qué problema resuelve

Cuando alguien crea su cuenta, la API le crea una pastelería con el color por defecto, sin logo y con precios de ejemplo. Si el admin entra directo a "Pedidos de hoy", es fácil que nunca cambie los precios, y entonces el precio sugerido de cada pedido sale mal.

La configuración inicial la lleva por los pasos importantes la primera vez que entra. Para eso la app necesita saber una cosa: ¿esta pastelería ya pasó por ahí?

## Del lado de la API

### La columna

`V10__add_shop_setup_completed.sql` hace dos cosas:

```sql
ALTER TABLE shops ADD COLUMN setup_completed_at TIMESTAMPTZ;
UPDATE shops SET setup_completed_at = now();
```

La columna acepta `NULL`. Una pastelería nueva no la llena, así que queda en `NULL`, que significa "falta configurar". El `UPDATE` corre una sola vez, cuando Flyway aplica V10, y marca como configuradas las pastelerías que ya existían. Las que se creen después ya no pasan por ese `UPDATE`.

¿Por qué una fecha y no un `boolean`? Con `NULL` o una fecha se sabe lo mismo que con `false` o `true`, y además cuándo pasó. Si un día quieres saber cuánto tardan los admins en terminar, ya está el dato.

### La entidad

En `Shop.java` el campo es un `Instant` normal:

```java
@Column(name = "setup_completed_at")
private Instant setupCompletedAt;

public boolean isSetupCompleted() {
    return setupCompletedAt != null;
}

public void completeSetup(Instant now) {
    if (setupCompletedAt == null) {
        setupCompletedAt = now;
    }
}
```

No hay un `setSetupCompletedAt` público. La única forma de cambiarlo es `completeSetup`, y ese método tiene la regla adentro: solo se llena una vez. Así nadie puede, por error, regresar una pastelería a "sin configurar" o cambiarle la fecha.

`completeSetup` recibe la hora como parámetro en lugar de llamar a `Instant.now()`. El servicio le pasa `clock.instant()`, donde `clock` es un `Clock` que Spring inyecta. En las pruebas se puede poner un reloj fijo y saber exactamente qué fecha quedó.

### El servicio y la transacción

```java
@Transactional
public ShopResponse completeSetup() {
    Shop shop = load();
    shop.completeSetup(clock.instant());
    return toResponse(shop);
}
```

No hay un `shops.save(shop)`. Funciona porque `load()` trae la entidad dentro de una transacción (`@Transactional`), y mientras dura la transacción Hibernate vigila los objetos que cargó. Al terminar el método, Hibernate compara cada campo con como estaba al leerlo, ve que `setupCompletedAt` cambió y manda el `UPDATE` solo. A esto se le llama *dirty checking*.

Ojo: la clase `ShopService` tiene `@Transactional(readOnly = true)` arriba. Por eso este método necesita su propio `@Transactional` sin `readOnly`. Con `readOnly`, Hibernate no revisa cambios y el `UPDATE` nunca saldría.

### El endpoint

```java
@PreAuthorize(Roles.OWNER_ONLY)
@PostMapping("/setup-complete")
public ShopResponse completeSetup() {
    return shops.completeSetup();
}
```

`@PreAuthorize` revisa el rol antes de entrar al método. Si quien llama es del equipo, Spring Security responde 403 y el método no corre.

Es `POST` porque cambia algo en el servidor. Pero es **idempotente**: llamarlo una vez o varias deja la base igual. Importa porque la red puede fallar justo después de que la API guardó, y la app no sabe si se guardó. Si reintenta, no pasa nada raro. La prueba `laDuenaTerminaLaConfiguracionInicialUnaSolaVez` llama dos veces y revisa que la fecha sea la de la primera llamada.

## Del lado de la app

### Saber si mostrar los pasos

`BrandProvider` ya pedía `GET /api/shop` al entrar, para la marca. Ahora con esa misma respuesta guarda también `setup`, que puede ser:

- `'unknown'`: todavía no llega la respuesta.
- `'pending'`: falta la configuración.
- `'done'`: ya está, o no se pudo cargar la pastelería.

Si la petición falla, queda en `'done'` a propósito: es mejor dejar entrar a la app que bloquearla por algo que no es urgente.

En `App.tsx`, el componente `Main` decide qué mostrar:

```tsx
if (user?.role === 'owner') {
  if (setup === 'unknown') return <LogoFull />   // un momento de carga
  if (setup === 'pending') return <SetupScreen />
}
return <CurrentScreen />
```

El estado `'unknown'` existe para que no aparezca "Pedidos de hoy" medio segundo y luego cambie de golpe a la bienvenida. A las personas del equipo no se les detiene nunca.

### Reusar formularios

Antes, el formulario de marca vivía dentro de `BrandScreen.tsx` y el de precios dentro de `PricesScreen.tsx`. Al terminar de guardar, cada uno hacía lo suyo: Personalizar regresaba a Ajustes, y Precios mostraba "Precios guardados".

Para usarlos también en la configuración inicial, se movieron a `components/` y lo que pasa al guardar ahora llega por props:

```tsx
<BrandForm shop={shop} submitLabel="Guardar y seguir" onSaved={() => setStep('prices')} secondary={skip} />
```

Es la misma idea que pasar un *callback* en Java: el formulario sabe guardar, y quien lo usa decide qué sigue. Así las reglas (el color legible, el slug válido, borrar el logo anterior) están en un solo lugar.

### Los pasos

`SetupScreen` guarda en qué paso va con un `useState<Step>`. No usa rutas del `#`, porque no tiene sentido entrar directo al paso 3 con un link, y el botón de regresar del navegador sacaría al admin de la configuración.

La excepción es editar un producto en "Revisa tus productos". Ahí se abre el formulario de Ajustes con su ruta, para que el botón de regresar lo cierre y vuelva a la lista.

"Omitir configuración" y "Ir a mis pedidos" llaman a `completeSetup()`. Si falla, se queda en la pantalla con el error para reintentar; si sale bien, avisa a `BrandProvider` con `finishSetup()` y navega a "Pedidos de hoy".

## Conceptos que aparecieron

- **Columna que acepta `NULL` como bandera** y migración que llena los datos que ya existían.
- **Métodos con reglas en la entidad** en lugar de *setters* públicos.
- **`Clock` inyectado** para que la hora se pueda controlar en pruebas.
- **Dirty checking** de Hibernate dentro de `@Transactional`, y por qué `readOnly` lo apaga.
- **`@PreAuthorize`** para que solo el admin llame el endpoint.
- **Idempotencia**: repetir una petición no cambia el resultado.
- **Componentes con callbacks** en React para reusar un formulario en dos pantallas.
