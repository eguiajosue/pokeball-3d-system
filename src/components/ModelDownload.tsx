import { tr } from "@/lib/i18n"
import { useEffect, useState } from "react"
import { Download } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import directFiles from "@/data/downloads.json"
import type { Model } from "@/lib/domain"

// The manifest only accepts verified direct file responses, never author pages.
const downloads: Record<number, { url: string; filename: string }> = directFiles
const storeName = "originals"
const updateEvent = "studio-free-file-saved"

export function accessFile<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("pokeball-studio-free-files", 1)
    open.onupgradeneeded = () => open.result.createObjectStore(storeName)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const transaction = db.transaction(storeName, mode)
        const request = operation(transaction.objectStore(storeName))
        transaction.oncomplete = () => resolve(request.result)
        transaction.onabort = () => reject(transaction.error)
      } catch (error) {
        reject(error)
      } finally {
        // close() waits for existing transactions, including pending disk writes.
        db.close()
      }
    }
  })
}

export async function saveFreeFile(model: Model, file: File): Promise<void> {
  if (model.tier !== "Free") return
  if (!file.size || !/\.(3mf|gcode)$/i.test(file.name)) {
    throw new Error(tr("Selecciona un archivo 3MF o G-code con contenido."))
  }
  try {
    await accessFile("readwrite", store => store.put(file, model.n))
  } catch {
    throw new Error(tr("No se pudo guardar el archivo para descargarlo. Revisa el espacio y los permisos del navegador."))
  }
  window.dispatchEvent(new CustomEvent(updateEvent, { detail: model.n }))
}

export function ModelDownload({ model }: { model: Model }) {
  const [busy,setBusy] = useState(false)
  const [storedId, setStoredId] = useState<number>()
  const { n, tier } = model
  useEffect(() => {
    if (tier !== "Free") return
    let current = true
    async function refresh() {
      const key = await accessFile("readonly", store => store.getKey(n)).catch(() => undefined)
      if (current) setStoredId(key === n ? n : undefined)
    }
    function onSave(event: Event) {
      if ((event as CustomEvent<number>).detail === n) void refresh()
    }
    void refresh()
    window.addEventListener(updateEvent, onSave)
    window.addEventListener("focus", refresh)
    return () => {
      current = false
      window.removeEventListener(updateEvent, onSave)
      window.removeEventListener("focus", refresh)
    }
  }, [n, tier])

  const direct = downloads[n]
  if (tier !== "Free" || (storedId !== n && !direct)) return null

  async function download() {
    const link = document.createElement("a")
    if (storedId === n) {
      setBusy(true)
      const file: File | undefined = await accessFile("readonly", store => store.get(n)).catch(() => undefined)
      setBusy(false)
      if (!file) {
        setStoredId(undefined)
        toast.error(tr("No se encontró la copia local. Vuelve a importar el archivo."))
        return
      }
      const url = URL.createObjectURL(file)
      link.href = url
      link.download = file.name
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } else {
      link.href = direct.url
      link.download = direct.filename
    }
    link.click()
  }

  return <Button type="button" variant="outline" disabled={busy} aria-busy={busy} onClick={download}>
    <Download /> {busy ? tr("Preparando descarga…") : storedId === n ? tr("Descargar copia local") : tr("Descargar archivo")}
  </Button>
}
