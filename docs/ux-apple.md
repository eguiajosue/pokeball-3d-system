# Interfaz adaptable de Pokéball Studio

La aplicación usa el espacio disponible y el tipo de puntero para elegir la navegación. El objetivo es que los mismos datos y acciones se puedan manejar con el pulgar, el ratón o el teclado. Los componentes son web y se inspiran en las Human Interface Guidelines de Apple.

| Patrón de Apple | Decisión para Pokéball Studio |
| --- | --- |
| [Pestañas](https://developer.apple.com/design/human-interface-guidelines/tab-bars) | En móvil, Inicio, Catálogo, Colores, Lote e Historial permanecen al alcance del pulgar. El contador muestra las unidades del lote. Añadir modelos, Configuración y el cambio de tema están en la barra superior para distinguir las acciones de los destinos. |
| [Barra lateral](https://developer.apple.com/design/human-interface-guidelines/sidebars) | En escritorio, los destinos tienen icono y texto. Plegar la barra libera espacio para el catálogo. La elección se recuerda en el navegador. La barra superior identifica la sección actual y agrupa las acciones. |
| [Presentación de fichas](https://developer.apple.com/design/human-interface-guidelines/sheets) | En móvil, las fichas suben desde abajo y usan toda la pantalla para leer recetas y editar precios. La zona superior permite arrastrar hacia abajo y mantiene visible el botón de cierre. En escritorio, una ventana centrada conserva el contexto del catálogo y se puede cerrar con Escape. |
| [Deslizadores](https://developer.apple.com/design/human-interface-guidelines/sliders) | La reserva y la ganancia admiten ajustes rápidos con un deslizador y valores precisos mediante un campo numérico. El tramo coloreado muestra la proporción seleccionada. |
| [Controles segmentados](https://developer.apple.com/design/human-interface-guidelines/segmented-controls) | Las opciones mutuamente excluyentes, como el idioma o la moneda de compra, comparten un grupo con selección visible. Los ajustes binarios usan interruptores. |
| [Accesibilidad](https://developer.apple.com/design/human-interface-guidelines/accessibility) | Los controles principales táctiles tienen al menos 44 píxeles CSS de alto. Se respetan las zonas seguras de pantalla, la preferencia de movimiento reducido y los temas claro y oscuro. |

El diseño compacto se activa hasta 820 píxeles CSS de ancho. También se usa en pantallas táctiles horizontales de hasta 960 por 500 píxeles CSS. Estos umbrales se eligieron para el contenido del proyecto.
