# Continuar como: la entrada recuerda la última cuenta

## Qué problema resuelve

Cada vez que alguien cerraba sesión tenía que volver a escribir su correo, aunque usara siempre el mismo celular. Además, la entrada mostraba el nombre de la última pastelería sin que sirviera para nada, y seguía mostrándolo después de borrar esa pastelería.

## Cómo funciona

Hay dos datos guardados en el navegador, cada uno en su clave de `localStorage`:

| Clave | Qué guarda | Quién la escribe |
| --- | --- | --- |
| `pedidos.brand.v1` | Nombre, paleta y logo de la última pastelería | `BrandProvider`, cada vez que cambia la marca |
| `pedidos.lastAccount.v1` | Correo y nombre de la última persona | `SessionProvider`, cada vez que cambia el usuario de la sesión |

`SessionProvider` tiene un `useEffect` que depende de `user`. Se ejecuta al entrar con contraseña, con código o al crear la cuenta, y también cuando `refreshUser` trae un nombre nuevo. Así no hace falta acordarse de guardar la cuenta en cada forma de entrar.

```tsx
const { user } = state
useEffect(() => {
  if (user) authService.rememberAccount(user)
}, [user])
```

`rememberAccount` recibe el usuario completo pero solo escribe `email` y `name`. Al cerrar sesión, `user` pasa a `undefined`, el efecto no hace nada y la cuenta sigue guardada.

`LoginScreen` lee la cuenta una vez al montarse (`useState(rememberedAccount)`; se pasa la función, no su resultado, para que React solo la llame la primera vez) y con ella llena el correo. Si hay cuenta, `PasswordStep` y `EmailStep` muestran `RememberedAccountCard` en lugar del campo del correo.

## Olvidar

Hay dos caminos que olvidan, y los dos hacen lo mismo:

1. `forgetAccount()` borra `pedidos.lastAccount.v1`.
2. `forgetBrand()` del `BrandProvider` cambia el estado a `neutralBrand()`. El efecto del provider pinta la paleta neutral y la guarda en `pedidos.brand.v1`.

El paso 2 es el que faltaba al borrar la pastelería. Borrar el `localStorage` no basta: React ya tenía la marca en memoria (`useState`) y la seguía mostrando hasta recargar la página.

## Conceptos que aparecieron

- **Estado en memoria contra datos guardados.** `localStorage` solo se lee al arrancar. Después, lo que se ve es el estado de React. Para cambiar lo que se ve hay que cambiar el estado; borrar la clave no avisa a nadie.
- **Inicializador perezoso de `useState`.** `useState(fn)` llama a `fn` solo en el primer render. `useState(fn())` la llamaría en cada render y tiraría el resultado.
- **Efecto que depende de un dato, no de un evento.** En lugar de llamar a `rememberAccount` en cada camino de entrada, el efecto reacciona a "hay un usuario nuevo". Si mañana se agrega otra forma de entrar, también se recuerda.
- **`autoComplete="username"`.** Los gestores de contraseñas buscan un campo de usuario cerca del de la contraseña. Si el correo no está en pantalla, un `<input hidden>` con ese valor les dice de qué cuenta es.
