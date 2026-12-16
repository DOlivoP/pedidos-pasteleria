import { useState } from 'react'
import { readJson, writeJson } from '../services/mock/network'

/*
  Los textos de ayuda de una pantalla. Quien usa la app a diario ya sabe para qué sirve
  cada pantalla, así que la ayuda se cierra con la equis y vuelve con el botón de info
  del encabezado. Que está cerrada se recuerda en este navegador.
*/

const KEY = 'help.closed'

export function useHelp(id: string) {
  const [open, setOpen] = useState(() => !(readJson<string[]>(KEY) ?? []).includes(id))
  const remember = (closed: boolean) => {
    const ids = new Set(readJson<string[]>(KEY) ?? [])
    if (closed) ids.add(id)
    else ids.delete(id)
    writeJson(KEY, [...ids])
    setOpen(!closed)
  }
  return { open, close: () => remember(true), reopen: () => remember(false) }
}
