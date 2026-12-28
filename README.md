# Pokéball Studio

Sistema de producción 3D para los 151 modelos de Kanto de N3D Melbourne. React, TypeScript, Vite, Tailwind CSS y componentes New York de shadcn/ui (Radix UI).

## Desarrollo
```bash
npm ci
npm run dev
npm test
npm run build
```

En Filamentos marca los colores que tienes. El filtro «Puedo imprimir» compara colores sin comprobar cantidades. Las existencias anteriores mayores a cero se convierten en «Sí tengo». El inventario, lote, reserva, peso personalizado de Pidgeot e historial se guardan en el navegador. Usa el respaldo JSON para trasladarlos a otro equipo.

La calculadora admite varios modelos y cantidades. Suma el consumo por color antes de aplicar la reserva. Los rollos de 1 kg se redondean hacia arriba por referencia sin descontar existencias. Registrar producción conserva el inventario. El consumo de Pidgeot queda parcial hasta introducir el peso del negro indicado por tu laminador.

## GitHub Pages
El workflow `.github/workflows/pages.yml` ejecuta las pruebas, compila y publica el sitio. Activar **Settings → Pages → Build and deployment → Source → GitHub Actions** si aún no está habilitado. GitHub Pages en repositorios privados requiere un plan compatible. El sitio publicado puede ser público incluso con repo privado; el inventario permanece en cada navegador. La ruta relativa de Vite y la navegación por hash funcionan bajo el subdirectorio del repositorio.

## Datos
151 fichas y 47 referencias de color, a partir del catálogo HTML facilitado por el usuario (28 dic 2026). Fotografías, diseños y gramajes de [N3D Melbourne](https://www.n3dmelbourne.com/designs). Enlaces a Bambu Lab y Best Buy; disponibilidad y precios pueden cambiar. El consumo real depende del perfil de impresión, purgas y soportes. Las imágenes de referencia no otorgan licencias para comercializar los diseños.
