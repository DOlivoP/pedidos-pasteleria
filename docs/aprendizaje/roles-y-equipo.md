# Roles y equipo: quién puede hacer qué

Esta guía explica cómo la API sabe si quien hace una petición es la dueña o alguien del equipo, y cómo la dueña maneja a su equipo. Del lado de la API, los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`, sobre todo en `security/UserAuthenticationConverter.java`, `service/TeamService.java` y `model/User.java`; la migración es `V7__add_user_roles.sql`. Del lado de la app, en `frontend/src/`: `services/teamService.ts`, `screens/TeamScreen.tsx` y `services/authService.ts`.

## Qué problema resuelve

Hasta la Fase 13, cualquiera con sesión podía hacer todo: Luis, que atiende el mostrador, podía bajar todos los precios o cambiarle el nombre a la pastelería. Para separar lo que hace cada quien hay que responder cuatro preguntas:

- ¿Dónde se guarda el rol? En una columna de `users`.
- ¿Cómo lo sabe la API en cada petición? Lo lee de la base con un convertidor del JWT.
- ¿Cómo se protege un endpoint? Con `@PreAuthorize`.
- ¿Cómo se agrega y se quita gente sin romper el historial ni dejar la pastelería sin dueña? Con una baja suave y un bloqueo de la fila de la pastelería.

## El recorrido completo

1. Luis entra a Ajustes > Lista de precios. La app ve en su sesión `role: 'staff'` y muestra la lista en solo lectura.
2. Aunque alguien se brinque la app y mande `PUT /api/price-list` con curl, pasa esto:
3. El filtro de Spring Security revisa la firma y la fecha del JWT.
4. `UserAuthenticationConverter` busca a Luis en la base y le da la autoridad `ROLE_STAFF`.
5. Antes de entrar a `PriceListController.update`, Spring revisa `@PreAuthorize("hasRole('OWNER')")`. Luis no la cumple y Spring lanza `AccessDeniedException`.
6. `GlobalExceptionHandler` la convierte en un 403 con el mensaje "Solo la dueña de la pastelería puede hacer esto."
7. La app recibe el 403, lo convierte en un `ServiceError` con código `forbidden` y muestra el mensaje.

## La migración: una columna con valores para las filas que ya existen

```sql
ALTER TABLE users
    ADD COLUMN role VARCHAR(10) NOT NULL DEFAULT 'STAFF'
        CONSTRAINT users_role_valid CHECK (role IN ('OWNER', 'STAFF')),
    ADD COLUMN removed_at TIMESTAMPTZ;

UPDATE users SET role = 'OWNER'
WHERE id IN (SELECT DISTINCT ON (shop_id) id FROM users ORDER BY shop_id, created_at, id);

ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
```

Son tres pasos:

1. Agrega `role` con `DEFAULT 'STAFF'` para que las filas que ya existen tengan un valor. Sin él, `NOT NULL` haría fallar la migración, igual que en la Fase 13.
2. Nombra dueña a la persona más antigua de cada pastelería. `DISTINCT ON (shop_id)` es de PostgreSQL: de cada grupo con el mismo `shop_id` se queda con la primera fila según el `ORDER BY`. El `id` del final desempata si dos personas se crearon en el mismo instante.
3. Quita el `DEFAULT`. A partir de aquí, el código de Java siempre dice qué rol tiene cada persona nueva. Si algún día se le olvida, la base lo rechaza en lugar de hacerla `STAFF` en silencio.

Ese desempate sí pasó con los datos de desarrollo: Ana y Luis se crearon en el mismo instante, el `id` (que es al azar) favoreció a Luis y la migración lo hizo dueño. En una pastelería real no pasa, porque la dueña crea la cuenta antes de que exista nadie más. En desarrollo se corrigió desde la misma app: Luis nombró dueña a Ana y luego Ana le quitó el rol a Luis.

## El enum en la entidad

```java
@Enumerated(EnumType.STRING)
@Column(nullable = false, length = 10)
private Role role;
```

`@Enumerated(EnumType.STRING)` guarda el nombre del valor (`"OWNER"`). La otra opción, `EnumType.ORDINAL`, guarda su posición (0 o 1). Con `ORDINAL`, si algún día alguien agrega `MANAGER` en medio del enum, todas las filas cambian de significado sin que nadie toque la base. Con `STRING` eso no puede pasar, y la columna se entiende al verla con `psql`.

## El convertidor: del JWT a una persona con rol

Spring Security, cuando recibe un JWT válido, lo convierte en un objeto `Authentication`: la persona que hace la petición y sus autoridades (los permisos que tiene). Por defecto, saca las autoridades del claim `scope` del token. Aquí se cambió eso por un convertidor propio:

```java
@Override
public JwtAuthenticationToken convert(Jwt jwt) {
    User user = users.findById(parse(jwt.getSubject()))
            .filter(found -> !found.isRemoved())
            .filter(found -> found.getShop().getId().toString().equals(jwt.getClaimAsString(TokenService.SHOP_CLAIM)))
            .orElseThrow(() -> new InvalidBearerTokenException("La persona del token ya no está en el equipo."));
    var authority = new SimpleGrantedAuthority(ROLE_PREFIX + user.getRole().name());
    return new JwtAuthenticationToken(jwt, List.of(authority), jwt.getSubject());
}
```

Línea por línea:

- `users.findById(...)` busca a la persona por el `sub` del token, que es su id.
- Los dos `filter` descartan a quien ya no está en el equipo y a quien cambió de pastelería. Si alguno falla, el `Optional` queda vacío.
- `InvalidBearerTokenException` es una `AuthenticationException`. Spring la manda al `ProblemAuthenticationEntryPoint` de la Fase 10, que responde 401. Para la API, esa sesión ya no existe.
- `SimpleGrantedAuthority("ROLE_OWNER")` es la autoridad. El prefijo `ROLE_` es una convención de Spring: `hasRole('OWNER')` busca exactamente `ROLE_OWNER`.

Se conecta en `SecurityConfig`:

```java
.oauth2ResourceServer(oauth -> oauth
        .jwt(jwt -> jwt.jwtAuthenticationConverter(userConverter))
        .authenticationEntryPoint(entryPoint))
