export interface BotonEnvio {
  name?: string
  value?: string | number | null
}

export function preservarEnvio(
  formulario: any,
  boton: BotonEnvio | null | undefined,
  doc?: Pick<Document, 'createElement'>
): HTMLInputElement | null

export function reindexarFilas(
  contenedor: any,
  selector: string,
  base: string
): number
