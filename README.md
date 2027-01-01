# Pokéball Studio

Sistema de producción 3D para las Pokébolas de N3D Melbourne. React, TypeScript, Vite, Tailwind CSS y componentes New York de shadcn/ui (Radix UI).

El catálogo consolidado proviene de Pokebolas-N3D-Regiones (1).json del 30 de diciembre de 2026. Incluye 1.025 especies con número confirmado, Browt con número provisional, 97 megaevoluciones, 14 variantes, Missingno y dos anuncios sin número. El filtro de debut es independiente de los 26 lugares de aparición, cuyas listas pueden ser parciales y se solapan. Las 268 recetas completas se complementan con la de Pidgeot, que requiere confirmar el peso del negro. Las otras 871 fichas están bloqueadas.

Los identificadores internos en species.json son persistentes. Las formas y variantes usan sus propias claves a partir de 2001 y 3001, respectivamente. Para las futuras importaciones hay que conservar la correspondencia con key y nunca reasignar un identificador por orden de aparición. Los lotes, ajustes e historiales utilizan esos identificadores y la interfaz muestra el número de la especie base. Las fotos de los diseños son locales. Las ilustraciones de referencia adicionales se cargan bajo demanda desde [PokéAPI](https://github.com/PokeAPI/sprites), con un icono local de respaldo.

## Filtros del catálogo

La región de origen limita los lugares de aparición. Al cambiar cualquiera de estos dos filtros se conservan las selecciones compatibles. Los demás menús muestran el número de fichas posibles al sustituir el valor actual. Los totales incluyen variantes y pueden solaparse si un Pokémon tiene dos tipos o usa varios filamentos.

El color de la especie procede de [PokéAPI](https://pokeapi.co/api/v2/pokemon-color/) y las formas heredan el color de su especie base. Las fichas sin color confirmado no entran al filtrar por color. Las miniaturas de región son ejemplos de Pokémon de cada región de [PokeAPI/sprites](https://github.com/PokeAPI/sprites). Ambos recursos se sirven localmente. Los filtros de filamento y acabado usan las recetas de N3D.

## Archivos 3MF por diseño

En la ficha de un modelo con receta, abre **Modelo 3D** sobre la foto y elige **Subir 3MF**. Puedes girar, hacer zoom, centrar la cámara y descargar el original. Cada variante conserva una copia independiente en IndexedDB. Los archivos se quedan en el navegador actual, fuera del respaldo JSON. Descárgalos antes de borrar los datos del sitio o cambiar de equipo.

La vista de Three.js requiere WebGL 2. Lee las mallas, los componentes internos y sus posiciones. Muestra materiales por objeto y cara, los filamentos de Bambu Studio por pieza y la pintura por triángulo, incluidas las subdivisiones de cada cara. Pulsa un filamento para aislar sus piezas y **Todos** para recuperar la vista completa. Las texturas y los proyectos que solo contienen G-code quedan fuera de la vista. El límite de entrada es de 256 MiB y se aplican límites de geometría para proteger la memoria del dispositivo.

## Colección de personajes

La entrada principal permite elegir Pokébolas o Personajes. El catálogo de figuras incluye las 1.025 especies obtenidas de [PokéAPI](https://pokeapi.co/api/v2/pokemon-species?limit=2000) y miniaturas locales de su [colección de ilustraciones](https://github.com/PokeAPI/sprites). La casilla «Con modelo 3D» muestra las figuras con un archivo guardado en el navegador. La imagen pasa a color al guardar un 3MF y vuelve a gris al eliminarlo.

En «Modelo y filamentos» se registran los gramos por filamento de una figura. Guardar la receta habilita su uso en lotes y remisiones. Cada colección conserva su propio inventario, historial y respaldo. El respaldo de personajes incluye sus recetas. Los 3MF se descargan individualmente desde el visor.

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
El catálogo original de Kanto procede del HTML facilitado por el usuario (28 dic 2026). El inventario consolidado incluye 49 colores. Fotografías, diseños y gramajes de [N3D Melbourne](https://www.n3dmelbourne.com/designs). Enlaces a Bambu Lab y Best Buy; disponibilidad y precios pueden cambiar. El consumo real depende del perfil de impresión, purgas y soportes. Las imágenes de referencia no otorgan licencias para comercializar los diseños.

## Taller, placas y AMS

Crea el pedido en Calculadora y abre **Planificar placas**. El taller inicial contiene cuatro Bambu Lab P2S con un AMS de cuatro ranuras por máquina. En **Rollos** registra el peso útil de cada bobina física. En **Máquinas y AMS** puedes asignar las bobinas cargadas y la demora inicial de cada impresora. El programa simula consumo y disponibilidad para el pedido actual.

En cada modelo puedes importar un proyecto Bambu Studio u OrcaSlicer (.3mf, .gcode.3mf o .gcode). Revisa las placas de la variante elegida, los colores, los gramos, los minutos y el rendimiento. Si una placa contiene dos tapas para dos Pokébolas, su rendimiento es dos juegos de esa pieza. Una placa con tapa y base para una Pokébola rinde un juego. Excluye variantes alternativas. La simulación conserva las placas completas y redondea hacia arriba el número de tiradas. El navegador guarda una copia descargable del último archivo importado de cada diseño gratuito. El respaldo JSON incluye la configuración y las placas procesadas. Las copias binarias permanecen en IndexedDB en el dispositivo de importación.

Antes de importar, la cotización utiliza gramos del catálogo y una tasa editable, inicialmente 15 g/h. Los grupos estimados sirven para presupuestar tiempo. La distribución física de piezas se confirma con las placas del laminador. La planificación prioriza placas compatibles, disponibilidad de rollos y primeras terminaciones, conservando cargas AMS cuando es posible. La reserva de material se aplica por placa y color. La entrega incluye montaje después de la última impresión durante los turnos configurados.

El horario inicial es lunes a sábado, de 09:00 a 18:00 en la zona horaria del navegador. Se consideran 10 minutos de preparación por placa, una persona para los arranques y 10 minutos de montaje y empaque por Pokébola. Las impresiones pueden terminar fuera del turno. Se indica cuándo se pueden retirar y, si faltan recursos, qué impide fechar el pedido completo.

### Compilar el lector 3MF en Rust

El visor carga WebAssembly dentro de su worker. Rust abre el ZIP, selecciona las mallas y la configuración del laminador, y descomprime su contenido en bloques. TypeScript interpreta el XML y la pintura. El módulo compilado se distribuye junto con la aplicación para que GitHub Pages pueda servirlo directamente.

Para regenerar el módulo con Rust 1.85.1 desde la raíz del proyecto:

```sh
rustup target add --toolchain 1.85.1 wasm32-unknown-unknown
cargo +1.85.1 build --manifest-path rust/reader/Cargo.toml --target wasm32-unknown-unknown --locked --release
cp rust/reader/target/wasm32-unknown-unknown/release/project_reader.wasm src/wasm/reader.wasm
npm test
```