```

`userConverter` llega como parámetro del método `@Bean`. Como `UserAuthenticationConverter` es un `@Component`, Spring lo crea y lo inyecta, igual que inyecta un repositorio en un servicio.

### Por qué no guardar el rol en el token

Sería más rápido: el rol viajaría firmado en el JWT y no haría falta ir a la base. El problema es que el token dura 30 días y no se puede cambiar una vez firmado. Si Ana le quita el rol de dueña a alguien, esa persona seguiría siendo dueña hasta que su token venza. Leyendo el rol en cada petición, el cambio cuenta de inmediato. La consulta es por llave primaria y tarda menos de un milisegundo.

## `@PreAuthorize`: la regla junto al endpoint

```java
@PreAuthorize(Roles.OWNER_ONLY)
@PutMapping
public PriceListDto update(@Valid @RequestBody PriceListDto request) { ... }
```

`Roles.OWNER_ONLY` es la constante `"hasRole('OWNER')"`, para no repetir el texto en cada controlador. `@PreAuthorize` no hace nada por sí sola: hay que activarla con `@EnableMethodSecurity` en `SecurityConfig`. Sin esa anotación, Spring la ignora sin avisar y cualquiera pasa. La prueba `soloLaDuenaCambiaPreciosMarcaYEquipo` lo comprueba: con `@EnableMethodSecurity` comentada, falla con "expected 403 but was 200".

### Cómo funciona por dentro

Spring no cambia la clase `PriceListController`. Al arrancar, crea un objeto que la envuelve (un proxy) y lo inyecta en su lugar. Cuando llega la petición, el proxy evalúa la expresión con el `Authentication` actual. Si se cumple, llama al método real; si no, lanza `AccessDeniedException` sin entrar. Es el mismo mecanismo que usa `@Transactional`: por eso las dos anotaciones solo funcionan en métodos públicos que se llaman desde fuera de la clase.

### 401 y 403

- **401**: el servidor no sabe quién eres. No hay token, venció, o la persona ya no está en el equipo. La app cierra la sesión.
- **403**: el servidor sabe quién eres, pero no te deja hacer eso. La app muestra el mensaje y la persona sigue donde estaba.

`AccessDeniedException` se maneja en `GlobalExceptionHandler` con su propio `@ExceptionHandler`, para que el 403 tenga el mismo formato `ProblemDetail` que el resto de los errores.

## El equipo: agregar, cambiar el rol y quitar

`TeamController` expone cuatro endpoints:

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /api/team` | Todos | El equipo. Los contactos solo le llegan a la dueña |
| `POST /api/team` | Dueña | Agrega a alguien con nombre, correo o teléfono y rol |
| `PUT /api/team/{id}/role` | Dueña | Cambia su rol |
| `DELETE /api/team/{id}` | Dueña | Lo quita del equipo |

### La baja suave

```java
public void remove(UUID id) {
    CurrentUser me = currentUser.get();
    lockShop(me);
    if (id.equals(me.userId())) {
        throw new ConflictException("No puedes quitarte del equipo. Pídele a otra dueña que lo haga.");
    }
    User user = load(id, me);
    if (user.isOwner()) {
        requireAnotherOwner(me);
    }
    user.remove(clock.instant());
}
```

