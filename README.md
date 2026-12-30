# Pokéball Studio

Sistema de producción 3D para los modelos de Kanto, Johto y Hoenn de N3D Melbourne. React, TypeScript, Vite, Tailwind CSS y componentes New York de shadcn/ui (Radix UI).

El filtro regional incluye Kanto, Johto (#152–176) y Hoenn (#252–286). El archivo Johto-152-176-N3D.json del 30 de diciembre de 2026 aporta 12 recetas con fotos de N3D, sin reserva y con acceso por confirmar. Las otras 13 fichas están bloqueadas en el catálogo y en las familias evolutivas. Quedan fuera de lotes, precios e inventario. Los tipos e ilustraciones de referencia provienen de [PokéAPI](https://pokeapi.co/).

Hoenn-252-286-N3D.json aporta siete recetas y sus fotos. Los otros 28 Pokémon de Hoenn quedan bloqueados hasta contar con sus recetas. El acceso gratuito o de pago está pendiente de confirmación.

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

## Taller, placas y AMS

Crea el pedido en Calculadora y abre **Planificar placas**. El taller inicial contiene cuatro Bambu Lab P2S con un AMS de cuatro ranuras por máquina. En **Rollos** registra el peso útil de cada bobina física. En **Máquinas y AMS** puedes asignar las bobinas cargadas y la demora inicial de cada impresora. El programa simula consumo y disponibilidad para el pedido actual.

En cada modelo puedes importar un proyecto Bambu Studio u OrcaSlicer (.3mf, .gcode.3mf o .gcode). Revisa las placas de la variante elegida, los colores, los gramos, los minutos y el rendimiento. Si una placa contiene dos tapas para dos Pokébolas, su rendimiento es dos juegos de esa pieza. Una placa con tapa y base para una Pokébola rinde un juego. Excluye variantes alternativas. La simulación conserva las placas completas y redondea hacia arriba el número de tiradas. El navegador guarda una copia descargable del último archivo importado de cada diseño gratuito. El respaldo JSON incluye la configuración y las placas procesadas. Las copias binarias permanecen en IndexedDB en el dispositivo de importación.

Antes de importar, la cotización utiliza gramos del catálogo y una tasa editable, inicialmente 15 g/h. Los grupos estimados sirven para presupuestar tiempo. La distribución física de piezas se confirma con las placas del laminador. La planificación prioriza placas compatibles, disponibilidad de rollos y primeras terminaciones, conservando cargas AMS cuando es posible. La reserva de material se aplica por placa y color. La entrega incluye montaje después de la última impresión durante los turnos configurados.

El horario inicial es lunes a sábado, de 09:00 a 18:00 en la zona horaria del navegador. Se consideran 10 minutos de preparación por placa, una persona para los arranques y 10 minutos de montaje y empaque por Pokébola. Las impresiones pueden terminar fuera del turno. Se indica cuándo se pueden retirar y, si faltan recursos, qué impide fechar el pedido completo.