`user.remove(...)` no borra la fila: llena `removed_at`. Los pedidos y pagos que registró esa persona apuntan a ella con una llave foránea, y su nombre debe seguir ahí. Las consultas del equipo filtran con `RemovedAtIsNull` en el nombre del método del repositorio (`findByShopIdAndRemovedAtIsNullOrderByCreatedAt`), y Spring Data arma el `WHERE removed_at IS NULL`.

No hay `save` al final. `user` es una entidad administrada: se cargó dentro de la transacción del servicio, y Hibernate compara su estado al hacer commit y manda el `UPDATE` solo. Se llama *dirty checking*.

Si la dueña vuelve a agregar ese mismo contacto, `TeamService.add` encuentra la cuenta con `removed_at` y la reactiva con `rejoin`. La persona regresa con su mismo id, así que sus pedidos viejos siguen siendo suyos.

### Nunca sin dueña: el bloqueo de la pastelería

```java
private void requireAnotherOwner(CurrentUser me) {
    if (users.countByShopIdAndRoleAndRemovedAtIsNull(me.shopId(), Role.OWNER) <= 1) {
        throw new ConflictException(LAST_OWNER);
    }
}
```

Contar y después cambiar tiene un hueco. Si Ana y Marta son dueñas y al mismo tiempo cada una le quita el rol a la otra, las dos cuentan 2 dueñas, las dos pasan la revisión y la pastelería se queda sin ninguna. Por eso `lockShop` corre antes de contar:

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select s from Shop s where s.id = :id")
Optional<Shop> findByIdForUpdate(@Param("id") UUID id);
```

`PESSIMISTIC_WRITE` hace que Hibernate mande `SELECT ... FOR UPDATE`. PostgreSQL bloquea esa fila hasta que la transacción termine, así que la segunda operación espera en esa línea. Cuando entra, la primera ya hizo commit y el conteo ya dice 1. Se bloquea la pastelería y no las personas porque la regla es sobre todo el equipo: bloquear solo a la persona que cambia no detendría a la otra operación, que cambia a otra persona.

Los pedidos usan desde la Fase 8 un bloqueo optimista (`@Version`), que no espera: deja pasar a los dos y rechaza al segundo con 409. Aquí conviene el pesimista porque los cambios al equipo son raros y cortos; esperar unos milisegundos es mejor que pedirle a la dueña que lo intente otra vez.

### Los contactos solo para la dueña

`TeamMemberResponse` tiene `contact`, y `TeamService` lo llena solo si quien pregunta es dueña. Todo el equipo necesita ver quién trabaja ahí, pero no el correo o el teléfono de cada quien. La regla vive en la API: esconderlos solo en la pantalla dejaría los datos en la respuesta, visibles para cualquiera que abra las herramientas del navegador.

## En la app

La sesión ahora trae `role` (`SessionUser`). Con eso:

- `SettingsScreen` no muestra Personalizar al equipo, y la lista de precios dice "Solo la dueña la cambia".
- `PricesScreen` envuelve el formulario en un `<fieldset disabled>`, que apaga todos los campos de una vez, y esconde el botón de guardar.
- `TeamScreen` muestra los botones de cambiar el rol y quitar, y el formulario para agregar, solo a la dueña.
- Si la dueña cambia su propio rol, `refreshUser` vuelve a pedir `GET /api/auth/me` y la app se actualiza sin cerrar sesión.

Esconder botones hace que la app sea más clara. Los datos los protege la API. El modo muestra repite las mismas reglas con `requireOwner()`, que lee el rol de las cuentas guardadas en `localStorage`, para poder probar todo sin servidor.

## Conceptos de Java y Spring que aparecieron

- **`@Enumerated(EnumType.STRING)`**: guarda un enum por su nombre y no por su posición.
- **Autoridades y `ROLE_`**: Spring representa los permisos como `GrantedAuthority`. `hasRole('X')` busca la autoridad `ROLE_X`.
- **`Converter<Jwt, ...>`**: el punto donde se decide quién es la persona del token. Aquí también consulta la base.
- **`@EnableMethodSecurity` y `@PreAuthorize`**: reglas de acceso escritas como expresiones sobre cada método, aplicadas con un proxy.
- **`AccessDeniedException` contra `AuthenticationException`**: la primera termina en 403, la segunda en 401.
- **Baja suave**: una columna con la fecha en lugar de `DELETE`, para conservar las referencias.
- **Dirty checking**: Hibernate guarda los cambios de una entidad administrada al hacer commit, sin llamar a `save`.
- **Bloqueo pesimista** (`@Lock(PESSIMISTIC_WRITE)`, `SELECT ... FOR UPDATE`): la segunda transacción espera a la primera.
- **`DISTINCT ON`** de PostgreSQL: una fila por grupo, escogida por el `ORDER BY`.
